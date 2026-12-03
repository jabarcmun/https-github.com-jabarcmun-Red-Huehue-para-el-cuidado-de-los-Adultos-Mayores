import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  CalendarHeart,
  Camera,
  CheckCircle2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  QrCode,
  Sparkles,
  Video,
  Volume2,
} from 'lucide-react';
import {
  BRAND_IMAGES,
  type CareAlert,
  type CareMessage,
  type CulturalEvent,
  EVENT_IMAGES,
  getRoleLabel,
} from '../types/huehuetl';
import {
  getActiveMexicanVoiceLabel,
  getAvailableSpanishFemaleVoices,
  setPreferredMexicanVoice,
  speakSpanish,
  startSpanishVoiceCommand,
} from '../services/soundAndSpeech';
import { compressImageFileToDataUrl } from '../utils/photoUpload';

interface ElderHomeViewProps {
  elderName: string;
  elderPhotoUrl?: string;
  zone: string;
  alerts: CareAlert[];
  messages: CareMessage[];
  culturalEvents: CulturalEvent[];
  highContrast: boolean;
  onTriggerRedAlert: () => Promise<void>;
  onTriggerYellowAlert: () => Promise<void>;
  onImmediateFamilyAssistance: () => Promise<void>;
  onStartVideoCallFamily: () => Promise<void>;
  onSendQuickMessage: (body: string) => Promise<void>;
  onMarkMessageRead: (messageId: string) => Promise<void>;
  onRsvpEvent: (eventId: string, status: 'attending' | 'declined') => Promise<void>;
  onAcknowledgeAlert: (alertId: string) => Promise<void>;
  onUploadElderPhoto?: (photoDataUrl: string) => Promise<void>;
  onOpenQrModal?: () => void;
}

