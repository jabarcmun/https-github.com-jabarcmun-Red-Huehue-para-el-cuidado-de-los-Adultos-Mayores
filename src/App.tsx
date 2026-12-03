import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Contrast,
  LogIn,
  LogOut,
  PhoneCall,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  Type,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import { CaregiverDashboardView } from './components/CaregiverDashboardView';
import { CallModal } from './components/CallModal';
import { ElderHomeView } from './components/ElderHomeView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InviteQRModal } from './components/InviteQRCard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { UserRegistrationModal } from './components/UserRegistrationModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useWebRTCCall } from './hooks/useWebRTCCall';
import {
  OperationType,
  auth,
  bootstrapUserAndCircle,
  completeUserRegistration,
  db,
  handleFirestoreError,
  joinCircleByCode,
  registerCircleMemberForm,
  signInWithGoogle,
  signOutUser,
  updateOwnPhoto,
  type UserRegistrationInput,
} from './services/firebase';
import {
  playAlertChime,
  showVisualPushNotification,
  speakSpanish,
} from './services/soundAndSpeech';
import {
  BRAND_IMAGES,
  CIRCLE_ROLES,
  type CareAlert,
  type CareCircle,
  type CareMeeting,
  type CareMessage,
  type CareVisit,
  type CircleMember,
  type CulturalEvent,
  FIELD_LIMITS,
  type FontScale,
  type RoleId,
  type UserPrivateInfo,
  type UserPublicProfile,
  getRoleLabel,
  makeSafeId,
} from './types/huehuetl';

const PENDING_INVITE_STORAGE_KEY = 'red_huehueteotl_pending_invite';

function sanitizeInviteCode(raw: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase();
  return /^[A-Z0-9_-]{6,24}$/.test(cleaned) ? cleaned : '';
}

function readInitialPendingInvite(): string {
  if (typeof window === 'undefined') return '';
  const fromUrl = sanitizeInviteCode(new URLSearchParams(window.location.search).get('invite'));
  if (fromUrl) {
    try {
      window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, fromUrl);
    } catch {
      // ignore storage quota errors
    }
    return fromUrl;
  }
  try {
    return sanitizeInviteCode(window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY));
  } catch {
    return '';
  }
}

