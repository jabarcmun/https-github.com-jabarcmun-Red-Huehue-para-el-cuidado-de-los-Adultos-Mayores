import { useCallback, useEffect, useRef, useState } from 'react';
import { playAlertChime, speakSpanish } from '../services/soundAndSpeech';
import type { RoleId } from '../types/huehuetl';

export type CallModality = 'voice' | 'video';
export type CallPhase = 'idle' | 'calling' | 'ringing' | 'connected';

export interface ActivePeerPresence {
  roleId: number;
  displayName: string;
  uid: string;
}

export interface IncomingCallData {
  fromRoleId: number;
  fromName: string;
  modality: CallModality;
  targetRoleIds: number[];
}

interface UseWebRTCCallArgs {
  circleId: string | null;
  roleId: RoleId;
  displayName: string;
  uid: string | null;
  onRemoteAlert?: (alert: { color?: string; title?: string; description?: string }) => void;
}

export function useWebRTCCall({
  circleId,
  roleId,
  displayName,
  uid,
  onRemoteAlert,
}: UseWebRTCCallArgs) {
  const [wsConnected, setWsConnected] = useState(false);
  const [presence, setPresence] = useState<ActivePeerPresence[]>([]);
  const [callPhase, setCallPhase] = useState<CallPhase>('idle');
  const [modality, setModality] = useState<CallModality>('video');
  const [peerLabel, setPeerLabel] = useState('');
  const [incomingCall, setIncomingCall] = useState<IncomingCallData | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const cleanupMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setCallPhase('idle');
    setIncomingCall(null);
    setMicMuted(false);
    setCameraOff(false);
    setCallSeconds(0);
    setMediaNotice(null);
  }, []);

  const sendSignal = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const setupPeerConnection = useCallback(
    async (wantedModality: CallModality) => {
      setMediaNotice(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: wantedModality === 'video',
        });
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        setMediaNotice(
          'Cámara o micrófono no disponible en este dispositivo; usando canal de señalización seguro.'
        );
      }

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
      pcRef.current = pc;

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
      }

      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => {
          remoteStream.addTrack(track);
        });
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal({ type: 'webrtc:ice', candidate: event.candidate });
        }
      };

      return pc;
    },
    [sendSignal]
  );

  useEffect(() => {
    if (callPhase !== 'connected') return;
    const timer = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callPhase]);

  useEffect(() => {
    if (!circleId || !uid) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    let closedByEffect = false;
    let reconnectTimer: number | undefined;

    function connect() {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            circleId,
            roleId,
            displayName,
            uid,
          })
        );
      };

      ws.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data as string) as Record<string, unknown>;
          const type = msg.type as string;

          if (type === 'presence:update') {
            setPresence((msg.activeRoles as ActivePeerPresence[]) || []);
            return;
          }

          if (type === 'alert:broadcast') {
            onRemoteAlert?.(msg.alert as { color?: string; title?: string; description?: string });
            return;
          }

          if (type === 'call:invite') {
            const targetRoleIds = Array.isArray(msg.targetRoleIds)
              ? (msg.targetRoleIds as number[])
              : [];
            if (targetRoleIds.length === 0 || targetRoleIds.includes(roleId)) {
              const mod = (msg.modality as CallModality) || 'video';
              setModality(mod);
              setPeerLabel(String(msg.fromName || 'Contacto Red Huehuetéotl'));
              setIncomingCall({
                fromRoleId: Number(msg.fromRoleId || 1),
                fromName: String(msg.fromName || 'Contacto Red Huehuetéotl'),
                modality: mod,
                targetRoleIds,
              });
              setCallPhase('ringing');
              playAlertChime('call');
              speakSpanish(`Llamada entrante de ${String(msg.fromName || 'su red')}`);
            }
            return;
          }

          if (type === 'call:accept') {
            setCallPhase('connected');
            if (pcRef.current) {
              const offer = await pcRef.current.createOffer();
              await pcRef.current.setLocalDescription(offer);
              sendSignal({ type: 'webrtc:offer', sdp: offer });
            }
            return;
          }

          if (type === 'call:reject' || type === 'call:hangup') {
            cleanupMedia();
            return;
          }

          if (type === 'webrtc:offer' && msg.sdp) {
            if (!pcRef.current) {
              await setupPeerConnection(modality);
            }
            const pc = pcRef.current;
            if (pc) {
              await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit));
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendSignal({ type: 'webrtc:answer', sdp: answer });
              setCallPhase('connected');
            }
            return;
          }

          if (type === 'webrtc:answer' && msg.sdp && pcRef.current) {
            await pcRef.current.setRemoteDescription(
              new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
            );
            setCallPhase('connected');
            return;
          }

          if (type === 'webrtc:ice' && msg.candidate && pcRef.current) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(msg.candidate as RTCIceCandidateInit));
          }
        } catch {
          // Ignore malformed signaling messages
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closedByEffect) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [circleId, displayName, modality, onRemoteAlert, roleId, sendSignal, setupPeerConnection, uid, cleanupMedia]);

  const startCall = useCallback(
    async (wantedModality: CallModality, targetLabel: string, targetRoleIds: number[]) => {
      setModality(wantedModality);
      setPeerLabel(targetLabel);
      setCallPhase('calling');
      await setupPeerConnection(wantedModality);
      sendSignal({
        type: 'call:invite',
        modality: wantedModality,
        targetRoleIds,
      });
      playAlertChime('green');
    },
    [sendSignal, setupPeerConnection]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!incomingCall) return;
    await setupPeerConnection(incomingCall.modality);
    setIncomingCall(null);
    setCallPhase('connected');
    sendSignal({ type: 'call:accept' });
  }, [incomingCall, sendSignal, setupPeerConnection]);

  const rejectIncomingCall = useCallback(() => {
    sendSignal({ type: 'call:reject' });
    cleanupMedia();
  }, [cleanupMedia, sendSignal]);

  const hangupCall = useCallback(() => {
    sendSignal({ type: 'call:hangup' });
    cleanupMedia();
  }, [cleanupMedia, sendSignal]);

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
  }, [micMuted]);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextOff = !cameraOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setCameraOff(nextOff);
  }, [cameraOff]);

  return {
    wsConnected,
    presence,
    callPhase,
    modality,
    peerLabel,
    incomingCall,
    micMuted,
    cameraOff,
    mediaNotice,
    callSeconds,
    localVideoRef,
    remoteVideoRef,
    startCall,
    acceptIncomingCall,
    rejectIncomingCall,
    hangupCall,
    toggleMic,
    toggleCamera,
  };
}