export const ElderHomeView: React.FC<ElderHomeViewProps> = ({
  elderName,
  elderPhotoUrl,
  zone,
  alerts,
  messages,
  culturalEvents,
  highContrast,
  onTriggerRedAlert,
  onTriggerYellowAlert,
  onImmediateFamilyAssistance,
  onStartVideoCallFamily,
  onSendQuickMessage,
  onMarkMessageRead,
  onRsvpEvent,
  onAcknowledgeAlert,
  onUploadElderPhoto,
  onOpenQrModal,
}) => {
  const [listeningVoice, setListeningVoice] = useState(false);
  const [voiceFeedback, setVoiceFeedback] = useState<string>(
    'Di "Ayuda", "Atención", "Llamar familia", "Eventos" o "Leer mensajes".'
  );
  const [quickText, setQuickText] = useState('');
  const [heroError, setHeroError] = useState(false);
  const [emblemError, setEmblemError] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [activeVoiceLabel, setActiveVoiceLabel] = useState<string>(getActiveMexicanVoiceLabel());
  const photoInputRef = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const refreshVoices = () => {
      setAvailableVoices(getAvailableSpanishFemaleVoices());
      setActiveVoiceLabel(getActiveMexicanVoiceLabel());
    };
    refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', refreshVoices);
      };
    }
  }, []);

  const activeRed = alerts.filter((a) => a.color === 'red' && a.status !== 'resolved');
  const activeYellow = alerts.filter((a) => a.color === 'yellow' && a.status !== 'resolved');
  const unreadMessages = messages.slice(0, 4);

  const handleVoicePress = () => {
    if (listeningVoice) return;
    setListeningVoice(true);
    setVoiceFeedback('Escuchando tu voz ahora...');
    speakSpanish('Te escucho. ¿En qué te ayudo?');

    startSpanishVoiceCommand(
      async (transcript) => {
        const lower = transcript.toLowerCase();
        setVoiceFeedback(`Escuché: "${transcript}"`);

        if (lower.includes('ayuda') || lower.includes('peligro') || lower.includes('roja') || lower.includes('emergencia')) {
          speakSpanish('Activando alerta roja. Avisando a familiares, vecinos y voluntarios.');
          await onTriggerRedAlert();
        } else if (lower.includes('atención') || lower.includes('amarilla') || lower.includes('apoyo')) {
          speakSpanish('Activando alerta amarilla para tus familiares y vecinos.');
          await onTriggerYellowAlert();
        } else if (lower.includes('asistencia') || lower.includes('llamar') || lower.includes('familia') || lower.includes('video')) {
          speakSpanish('Conectando asistencia inmediata con tus familiares cercanos.');
          await onImmediateFamilyAssistance();
        } else if (lower.includes('leer') || lower.includes('mensaje')) {
          const latest = messages[0];
          if (latest) {
            speakSpanish(`Mensaje de ${latest.senderName}: ${latest.body}`);
          } else {
            speakSpanish('No tienes mensajes nuevos por el momento.');
          }
        } else if (lower.includes('evento') || lower.includes('cultura')) {
          const evt = culturalEvents[0];
          if (evt) {
            speakSpanish(`Evento cercano: ${evt.title} en ${evt.venue}, el ${evt.eventDate} a las ${evt.eventTime}.`);
          } else {
            speakSpanish('No hay eventos culturales registrados hoy.');
          }
        } else {
          speakSpanish(`Enviando tu mensaje: ${transcript}`);
          await onSendQuickMessage(transcript);
        }
      },
      (errMsg) => {
        setVoiceFeedback(errMsg);
      },
      () => {
        setListeningVoice(false);
      }
    );
  };

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const surfaceCard = highContrast
    ? 'bg-white border-2 border-black text-black'
    : 'bg-white border border-slate-300 text-slate-950 shadow-sm';

  return (
    <div className="space-y-8">
      {/* Hero with Ahuehuete Emblem & Elder Centerpiece */}
      <section
        aria-label="Bienvenida Red Huehuetéotl"
        className={`rounded-3xl overflow-hidden ${surfaceCard}`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-wrap items-center gap-5">
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden border-2 border-emerald-900 bg-emerald-950 shrink-0 flex items-center justify-center">
                {!emblemError ? (
                  <img
                    src={elderPhotoUrl || BRAND_IMAGES.emblem}
                    alt={
                      elderPhotoUrl
                        ? `Fotografía de ${elderName} en Red Huehuetéotl`
                        : 'Árbol Ahuehuete con adulto mayor en el centro, emblema de Red Huehuetéotl'
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-white font-display font-bold text-center text-sm px-2">
                    Red Huehuetéotl
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-[220px]">
                <p className="text-base font-semibold text-emerald-900">
                  Usuario 1 · Adulto Mayor · {zone}
                </p>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 mt-1">
                  Hola, {elderName}
                </h1>
                <p className="text-lg text-slate-700 mt-1">
                  Tu red de familia, vecinos y voluntarios está contigo.
                </p>
                {onUploadElderPhoto && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      capture="user"
                      className="sr-only"
                      aria-label="Subir o cambiar fotografía del adulto mayor"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingPhoto(true);
                        try {
                          const dataUrl = await compressImageFileToDataUrl(file);
                          await onUploadElderPhoto(dataUrl);
                          setEmblemError(false);
                          setVoiceFeedback('Tu fotografía se actualizó correctamente.');
                          speakSpanish('Tu fotografía se guardó correctamente en Red Huehuetéotl.');
                        } catch (err) {
                          const msg =
                            err instanceof Error
                              ? err.message
                              : 'No se pudo subir la fotografía.';
                          setVoiceFeedback(msg);
                          speakSpanish(msg);
                        } finally {
                          setUploadingPhoto(false);
                          e.target.value = '';
                        }
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                      className="min-h-[46px] px-4 py-2 rounded-xl border-2 border-emerald-900 bg-emerald-50 text-emerald-950 text-base font-bold flex items-center gap-2 hover:bg-emerald-100"
                    >
                      <Camera className="w-5 h-5" />
                      {uploadingPhoto
                        ? 'Subiendo foto...'
                        : elderPhotoUrl
                          ? 'Cambiar mi Foto'
                          : 'Subir mi Foto'}
                    </button>
                    {onOpenQrModal && (
                      <button
                        type="button"
                        onClick={onOpenQrModal}
                        className="min-h-[46px] px-4 py-2 rounded-xl border-2 border-slate-900 bg-white text-slate-950 text-base font-bold flex items-center gap-2 hover:bg-slate-100"
                      >
                        <QrCode className="w-5 h-5" />
                        Mostrar Código QR
                      </button>
                    )}
                  </div>
                )}
                {!onUploadElderPhoto && onOpenQrModal && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={onOpenQrModal}
                      className="min-h-[46px] px-4 py-2 rounded-xl border-2 border-slate-900 bg-white text-slate-950 text-base font-bold flex items-center gap-2 hover:bg-slate-100"
                    >
                      <QrCode className="w-5 h-5" />
                      Mostrar Código QR
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Immediate Assistance & Voice Support */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                disabled={busyAction === 'assist'}
                onClick={() =>
                  void runAction('assist', async () => {
                    speakSpanish('Conectando asistencia inmediata con tus familiares cercanos.');
                    await onImmediateFamilyAssistance();
                  })
                }
                className="min-h-[76px] rounded-2xl bg-emerald-900 text-white px-6 py-4 text-xl font-bold flex items-center justify-center gap-3 hover:bg-emerald-800 active:scale-[0.99] transition-all"
              >
                <PhoneCall className="w-7 h-7 shrink-0" />
                <span>Asistencia Inmediata Familiar</span>
              </button>

              <button
                type="button"
                onClick={handleVoicePress}
                aria-pressed={listeningVoice}
                className={`min-h-[76px] rounded-2xl border-2 px-6 py-4 text-xl font-bold flex items-center justify-center gap-3 transition-all ${
                  listeningVoice
                    ? 'bg-blue-800 border-blue-950 text-white'
                    : 'bg-slate-100 border-slate-900 text-slate-950 hover:bg-slate-200'
                }`}
              >
                {listeningVoice ? (
                  <MicOff className="w-7 h-7 shrink-0" />
                ) : (
                  <Mic className="w-7 h-7 shrink-0" />
                )}
                <span>{listeningVoice ? 'Escuchando...' : 'Comando por Voz'}</span>
              </button>
            </div>

            <div
              aria-live="polite"
              className="rounded-xl bg-slate-100 border border-slate-300 px-4 py-3 text-base font-medium text-slate-900 space-y-2"
            >
              <div className="flex items-center justify-between gap-3">
                <span>{voiceFeedback}</span>
                <button
                  type="button"
                  onClick={() =>
                    speakSpanish(`Hola ${elderName}, soy tu asistente de voz en español de México.`)
                  }
                  aria-label="Probar voz femenina en español de México"
                  className="min-h-[44px] px-3 rounded-lg border border-slate-400 bg-white flex items-center gap-2 hover:bg-slate-50 shrink-0 text-sm font-bold text-slate-900"
                >
                  <Volume2 className="w-5 h-5 text-slate-900" />
                  Probar voz
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700 border-t border-slate-300 pt-2">
                <span>Voz activa: {activeVoiceLabel}</span>
                {availableVoices.length > 1 && (
                  <select
                    aria-label="Elegir voz femenina en español"
                    onChange={(e) => {
                      setPreferredMexicanVoice(e.target.value || null);
                      setActiveVoiceLabel(getActiveMexicanVoiceLabel());
                      speakSpanish('Voz actualizada correctamente.');
                    }}
                    className="min-h-[38px] rounded-lg border border-slate-400 bg-white px-2.5 text-sm font-semibold text-slate-900"
                  >
                    <option value="">Automática (Español de México · Mujer)</option>
                    {availableVoices.map((v) => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] bg-emerald-950">
            {!heroError ? (
              <img
                src={BRAND_IMAGES.hero}
                alt="Adulto mayor sentado serenamente bajo un gran árbol Ahuehuete"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="w-full h-full object-cover lg:h-full"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center p-8 text-white text-center">
                <p className="text-xl font-bold">Árbol Ahuehuete · Centro de Cuidado Red Huehuetéotl</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5 text-white">
              <p className="text-base font-semibold">Protección y compañía continua</p>
              <p className="text-sm text-slate-200">
                Familiares A y B · Vecinos · Voluntarios conectados
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Alert Buttons: RED (10 min -> 2,3,4,5) & YELLOW (3 hrs -> 2,3,4) */}
      <section aria-label="Botones principales de alerta" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-3xl border-2 border-red-900 bg-red-50 p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-base font-bold text-red-900">Botón Rojo · Peligro</p>
              <h2 className="text-2xl font-extrabold text-slate-950 mt-1">
                Emergencia Inmediata
              </h2>
            </div>
            <AlertOctagon className="w-10 h-10 text-red-700 shrink-0" />
          </div>
          <p className="text-lg text-slate-900">
            Envía aviso urgente cada <strong>10 minutos</strong> a Familiar A, Familiar B, Vecinos
            y Voluntarios.
          </p>
          <button
            type="button"
            disabled={busyAction === 'red'}
            onClick={() =>
              void runAction('red', async () => {
                speakSpanish('Alerta roja enviada. Tus familiares, vecinos y voluntarios han sido avisados.');
                await onTriggerRedAlert();
              })
            }
            className="w-full min-h-[84px] rounded-2xl bg-red-700 text-white text-2xl font-extrabold flex items-center justify-center gap-3 hover:bg-red-800 active:scale-[0.99] transition-all shadow-md"
          >
            <AlertOctagon className="w-8 h-8 shrink-0" />
            <span>{busyAction === 'red' ? 'Enviando Alerta Roja...' : 'ACTIVAR ALERTA ROJA'}</span>
          </button>

          {activeRed.length > 0 && (
            <div
              aria-live="assertive"
              className="rounded-xl bg-white border-2 border-red-700 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <span className="text-base font-bold text-red-900">
                Alerta Roja activa · Repetición cada 10 min ({activeRed[0].status === 'acknowledged' ? `Atendida por ${activeRed[0].acknowledgedByName}` : 'Esperando respuesta'})
              </span>
              <button
                type="button"
                onClick={() => void onAcknowledgeAlert(activeRed[0].id)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-base font-bold hover:bg-slate-800"
              >
                Ya estoy bien
              </button>
            </div>
          )}
        </div>

        <div className="rounded-3xl border-2 border-amber-800 bg-amber-50 p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-base font-bold text-amber-950">Botón Amarillo · Atención</p>
              <h2 className="text-2xl font-extrabold text-slate-950 mt-1">
                Necesito Apoyo o Compañía
              </h2>
            </div>
            <AlertTriangle className="w-10 h-10 text-amber-700 shrink-0" />
          </div>
          <p className="text-lg text-slate-900">
            Envía aviso cada <strong>3 horas</strong> a Familiar A, Familiar B y Vecinos para
            asistencia no urgente.
          </p>
          <button
            type="button"
            disabled={busyAction === 'yellow'}
            onClick={() =>
              void runAction('yellow', async () => {
                speakSpanish('Alerta amarilla enviada a tus familiares y vecinos.');
                await onTriggerYellowAlert();
              })
            }
            className="w-full min-h-[84px] rounded-2xl bg-amber-500 text-slate-950 border-2 border-amber-900 text-2xl font-extrabold flex items-center justify-center gap-3 hover:bg-amber-400 active:scale-[0.99] transition-all shadow-md"
          >
            <AlertTriangle className="w-8 h-8 shrink-0" />
            <span>
              {busyAction === 'yellow' ? 'Enviando Alerta Amarilla...' : 'ACTIVAR ALERTA AMARILLA'}
            </span>
          </button>

          {activeYellow.length > 0 && (
            <div
              aria-live="polite"
              className="rounded-xl bg-white border-2 border-amber-700 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <span className="text-base font-bold text-amber-950">
                Alerta Amarilla activa · Repetición cada 3 hrs
              </span>
              <button
                type="button"
                onClick={() => void onAcknowledgeAlert(activeYellow[0].id)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-base font-bold hover:bg-slate-800"
              >
                Cerrar aviso
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Blue Alert: Cultural & Artistic Events in User 1's Zone */}
      <section aria-label="Alerta Azul de eventos culturales" className={`rounded-3xl p-6 sm:p-8 space-y-6 ${surfaceCard}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-800 text-white flex items-center justify-center shrink-0">
              <CalendarHeart className="w-7 h-7" />
            </div>
            <div>
              <p className="text-base font-bold text-blue-900">Alerta Azul · Cultura y Arte Local</p>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                Eventos Cercanos en {zone}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const summary = culturalEvents
                .slice(0, 3)
                .map((e) => `${e.title}, el ${e.eventDate} a las ${e.eventTime} en ${e.venue}`)
                .join('. ');
              speakSpanish(summary || 'No hay eventos culturales disponibles.');
            }}
            className="min-h-[48px] px-5 py-3 rounded-xl border-2 border-blue-900 bg-blue-50 text-blue-950 text-lg font-bold flex items-center gap-2 hover:bg-blue-100"
          >
            <Volume2 className="w-5 h-5" />
            Escuchar Cartelera
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {culturalEvents.map((evt) => {
            const imgUrl = EVENT_IMAGES[evt.imageKey] || EVENT_IMAGES.danza;
            return (
              <article
                key={evt.id}
                className="rounded-2xl border-2 border-slate-200 bg-slate-50 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                    <img
                      src={imgUrl}
                      alt={evt.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 space-y-2">
                    <p className="text-sm font-bold text-blue-900">
                      {evt.category.toUpperCase()} · {evt.eventDate} · {evt.eventTime}
                    </p>
                    <h3 className="text-xl font-extrabold text-slate-950">{evt.title}</h3>
                    <p className="text-base text-slate-800">{evt.venue}</p>
                    <p className="text-base text-slate-700">{evt.accessibilityInfo}</p>
                  </div>
                </div>
                <div className="p-5 pt-0 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      speakSpanish(
                        `${evt.title}. Lugar: ${evt.venue}. Fecha: ${evt.eventDate} a las ${evt.eventTime}. ${evt.accessibilityInfo}`
                      )
                    }
                    className="min-h-[48px] w-full rounded-xl border border-slate-400 bg-white text-slate-950 text-base font-bold flex items-center justify-center gap-2 hover:bg-slate-100"
                  >
                    <Volume2 className="w-5 h-5" />
                    Leer detalles
                  </button>
                  <button
                    type="button"
                    onClick={() => void onRsvpEvent(evt.id, 'attending')}
                    className={`min-h-[52px] w-full rounded-xl text-lg font-bold flex items-center justify-center gap-2 transition-colors ${
                      evt.rsvpStatus === 'attending'
                        ? 'bg-emerald-800 text-white'
                        : 'bg-blue-800 text-white hover:bg-blue-900'
                    }`}
                  >
                    {evt.rsvpStatus === 'attending' ? (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Asistencia Confirmada
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-5 h-5" />
                        Quiero Asistir
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Quick Communication & Messages for User 1 */}
      <section aria-label="Comunicación directa" className={`rounded-3xl p-6 sm:p-8 space-y-6 ${surfaceCard}`}>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-900 text-white flex items-center justify-center shrink-0">
              <MessageSquare className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950">
                Mensajes y Videollamada Familiar
              </h2>
              <p className="text-base text-slate-700">
                Comunicación sencilla con Familiar A, Familiar B, Vecinos y Voluntarios
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onStartVideoCallFamily()}
            className="min-h-[56px] px-6 py-3 rounded-2xl bg-emerald-900 text-white text-lg font-bold flex items-center gap-2 hover:bg-emerald-800"
          >
            <Video className="w-6 h-6" />
            Videollamar a Familiares
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!quickText.trim()) return;
            void onSendQuickMessage(quickText.trim()).then(() => setQuickText(''));
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <label htmlFor="elder-quick-msg" className="sr-only">
            Escribe un mensaje para tu red
          </label>
          <input
            id="elder-quick-msg"
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            maxLength={500}
            placeholder="Escribe un mensaje sencillo aquí..."
            className="flex-1 min-h-[56px] rounded-2xl border-2 border-slate-400 bg-white px-5 text-lg text-slate-950 placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="min-h-[56px] px-8 rounded-2xl bg-slate-950 text-white text-lg font-bold hover:bg-slate-800 whitespace-nowrap"
          >
            Enviar Mensaje
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {unreadMessages.length === 0 ? (
            <p className="text-lg text-slate-700 py-4">
              Aún no hay mensajes en este círculo. Envía un saludo arriba.
            </p>
          ) : (
            unreadMessages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-2xl border border-slate-300 bg-slate-50 p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-sm font-semibold text-slate-700">
                  <span>
                    {msg.senderName} · {getRoleLabel(msg.senderRoleId)}
                  </span>
                  <span>{msg.channel.toUpperCase()}</span>
                </div>
                <p className="text-xl font-medium text-slate-950 leading-relaxed">{msg.body}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => speakSpanish(`${msg.senderName} dice: ${msg.body}`)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-950 text-base font-bold flex items-center gap-2 hover:bg-slate-100"
                  >
                    <Volume2 className="w-5 h-5" />
                    Escuchar
                  </button>
                  {!msg.readByElder && (
                    <button
                      type="button"
                      onClick={() => void onMarkMessageRead(msg.id)}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-base font-bold hover:bg-emerald-700"
                    >
                      Marcar leído
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
