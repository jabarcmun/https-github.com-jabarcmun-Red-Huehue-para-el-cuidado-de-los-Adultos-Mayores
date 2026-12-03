export type RoleId = 1 | 2 | 3 | 4 | 5;

export interface RoleDefinition {
  id: RoleId;
  label: string;
  shortLabel: string;
  description: string;
}

export const CIRCLE_ROLES: RoleDefinition[] = [
  {
    id: 1,
    label: '1 · Adulto Mayor',
    shortLabel: 'Adulto Mayor',
    description: 'Usuario principal con interfaz de alto contraste, comandos de voz y alertas rápidas.',
  },
  {
    id: 2,
    label: '2 · Familiar A',
    shortLabel: 'Familiar A',
    description: 'Contacto familiar primario. Recibe alertas rojas, amarillas, verdes (8/12/24h) y grises (7d).',
  },
  {
    id: 3,
    label: '3 · Familiar B',
    shortLabel: 'Familiar B',
    description: 'Contacto familiar secundario. Recibe alertas rojas, amarillas, verdes (8/12/24h) y grises (7d).',
  },
  {
    id: 4,
    label: '4 · Vecinos',
    shortLabel: 'Vecinos',
    description: 'Red vecinal cercana para respuesta rápida en alertas rojas (10m) y amarillas (3h).',
  },
  {
    id: 5,
    label: '5 · Voluntarios',
    shortLabel: 'Voluntarios',
    description: 'Apoyo comunitario para alertas rojas (10m), acompañamientos y cartelera cultural (azul).',
  },
];

export type AlertColor = 'red' | 'yellow' | 'green' | 'blue' | 'gray';
export type AlertStatus = 'active' | 'acknowledged' | 'resolved';
export type FontScale = 'normal' | 'large' | 'xlarge';

export interface UserPublicProfile {
  uid: string;
  displayName: string;
  roleId: RoleId;
  roleName: string;
  activeCircleId: string;
  mfaEnabled: boolean;
  voiceEnabled: boolean;
  highContrast: boolean;
  fontScale: FontScale;
  registrationCompleted: boolean;
  photoDataUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  neighborhood: string;
  emergencyNotes: string;
  mfaMethod: 'totp' | 'sms_otp' | 'none';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareCircle {
  id: string;
  name: string;
  elderName: string;
  zone: string;
  ownerUid: string;
  memberUids: string[];
  inviteCode: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CircleMember {
  uid: string;
  ownerUid: string;
  memberUids: string[];
  roleId: RoleId;
  roleLabel: string;
  displayName: string;
  notifyPush: boolean;
  notifySms: boolean;
  notifyWhatsapp: boolean;
  status: 'active' | 'paused';
  photoDataUrl: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareAlert {
  id: string;
  ownerUid: string;
  authorUid: string;
  memberUids: string[];
  color: AlertColor;
  title: string;
  description: string;
  senderRoleId: RoleId;
  targetRoleIds: RoleId[];
  cadenceLabel: string;
  cadenceMinutes: number;
  status: AlertStatus;
  acknowledgedByName: string;
  externalDispatched: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareMessage {
  id: string;
  ownerUid: string;
  authorUid: string;
  memberUids: string[];
  senderRoleId: RoleId;
  senderName: string;
  recipientRoleId: 0 | RoleId;
  channel: 'app' | 'voice_note' | 'sms' | 'whatsapp' | 'push';
  priority: 'normal' | 'urgent';
  category: 'saludo' | 'salud' | 'visita' | 'emergencia' | 'evento';
  body: string;
  readByElder: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareVisit {
  id: string;
  ownerUid: string;
  authorUid: string;
  memberUids: string[];
  visitorRoleId: 2 | 3 | 4 | 5;
  visitorName: string;
  visitType: 'familiar' | 'vecinal' | 'voluntariado' | 'medica';
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: number;
  location: string;
  purpose: string;
  companionsCount: number;
  needsChecklist: string;
  reminderHoursBefore: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CareMeeting {
  id: string;
  ownerUid: string;
  authorUid: string;
  memberUids: string[];
  hostRoleId: RoleId;
  hostName: string;
  title: string;
  modality: 'video' | 'voice' | 'in_person';
  participantRoles: RoleId[];
  scheduledDate: string;
  scheduledTime: string;
  agenda: string;
  accessibilityAssist: string;
  roomCode: string;
  status: 'scheduled' | 'active' | 'ended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CulturalEvent {
  id: string;
  ownerUid: string;
  authorUid: string;
  memberUids: string[];
  title: string;
  category: 'danza' | 'musica' | 'taller' | 'teatro' | 'exposicion';
  zone: string;
  venue: string;
  eventDate: string;
  eventTime: string;
  accessibilityInfo: string;
  description: string;
  imageKey: string;
  rsvpStatus: 'pending' | 'attending' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const FIELD_LIMITS = {
  displayNameMax: 80,
  titleMax: 120,
  descriptionMax: 500,
  messageBodyMax: 1000,
  purposeMax: 300,
  notesMax: 500,
  agendaMax: 400,
  zoneMax: 100,
  locationMax: 120,
};

export const EVENT_IMAGES: Record<string, string> = {
  danza: '/src/assets/images/event_danza_folklorica_1796176067778.jpg',
  taller: '/src/assets/images/event_taller_ceramica_1796176067342.jpg',
  musica: '/src/assets/images/event_concierto_marimba_1796176068654.jpg',
};

export const BRAND_IMAGES = {
  emblem: '/src/assets/images/ahuehuete_elder_emblem_1796176065428.jpg',
  hero: '/src/assets/images/ahuehuete_hero_banner_1796176067589.jpg',
};

export function getRoleLabel(roleId: number): string {
  if (roleId === 0) return 'Todos los usuarios';
  return CIRCLE_ROLES.find((r) => r.id === roleId)?.shortLabel || `Usuario ${roleId}`;
}

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, '').slice(0, 8);
  return `${prefix}_${Date.now()}_${rand}`.slice(0, 64);
}