function AppContent() {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [circle, setCircle] = useState<CareCircle | null>(null);

  const [activeRoleId, setActiveRoleId] = useState<RoleId>(1);
  const [highContrast, setHighContrast] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>('large');

  const [alerts, setAlerts] = useState<CareAlert[]>([]);
  const [messages, setMessages] = useState<CareMessage[]>([]);
  const [visits, setVisits] = useState<CareVisit[]>([]);
  const [meetings, setMeetings] = useState<CareMeeting[]>([]);
  const [culturalEvents, setCulturalEvents] = useState<CulturalEvent[]>([]);
  const [members, setMembers] = useState<CircleMember[]>([]);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<string>(() => readInitialPendingInvite());

  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const pendingInviteRef = useRef(pendingInvite);
  pendingInviteRef.current = pendingInvite;

  const clearPendingInvite = useCallback(() => {
    setPendingInvite('');
    pendingInviteRef.current = '';
    try {
      window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('invite')) {
        url.searchParams.delete('invite');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    if (signingIn) return;
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Tu navegador bloqueó la ventana emergente de Google. Permite las ventanas emergentes para este sitio e intenta de nuevo.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Se cerró la ventana de acceso antes de completar el inicio de sesión.');
      } else if (code === 'auth/cancelled-popup-request') {
        setAuthError('Ya hay una ventana de inicio de sesión abierta. Complétala o intenta de nuevo.');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError('Este dominio aún no está autorizado en Firebase Authentication.');
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, [signingIn]);

  // Sync HTML attributes for font-scale and high-contrast WCAG AAA mode
  useEffect(() => {
    document.documentElement.setAttribute('data-font-scale', fontScale);
    document.documentElement.setAttribute('data-high-contrast', highContrast ? 'true' : 'false');
  }, [fontScale, highContrast]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setPrivateInfo(null);
        setCircle(null);
        setAlerts([]);
        setMessages([]);
        setVisits([]);
        setMeetings([]);
        setCulturalEvents([]);
        setMembers([]);
        setRegistrationOpen(false);
        setAuthReady(true);
        return;
      }

      setLoadingData(true);
      setAuthError(null);
      try {
        const boot = await bootstrapUserAndCircle(firebaseUser);
        setProfile(boot.profile);
        setPrivateInfo(boot.privateInfo);
        setCircle(boot.circle);
        setActiveRoleId(boot.profile.roleId);
        setHighContrast(boot.profile.highContrast);
        setFontScale(boot.profile.fontScale);
        const inviteToJoin = pendingInviteRef.current;
        if (inviteToJoin && inviteToJoin === boot.circle.inviteCode) {
          clearPendingInvite();
        }
        if (!boot.profile.registrationCompleted || (inviteToJoin && inviteToJoin !== boot.circle.inviteCode)) {
          setRegistrationOpen(true);
        }
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'No se pudo cargar tu círculo familiar.'
        );
      } finally {
        setLoadingData(false);
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, [clearPendingInvite]);

  // Real-time Firestore subscriptions (only when authenticated & bootstrapped)
  useEffect(() => {
    if (!authReady || !user || !circle?.id) return;
    const circleId = circle.id;

    const unsubCircle = onSnapshot(
      doc(db, 'circles', circleId),
      (snap) => {
        if (snap.exists()) {
          setCircle(snap.data() as CareCircle);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `circles/${circleId}`)
    );

    const alertsQuery = query(
      collection(db, 'circles', circleId, 'alerts'),
      where('memberUids', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubAlerts = onSnapshot(
      alertsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as CareAlert);
        list.forEach((a) => {
          if (!seenAlertIdsRef.current.has(a.id)) {
            seenAlertIdsRef.current.add(a.id);
            if (a.status === 'active') {
              playAlertChime(a.color);
              void showVisualPushNotification(a.title, a.description);
            }
          }
        });
        setAlerts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `circles/${circleId}/alerts`)
    );

    const messagesQuery = query(
      collection(db, 'circles', circleId, 'messages'),
      where('memberUids', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubMessages = onSnapshot(
      messagesQuery,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as CareMessage));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `circles/${circleId}/messages`)
    );

    const visitsQuery = query(
      collection(db, 'circles', circleId, 'visits'),
      where('memberUids', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubVisits = onSnapshot(
      visitsQuery,
      (snap) => {
        setVisits(snap.docs.map((d) => d.data() as CareVisit));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `circles/${circleId}/visits`)
    );

    const meetingsQuery = query(
      collection(db, 'circles', circleId, 'meetings'),
      where('memberUids', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubMeetings = onSnapshot(
      meetingsQuery,
      (snap) => {
        setMeetings(snap.docs.map((d) => d.data() as CareMeeting));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `circles/${circleId}/meetings`)
    );

    const eventsQuery = query(
      collection(db, 'circles', circleId, 'culturalEvents'),
      where('memberUids', 'array-contains', user.uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsubEvents = onSnapshot(
      eventsQuery,
      (snap) => {
        setCulturalEvents(snap.docs.map((d) => d.data() as CulturalEvent));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `circles/${circleId}/culturalEvents`)
    );

    const membersQuery = query(
      collection(db, 'circles', circleId, 'members'),
      where('memberUids', 'array-contains', user.uid),
      limit(30)
    );
    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CircleMember)
          .sort((a, b) => a.roleId - b.roleId);
        setMembers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `circles/${circleId}/members`)
    );

    return () => {
      unsubCircle();
      unsubAlerts();
      unsubMessages();
      unsubVisits();
      unsubMeetings();
      unsubEvents();
      unsubMembers();
    };
  }, [authReady, circle?.id, user]);

  // Real smart cadence reminders: repeat Red every 10m and Yellow every 3h while active
  useEffect(() => {
    if (!alerts.length) return;
    const redInterval = window.setInterval(() => {
      const hasActiveRed = alerts.some((a) => a.color === 'red' && a.status === 'active');
      if (hasActiveRed) {
        playAlertChime('red');
        void showVisualPushNotification(
          'Recordatorio Alerta Roja (cada 10 min)',
          'El Adulto Mayor requiere atención prioritaria.'
        );
      }
    }, 10 * 60 * 1000);

    const yellowInterval = window.setInterval(() => {
      const hasActiveYellow = alerts.some((a) => a.color === 'yellow' && a.status === 'active');
      if (hasActiveYellow) {
        playAlertChime('yellow');
        void showVisualPushNotification(
          'Recordatorio Alerta Amarilla (cada 3 hrs)',
          'El Adulto Mayor solicitó apoyo o compañía.'
        );
      }
    }, 180 * 60 * 1000);

    return () => {
      window.clearInterval(redInterval);
      window.clearInterval(yellowInterval);
    };
  }, [alerts]);

  const handleRemoteAlert = useCallback(
    (incoming: { color?: string; title?: string; description?: string }) => {
      const c = (incoming.color as CareAlert['color']) || 'red';
      playAlertChime(c);
      void showVisualPushNotification(
        incoming.title || 'Alerta Red Huehuetéotl',
        incoming.description || 'Nueva notificación de tu círculo familiar.'
      );
    },
    []
  );

  const webrtc = useWebRTCCall({
    circleId: circle?.id || null,
    roleId: activeRoleId,
    displayName: profile?.displayName || getRoleLabel(activeRoleId),
    uid: user?.uid || null,
    onRemoteAlert: handleRemoteAlert,
  });

  const getIdToken = useCallback(async () => {
    if (!user) return null;
    return user.getIdToken();
  }, [user]);

  const dispatchExternal = useCallback(
    async (payload: {
      alertColor?: CareAlert['color'];
      title: string;
      body: string;
      targetRoles: number[];
      channels: ('sms' | 'whatsapp' | 'webhook' | 'push')[];
    }) => {
      if (!circle) return;
      try {
        const token = await getIdToken();
        if (!token) return;
        await fetch('/api/messaging/dispatch', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            circleId: circle.id,
            ...payload,
            recipientPhone: privateInfo?.phone || privateInfo?.whatsapp || undefined,
          }),
        });
      } catch {
        // Non-blocking external gateway fallback
      }
    },
    [circle, getIdToken, privateInfo?.phone, privateInfo?.whatsapp]
  );

  const createAlert = async (params: {
    color: CareAlert['color'];
    title: string;
    description: string;
    senderRoleId: RoleId;
    targetRoleIds: RoleId[];
    cadenceLabel: string;
    cadenceMinutes: number;
    channels: ('sms' | 'whatsapp' | 'webhook' | 'push')[];
  }) => {
    if (!user || !circle) return;
    const id = makeSafeId('alrt');
    const path = `circles/${circle.id}/alerts/${id}`;
    try {
      await setDoc(doc(db, 'circles', circle.id, 'alerts', id), {
        id,
        ownerUid: circle.ownerUid,
        authorUid: user.uid,
        memberUids: circle.memberUids,
        color: params.color,
        title: params.title.slice(0, FIELD_LIMITS.titleMax),
        description: params.description.slice(0, FIELD_LIMITS.descriptionMax),
        senderRoleId: params.senderRoleId,
        targetRoleIds: params.targetRoleIds,
        cadenceLabel: params.cadenceLabel,
        cadenceMinutes: params.cadenceMinutes,
        status: 'active',
        acknowledgedByName: '',
        externalDispatched: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      playAlertChime(params.color);
      await dispatchExternal({
        alertColor: params.color,
        title: params.title,
        body: params.description,
        targetRoles: params.targetRoleIds,
        channels: params.channels,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    if (!circle || !profile) return;
    const path = `circles/${circle.id}/alerts/${alertId}`;
    try {
      await updateDoc(doc(db, 'circles', circle.id, 'alerts', alertId), {
        status: 'acknowledged',
        acknowledgedByName: `${getRoleLabel(activeRoleId)} (${profile.displayName})`.slice(0, 80),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    if (!circle) return;
    const path = `circles/${circle.id}/alerts/${alertId}`;
    try {
      await updateDoc(doc(db, 'circles', circle.id, 'alerts', alertId), {
        status: 'resolved',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSendMessage = async (input: {
    recipientRoleId: 0 | RoleId;
    channel: CareMessage['channel'];
    priority: CareMessage['priority'];
    category: CareMessage['category'];
    body: string;
    dispatchExternal: boolean;
  }) => {
    if (!user || !circle || !profile) return;
    const id = makeSafeId('msg');
    const path = `circles/${circle.id}/messages/${id}`;
    try {
      await setDoc(doc(db, 'circles', circle.id, 'messages', id), {
        id,
        ownerUid: circle.ownerUid,
        authorUid: user.uid,
        memberUids: circle.memberUids,
        senderRoleId: activeRoleId,
        senderName: profile.displayName.slice(0, FIELD_LIMITS.displayNameMax),
        recipientRoleId: input.recipientRoleId,
        channel: input.channel,
        priority: input.priority,
        category: input.category,
        body: input.body.slice(0, FIELD_LIMITS.messageBodyMax),
        readByElder: activeRoleId === 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (input.dispatchExternal) {
        await dispatchExternal({
          title: `Mensaje de ${getRoleLabel(activeRoleId)}`,
          body: input.body,
          targetRoles: input.recipientRoleId === 0 ? [1, 2, 3, 4, 5] : [input.recipientRoleId],
          channels: ['push', 'sms', 'whatsapp'],
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleMarkMessageRead = async (messageId: string) => {
    if (!circle) return;
    const path = `circles/${circle.id}/messages/${messageId}`;
    try {
      await updateDoc(doc(db, 'circles', circle.id, 'messages', messageId), {
        readByElder: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleCreateVisit = async (
    input: Omit<
      CareVisit,
      'id' | 'ownerUid' | 'authorUid' | 'memberUids' | 'status' | 'createdAt' | 'updatedAt'
    >
  ) => {
    if (!user || !circle) return;
    const id = makeSafeId('vis');
    const path = `circles/${circle.id}/visits/${id}`;
    try {
      await setDoc(doc(db, 'circles', circle.id, 'visits', id), {
        ...input,
        id,
        ownerUid: circle.ownerUid,
        authorUid: user.uid,
        memberUids: circle.memberUids,
        status: 'scheduled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleUpdateVisitStatus = async (visitId: string, status: CareVisit['status']) => {
    if (!circle) return;
    const path = `circles/${circle.id}/visits/${visitId}`;
    try {
      await updateDoc(doc(db, 'circles', circle.id, 'visits', visitId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleCreateMeeting = async (
    input: Omit<
      CareMeeting,
      'id' | 'ownerUid' | 'authorUid' | 'memberUids' | 'status' | 'createdAt' | 'updatedAt'
    >
  ) => {
    if (!user || !circle) return;
    const id = makeSafeId('meet');
    const path = `circles/${circle.id}/meetings/${id}`;
    try {
      await setDoc(doc(db, 'circles', circle.id, 'meetings', id), {
        ...input,
        id,
        ownerUid: circle.ownerUid,
        authorUid: user.uid,
        memberUids: circle.memberUids,
        status: 'scheduled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleUpdateMeetingStatus = async (meetingId: string, status: CareMeeting['status']) => {
    if (!circle) return;
    const path = `circles/${circle.id}/meetings/${meetingId}`;
    try {
      await updateDoc(doc(db, 'circles', circle.id, 'meetings', meetingId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleCreateCulturalEvent = async (
    input: Omit<
      CulturalEvent,
      'id' | 'ownerUid' | 'authorUid' | 'memberUids' | 'rsvpStatus' | 'createdAt' | 'updatedAt'
    >
  ) => {
    if (!user || !circle) return;
    const id = makeSafeId('evt');
    const path = `circles/${circle.id}/culturalEvents/${id}`;
    try {
      await setDoc(doc(db, 'circles', circle.id, 'culturalEvents', id), {
        ...input,
        id,
        ownerUid: circle.ownerUid,
        authorUid: user.uid,
        memberUids: circle.memberUids,
        rsvpStatus: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await createAlert({
        color: 'blue',
        title: `Alerta Azul · ${input.title}`,
        description: `Evento cultural en ${input.venue} (${input.eventDate} ${input.eventTime}). ${input.accessibilityInfo}`,
        senderRoleId: 5,
        targetRoleIds: [1],
        cadenceLabel: 'Evento zonal',
        cadenceMinutes: 1440,
        channels: ['push'],
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleRsvpEvent = async (eventId: string, status: 'attending' | 'declined') => {
    if (!circle) return;
    const path = `circles/${circle.id}/culturalEvents/${eventId}`;
    try {
      await updateDoc(doc(db, 'circles', circle.id, 'culturalEvents', eventId), {
        rsvpStatus: status,
        updatedAt: serverTimestamp(),
      });
      speakSpanish('Tu asistencia al evento cultural ha sido confirmada.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSwitchRole = async (nextRoleId: RoleId) => {
    setActiveRoleId(nextRoleId);
    if (user && profile) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          roleId: nextRoleId,
          roleName: getRoleLabel(nextRoleId),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // local perspective switch still applies immediately
      }
    }
  };

  const handleToggleContrast = async () => {
    const next = !highContrast;
    setHighContrast(next);
    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          highContrast: next,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    }
  };

  const handleCycleFontScale = async () => {
    const order: FontScale[] = ['normal', 'large', 'xlarge'];
    const next = order[(order.indexOf(fontScale) + 1) % order.length];
    setFontScale(next);
    if (user) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          fontScale: next,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    }
  };

  const handleSavePrivateInfo = async (next: Partial<UserPrivateInfo>) => {
    if (!user || !privateInfo) return;
    const path = `users/${user.uid}/private/info`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'info'), {
        ...next,
        updatedAt: serverTimestamp(),
      });
      setPrivateInfo({ ...privateInfo, ...next });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleUpdateMfaEnabled = async (enabled: boolean) => {
    if (!user || !profile) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        mfaEnabled: enabled,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', user.uid, 'private', 'info'), {
        mfaMethod: enabled ? 'totp' : 'none',
        updatedAt: serverTimestamp(),
      });
      setProfile({ ...profile, mfaEnabled: enabled });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleJoinCircle = async (inviteCode: string, roleId: RoleId) => {
    if (!user) return;
    const joinedCircleId = await joinCircleByCode(
      user,
      inviteCode,
      roleId,
      profile?.photoDataUrl || '',
      profile?.displayName
    );
    const boot = await bootstrapUserAndCircle(user);
    setCircle(boot.circle);
    setProfile({ ...boot.profile, activeCircleId: joinedCircleId, roleId });
    setActiveRoleId(roleId);
    clearPendingInvite();
  };

  const handleCompleteRegistration = async (input: UserRegistrationInput) => {
    if (!user || !circle) return;
    const updated = await completeUserRegistration(user, circle, input);
    setProfile(updated.profile);
    setPrivateInfo(updated.privateInfo);
    setCircle(updated.circle);
    setActiveRoleId(updated.profile.roleId);
    setHighContrast(updated.profile.highContrast);
    setFontScale(updated.profile.fontScale);
    if (input.circleMode === 'join') {
      clearPendingInvite();
    }
    setRegistrationOpen(false);
  };

  const handleUploadElderPhoto = async (photoDataUrl: string) => {
    if (!user || !circle || !profile) return;
    await updateOwnPhoto(user, circle.id, photoDataUrl);
    setProfile({ ...profile, photoDataUrl });
  };

  const handleRegisterMember = async (input: {
    roleId: RoleId;
    displayName: string;
    notifyPush: boolean;
    notifySms: boolean;
    notifyWhatsapp: boolean;
    photoDataUrl: string;
  }) => {
    if (!circle) return;
    await registerCircleMemberForm(circle, input);
  };

  if (!authReady || loadingData) {
    return (
      <div className="min-h-screen bg-[#F6F7F4] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white border border-slate-300 p-8 text-center space-y-4">
          <img
            src={BRAND_IMAGES.emblem}
            alt="Red Huehuetéotl"
            referrerPolicy="no-referrer"
            className="w-24 h-24 rounded-2xl mx-auto object-cover border-2 border-emerald-900"
          />
          <h1 className="text-2xl font-extrabold text-slate-950">Red Huehuetéotl</h1>
          <p className="text-lg text-slate-700">Sincronizando tu círculo de cuidado...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated Landing & Accessible Sign-In View
  if (!user || !profile || !privateInfo || !circle) {
    return (
      <div className="min-h-screen bg-[#F6F7F4] text-slate-950 flex flex-col">
        <header className="bg-white border-b border-slate-300 px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-xl font-extrabold tracking-tight text-emerald-950 whitespace-nowrap shrink-0">
            Red Huehuetéotl
          </span>
          <nav className="hidden md:flex items-center gap-6 text-base font-semibold text-slate-700">
            <a href="#roles" className="hover:text-slate-950 whitespace-nowrap shrink-0">
              5 Usuarios
            </a>
            <a href="#alertas" className="hover:text-slate-950 whitespace-nowrap shrink-0">
              Alertas
            </a>
            <a href="#accesibilidad" className="hover:text-slate-950 whitespace-nowrap shrink-0">
              Accesibilidad
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="min-h-[46px] px-5 py-2 rounded-xl bg-emerald-900 text-white text-base font-bold hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {signingIn ? 'Ingresando...' : 'Ingresar'}
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-12">
          <section className="rounded-3xl bg-white border-2 border-slate-300 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-8 sm:p-10 flex flex-col justify-center gap-6">
              <div className="flex items-center gap-4">
                <img
                  src={BRAND_IMAGES.emblem}
                  alt="Árbol Ahuehuete con adulto mayor en el centro"
                  referrerPolicy="no-referrer"
                  className="w-24 h-24 rounded-2xl object-cover border-2 border-emerald-900 shrink-0"
                />
                <div>
                  <p className="text-base font-bold text-emerald-900">
                    Cuidado de Adultos Mayores · Tiempo Real
                  </p>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-950">
                    Red Huehuetéotl
                  </h1>
                </div>
              </div>

              <p className="text-xl text-slate-800 leading-relaxed">
                Conecta al <strong>Adulto Mayor (1)</strong> con <strong>Familiar A (2)</strong>,{' '}
                <strong>Familiar B (3)</strong>, <strong>Vecinos (4)</strong> y{' '}
                <strong>Voluntarios (5)</strong> mediante alertas inteligentes, comandos de voz,
                videollamadas y eventos culturales cercanos.
              </p>

              {pendingInvite && (
                <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-800 p-4 flex items-start gap-3 text-emerald-950">
                  <QrCode className="w-6 h-6 shrink-0 mt-0.5" />
                  <p className="text-base font-semibold">
                    Invitación QR detectada (<span className="font-mono font-extrabold">{pendingInvite}</span>).
                    Inicia sesión con Google para conectarte automáticamente a este círculo familiar.
                  </p>
                </div>
              )}

              {authError && (
                <p role="alert" className="rounded-xl bg-red-50 border border-red-700 p-4 text-red-900 font-semibold">
                  {authError}
                </p>
              )}

              <div className="flex flex-wrap gap-4">
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={() => void handleGoogleSignIn()}
                  className="min-h-[60px] px-8 py-4 rounded-2xl bg-emerald-900 text-white text-xl font-extrabold flex items-center gap-3 hover:bg-emerald-800 disabled:opacity-60 transition-colors"
                >
                  <LogIn className="w-6 h-6" />
                  {signingIn ? 'Abriendo Google...' : 'Iniciar Sesión con Google'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    speakSpanish(
                      'Bienvenido a Red Huehuetéotl. Presiona el botón verde Iniciar Sesión con Google para entrar a tu red familiar.'
                    )
                  }
                  className="min-h-[60px] px-6 py-4 rounded-2xl border-2 border-slate-900 bg-white text-slate-950 text-lg font-bold flex items-center gap-2 hover:bg-slate-100"
                >
                  <Volume2 className="w-6 h-6" />
                  Escuchar guía
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[320px] bg-emerald-950">
              <img
                src={BRAND_IMAGES.hero}
                alt="Adulto mayor bajo un Ahuehuete rodeado de comunidad"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover lg:h-full"
              />
            </div>
          </section>

          <section id="roles" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {CIRCLE_ROLES.map((r) => (
              <div key={r.id} className="rounded-2xl bg-white border border-slate-300 p-5 space-y-2">
                <p className="text-lg font-extrabold text-emerald-950">{r.label}</p>
                <p className="text-base text-slate-700">{r.description}</p>
              </div>
            ))}
          </section>

          <section id="alertas" className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="rounded-2xl bg-red-50 border-2 border-red-800 p-5 space-y-1">
              <p className="text-lg font-extrabold text-red-900">Alerta Roja</p>
              <p className="text-base text-slate-900">Cada 10 min · Usuarios 2, 3, 4 y 5</p>
            </div>
            <div className="rounded-2xl bg-amber-50 border-2 border-amber-800 p-5 space-y-1">
              <p className="text-lg font-extrabold text-amber-950">Alerta Amarilla</p>
              <p className="text-base text-slate-900">Cada 3 hrs · Usuarios 2, 3 y 4</p>
            </div>
            <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-800 p-5 space-y-1">
              <p className="text-lg font-extrabold text-emerald-950">Alerta Verde</p>
              <p className="text-base text-slate-900">8h, 12h y 24h · Videollamada a 2 y 3</p>
            </div>
            <div className="rounded-2xl bg-blue-50 border-2 border-blue-800 p-5 space-y-1">
              <p className="text-lg font-extrabold text-blue-950">Alerta Azul</p>
              <p className="text-base text-slate-900">Eventos culturales locales · Usuario 1</p>
            </div>
            <div className="rounded-2xl bg-slate-100 border-2 border-slate-700 p-5 space-y-1">
              <p className="text-lg font-extrabold text-slate-950">Alerta Gris</p>
              <p className="text-base text-slate-900">Cada 7 días · Recordatorio visita 2 y 3</p>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col pb-20 md:pb-8 ${
        highContrast ? 'bg-white text-black' : 'bg-[#F6F7F4] text-slate-950'
      }`}
    >
      {/* Top Bar Contract: 3 zones only */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b-2 border-slate-300 px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <a
          href="#inicio"
          className="text-xl font-extrabold tracking-tight text-emerald-950 whitespace-nowrap shrink-0"
        >
          Red Huehuetéotl
        </a>

        <nav
          aria-label="Selector rápido de usuario del círculo"
          className="hidden lg:flex items-center gap-5 text-sm font-bold text-slate-700"
        >
          {CIRCLE_ROLES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => void handleSwitchRole(r.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                activeRoleId === r.id
                  ? 'text-emerald-950 underline decoration-2 underline-offset-4'
                  : 'hover:text-slate-950'
              }`}
            >
              {r.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-950 text-sm font-bold flex items-center gap-2 hover:bg-slate-100 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Salir
          </button>
        </div>
      </header>

      {/* Workspace Accessibility & Role Switcher Toolbar */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5">
        <div className="rounded-2xl bg-white border border-slate-300 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-800 mr-1">Vista de Usuario:</span>
            {CIRCLE_ROLES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => void handleSwitchRole(r.id)}
                className={`min-h-[42px] px-3.5 py-1.5 rounded-xl text-sm font-bold transition-colors ${
                  activeRoleId === r.id
                    ? 'bg-emerald-900 text-white'
                    : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                {r.id}. {r.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRegistrationOpen(true)}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl border-2 border-emerald-900 bg-emerald-50 text-emerald-950 text-sm font-bold flex items-center gap-2 hover:bg-emerald-100"
            >
              {profile.photoDataUrl ? (
                <img
                  src={profile.photoDataUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-md object-cover border border-emerald-900"
                />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              Mi Alta y Foto
            </button>
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl border-2 border-slate-900 bg-white text-slate-950 text-sm font-bold flex items-center gap-1.5 hover:bg-slate-100"
            >
              <QrCode className="w-4 h-4" />
              Código QR
            </button>
            <button
              type="button"
              onClick={() => void handleCycleFontScale()}
              className="min-h-[42px] px-3.5 py-1.5 rounded-xl border border-slate-400 bg-white text-slate-950 text-sm font-bold flex items-center gap-1.5 hover:bg-slate-100"
            >
              <Type className="w-4 h-4" />
              Letra: {fontScale === 'normal' ? 'Normal' : fontScale === 'large' ? 'Grande' : 'Extra Grande'}
            </button>
            <button
              type="button"
              onClick={() => void handleToggleContrast()}
              aria-pressed={highContrast}
              className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-sm font-bold flex items-center gap-1.5 ${
                highContrast
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-slate-950 border-slate-400 hover:bg-slate-100'
              }`}
            >
              <Contrast className="w-4 h-4" />
              Alto Contraste
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main id="inicio" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeRoleId === 1 ? (
          <ElderHomeView
            elderName={circle.elderName}
            elderPhotoUrl={
              profile.photoDataUrl ||
              members.find((m) => m.roleId === 1 && m.photoDataUrl)?.photoDataUrl
            }
            zone={circle.zone}
            alerts={alerts}
            messages={messages}
            culturalEvents={culturalEvents}
            highContrast={highContrast}
            onUploadElderPhoto={handleUploadElderPhoto}
            onOpenQrModal={() => setQrModalOpen(true)}
            onTriggerRedAlert={() =>
              createAlert({
                color: 'red',
                title: 'Alerta Roja de Peligro · Usuario 1',
                description: `${circle.elderName} presionó el Botón Rojo. Se repite cada 10 minutos a Familiar A, Familiar B, Vecinos y Voluntarios.`,
                senderRoleId: 1,
                targetRoleIds: [2, 3, 4, 5],
                cadenceLabel: 'Cada 10 minutos',
                cadenceMinutes: 10,
                channels: ['push', 'sms', 'whatsapp', 'webhook'],
              })
            }
            onTriggerYellowAlert={() =>
              createAlert({
                color: 'yellow',
                title: 'Alerta Amarilla de Atención · Usuario 1',
                description: `${circle.elderName} solicita atención o compañía. Se repite cada 3 horas a Familiar A, Familiar B y Vecinos.`,
                senderRoleId: 1,
                targetRoleIds: [2, 3, 4],
                cadenceLabel: 'Cada 3 horas',
                cadenceMinutes: 180,
                channels: ['push', 'whatsapp'],
              })
            }
            onImmediateFamilyAssistance={async () => {
              await createAlert({
                color: 'red',
                title: 'Asistencia Inmediata Familiar · Usuario 1',
                description: `${circle.elderName} solicitó asistencia inmediata con familiares cercanos (Familiar A y Familiar B).`,
                senderRoleId: 1,
                targetRoleIds: [2, 3],
                cadenceLabel: 'Inmediata',
                cadenceMinutes: 10,
                channels: ['push', 'sms', 'whatsapp'],
              });
              await webrtc.startCall('voice', 'Familiar A y Familiar B', [2, 3]);
            }}
            onStartVideoCallFamily={() =>
              webrtc.startCall('video', 'Familiar A y Familiar B', [2, 3])
            }
            onSendQuickMessage={(body) =>
              handleSendMessage({
                recipientRoleId: 0,
                channel: 'app',
                priority: 'normal',
                category: 'saludo',
                body,
                dispatchExternal: false,
              })
            }
            onMarkMessageRead={handleMarkMessageRead}
            onRsvpEvent={handleRsvpEvent}
            onAcknowledgeAlert={handleAcknowledgeAlert}
          />
        ) : (
          <CaregiverDashboardView
            activeRoleId={activeRoleId}
            profile={profile}
            privateInfo={privateInfo}
            circle={circle}
            alerts={alerts}
            messages={messages}
            visits={visits}
            meetings={meetings}
            culturalEvents={culturalEvents}
            members={members}
            presence={webrtc.presence}
            wsConnected={webrtc.wsConnected}
            getIdToken={getIdToken}
            onAcknowledgeAlert={handleAcknowledgeAlert}
            onResolveAlert={handleResolveAlert}
            onEmitGreenAlert={(intervalHours) =>
              createAlert({
                color: 'green',
                title: `Alerta Verde (${intervalHours}h) · Invitación a Videollamada`,
                description: `Recordatorio de ${intervalHours} horas para Familiar A (2) y Familiar B (3): invita a videollamar o comunicarte hoy con ${circle.elderName}.`,
                senderRoleId: 1,
                targetRoleIds: [2, 3],
                cadenceLabel: `Cada ${intervalHours} hrs`,
                cadenceMinutes: intervalHours * 60,
                channels: ['push', 'whatsapp'],
              })
            }
            onEmitGrayAlert={() =>
              createAlert({
                color: 'gray',
                title: 'Alerta Gris (7 días) · Recordatorio de Visita Presencial',
                description: `Han transcurrido 7 días. Se recuerda a Familiar A (2) y Familiar B (3) programar una visita presencial con ${circle.elderName}.`,
                senderRoleId: 1,
                targetRoleIds: [2, 3],
                cadenceLabel: 'Cada 7 días',
                cadenceMinutes: 10080,
                channels: ['push', 'sms'],
              })
            }
            onSendMessage={handleSendMessage}
            onCreateVisit={handleCreateVisit}
            onUpdateVisitStatus={handleUpdateVisitStatus}
            onCreateMeeting={handleCreateMeeting}
            onUpdateMeetingStatus={handleUpdateMeetingStatus}
            onCreateCulturalEvent={handleCreateCulturalEvent}
            onStartCall={webrtc.startCall}
            onSavePrivateInfo={handleSavePrivateInfo}
            onUpdateMfaEnabled={handleUpdateMfaEnabled}
            onJoinCircle={handleJoinCircle}
            onRegisterMember={handleRegisterMember}
            onOpenMyRegistration={() => setRegistrationOpen(true)}
            initialInviteCode={pendingInvite}
            highContrast={highContrast}
          />
        )}
      </main>

      {/* Mobile Thumb Bottom Navigation (<= 15% sticky height cap) */}
      <nav
        aria-label="Navegación móvil rápida"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t-2 border-slate-300 grid grid-cols-4 items-center"
      >
        <button
          type="button"
          onClick={() => void handleSwitchRole(1)}
          className={`h-full flex flex-col items-center justify-center text-xs font-bold ${
            activeRoleId === 1 ? 'text-emerald-950 bg-emerald-50' : 'text-slate-700'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>Adulto 1</span>
        </button>
        <button
          type="button"
          onClick={() => void handleSwitchRole(2)}
          className={`h-full flex flex-col items-center justify-center text-xs font-bold ${
            activeRoleId >= 2 ? 'text-emerald-950 bg-emerald-50' : 'text-slate-700'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span>Panel 2-5</span>
        </button>
        <button
          type="button"
          onClick={() => void webrtc.startCall('voice', 'Familiares Cercanos', [2, 3])}
          className="h-full flex flex-col items-center justify-center text-xs font-bold text-red-800"
        >
          <PhoneCall className="w-5 h-5" />
          <span>Asistencia</span>
        </button>
        <button
          type="button"
          onClick={() => void handleToggleContrast()}
          className="h-full flex flex-col items-center justify-center text-xs font-bold text-slate-700"
        >
          <ShieldCheck className="w-5 h-5" />
          <span>Contraste</span>
        </button>
      </nav>

      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 left-4 z-50 rounded-xl bg-amber-500 text-slate-950 px-4 py-2 text-sm font-bold shadow-lg"
        >
          Modo sin conexión — Datos en caché activos
        </div>
      )}

      {/* Voice / Video WebRTC Call Modal */}
      <CallModal
        callPhase={webrtc.callPhase}
        modality={webrtc.modality}
        peerLabel={webrtc.peerLabel}
        incomingCall={webrtc.incomingCall}
        micMuted={webrtc.micMuted}
        cameraOff={webrtc.cameraOff}
        mediaNotice={webrtc.mediaNotice}
        callSeconds={webrtc.callSeconds}
        localVideoRef={webrtc.localVideoRef}
        remoteVideoRef={webrtc.remoteVideoRef}
        onAccept={() => void webrtc.acceptIncomingCall()}
        onReject={webrtc.rejectIncomingCall}
        onHangup={webrtc.hangupCall}
        onToggleMic={webrtc.toggleMic}
        onToggleCamera={webrtc.toggleCamera}
      />

      {/* User Registration & Photo Upload Modal */}
      {registrationOpen && (
        <UserRegistrationModal
          open={registrationOpen}
          isFirstTime={!profile.registrationCompleted}
          profile={profile}
          privateInfo={privateInfo}
          circle={circle}
          initialInviteCode={pendingInvite}
          onSubmit={handleCompleteRegistration}
          onClose={() => setRegistrationOpen(false)}
        />
      )}

      {/* Circle Invite QR Code Modal */}
      <InviteQRModal
        open={qrModalOpen}
        onClose={() => setQrModalOpen(false)}
        inviteCode={circle.inviteCode}
        circleName={circle.name}
        elderName={circle.elderName}
        highContrast={highContrast}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
