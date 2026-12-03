import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, QrCode, Trash2, UserPlus, Volume2, X } from 'lucide-react';
import {
  BRAND_IMAGES,
  CIRCLE_ROLES,
  type CareCircle,
  FIELD_LIMITS,
  type FontScale,
  type RoleId,
  type UserPrivateInfo,
  type UserPublicProfile,
} from '../types/huehuetl';
import type { UserRegistrationInput } from '../services/firebase';
import { compressImageFileToDataUrl } from '../utils/photoUpload';
import { speakSpanish } from '../services/soundAndSpeech';

interface UserRegistrationModalProps {
  open: boolean;
  isFirstTime: boolean;
  profile: UserPublicProfile;
  privateInfo: UserPrivateInfo;
  circle: CareCircle;
  initialInviteCode?: string;
  onSubmit: (input: UserRegistrationInput) => Promise<void>;
  onClose: () => void;
}

export const UserRegistrationModal: React.FC<UserRegistrationModalProps> = ({
  open,
  isFirstTime,
  profile,
  privateInfo,
  circle,
  initialInviteCode = '',
  onSubmit,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [roleId, setRoleId] = useState<RoleId>(
    initialInviteCode && (!profile.registrationCompleted || profile.roleId === 1)
      ? 2
      : profile.roleId || 1
  );
  const [phone, setPhone] = useState(privateInfo.phone || '');
  const [whatsapp, setWhatsapp] = useState(privateInfo.whatsapp || '');
  const [neighborhood, setNeighborhood] = useState(
    privateInfo.neighborhood || circle.zone || 'Colonia del Valle'
  );
  const [address, setAddress] = useState(privateInfo.address || '');
  const [emergencyNotes, setEmergencyNotes] = useState(privateInfo.emergencyNotes || '');
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.photoDataUrl || '');
  const [fontScale, setFontScale] = useState<FontScale>(profile.fontScale || 'large');
  const [highContrast, setHighContrast] = useState<boolean>(profile.highContrast || false);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(profile.voiceEnabled ?? true);
  const [circleMode, setCircleMode] = useState<'own' | 'join'>(initialInviteCode ? 'join' : 'own');
  const [circleName, setCircleName] = useState(circle.name || 'Círculo Familiar Ahuehuete');
  const [elderName, setElderName] = useState(circle.elderName || '');
  const [inviteCode, setInviteCode] = useState(initialInviteCode || '');

  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialInviteCode) {
      setCircleMode('join');
      setInviteCode(initialInviteCode);
      if (!profile.registrationCompleted && roleId === 1) {
        setRoleId(2);
      }
    }
  }, [open, initialInviteCode, profile.registrationCompleted, roleId]);

  if (!open) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setPhotoProcessing(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setPhotoDataUrl(compressed);
      speakSpanish('Fotografía cargada correctamente.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo procesar la fotografía seleccionada.'
      );
    } finally {
      setPhotoProcessing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setErrorMsg('Por favor escribe tu nombre completo.');
      return;
    }
    if (circleMode === 'join' && !inviteCode.trim()) {
      setErrorMsg('Ingresa el código de invitación del círculo o elige crear tu propio círculo.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onSubmit({
        displayName,
        roleId,
        phone,
        whatsapp,
        neighborhood,
        address,
        emergencyNotes,
        photoDataUrl,
        fontScale,
        highContrast,
        voiceEnabled,
        circleMode,
        circleName,
        elderName,
        inviteCode,
      });
      speakSpanish('Tu registro y fotografía han sido guardados en Red Huehuetéotl.');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reg-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="my-8 max-w-3xl w-full rounded-3xl bg-white border-2 border-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-emerald-950 text-white px-6 py-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <UserPlus className="w-7 h-7 shrink-0" />
            <div>
              <h2 id="reg-modal-title" className="text-2xl font-extrabold">
                {isFirstTime ? 'Alta de Usuario · Red Huehuetéotl' : 'Mi Perfil, Alta y Fotografía'}
              </h2>
              <p className="text-sm text-emerald-100">
                Completa tus datos y sube tu fotografía para que tu círculo te reconozca al instante.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                speakSpanish(
                  'Formulario de alta de Red Huehuetéotl. Puedes subir o tomar tu fotografía, escribir tu nombre completo, elegir tu rol del 1 al 5 y guardar tus datos de contacto.'
                )
              }
              aria-label="Escuchar instrucciones del formulario"
              className="min-h-[44px] px-3 rounded-xl bg-emerald-800 text-white text-sm font-bold flex items-center gap-1.5 hover:bg-emerald-700"
            >
              <Volume2 className="w-4 h-4" />
              Guía
            </button>
            {!isFirstTime && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar formulario"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 sm:p-8 space-y-6">
          {initialInviteCode && (
            <div className="rounded-xl bg-emerald-50 border-2 border-emerald-800 p-4 flex items-start gap-3 text-emerald-950">
              <QrCode className="w-6 h-6 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-extrabold">
                  Invitación QR detectada: <span className="font-mono">{initialInviteCode}</span>
                </p>
                <p>
                  Elige tu rol en el círculo (2 al 5) y presiona{' '}
                  <strong>Guardar Alta y Fotografía</strong> para conectarte al instante.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border-2 border-red-700 p-4 text-red-950 font-semibold"
            >
              {errorMsg}
            </div>
          )}

          {/* Photo Upload Block */}
          <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 p-5 flex flex-col sm:flex-row items-center gap-5">
            <div className="w-28 h-28 rounded-2xl overflow-hidden border-2 border-emerald-900 bg-emerald-950 shrink-0 flex items-center justify-center">
              <img
                src={photoDataUrl || BRAND_IMAGES.emblem}
                alt={photoDataUrl ? 'Vista previa de tu fotografía' : 'Emblema Red Huehuetéotl'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 space-y-3 text-center sm:text-left">
              <div>
                <h3 className="text-lg font-extrabold text-slate-950">Fotografía del Usuario</h3>
                <p className="text-sm text-slate-700">
                  Sube una foto desde tu galería o tómala con la cámara del celular (se ajusta
                  automáticamente para sincronización rápida).
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
                aria-label="Seleccionar o tomar fotografía de perfil"
              />
              <div className="flex flex-wrap justify-center sm:justify-start gap-3">
                <button
                  type="button"
                  disabled={photoProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-emerald-900 text-white text-base font-bold flex items-center gap-2 hover:bg-emerald-800"
                >
                  <Camera className="w-5 h-5" />
                  {photoProcessing
                    ? 'Procesando foto...'
                    : photoDataUrl
                      ? 'Cambiar Fotografía'
                      : 'Subir o Tomar Foto'}
                </button>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl('')}
                    className="min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-400 bg-white text-slate-900 text-base font-bold flex items-center gap-2 hover:bg-slate-100"
                  >
                    <Trash2 className="w-4 h-4" />
                    Quitar
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Core Identity & Role 1..5 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-name" className="block text-base font-bold text-slate-900 mb-1">
                Nombre completo *
              </label>
              <input
                id="reg-name"
                type="text"
                required
                maxLength={FIELD_LIMITS.displayNameMax}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Doña Elena Morales"
                className="w-full min-h-[48px] rounded-xl border-2 border-slate-400 px-4 text-base text-slate-950"
              />
            </div>

            <div>
              <label htmlFor="reg-role" className="block text-base font-bold text-slate-900 mb-1">
                Rol en el círculo (1 al 5) *
              </label>
              <select
                id="reg-role"
                value={roleId}
                onChange={(e) => setRoleId(Number(e.target.value) as RoleId)}
                className="w-full min-h-[48px] rounded-xl border-2 border-slate-400 bg-white px-4 text-base text-slate-950"
              >
                {CIRCLE_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Contact & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-phone" className="block text-base font-bold text-slate-900 mb-1">
                Teléfono (Alertas SMS / Voz)
              </label>
              <input
                id="reg-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+52 55 1234 5678"
                className="w-full min-h-[48px] rounded-xl border-2 border-slate-400 px-4 text-base text-slate-950"
              />
            </div>

            <div>
              <label htmlFor="reg-whatsapp" className="block text-base font-bold text-slate-900 mb-1">
                Número WhatsApp
              </label>
              <input
                id="reg-whatsapp"
                type="tel"
                maxLength={30}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="+52 55 1234 5678"
                className="w-full min-h-[48px] rounded-xl border-2 border-slate-400 px-4 text-base text-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-zone" className="block text-base font-bold text-slate-900 mb-1">
                Colonia / Zona (para eventos culturales)
              </label>
              <input
                id="reg-zone"
                type="text"
                maxLength={100}
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Colonia del Valle"
                className="w-full min-h-[48px] rounded-xl border-2 border-slate-400 px-4 text-base text-slate-950"
              />
            </div>

            <div>
              <label htmlFor="reg-address" className="block text-base font-bold text-slate-900 mb-1">
                Domicilio o punto de referencia
              </label>
              <input
                id="reg-address"
                type="text"
                maxLength={200}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Calle y número"
                className="w-full min-h-[48px] rounded-xl border-2 border-slate-400 px-4 text-base text-slate-950"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-notes" className="block text-base font-bold text-slate-900 mb-1">
              Notas médicas o preferencias de cuidado
            </label>
            <textarea
              id="reg-notes"
              rows={2}
              maxLength={300}
              value={emergencyNotes}
              onChange={(e) => setEmergencyNotes(e.target.value)}
              placeholder="Ej. Alergias, medicamentos o indicaciones para familiares y vecinos..."
              className="w-full rounded-xl border-2 border-slate-400 p-3 text-base text-slate-950"
            />
          </div>

          {/* Circle Setup / Join Option */}
          <div className="rounded-2xl border border-slate-300 bg-slate-50 p-4 space-y-4">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setCircleMode('own')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold ${
                  circleMode === 'own'
                    ? 'bg-slate-950 text-white'
                    : 'bg-white border border-slate-400 text-slate-900'
                }`}
              >
                Usar / Configurar mi Círculo
              </button>
              <button
                type="button"
                onClick={() => setCircleMode('join')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold ${
                  circleMode === 'join'
                    ? 'bg-slate-950 text-white'
                    : 'bg-white border border-slate-400 text-slate-900'
                }`}
              >
                Unirme con Código Familiar
              </button>
            </div>

            {circleMode === 'own' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="reg-circle-name" className="block text-sm font-bold text-slate-900 mb-1">
                    Nombre del círculo
                  </label>
                  <input
                    id="reg-circle-name"
                    type="text"
                    maxLength={80}
                    value={circleName}
                    onChange={(e) => setCircleName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-400 bg-white px-3 text-base"
                  />
                </div>
                <div>
                  <label htmlFor="reg-elder-name" className="block text-sm font-bold text-slate-900 mb-1">
                    Nombre del Adulto Mayor (Usuario 1)
                  </label>
                  <input
                    id="reg-elder-name"
                    type="text"
                    maxLength={FIELD_LIMITS.displayNameMax}
                    value={elderName}
                    onChange={(e) => setElderName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-400 bg-white px-3 text-base"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="reg-invite" className="block text-sm font-bold text-slate-900 mb-1">
                  Código de invitación del círculo familiar
                </label>
                <input
                  id="reg-invite"
                  type="text"
                  maxLength={24}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="Ej. HUE2026AB"
                  className="w-full min-h-[46px] rounded-xl border border-slate-400 bg-white px-3 text-base font-mono"
                />
              </div>
            )}
          </div>

          {/* Accessibility preferences */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
            <div>
              <label htmlFor="reg-font" className="block text-sm font-bold text-slate-900 mb-1">
                Tamaño de letra
              </label>
              <select
                id="reg-font"
                value={fontScale}
                onChange={(e) => setFontScale(e.target.value as FontScale)}
                className="w-full min-h-[44px] rounded-xl border border-slate-400 bg-white px-3 text-base"
              >
                <option value="normal">Normal</option>
                <option value="large">Grande (Recomendado)</option>
                <option value="xlarge">Extra Grande</option>
              </select>
            </div>
            <label className="flex items-center gap-2.5 text-base font-semibold text-slate-900 cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={highContrast}
                onChange={(e) => setHighContrast(e.target.checked)}
                className="w-5 h-5"
              />
              Alto contraste
            </label>
            <label className="flex items-center gap-2.5 text-base font-semibold text-slate-900 cursor-pointer pt-5">
              <input
                type="checkbox"
                checked={voiceEnabled}
                onChange={(e) => setVoiceEnabled(e.target.checked)}
                className="w-5 h-5"
              />
              Asistente de voz
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200">
            {!isFirstTime && (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[52px] px-6 rounded-xl border border-slate-400 bg-white text-slate-900 text-base font-bold hover:bg-slate-100"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || photoProcessing}
              className="min-h-[54px] px-8 rounded-2xl bg-emerald-900 text-white text-lg font-extrabold flex items-center gap-2 hover:bg-emerald-800"
            >
              <CheckCircle2 className="w-6 h-6" />
              {submitting ? 'Guardando alta...' : 'Guardar Alta y Fotografía'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
