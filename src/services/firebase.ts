import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  type UserCredential,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  arrayUnion,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  type CareCircle,
  type CircleMember,
  type CulturalEvent,
  FIELD_LIMITS,
  type FontScale,
  type RoleId,
  type UserPrivateInfo,
  type UserPublicProfile,
  getRoleLabel,
  makeSafeId,
} from '../types/huehuetl';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifica tu configuración de Firebase: el cliente está sin conexión.');
    }
  }
}
void testConnection();

let pendingGoogleSignIn: Promise<UserCredential> | null = null;

export async function signInWithGoogle(): Promise<UserCredential> {
  if (pendingGoogleSignIn) {
    return pendingGoogleSignIn;
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  pendingGoogleSignIn = signInWithPopup(auth, provider).finally(() => {
    pendingGoogleSignIn = null;
  });
  return pendingGoogleSignIn;
}

export async function signOutUser() {
  return signOut(auth);
}

export async function bootstrapUserAndCircle(user: User): Promise<{
  profile: UserPublicProfile;
  privateInfo: UserPrivateInfo;
  circle: CareCircle;
}> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  let existingProfile: UserPublicProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (snap.exists()) {
      existingProfile = snap.data() as UserPublicProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  let circleId = existingProfile?.activeCircleId || `circle_${user.uid.slice(0, 24)}`;
  let circleSnap;
  try {
    circleSnap = await getDoc(doc(db, 'circles', circleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `circles/${circleId}`);
  }

  if (!circleSnap.exists()) {
    circleId = `circle_${user.uid.slice(0, 24)}`;
    const inviteCode = `HUE${user.uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase() || '2026AB'}`;
    const newCircle = {
      id: circleId,
      name: 'Círculo Familiar Ahuehuete',
      elderName: user.displayName || 'Doña Elena Morales',
      zone: 'Colonia del Valle · Zona Cultural Sur',
      ownerUid: user.uid,
      memberUids: [user.uid],
      inviteCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'circles', circleId), newCircle);
      await setDoc(doc(db, 'circleInvites', inviteCode), {
        inviteCode,
        circleId,
        ownerUid: user.uid,
        circleName: newCircle.name,
        createdAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'circles', circleId, 'members', user.uid), {
        uid: user.uid,
        ownerUid: user.uid,
        memberUids: [user.uid],
        roleId: 1,
        roleLabel: getRoleLabel(1),
        displayName: (user.displayName || 'Adulto Mayor').slice(0, 80),
        notifyPush: true,
        notifySms: true,
        notifyWhatsapp: true,
        status: 'active',
        photoDataUrl: existingProfile?.photoDataUrl ?? '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await seedInitialCulturalEvents(circleId, user.uid, [user.uid]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `circles/${circleId}`);
    }
  }

  const circleData = (
    await getDoc(doc(db, 'circles', circleId))
  ).data() as CareCircle;

  if (!existingProfile) {
    const newProfile: UserPublicProfile = {
      uid: user.uid,
      displayName: (user.displayName || 'Adulto Mayor').slice(0, 80),
      roleId: 1,
      roleName: getRoleLabel(1),
      activeCircleId: circleId,
      mfaEnabled: false,
      voiceEnabled: true,
      highContrast: false,
      fontScale: 'large',
      registrationCompleted: false,
      photoDataUrl: '',
    };
    try {
      await setDoc(doc(db, 'users', user.uid), {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      existingProfile = newProfile;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
  } else if (
    existingProfile.registrationCompleted === undefined ||
    existingProfile.photoDataUrl === undefined
  ) {
    const patchedRegistration = existingProfile.registrationCompleted ?? false;
    const patchedPhoto = existingProfile.photoDataUrl ?? '';
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        registrationCompleted: patchedRegistration,
        photoDataUrl: patchedPhoto,
        updatedAt: serverTimestamp(),
      });
      existingProfile = {
        ...existingProfile,
        registrationCompleted: patchedRegistration,
        photoDataUrl: patchedPhoto,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, userPath);
    }
  }

  let privateInfo: UserPrivateInfo | null = null;
  try {
    const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'info'));
    if (privSnap.exists()) {
      privateInfo = privSnap.data() as UserPrivateInfo;
    } else {
      const initPriv: UserPrivateInfo = {
        uid: user.uid,
        email: (user.email || '').slice(0, 120),
        phone: '',
        whatsapp: '',
        address: '',
        neighborhood: 'Colonia del Valle',
        emergencyNotes: 'Sin alergias registradas. Preferencia por llamadas de voz claras.',
        mfaMethod: 'none',
      };
      await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
        ...initPriv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      privateInfo = initPriv;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }

  return {
    profile: existingProfile!,
    privateInfo: privateInfo!,
    circle: circleData,
  };
}

async function seedInitialCulturalEvents(
  circleId: string,
  ownerUid: string,
  memberUids: string[]
) {
  const initialEvents: Array<Omit<CulturalEvent, 'createdAt' | 'updatedAt'>> = [
    {
      id: makeSafeId('evt'),
      ownerUid,
      authorUid: ownerUid,
      memberUids,
      title: 'Tarde de Danza Folklórica y Son Jarocho',
      category: 'danza',
      zone: 'Colonia del Valle',
      venue: 'Plaza del Ahuehuete · Kiosco Central',
      eventDate: '2026-12-05',
      eventTime: '16:30',
      accessibilityInfo: 'Sillas reservadas en sombra, rampa de acceso y audio amplificado.',
      description:
        'Presentación gratuita al aire libre con agrupación comunitaria y convivencia con vecinos.',
      imageKey: 'danza',
      rsvpStatus: 'pending',
    },
    {
      id: makeSafeId('evt'),
      ownerUid,
      authorUid: ownerUid,
      memberUids,
      title: 'Taller Tranquilo de Pintura en Cerámica',
      category: 'taller',
      zone: 'Colonia del Valle',
      venue: 'Casa de Cultura Los Sabinos',
      eventDate: '2026-12-07',
      eventTime: '11:00',
      accessibilityInfo: 'Mesas ergonómicas en planta baja, materiales incluidos y apoyo de voluntarios.',
      description:
        'Sesión guiada de cerámica artesanal diseñada para estimular motricidad y convivencia.',
      imageKey: 'taller',
      rsvpStatus: 'pending',
    },
    {
      id: makeSafeId('evt'),
      ownerUid,
      authorUid: ownerUid,
      memberUids,
      title: 'Concierto Acústico de Marimba bajo los Árboles',
      category: 'musica',
      zone: 'Colonia del Valle',
      venue: 'Anfiteatro Parque Tlacoquemécatl',
      eventDate: '2026-12-10',
      eventTime: '17:00',
      accessibilityInfo: 'Entrada sin escalones, baños accesibles y zona preferente para adultos mayores.',
      description:
        'Repertorio clásico mexicano de marimba y guitarra en un ambiente sereno al atardecer.',
      imageKey: 'musica',
      rsvpStatus: 'pending',
    },
  ];

  for (const evt of initialEvents) {
    await setDoc(doc(db, 'circles', circleId, 'culturalEvents', evt.id), {
      ...evt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function joinCircleByCode(
  user: User,
  inviteCodeRaw: string,
  roleId: RoleId,
  photoDataUrl = '',
  customDisplayName?: string
): Promise<string> {
  const inviteCode = inviteCodeRaw.trim().toUpperCase();
  const inviteSnap = await getDoc(doc(db, 'circleInvites', inviteCode));
  if (!inviteSnap.exists()) {
    throw new Error('Código de invitación no encontrado.');
  }
  const { circleId, ownerUid } = inviteSnap.data() as { circleId: string; ownerUid: string };
  const circleRef = doc(db, 'circles', circleId);
  await updateDoc(circleRef, {
    memberUids: arrayUnion(user.uid),
    updatedAt: serverTimestamp(),
  });
  const circleSnap = await getDoc(circleRef);
  if (!circleSnap.exists()) {
    throw new Error('El círculo asociado ya no existe.');
  }
  const circleData = circleSnap.data() as CareCircle;
  const nextMembers = circleData.memberUids;

  const resolvedName = (customDisplayName || user.displayName || getRoleLabel(roleId))
    .trim()
    .slice(0, 80);
  const memberRef = doc(db, 'circles', circleId, 'members', user.uid);
  const memberSnap = await getDoc(memberRef);
  if (memberSnap.exists()) {
    await updateDoc(memberRef, {
      roleId,
      roleLabel: getRoleLabel(roleId),
      displayName: resolvedName,
      photoDataUrl,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(memberRef, {
      uid: user.uid,
      ownerUid,
      memberUids: nextMembers,
      roleId,
      roleLabel: getRoleLabel(roleId),
      displayName: resolvedName,
      notifyPush: true,
      notifySms: false,
      notifyWhatsapp: true,
      status: 'active',
      photoDataUrl,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await updateDoc(doc(db, 'users', user.uid), {
    activeCircleId: circleId,
    roleId,
    roleName: getRoleLabel(roleId),
    updatedAt: serverTimestamp(),
  });

  return circleId;
}

export interface UserRegistrationInput {
  displayName: string;
  roleId: RoleId;
  phone: string;
  whatsapp: string;
  neighborhood: string;
  address: string;
  emergencyNotes: string;
  photoDataUrl: string;
  fontScale: FontScale;
  highContrast: boolean;
  voiceEnabled: boolean;
  circleMode: 'own' | 'join';
  circleName: string;
  elderName: string;
  inviteCode: string;
}

export async function completeUserRegistration(
  user: User,
  currentCircle: CareCircle,
  input: UserRegistrationInput
): Promise<{
  profile: UserPublicProfile;
  privateInfo: UserPrivateInfo;
  circle: CareCircle;
}> {
  const cleanName = input.displayName.trim().slice(0, FIELD_LIMITS.displayNameMax) || 'Usuario';
  const cleanNeighborhood = input.neighborhood.trim().slice(0, 100) || currentCircle.zone;
  const cleanCircleName = input.circleName.trim().slice(0, 80) || currentCircle.name;
  const cleanElderName =
    input.elderName.trim().slice(0, FIELD_LIMITS.displayNameMax) ||
    (input.roleId === 1 ? cleanName : currentCircle.elderName);

  let targetCircleId = currentCircle.id;

  if (input.circleMode === 'join' && input.inviteCode.trim()) {
    targetCircleId = await joinCircleByCode(
      user,
      input.inviteCode.trim(),
      input.roleId,
      input.photoDataUrl,
      cleanName
    );
  } else {
    if (currentCircle.ownerUid === user.uid) {
      try {
        await updateDoc(doc(db, 'circles', currentCircle.id), {
          name: cleanCircleName,
          elderName: cleanElderName,
          zone: cleanNeighborhood,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `circles/${currentCircle.id}`);
      }
    }

    const memberRef = doc(db, 'circles', currentCircle.id, 'members', user.uid);
    try {
      const memberSnap = await getDoc(memberRef);
      if (memberSnap.exists()) {
        await updateDoc(memberRef, {
          roleId: input.roleId,
          roleLabel: getRoleLabel(input.roleId),
          displayName: cleanName,
          photoDataUrl: input.photoDataUrl,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(memberRef, {
          uid: user.uid,
          ownerUid: currentCircle.ownerUid,
          memberUids: currentCircle.memberUids,
          roleId: input.roleId,
          roleLabel: getRoleLabel(input.roleId),
          displayName: cleanName,
          notifyPush: true,
          notifySms: Boolean(input.phone.trim()),
          notifyWhatsapp: Boolean(input.whatsapp.trim()),
          status: 'active',
          photoDataUrl: input.photoDataUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `circles/${currentCircle.id}/members/${user.uid}`
      );
    }
  }

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: cleanName,
      roleId: input.roleId,
      roleName: getRoleLabel(input.roleId),
      activeCircleId: targetCircleId,
      highContrast: input.highContrast,
      fontScale: input.fontScale,
      voiceEnabled: input.voiceEnabled,
      photoDataUrl: input.photoDataUrl,
      registrationCompleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }

  try {
    await updateDoc(doc(db, 'users', user.uid, 'private', 'info'), {
      phone: input.phone.trim().slice(0, 30),
      whatsapp: input.whatsapp.trim().slice(0, 30),
      neighborhood: cleanNeighborhood,
      address: input.address.trim().slice(0, 200),
      emergencyNotes: input.emergencyNotes.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/private/info`);
  }

  const [profSnap, privSnap, circSnap] = await Promise.all([
    getDoc(doc(db, 'users', user.uid)),
    getDoc(doc(db, 'users', user.uid, 'private', 'info')),
    getDoc(doc(db, 'circles', targetCircleId)),
  ]);

  return {
    profile: profSnap.data() as UserPublicProfile,
    privateInfo: privSnap.data() as UserPrivateInfo,
    circle: circSnap.data() as CareCircle,
  };
}

export async function updateOwnPhoto(
  user: User,
  circleId: string,
  photoDataUrl: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      photoDataUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
  }

  const memberRef = doc(db, 'circles', circleId, 'members', user.uid);
  try {
    const snap = await getDoc(memberRef);
    if (snap.exists()) {
      await updateDoc(memberRef, {
        photoDataUrl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `circles/${circleId}/members/${user.uid}`);
  }
}

export async function registerCircleMemberForm(
  circle: CareCircle,
  input: {
    roleId: RoleId;
    displayName: string;
    notifyPush: boolean;
    notifySms: boolean;
    notifyWhatsapp: boolean;
    photoDataUrl: string;
  }
): Promise<void> {
  const memberId = makeSafeId('mbr');
  const path = `circles/${circle.id}/members/${memberId}`;
  const docPayload: CircleMember = {
    uid: memberId,
    ownerUid: circle.ownerUid,
    memberUids: circle.memberUids,
    roleId: input.roleId,
    roleLabel: getRoleLabel(input.roleId),
    displayName: input.displayName.trim().slice(0, FIELD_LIMITS.displayNameMax),
    notifyPush: input.notifyPush,
    notifySms: input.notifySms,
    notifyWhatsapp: input.notifyWhatsapp,
    status: 'active',
    photoDataUrl: input.photoDataUrl,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'circles', circle.id, 'members', memberId), docPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

