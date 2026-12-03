import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  CalendarCheck,
  CalendarHeart,
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  MessageSquarePlus,
  Phone,
  Send,
  Server,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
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
  type RoleId,
  type UserPrivateInfo,
  type UserPublicProfile,
  getRoleLabel,
} from '../types/huehuetl';
import type { ActivePeerPresence, CallModality } from '../hooks/useWebRTCCall';
import { requestBrowserPushPermission, showVisualPushNotification } from '../services/soundAndSpeech';
import { compressImageFileToDataUrl } from '../utils/photoUpload';
import { InviteQRCard } from './InviteQRCard';

type DashboardTab = 'alerts' | 'comms' | 'visits' | 'meetings' | 'members' | 'security';

interface GatewayCapabilities {
  sms: { configured: boolean; provider: string };
  whatsapp: { configured: boolean; provider: string };
  webhook: { configured: boolean; provider: string };
  push: { configured: boolean; vapidConfigured: boolean; provider: string };
}

interface DispatchRecord {
  id: string;
  timestamp: string;
  channel: string;
  provider: string;
  status: string;
  detail: string;
  title: string;
}

interface HealthPayload {
  service: string;
  status: string;
  timestamp: string;
  microservices: {
    alertScheduler: string;
    messagingGateway: string;
    mfaService: string;
    webrtcSignaling: { connectedClients: number; activeCircles: number };
  };
}

interface CaregiverDashboardViewProps {
  activeRoleId: RoleId;
  profile: UserPublicProfile;
  privateInfo: UserPrivateInfo;
  circle: CareCircle;
  alerts: CareAlert[];
  messages: CareMessage[];
  visits: CareVisit[];
  meetings: CareMeeting[];
  culturalEvents: CulturalEvent[];
  members: CircleMember[];
  presence: ActivePeerPresence[];
  wsConnected: boolean;
  getIdToken: () => Promise<string | null>;
  onAcknowledgeAlert: (alertId: string) => Promise<void>;
  onResolveAlert: (alertId: string) => Promise<void>;
  onEmitGreenAlert: (intervalHours: 8 | 12 | 24) => Promise<void>;
  onEmitGrayAlert: () => Promise<void>;
  onSendMessage: (input: {
    recipientRoleId: 0 | RoleId;
    channel: CareMessage['channel'];
    priority: CareMessage['priority'];
    category: CareMessage['category'];
    body: string;
    dispatchExternal: boolean;
  }) => Promise<void>;
  onCreateVisit: (input: Omit<CareVisit, 'id' | 'ownerUid' | 'authorUid' | 'memberUids' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateVisitStatus: (visitId: string, status: CareVisit['status']) => Promise<void>;
  onCreateMeeting: (input: Omit<CareMeeting, 'id' | 'ownerUid' | 'authorUid' | 'memberUids' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateMeetingStatus: (meetingId: string, status: CareMeeting['status']) => Promise<void>;
  onCreateCulturalEvent: (input: Omit<CulturalEvent, 'id' | 'ownerUid' | 'authorUid' | 'memberUids' | 'rsvpStatus' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onStartCall: (modality: CallModality, label: string, targetRoles: number[]) => Promise<void>;
  onSavePrivateInfo: (next: Partial<UserPrivateInfo>) => Promise<void>;
  onUpdateMfaEnabled: (enabled: boolean) => Promise<void>;
  onJoinCircle: (inviteCode: string, roleId: RoleId) => Promise<void>;
  onRegisterMember: (input: {
    roleId: RoleId;
    displayName: string;
    notifyPush: boolean;
    notifySms: boolean;
    notifyWhatsapp: boolean;
    photoDataUrl: string;
  }) => Promise<void>;
  onOpenMyRegistration: () => void;
  initialInviteCode?: string;
  highContrast?: boolean;
}

const ALERT_BADGE_LABELS: Record<CareAlert['color'], { label: string; style: string }> = {
  red: { label: 'Roja · Peligro (10m)', style: 'bg-red-100 text-red-950 border-red-700' },
  yellow: { label: 'Amarilla · Atención (3h)', style: 'bg-amber-100 text-amber-950 border-amber-700' },
  green: { label: 'Verde · Videollamada (8/12/24h)', style: 'bg-emerald-100 text-emerald-950 border-emerald-700' },
  blue: { label: 'Azul · Cultura Local', style: 'bg-blue-100 text-blue-950 border-blue-700' },
  gray: { label: 'Gris · Visita (7 días)', style: 'bg-slate-200 text-slate-950 border-slate-600' },
};

export const CaregiverDashboardView: React.FC<CaregiverDashboardViewProps> = ({
  activeRoleId,
  profile,
  privateInfo,
  circle,
  alerts,
  messages,
  visits,
  meetings,
  culturalEvents,
  members,
  presence,
  wsConnected,
  getIdToken,
  onAcknowledgeAlert,
  onResolveAlert,
  onEmitGreenAlert,
  onEmitGrayAlert,
  onSendMessage,
  onCreateVisit,
  onUpdateVisitStatus,
  onCreateMeeting,
  onUpdateMeetingStatus,
  onCreateCulturalEvent,
  onStartCall,
  onSavePrivateInfo,
  onUpdateMfaEnabled,
  onJoinCircle,
  onRegisterMember,
  onOpenMyRegistration,
  initialInviteCode = '',
  highContrast = false,
}) => {
  const [tab, setTab] = useState<DashboardTab>('alerts');
  const [alertFilter, setAlertFilter] = useState<'all' | CareAlert['color']>('all');
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Member Registration Form (Users 1-5 + Photo Upload)
  const memberPhotoRef = React.useRef<HTMLInputElement | null>(null);
  const [memberRole, setMemberRole] = useState<RoleId>(2);
  const [memberName, setMemberName] = useState('');
  const [memberNotifyPush, setMemberNotifyPush] = useState(true);
  const [memberNotifySms, setMemberNotifySms] = useState(true);
  const [memberNotifyWhatsapp, setMemberNotifyWhatsapp] = useState(true);
  const [memberPhotoUrl, setMemberPhotoUrl] = useState('');
  const [memberPhotoBusy, setMemberPhotoBusy] = useState(false);
  const [memberSaving, setMemberSaving] = useState(false);

  // Message Form
  const [msgRecipient, setMsgRecipient] = useState<0 | RoleId>(1);
  const [msgChannel, setMsgChannel] = useState<CareMessage['channel']>('app');
  const [msgPriority, setMsgPriority] = useState<CareMessage['priority']>('normal');
  const [msgCategory, setMsgCategory] = useState<CareMessage['category']>('saludo');
  const [msgBody, setMsgBody] = useState('');
  const [msgExternal, setMsgExternal] = useState(false);

  // Visit Form
  const [visitorRoleId, setVisitorRoleId] = useState<2 | 3 | 4 | 5>(
    activeRoleId >= 2 ? (activeRoleId as 2 | 3 | 4 | 5) : 2
  );
  const [visitorName, setVisitorName] = useState(profile.displayName);
  const [visitType, setVisitType] = useState<CareVisit['visitType']>('familiar');
  const [visitDate, setVisitDate] = useState('2026-12-03');
  const [visitTime, setVisitTime] = useState('16:00');
  const [visitDuration, setVisitDuration] = useState(60);
  const [visitLocation, setVisitLocation] = useState('Domicilio del Adulto Mayor');
  const [visitPurpose, setVisitPurpose] = useState('Acompañamiento, merienda y revisión de bienestar');
  const [visitCompanions, setVisitCompanions] = useState(1);
  const [visitChecklist, setVisitChecklist] = useState('Llevar agua, revisar medicamentos y conversar');
  const [visitReminderHours, setVisitReminderHours] = useState(24);
  const [visitNotes, setVisitNotes] = useState('');

  // Meeting Form
  const [meetingTitle, setMeetingTitle] = useState('Videollamada Familiar Semanal');
  const [meetingModality, setMeetingModality] = useState<CareMeeting['modality']>('video');
  const [meetingRoles, setMeetingRoles] = useState<RoleId[]>([1, 2, 3]);
  const [meetingDate, setMeetingDate] = useState('2026-12-04');
  const [meetingTime, setMeetingTime] = useState('18:00');
  const [meetingAgenda, setMeetingAgenda] = useState('Saludo familiar, revisión de actividades culturales y organización de visitas.');
  const [meetingAssist, setMeetingAssist] = useState('Audio alto y letra grande activada para Adulto Mayor');
  const [meetingRoomCode, setMeetingRoomCode] = useState('SALA-HUEHUETEOTL-01');

  // Cultural Event Form (Blue Alert)
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCategory, setEvtCategory] = useState<CulturalEvent['category']>('musica');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtDate, setEvtDate] = useState('2026-12-12');
  const [evtTime, setEvtTime] = useState('17:00');
  const [evtAccess, setEvtAccess] = useState('Acceso sin escalones y asientos preferentes.');
  const [evtDesc, setEvtDesc] = useState('');

  // Security, MFA, External Gateway & Health
  const [capabilities, setCapabilities] = useState<GatewayCapabilities | null>(null);
  const [dispatchHistory, setDispatchHistory] = useState<DispatchRecord[]>([]);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [pushPerm, setPushPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // MFA state
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUri, setMfaUri] = useState('');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaPreviewOtp, setMfaPreviewOtp] = useState('');
  const [mfaCodeInput, setMfaCodeInput] = useState('');
  const [mfaVerifiedNow, setMfaVerifiedNow] = useState(false);

