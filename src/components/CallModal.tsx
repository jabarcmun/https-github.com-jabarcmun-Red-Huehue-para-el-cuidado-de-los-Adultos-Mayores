import React from 'react';
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from 'lucide-react';
import type { CallModality, CallPhase, IncomingCallData } from '../hooks/useWebRTCCall';

interface CallModalProps {
  callPhase: CallPhase;
  modality: CallModality;
  peerLabel: string;
  incomingCall: IncomingCallData | null;
  micMuted: boolean;
  cameraOff: boolean;
  mediaNotice: string | null;
  callSeconds: number;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  remoteVideoRef: React.RefObject<HTMLVideoElement | null>;
  onAccept: () => void;
  onReject: () => void;
  onHangup: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
}

function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const CallModal: React.FC<CallModalProps> = ({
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
  onAccept,
  onReject,
  onHangup,
  onToggleMic,
  onToggleCamera,
}) => {
  if (callPhase === 'idle') return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-live="assertive"
      aria-label="Ventana de llamada en curso"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
    >
      <div className="w-full max-w-3xl rounded-3xl bg-white text-slate-950 border-2 border-slate-900 overflow-hidden shadow-2xl">
        <div className="px-6 py-5 bg-emerald-950 text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-emerald-200">
              {modality === 'video' ? 'Videollamada en tiempo real' : 'Llamada de voz en tiempo real'}
            </p>
            <h2 className="text-2xl font-bold mt-0.5">{peerLabel || incomingCall?.fromName}</h2>
          </div>
          <div className="text-right font-mono tabular-nums text-lg font-bold">
            {callPhase === 'connected'
              ? formatDuration(callSeconds)
              : callPhase === 'ringing'
                ? 'Entrante'
                : 'Llamando...'}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {modality === 'video' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="relative aspect-video rounded-2xl bg-slate-900 overflow-hidden border border-slate-300">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-3 left-3 bg-slate-950/80 text-white px-3 py-1 rounded-lg text-sm font-semibold">
                  {peerLabel || 'Familiar / Red'}
                </span>
              </div>
              <div className="relative aspect-video rounded-2xl bg-slate-800 overflow-hidden border border-slate-300">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-3 left-3 bg-slate-950/80 text-white px-3 py-1 rounded-lg text-sm font-semibold">
                  Tu cámara
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-100 border border-slate-300 p-8 text-center space-y-3">
              <div className="w-20 h-20 rounded-full bg-emerald-900 text-white flex items-center justify-center mx-auto">
                <Phone className="w-10 h-10" />
              </div>
              <p className="text-xl font-bold text-slate-950">
                {callPhase === 'ringing'
                  ? 'Llamada de voz entrante'
                  : callPhase === 'connected'
                    ? 'Audio conectado con alta claridad'
                    : 'Conectando con la red familiar...'}
              </p>
              <audio ref={remoteVideoRef} autoPlay className="hidden" />
            </div>
          )}

          {mediaNotice && (
            <p className="text-sm font-medium text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3">
              {mediaNotice}
            </p>
          )}

          {callPhase === 'ringing' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={onAccept}
                className="min-h-[64px] rounded-2xl bg-emerald-800 text-white text-xl font-bold flex items-center justify-center gap-3 hover:bg-emerald-700 transition-colors"
              >
                <Phone className="w-7 h-7" />
                Contestar
              </button>
              <button
                type="button"
                onClick={onReject}
                className="min-h-[64px] rounded-2xl bg-red-700 text-white text-xl font-bold flex items-center justify-center gap-3 hover:bg-red-800 transition-colors"
              >
                <PhoneOff className="w-7 h-7" />
                Rechazar
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={onToggleMic}
                className={`min-h-[58px] rounded-2xl border-2 text-lg font-bold flex items-center justify-center gap-2 transition-colors ${
                  micMuted
                    ? 'bg-amber-100 border-amber-700 text-amber-950'
                    : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                }`}
              >
                {micMuted ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                {micMuted ? 'Activar voz' : 'Silenciar'}
              </button>

              {modality === 'video' ? (
                <button
                  type="button"
                  onClick={onToggleCamera}
                  className={`min-h-[58px] rounded-2xl border-2 text-lg font-bold flex items-center justify-center gap-2 transition-colors ${
                    cameraOff
                      ? 'bg-amber-100 border-amber-700 text-amber-950'
                      : 'bg-white border-slate-900 text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  {cameraOff ? <VideoOff className="w-6 h-6" /> : <Video className="w-6 h-6" />}
                  {cameraOff ? 'Encender cámara' : 'Apagar cámara'}
                </button>
              ) : (
                <div className="hidden sm:block" />
              )}

              <button
                type="button"
                onClick={onHangup}
                className="min-h-[58px] rounded-2xl bg-red-700 text-white text-lg font-bold flex items-center justify-center gap-2 hover:bg-red-800 transition-colors"
              >
                <PhoneOff className="w-6 h-6" />
                Colgar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