  // Private PII Form
  const [phoneInput, setPhoneInput] = useState(privateInfo.phone);
  const [whatsappInput, setWhatsappInput] = useState(privateInfo.whatsapp);
  const [addressInput, setAddressInput] = useState(privateInfo.address);
  const [neighborhoodInput, setNeighborhoodInput] = useState(privateInfo.neighborhood);
  const [emergencyNotesInput, setEmergencyNotesInput] = useState(privateInfo.emergencyNotes);

  // Join circle state
  const [joinCodeInput, setJoinCodeInput] = useState(initialInviteCode);
  const [joinRoleInput, setJoinRoleInput] = useState<RoleId>(2);

  useEffect(() => {
    if (initialInviteCode) {
      setJoinCodeInput(initialInviteCode);
    }
  }, [initialInviteCode]);

  useEffect(() => {
    setPhoneInput(privateInfo.phone);
    setWhatsappInput(privateInfo.whatsapp);
    setAddressInput(privateInfo.address);
    setNeighborhoodInput(privateInfo.neighborhood);
    setEmergencyNotesInput(privateInfo.emergencyNotes);
  }, [privateInfo]);

  useEffect(() => {
    if (tab !== 'security') return;
    let active = true;
    (async () => {
      try {
        const healthRes = await fetch('/api/health');
        if (healthRes.ok && active) {
          setHealth((await healthRes.json()) as HealthPayload);
        }
        const token = await getIdToken();
        if (!token) return;
        const [capRes, histRes] = await Promise.all([
          fetch('/api/messaging/capabilities', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch('/api/messaging/history', {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        if (capRes.ok && active) {
          const data = (await capRes.json()) as { capabilities: GatewayCapabilities };
          setCapabilities(data.capabilities);
        }
        if (histRes.ok && active) {
          const data = (await histRes.json()) as { records: DispatchRecord[] };
          setDispatchHistory(data.records);
        }
      } catch {
        // ignore transient errors
      }
    })();
    return () => {
      active = false;
    };
  }, [getIdToken, tab]);

  const showToast = (msg: string) => {
    setFeedbackBanner(msg);
    window.setTimeout(() => setFeedbackBanner(null), 5000);
  };

  const filteredAlerts =
    alertFilter === 'all' ? alerts : alerts.filter((a) => a.color === alertFilter);

  const toggleMeetingRole = (role: RoleId) => {
    setMeetingRoles((prev) =>
      prev.includes(role)
        ? prev.length > 1
          ? prev.filter((r) => r !== role)
          : prev
        : [...prev, role]
    );
  };

  const handleEnrollMfa = async () => {
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch('/api/mfa/enroll', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        secret: string;
        otpauthUri: string;
        challengeToken: string;
        currentOtpPreview: string;
      };
      setMfaSecret(data.secret);
      setMfaUri(data.otpauthUri);
      setMfaChallengeToken(data.challengeToken);
      setMfaPreviewOtp(data.currentOtpPreview);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = await getIdToken();
    if (!token) return;
    const res = await fetch('/api/mfa/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: mfaCodeInput,
        secret: mfaSecret || undefined,
        challengeToken: mfaChallengeToken || undefined,
      }),
    });
    const data = (await res.json()) as { verified: boolean; error?: string };
    if (res.ok && data.verified) {
      setMfaVerifiedNow(true);
      await onUpdateMfaEnabled(true);
      showToast('Autenticación multifactor verificada y activada.');
    } else {
      showToast(data.error || 'Código MFA inválido.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Panel Header Summary */}
      <section className="rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-emerald-900">
              Panel de Control · {getRoleLabel(activeRoleId)} · {circle.name}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-950 mt-1">
              Coordinación para {circle.elderName}
            </h1>
            <p className="text-base text-slate-700">
              Zona: {circle.zone} · Señalización en vivo:{' '}
              {wsConnected ? 'Conectada' : 'Reconectando'} · Usuarios conectados ahora:{' '}
              <span className="font-mono tabular-nums font-bold">{presence.length}</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() =>
                void onStartCall('voice', `${circle.elderName} (Usuario 1)`, [1])
              }
              className="min-h-[48px] px-5 py-2.5 rounded-xl border-2 border-slate-900 bg-white text-slate-950 text-base font-bold flex items-center gap-2 hover:bg-slate-100 whitespace-nowrap"
            >
              <Phone className="w-5 h-5" />
              Llamar por Voz
            </button>
            <button
              type="button"
              onClick={() =>
                void onStartCall('video', `${circle.elderName} (Usuario 1)`, [1])
              }
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-900 text-white text-base font-bold flex items-center gap-2 hover:bg-emerald-800 whitespace-nowrap"
            >
              <Video className="w-5 h-5" />
              Videollamar ahora
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div role="tablist" aria-label="Secciones del panel de control" className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
          {[
            { id: 'alerts', label: 'Alertas y Cadencias', icon: Bell },
            { id: 'comms', label: 'Mensajes y Llamadas', icon: MessageSquarePlus },
            { id: 'visits', label: 'Gestión de Visitas', icon: CalendarCheck },
            { id: 'meetings', label: 'Encuentros y Cultura', icon: CalendarHeart },
            { id: 'members', label: 'Alta y Directorio (1-5)', icon: UserPlus },
            { id: 'security', label: 'MFA, Push y Microservicios', icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id as DashboardTab)}
                className={`min-h-[46px] px-4 py-2 rounded-xl text-base font-bold flex items-center gap-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-950 text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </section>

      {feedbackBanner && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-emerald-950 text-white px-5 py-4 text-base font-semibold flex items-center justify-between gap-4"
        >
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="underline text-sm font-bold"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* TAB 1: ALERTS & CADENCE ENGINE */}
      {tab === 'alerts' && (
        <div className="space-y-6">
          {/* Scheduled Automations Strip (Green 8/12/24h & Gray 7d) */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-800 p-6 space-y-4">
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  Alerta Verde · Usuarios 2 y 3 (Familiar A y B)
                </p>
                <h2 className="text-xl font-extrabold text-slate-950 mt-1">
                  Invitación Automática a Videollamar o Comunicarse
                </h2>
                <p className="text-base text-slate-800 mt-1">
                  Programada cada <strong>8 hrs, 12 hrs y 24 hrs</strong> para mantener el vínculo
                  cercano con {circle.elderName}.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {([8, 12, 24] as const).map((hrs) => (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() =>
                      void onEmitGreenAlert(hrs).then(() =>
                        showToast(`Alerta Verde (${hrs}h) enviada a Familiar A y B.`)
                      )
                    }
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold hover:bg-emerald-800"
                  >
                    Emitir recordatorio {hrs}h
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-slate-100 border-2 border-slate-700 p-6 space-y-4">
              <div>
                <p className="text-sm font-bold text-slate-800">
                  Alerta Gris · Usuarios 2 y 3 (Familiar A y B)
                </p>
                <h2 className="text-xl font-extrabold text-slate-950 mt-1">
                  Recordatorio Semanal de Visita Presencial
                </h2>
                <p className="text-base text-slate-800 mt-1">
                  Se genera automáticamente cada <strong>7 días</strong> recordando ir a visitar a{' '}
                  {circle.elderName}.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  void onEmitGrayAlert().then(() =>
                    showToast('Alerta Gris (7 días) enviada a Familiar A y B.')
                  )
                }
                className="min-h-[44px] px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
              >
                Emitir recordatorio de 7 días ahora
              </button>
            </div>
          </section>

          {/* Filter & Live Alert Feed */}
          <section className="rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-2xl font-extrabold text-slate-950">
                Historial y Atención de Alertas en Tiempo Real
              </h2>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'red', label: 'Rojas (10m)' },
                    { id: 'yellow', label: 'Amarillas (3h)' },
                    { id: 'green', label: 'Verdes (8/12/24h)' },
                    { id: 'blue', label: 'Azules (Cultura)' },
                    { id: 'gray', label: 'Grises (7d)' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAlertFilter(f.id)}
                    className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-sm font-bold ${
                      alertFilter === f.id
                        ? 'bg-slate-950 text-white'
                        : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-700 text-lg">
                No hay alertas en esta categoría todavía.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredAlerts.map((alert) => {
                  const meta = ALERT_BADGE_LABELS[alert.color];
                  return (
                    <div
                      key={alert.id}
                      className="rounded-2xl border border-slate-300 bg-slate-50 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                          <span className={`px-2.5 py-1 rounded-md border ${meta.style}`}>
                            {meta.label}
                          </span>
                          <span className="text-slate-700">
                            Para: {alert.targetRoleIds.map((r) => getRoleLabel(r)).join(', ')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700">
                            Estado: {alert.status === 'active' ? 'Activa' : alert.status === 'acknowledged' ? `Atendida (${alert.acknowledgedByName})` : 'Resuelta'}
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-slate-950">{alert.title}</h3>
                        <p className="text-base text-slate-800">{alert.description}</p>
                      </div>

                      <div className="flex flex-wrap gap-2 shrink-0">
                        {alert.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => void onAcknowledgeAlert(alert.id)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm hover:bg-amber-400"
                          >
                            Confirmar Atención
                          </button>
                        )}
                        {alert.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => void onResolveAlert(alert.id)}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800"
                          >
                            Marcar Resuelta
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: MESSAGES, VOICE & VIDEO INTERCOMMUNICATION */}
      {tab === 'comms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <h2 className="text-2xl font-extrabold text-slate-950">
              Formulario de Mensaje Multicanal
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!msgBody.trim()) return;
                void onSendMessage({
                  recipientRoleId: msgRecipient,
                  channel: msgChannel,
                  priority: msgPriority,
                  category: msgCategory,
                  body: msgBody.trim().slice(0, FIELD_LIMITS.messageBodyMax),
                  dispatchExternal: msgExternal,
                }).then(() => {
                  setMsgBody('');
                  showToast('Mensaje enviado y sincronizado en tiempo real.');
                });
              }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="msg-recipient" className="block text-sm font-bold text-slate-900 mb-1">
                  Destinatario
                </label>
                <select
                  id="msg-recipient"
                  value={msgRecipient}
                  onChange={(e) => setMsgRecipient(Number(e.target.value) as 0 | RoleId)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-400 bg-white px-3 text-base text-slate-950"
                >
                  <option value={0}>Todos los usuarios (1 a 5)</option>
                  {CIRCLE_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="msg-channel" className="block text-sm font-bold text-slate-900 mb-1">
                    Canal
                  </label>
                  <select
                    id="msg-channel"
                    value={msgChannel}
                    onChange={(e) => setMsgChannel(e.target.value as CareMessage['channel'])}
                    className="w-full min-h-[48px] rounded-xl border border-slate-400 bg-white px-3 text-base text-slate-950"
                  >
                    <option value="app">App Tiempo Real</option>
                    <option value="push">Notificación Push</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="sms">SMS</option>
                    <option value="voice_note">Aviso de Voz</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="msg-priority" className="block text-sm font-bold text-slate-900 mb-1">
                    Prioridad
                  </label>
                  <select
                    id="msg-priority"
                    value={msgPriority}
                    onChange={(e) => setMsgPriority(e.target.value as CareMessage['priority'])}
                    className="w-full min-h-[48px] rounded-xl border border-slate-400 bg-white px-3 text-base text-slate-950"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgente</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="msg-category" className="block text-sm font-bold text-slate-900 mb-1">
                    Categoría
                  </label>
                  <select
                    id="msg-category"
                    value={msgCategory}
                    onChange={(e) => setMsgCategory(e.target.value as CareMessage['category'])}
                    className="w-full min-h-[48px] rounded-xl border border-slate-400 bg-white px-3 text-base text-slate-950"
                  >
                    <option value="saludo">Saludo</option>
                    <option value="salud">Salud</option>
                    <option value="visita">Visita</option>
                    <option value="evento">Evento</option>
                    <option value="emergencia">Emergencia</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="msg-body" className="block text-sm font-bold text-slate-900 mb-1">
                  Contenido del mensaje
                </label>
                <textarea
                  id="msg-body"
                  required
                  rows={4}
                  maxLength={FIELD_LIMITS.messageBodyMax}
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="Escribe el mensaje con lenguaje claro y directo..."
                  className="w-full rounded-xl border border-slate-400 bg-white p-3 text-base text-slate-950"
                />
              </div>

              <label className="flex items-center gap-3 text-base font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={msgExternal}
                  onChange={(e) => setMsgExternal(e.target.checked)}
                  className="w-5 h-5"
                />
                Despachar también por pasarela externa (Push / SMS / WhatsApp)
              </label>

              <button
                type="submit"
                className="w-full min-h-[52px] rounded-xl bg-slate-950 text-white text-lg font-bold flex items-center justify-center gap-2 hover:bg-slate-800"
              >
                <Send className="w-5 h-5" />
                Enviar Mensaje
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-extrabold text-slate-950">
                Intercomunicación Directa (Usuarios 1 a 5)
              </h2>
              <div className="flex flex-wrap gap-2">
                {CIRCLE_ROLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => void onStartCall('video', r.shortLabel, [r.id])}
                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-800 bg-emerald-50 text-emerald-950 text-sm font-bold flex items-center gap-1.5 hover:bg-emerald-100"
                  >
                    <Video className="w-4 h-4" />
                    {r.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <p className="text-slate-700 text-base py-6">Sin mensajes registrados todavía.</p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700 font-semibold">
                      <span>
                        De: {m.senderName} ({getRoleLabel(m.senderRoleId)}) → Para:{' '}
                        {getRoleLabel(m.recipientRoleId)}
                      </span>
                      <span>
                        {m.channel.toUpperCase()} · {m.category.toUpperCase()}
                        {m.priority === 'urgent' ? ' · URGENTE' : ''}
                      </span>
                    </div>
                    <p className="text-lg text-slate-950 font-medium">{m.body}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: VISITS FORM & TRACKING */}
      {tab === 'visits' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <h2 className="text-2xl font-extrabold text-slate-950">
              Formulario Completo de Visitas
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onCreateVisit({
                  visitorRoleId,
                  visitorName: visitorName.trim().slice(0, FIELD_LIMITS.displayNameMax) || getRoleLabel(visitorRoleId),
                  visitType,
                  scheduledDate: visitDate,
                  scheduledTime: visitTime,
                  durationMinutes: Number(visitDuration) || 60,
                  location: visitLocation.trim().slice(0, FIELD_LIMITS.locationMax),
                  purpose: visitPurpose.trim().slice(0, FIELD_LIMITS.purposeMax),
                  companionsCount: Number(visitCompanions) || 0,
                  needsChecklist: visitChecklist.trim().slice(0, FIELD_LIMITS.purposeMax),
                  reminderHoursBefore: Number(visitReminderHours) || 24,
                  notes: visitNotes.trim().slice(0, FIELD_LIMITS.notesMax),
                }).then(() => {
                  setVisitNotes('');
                  showToast('Visita programada y sincronizada en Firestore.');
                });
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="visit-role" className="block text-sm font-bold text-slate-900 mb-1">
                    Rol visitante
                  </label>
                  <select
                    id="visit-role"
                    value={visitorRoleId}
                    onChange={(e) => setVisitorRoleId(Number(e.target.value) as 2 | 3 | 4 | 5)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                  >
                    <option value={2}>2 · Familiar A</option>
                    <option value={3}>3 · Familiar B</option>
                    <option value={4}>4 · Vecinos</option>
                    <option value={5}>5 · Voluntarios</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="visit-type" className="block text-sm font-bold text-slate-900 mb-1">
                    Tipo de visita
                  </label>
                  <select
                    id="visit-type"
                    value={visitType}
                    onChange={(e) => setVisitType(e.target.value as CareVisit['visitType'])}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                  >
                    <option value="familiar">Familiar</option>
                    <option value="vecinal">Vecinal</option>
                    <option value="voluntariado">Voluntariado</option>
                    <option value="medica">Acompañamiento médico</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="visit-name" className="block text-sm font-bold text-slate-900 mb-1">
                  Nombre completo del visitante
                </label>
                <input
                  id="visit-name"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.displayNameMax}
                  value={visitorName}
                  onChange={(e) => setVisitorName(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="visit-date" className="block text-sm font-bold text-slate-900 mb-1">
                    Fecha
                  </label>
                  <input
                    id="visit-date"
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                  />
                </div>
                <div>
                  <label htmlFor="visit-time" className="block text-sm font-bold text-slate-900 mb-1">
                    Hora
                  </label>
                  <input
                    id="visit-time"
                    type="time"
                    required
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                  />
                </div>
                <div>
                  <label htmlFor="visit-duration" className="block text-sm font-bold text-slate-900 mb-1">
                    Duración (min)
                  </label>
                  <input
                    id="visit-duration"
                    type="number"
                    min={10}
                    max={720}
                    value={visitDuration}
                    onChange={(e) => setVisitDuration(Number(e.target.value))}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="visit-location" className="block text-sm font-bold text-slate-900 mb-1">
                  Lugar de la visita
                </label>
                <input
                  id="visit-location"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.locationMax}
                  value={visitLocation}
                  onChange={(e) => setVisitLocation(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                />
              </div>

              <div>
                <label htmlFor="visit-purpose" className="block text-sm font-bold text-slate-900 mb-1">
                  Objetivo y actividades de la visita
                </label>
                <input
                  id="visit-purpose"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.purposeMax}
                  value={visitPurpose}
                  onChange={(e) => setVisitPurpose(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="visit-companions" className="block text-sm font-bold text-slate-900 mb-1">
                    Acompañantes
                  </label>
                  <input
                    id="visit-companions"
                    type="number"
                    min={0}
                    max={20}
                    value={visitCompanions}
                    onChange={(e) => setVisitCompanions(Number(e.target.value))}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="visit-reminder" className="block text-sm font-bold text-slate-900 mb-1">
                    Recordatorio (hrs antes)
                  </label>
                  <input
                    id="visit-reminder"
                    type="number"
                    min={0}
                    max={168}
                    value={visitReminderHours}
                    onChange={(e) => setVisitReminderHours(Number(e.target.value))}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="visit-checklist" className="block text-sm font-bold text-slate-900 mb-1">
                  Lista de apoyo / insumos
                </label>
                <input
                  id="visit-checklist"
                  type="text"
                  maxLength={FIELD_LIMITS.purposeMax}
                  value={visitChecklist}
                  onChange={(e) => setVisitChecklist(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                />
              </div>

              <div>
                <label htmlFor="visit-notes" className="block text-sm font-bold text-slate-900 mb-1">
                  Observaciones médicas o de acceso
                </label>
                <textarea
                  id="visit-notes"
                  rows={2}
                  maxLength={FIELD_LIMITS.notesMax}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-400 p-3 text-base"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[52px] rounded-xl bg-emerald-900 text-white text-lg font-bold hover:bg-emerald-800"
              >
                Registrar Visita
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <h2 className="text-2xl font-extrabold text-slate-950">
              Agenda y Bitácora de Visitas ({visits.length})
            </h2>
            {visits.length === 0 ? (
              <p className="text-slate-700 text-base py-6">
                No hay visitas registradas aún. Usa el formulario para agendar la primera.
              </p>
            ) : (
              <div className="space-y-4">
                {visits.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-300 bg-slate-50 p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-emerald-900">
                        {v.visitType.toUpperCase()} · {getRoleLabel(v.visitorRoleId)} ·{' '}
                        <span className="font-mono tabular-nums">
                          {v.scheduledDate} {v.scheduledTime} ({v.durationMinutes} min)
                        </span>
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        Estado:{' '}
                        {v.status === 'scheduled'
                          ? 'Programada'
                          : v.status === 'in_progress'
                            ? 'En curso'
                            : v.status === 'completed'
                              ? 'Completada'
                              : 'Cancelada'}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold text-slate-950">{v.visitorName}</h3>
                    <p className="text-base text-slate-800">
                      <strong>Objetivo:</strong> {v.purpose} · <strong>Lugar:</strong> {v.location}
                    </p>
                    {v.needsChecklist && (
                      <p className="text-sm text-slate-700">
                        <strong>Insumos:</strong> {v.needsChecklist} · Acompañantes:{' '}
                        {v.companionsCount}
                      </p>
                    )}

                    {(v.status === 'scheduled' || v.status === 'in_progress') && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {v.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={() => void onUpdateVisitStatus(v.id, 'in_progress')}
                            className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-800 text-white text-sm font-bold hover:bg-blue-900"
                          >
                            Iniciar Visita
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onUpdateVisitStatus(v.id, 'completed')}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-sm font-bold hover:bg-emerald-700"
                        >
                          Completar Visita
                        </button>
                        <button
                          type="button"
                          onClick={() => void onUpdateVisitStatus(v.id, 'cancelled')}
                          className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-900 text-sm font-bold hover:bg-slate-100"
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: MEETINGS / ENCOUNTERS & CULTURAL EVENTS */}
      {tab === 'meetings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-300 p-6 space-y-4">
              <h2 className="text-2xl font-extrabold text-slate-950">
                Formulario de Encuentros y Llamadas
              </h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onCreateMeeting({
                    hostRoleId: activeRoleId,
                    hostName: profile.displayName,
                    title: meetingTitle.trim().slice(0, FIELD_LIMITS.titleMax),
                    modality: meetingModality,
                    participantRoles: meetingRoles,
                    scheduledDate: meetingDate,
                    scheduledTime: meetingTime,
                    agenda: meetingAgenda.trim().slice(0, FIELD_LIMITS.agendaMax),
                    accessibilityAssist: meetingAssist.trim().slice(0, 200),
                    roomCode: meetingRoomCode.replace(/[^a-zA-Z0-9_-]/g, '') || 'SALA01',
                  }).then(() => {
                    showToast('Encuentro guardado y compartido con los participantes.');
                  });
                }}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="meet-title" className="block text-sm font-bold text-slate-900 mb-1">
                    Título del encuentro
                  </label>
                  <input
                    id="meet-title"
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.titleMax}
                    value={meetingTitle}
                    onChange={(e) => setMeetingTitle(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="meet-mod" className="block text-sm font-bold text-slate-900 mb-1">
                      Modalidad
                    </label>
                    <select
                      id="meet-mod"
                      value={meetingModality}
                      onChange={(e) => setMeetingModality(e.target.value as CareMeeting['modality'])}
                      className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                    >
                      <option value="video">Videollamada</option>
                      <option value="voice">Llamada de Voz</option>
                      <option value="in_person">Encuentro Presencial</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="meet-date" className="block text-sm font-bold text-slate-900 mb-1">
                      Fecha
                    </label>
                    <input
                      id="meet-date"
                      type="date"
                      value={meetingDate}
                      onChange={(e) => setMeetingDate(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="meet-time" className="block text-sm font-bold text-slate-900 mb-1">
                      Hora
                    </label>
                    <input
                      id="meet-time"
                      type="time"
                      value={meetingTime}
                      onChange={(e) => setMeetingTime(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-bold text-slate-900 mb-1.5">
                    Participantes invitados (1 al 5)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {CIRCLE_ROLES.map((r) => {
                      const selected = meetingRoles.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => toggleMeetingRole(r.id)}
                          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-sm font-bold border ${
                            selected
                              ? 'bg-emerald-900 text-white border-emerald-950'
                              : 'bg-slate-100 text-slate-800 border-slate-300'
                          }`}
                        >
                          {r.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="meet-agenda" className="block text-sm font-bold text-slate-900 mb-1">
                    Orden del día / Temas
                  </label>
                  <textarea
                    id="meet-agenda"
                    rows={2}
                    required
                    maxLength={FIELD_LIMITS.agendaMax}
                    value={meetingAgenda}
                    onChange={(e) => setMeetingAgenda(e.target.value)}
                    className="w-full rounded-xl border border-slate-400 p-3 text-base"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="meet-assist" className="block text-sm font-bold text-slate-900 mb-1">
                      Accesibilidad
                    </label>
                    <input
                      id="meet-assist"
                      type="text"
                      maxLength={200}
                      value={meetingAssist}
                      onChange={(e) => setMeetingAssist(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                    />
                  </div>
                  <div>
                    <label htmlFor="meet-room" className="block text-sm font-bold text-slate-900 mb-1">
                      Código de Sala
                    </label>
                    <input
                      id="meet-room"
                      type="text"
                      minLength={4}
                      maxLength={40}
                      value={meetingRoomCode}
                      onChange={(e) => setMeetingRoomCode(e.target.value)}
                      className="w-full min-h-[46px] rounded-xl border border-slate-400 px-3 text-base font-mono"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[52px] rounded-xl bg-slate-950 text-white text-lg font-bold hover:bg-slate-800"
                >
                  Guardar Encuentro
                </button>
              </form>
            </section>

            <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
              <h2 className="text-2xl font-extrabold text-slate-950">
                Encuentros Programados ({meetings.length})
              </h2>
              {meetings.length === 0 ? (
                <p className="text-slate-700 text-base py-6">
                  No hay encuentros programados. Crea uno en el formulario.
                </p>
              ) : (
                <div className="space-y-4">
                  {meetings.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-slate-300 bg-slate-50 p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-slate-700">
                        <span>
                          {m.modality === 'video' ? 'VIDEOLLAMADA' : m.modality === 'voice' ? 'VOZ' : 'PRESENCIAL'} ·{' '}
                          <span className="font-mono tabular-nums">
                            {m.scheduledDate} {m.scheduledTime}
                          </span>{' '}
                          · Sala {m.roomCode}
                        </span>
                        <span>
                          {m.status === 'scheduled' ? 'Programado' : m.status === 'active' ? 'En vivo' : 'Finalizado'}
                        </span>
                      </div>
                      <h3 className="text-xl font-bold text-slate-950">{m.title}</h3>
                      <p className="text-base text-slate-800">{m.agenda}</p>
                      <p className="text-sm text-slate-700">
                        Invitados: {m.participantRoles.map((r) => getRoleLabel(r)).join(', ')}
                      </p>

                      {m.status !== 'ended' && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void onStartCall(
                                m.modality === 'voice' ? 'voice' : 'video',
                                m.title,
                                m.participantRoles
                              )
                            }
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold flex items-center gap-2 hover:bg-emerald-800"
                          >
                            <Video className="w-4 h-4" />
                            Iniciar Sala ahora
                          </button>
                          <button
                            type="button"
                            onClick={() => void onUpdateMeetingStatus(m.id, 'ended')}
                            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-900 text-sm font-bold hover:bg-slate-100"
                          >
                            Finalizar
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Cultural Event Creator (Feeds Blue Alert for User 1) */}
          <section className="rounded-3xl bg-white border border-slate-300 p-6 space-y-4">
            <h2 className="text-2xl font-extrabold text-slate-950">
              Publicar Evento Cultural y Artístico (Alerta Azul para Usuario 1)
            </h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!evtTitle.trim() || !evtVenue.trim()) return;
                void onCreateCulturalEvent({
                  title: evtTitle.trim().slice(0, FIELD_LIMITS.titleMax),
                  category: evtCategory,
                  zone: circle.zone,
                  venue: evtVenue.trim().slice(0, FIELD_LIMITS.locationMax),
                  eventDate: evtDate,
                  eventTime: evtTime,
                  accessibilityInfo: evtAccess.trim().slice(0, 200),
                  description: evtDesc.trim().slice(0, 400) || 'Evento comunitario accesible en la zona.',
                  imageKey: evtCategory === 'taller' ? 'taller' : evtCategory === 'danza' ? 'danza' : 'musica',
                }).then(() => {
                  setEvtTitle('');
                  setEvtVenue('');
                  setEvtDesc('');
                  showToast('Evento cultural publicado y enviado como Alerta Azul al Adulto Mayor.');
                });
              }}
              className="grid grid-cols-1 md:grid-cols-3 gap-4"
            >
              <input
                type="text"
                required
                placeholder="Título del evento cultural"
                value={evtTitle}
                onChange={(e) => setEvtTitle(e.target.value)}
                className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <select
                value={evtCategory}
                onChange={(e) => setEvtCategory(e.target.value as CulturalEvent['category'])}
                className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              >
                <option value="musica">Música</option>
                <option value="danza">Danza</option>
                <option value="taller">Taller Artístico</option>
                <option value="teatro">Teatro</option>
                <option value="exposicion">Exposición</option>
              </select>
              <input
                type="text"
                required
                placeholder="Sede o plaza cercana"
                value={evtVenue}
                onChange={(e) => setEvtVenue(e.target.value)}
                className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <input
                type="date"
                value={evtDate}
                onChange={(e) => setEvtDate(e.target.value)}
                className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <input
                type="time"
                value={evtTime}
                onChange={(e) => setEvtTime(e.target.value)}
                className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <input
                type="text"
                placeholder="Facilidades de acceso"
                value={evtAccess}
                onChange={(e) => setEvtAccess(e.target.value)}
                className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <input
                type="text"
                placeholder="Descripción breve"
                value={evtDesc}
                onChange={(e) => setEvtDesc(e.target.value)}
                className="md:col-span-2 min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <button
                type="submit"
                className="min-h-[48px] rounded-xl bg-blue-800 text-white text-base font-bold hover:bg-blue-900"
              >
                Enviar Alerta Azul ({culturalEvents.length} eventos)
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 5: ALTA DE USUARIOS (1 AL 5) CON FOTOGRAFÍA Y DIRECTORIO */}
      {tab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-5 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-950">
                  Alta de Usuario con Fotografía
                </h2>
                <p className="text-sm text-slate-700 mt-1">
                  Registra a integrantes del círculo (1 al 5) con su fotografía y canales de aviso.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenMyRegistration}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-900 bg-emerald-50 text-emerald-950 text-sm font-bold hover:bg-emerald-100 shrink-0"
              >
                Mi Alta / Foto
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!memberName.trim()) return;
                setMemberSaving(true);
                try {
                  await onRegisterMember({
                    roleId: memberRole,
                    displayName: memberName.trim(),
                    notifyPush: memberNotifyPush,
                    notifySms: memberNotifySms,
                    notifyWhatsapp: memberNotifyWhatsapp,
                    photoDataUrl: memberPhotoUrl,
                  });
                  setMemberName('');
                  setMemberPhotoUrl('');
                  showToast('Usuario dado de alta y sincronizado en el directorio en tiempo real.');
                } catch (err) {
                  showToast(
                    err instanceof Error ? err.message : 'No se pudo dar de alta al usuario.'
                  );
                } finally {
                  setMemberSaving(false);
                }
              }}
              className="space-y-4"
            >
              {/* Photo Upload Box */}
              <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-4 flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-emerald-900 bg-emerald-950 shrink-0">
                  <img
                    src={memberPhotoUrl || BRAND_IMAGES.emblem}
                    alt="Vista previa de fotografía del usuario"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex-1 space-y-2">
                  <input
                    ref={memberPhotoRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="sr-only"
                    aria-label="Seleccionar fotografía para dar de alta usuario"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setMemberPhotoBusy(true);
                      try {
                        const url = await compressImageFileToDataUrl(file);
                        setMemberPhotoUrl(url);
                      } catch (err) {
                        showToast(
                          err instanceof Error ? err.message : 'Error al procesar la fotografía.'
                        );
                      } finally {
                        setMemberPhotoBusy(false);
                        e.target.value = '';
                      }
                    }}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={memberPhotoBusy}
                      onClick={() => memberPhotoRef.current?.click()}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold flex items-center gap-2 hover:bg-emerald-800"
                    >
                      <Camera className="w-4 h-4" />
                      {memberPhotoBusy
                        ? 'Procesando...'
                        : memberPhotoUrl
                          ? 'Cambiar Foto'
                          : 'Subir Foto'}
                    </button>
                    {memberPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setMemberPhotoUrl('')}
                        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-400 bg-white text-slate-900 text-sm font-bold flex items-center gap-1 hover:bg-slate-100"
                      >
                        <Trash2 className="w-4 h-4" />
                        Quitar
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-slate-700">
                    Acepta JPG, PNG o WebP desde galería o cámara.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="mbr-name" className="block text-sm font-bold text-slate-900 mb-1">
                  Nombre completo del usuario *
                </label>
                <input
                  id="mbr-name"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.displayNameMax}
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Ej. Laura Hernández (Familiar A)"
                  className="w-full min-h-[48px] rounded-xl border border-slate-400 px-3 text-base"
                />
              </div>

              <div>
                <label htmlFor="mbr-role" className="block text-sm font-bold text-slate-900 mb-1">
                  Rol asignado (1 al 5) *
                </label>
                <select
                  id="mbr-role"
                  value={memberRole}
                  onChange={(e) => setMemberRole(Number(e.target.value) as RoleId)}
                  className="w-full min-h-[48px] rounded-xl border border-slate-400 bg-white px-3 text-base"
                >
                  {CIRCLE_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-sm font-bold text-slate-900">Canales de alerta activos</p>
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberNotifyPush}
                      onChange={(e) => setMemberNotifyPush(e.target.checked)}
                      className="w-4 h-4"
                    />
                    Push
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberNotifySms}
                      onChange={(e) => setMemberNotifySms(e.target.checked)}
                      className="w-4 h-4"
                    />
                    SMS
                  </label>
                  <label className="flex items-center gap-2 text-sm font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={memberNotifyWhatsapp}
                      onChange={(e) => setMemberNotifyWhatsapp(e.target.checked)}
                      className="w-4 h-4"
                    />
                    WhatsApp
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={memberSaving || memberPhotoBusy}
                className="w-full min-h-[52px] rounded-xl bg-emerald-900 text-white text-lg font-bold flex items-center justify-center gap-2 hover:bg-emerald-800"
              >
                <UserPlus className="w-5 h-5" />
                {memberSaving ? 'Guardando alta...' : 'Dar de Alta en el Círculo'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-3xl bg-white border border-slate-300 p-6 space-y-5">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-950">
                Directorio de Usuarios (1 al 5) · {members.length} registrados
              </h2>
              <p className="text-sm text-slate-700">
                Sincronizado en tiempo real con Firestore. Escanea el código QR o comparte el código{' '}
                <strong className="font-mono text-slate-950 select-all">{circle.inviteCode}</strong>{' '}
                para conectar otros dispositivos.
              </p>
            </div>

            <InviteQRCard
              inviteCode={circle.inviteCode}
              circleName={circle.name}
              elderName={circle.elderName}
              highContrast={highContrast}
              compact
            />

            {members.length === 0 ? (
              <p className="text-slate-700 text-base py-6">
                Aún no hay integrantes cargados. Usa el formulario para dar de alta a los usuarios 1 al 5.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className="rounded-2xl border border-slate-300 bg-slate-50 p-4 flex items-center gap-4"
                  >
                    <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-emerald-900 bg-emerald-950 shrink-0">
                      <img
                        src={m.photoDataUrl || BRAND_IMAGES.emblem}
                        alt={`Foto de ${m.displayName}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-xs font-bold text-emerald-900 uppercase">
                        Usuario {m.roleId} · {m.roleLabel}
                      </p>
                      <h3 className="text-lg font-extrabold text-slate-950 truncate">
                        {m.displayName}
                      </h3>
                      <p className="text-xs font-semibold text-slate-700">
                        Canales:{' '}
                        {[
                          m.notifyPush ? 'Push' : null,
                          m.notifySms ? 'SMS' : null,
                          m.notifyWhatsapp ? 'WhatsApp' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Solo app'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 6: MFA, EXTERNAL MESSAGING, PUSH, MULTI-DEVICE SYNC & MICROSERVICES */}
      {tab === 'security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Multi-Factor Authentication (TOTP) */}
          <section className="rounded-3xl bg-white border border-slate-300 p-6 space-y-4">
            <div className="flex items-center gap-3">
              <KeyRound className="w-7 h-7 text-emerald-900" />
              <div>
                <h2 className="text-xl font-extrabold text-slate-950">
                  Autenticación Multifactor (MFA / TOTP)
                </h2>
                <p className="text-sm text-slate-700">
                  Estado: {profile.mfaEnabled || mfaVerifiedNow ? 'Activado y verificado' : 'Pendiente de activación'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleEnrollMfa()}
              className="min-h-[46px] px-5 py-2 rounded-xl bg-slate-900 text-white text-base font-bold hover:bg-slate-800"
            >
              Generar Secreto TOTP (Google Authenticator / Authy)
            </button>

            {mfaSecret && (
              <div className="rounded-2xl bg-slate-100 border border-slate-300 p-4 space-y-2 text-sm">
                <p className="font-bold text-slate-900">
                  Secreto Base32: <span className="font-mono select-all">{mfaSecret}</span>
                </p>
                <p className="text-slate-700 break-all font-mono text-xs">{mfaUri}</p>
                <p className="text-emerald-900 font-bold">
                  Código temporal actual para prueba inmediata:{' '}
                  <span className="font-mono text-lg">{mfaPreviewOtp}</span>
                </p>
              </div>
            )}

            <form onSubmit={(e) => void handleVerifyMfa(e)} className="flex gap-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                pattern="\d{6}"
                placeholder="Código de 6 dígitos"
                value={mfaCodeInput}
                onChange={(e) => setMfaCodeInput(e.target.value)}
                className="flex-1 min-h-[48px] rounded-xl border border-slate-400 px-4 text-lg font-mono tabular-nums"
              />
              <button
                type="submit"
                className="min-h-[48px] px-5 rounded-xl bg-emerald-900 text-white font-bold hover:bg-emerald-800"
              >
                Verificar MFA
              </button>
            </form>

            {/* Private Contact PII Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onSavePrivateInfo({
                  phone: phoneInput.slice(0, 30),
                  whatsapp: whatsappInput.slice(0, 30),
                  address: addressInput.slice(0, 200),
                  neighborhood: neighborhoodInput.slice(0, 100),
                  emergencyNotes: emergencyNotesInput.slice(0, 300),
                }).then(() => showToast('Datos privados de contacto guardados con cifrado Firestore.'));
              }}
              className="border-t border-slate-200 pt-4 space-y-3"
            >
              <h3 className="text-lg font-bold text-slate-950">
                Datos Privados para Alertas SMS / WhatsApp
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="tel"
                  placeholder="Teléfono SMS (+52...)"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-400 px-3 text-base"
                />
                <input
                  type="tel"
                  placeholder="WhatsApp (+52...)"
                  value={whatsappInput}
                  onChange={(e) => setWhatsappInput(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-400 px-3 text-base"
                />
              </div>
              <input
                type="text"
                placeholder="Zona / Colonia"
                value={neighborhoodInput}
                onChange={(e) => setNeighborhoodInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <input
                type="text"
                placeholder="Dirección del adulto mayor"
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-400 px-3 text-base"
              />
              <button
                type="submit"
                className="min-h-[46px] px-5 py-2 rounded-xl border-2 border-slate-900 bg-white text-slate-950 font-bold hover:bg-slate-100"
              >
                Guardar Contacto Privado
              </button>
            </form>
          </section>

          {/* External Messaging, Push & Multi-Device Sync */}
          <section className="space-y-6">
            <div className="rounded-3xl bg-white border border-slate-300 p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Bell className="w-7 h-7 text-blue-800" />
                  <h2 className="text-xl font-extrabold text-slate-950">
                    Notificaciones Push y Mensajería Externa
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void requestBrowserPushPermission().then(async (perm) => {
                      setPushPerm(perm);
                      if (perm === 'granted') {
                        await showVisualPushNotification(
                          'Red Huehuetéotl Activa',
                          'Las notificaciones push y sonoras están habilitadas en este dispositivo.'
                        );
                      }
                    })
                  }
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-800 text-white text-sm font-bold hover:bg-blue-900"
                >
                  {pushPerm === 'granted' ? 'Probar Push' : 'Activar Push'}
                </button>
              </div>

              {capabilities && (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">Twilio SMS</p>
                    <p className="text-slate-700">
                      {capabilities.sms.configured ? 'Credenciales listas' : 'Modo Sandbox (configurar .env)'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">Twilio WhatsApp</p>
                    <p className="text-slate-700">
                      {capabilities.whatsapp.configured ? 'Credenciales listas' : 'Modo Sandbox (configurar .env)'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">Webhook Externo</p>
                    <p className="text-slate-700">
                      {capabilities.webhook.configured ? 'Activo' : 'Opcional en .env'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                    <p className="font-bold text-slate-900">Service Worker Push</p>
                    <p className="text-slate-700">Permiso: {pushPerm}</p>
                  </div>
                </div>
              )}

              {dispatchHistory.length > 0 && (
                <div className="space-y-2 max-h-40 overflow-y-auto text-sm">
                  {dispatchHistory.slice(0, 6).map((d) => (
                    <div key={d.id} className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                      <span className="font-bold">{d.provider}</span> · {d.title} ·{' '}
                      <span className="text-slate-700">{d.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Circle Invite / Multi-Device Onboarding */}
            <div className="rounded-3xl bg-white border border-slate-300 p-6 space-y-4">
              <div className="flex items-center gap-3">
                <Users className="w-7 h-7 text-emerald-900" />
                <div>
                  <h2 className="text-xl font-extrabold text-slate-950">
                    Vincular Teléfonos (Usuarios 1 a 5)
                  </h2>
                  <p className="text-sm text-slate-700">
                    Escanea el QR o comparte este código para conectar otro teléfono en tiempo real:{' '}
                    <strong className="font-mono text-base select-all text-slate-950">
                      {circle.inviteCode}
                    </strong>
                  </p>
                </div>
              </div>

              <InviteQRCard
                inviteCode={circle.inviteCode}
                circleName={circle.name}
                elderName={circle.elderName}
                highContrast={highContrast}
                compact
              />

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!joinCodeInput.trim()) return;
                  void onJoinCircle(joinCodeInput.trim(), joinRoleInput).then(() => {
                    setJoinCodeInput('');
                    showToast('Te uniste al círculo familiar en tiempo real.');
                  });
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  placeholder="Código de invitación (ej. HUE...)"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-400 px-3 text-base font-mono"
                />
                <select
                  value={joinRoleInput}
                  onChange={(e) => setJoinRoleInput(Number(e.target.value) as RoleId)}
                  className="min-h-[46px] rounded-xl border border-slate-400 px-3 text-base"
                >
                  {CIRCLE_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[46px] px-5 rounded-xl bg-slate-950 text-white font-bold hover:bg-slate-800 whitespace-nowrap"
                >
                  Unirse
                </button>
              </form>
            </div>

            {/* Microservices Architecture Health */}
            <div className="rounded-3xl bg-white border border-slate-300 p-6 space-y-3">
              <div className="flex items-center gap-3">
                <Server className="w-6 h-6 text-slate-900" />
                <h2 className="text-xl font-extrabold text-slate-950">
                  Microservicios y Despliegue Auto-escalable
                </h2>
              </div>
              <p className="text-sm text-slate-700">
                Configuración lista para contenedores y Kubernetes HPA (2 a 20 réplicas) en{' '}
                <code className="font-mono">deploy/k8s-microservices-hpa.yaml</code> y{' '}
                <code className="font-mono">deploy/Dockerfile</code>.
              </p>
              {health && (
                <div className="grid grid-cols-2 gap-2 text-sm font-mono tabular-nums">
                  <div className="rounded-lg bg-slate-100 p-2.5">
                    alertScheduler: {health.microservices.alertScheduler}
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2.5">
                    messagingGateway: {health.microservices.messagingGateway}
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2.5">
                    mfaService: {health.microservices.mfaService}
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2.5">
                    wsClients: {health.microservices.webrtcSignaling.connectedClients}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
