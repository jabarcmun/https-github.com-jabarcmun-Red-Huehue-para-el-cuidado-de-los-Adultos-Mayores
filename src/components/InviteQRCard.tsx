import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, QrCode, Share2, Volume2, X } from 'lucide-react';
import { speakSpanish } from '../services/soundAndSpeech';

interface InviteQRCardProps {
  inviteCode: string;
  circleName: string;
  elderName: string;
  highContrast?: boolean;
  compact?: boolean;
}

export const InviteQRCard: React.FC<InviteQRCardProps> = ({
  inviteCode,
  circleName,
  elderName,
  highContrast = false,
  compact = false,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  const inviteUrl = useMemo(() => {
    if (typeof window === 'undefined') {
      return `/?invite=${encodeURIComponent(inviteCode)}`;
    }
    return `${window.location.origin}/?invite=${encodeURIComponent(inviteCode)}`;
  }, [inviteCode]);

  useEffect(() => {
    let active = true;
    setQrError(null);
    QRCode.toDataURL(inviteUrl, {
      width: 320,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrError('No se pudo generar la imagen QR.');
      });
    return () => {
      active = false;
    };
  }, [inviteUrl]);

  const handleCopy = async (text: string, type: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2500);
    } catch {
      setQrError('No se pudo copiar automáticamente; selecciona el texto manualmente.');
    }
  };

  const handleShare = async () => {
    if (typeof navigator === 'undefined' || !navigator.share) {
      await handleCopy(inviteUrl, 'link');
      return;
    }
    try {
      await navigator.share({
        title: `Únete a ${circleName} · Red Huehuetéotl`,
        text: `Escanea el QR o abre este enlace para conectarte al círculo de cuidado de ${elderName} en Red Huehuetéotl. Código: ${inviteCode}`,
        url: inviteUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className={`rounded-2xl border-2 ${
        highContrast ? 'border-black bg-white text-black' : 'border-emerald-900/30 bg-emerald-50/70 text-slate-950'
      } ${compact ? 'p-4' : 'p-5'} space-y-4`}
    >
      <div className={`flex flex-col ${compact ? 'sm:flex-row' : 'md:flex-row'} items-center gap-5`}>
        {/* Scannable QR Box (always dark-on-white quiet zone for reliable camera detection) */}
        <div className="shrink-0 flex flex-col items-center gap-2">
          <div className="w-44 h-44 sm:w-48 sm:h-48 rounded-2xl border-2 border-slate-900 bg-white p-2 flex items-center justify-center shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Código QR para conectarse al círculo ${circleName} en Red Huehuetéotl`}
                className="w-full h-full object-contain"
              />
            ) : qrError ? (
              <p className="text-xs text-red-800 font-semibold text-center px-2">{qrError}</p>
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-600">
                <QrCode className="w-10 h-10" />
                <span className="text-xs font-semibold">Generando QR...</span>
              </div>
            )}
          </div>
          <span className="font-mono text-sm font-extrabold tracking-wider px-3 py-1 rounded-lg bg-white border border-slate-400 text-slate-950 select-all">
            {inviteCode}
          </span>
        </div>

        {/* Instructions & Actions */}
        <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
          <div className="space-y-1">
            <div className="flex items-center justify-center sm:justify-start gap-2">
              <QrCode className="w-5 h-5 text-emerald-900 shrink-0" />
              <h3 className="text-lg font-extrabold text-slate-950">
                Conectar por Código QR
              </h3>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">
              Pide a familiares, vecinos o voluntarios que apunten la cámara de su teléfono a este
              código QR para abrir <strong>Red Huehuetéotl</strong> y unirse al círculo de{' '}
              <strong>{elderName}</strong>.
            </p>
          </div>

          <div className="rounded-xl bg-white border border-slate-300 px-3 py-2 text-xs font-mono text-slate-800 break-all select-all">
            {inviteUrl}
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopy(inviteUrl, 'link')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-bold flex items-center gap-2 hover:bg-emerald-800"
            >
              {copiedType === 'link' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedType === 'link' ? 'Enlace copiado' : 'Copiar enlace'}
            </button>

            <button
              type="button"
              onClick={() => void handleCopy(inviteCode, 'code')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-950 text-sm font-bold flex items-center gap-2 hover:bg-slate-100"
            >
              {copiedType === 'code' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedType === 'code' ? 'Código copiado' : 'Copiar código'}
            </button>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`red-huehueteotl-qr-${inviteCode}.png`}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-950 text-sm font-bold flex items-center gap-2 hover:bg-slate-100"
              >
                <Download className="w-4 h-4" />
                Descargar QR
              </a>
            )}

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleShare()}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-400 bg-white text-slate-950 text-sm font-bold flex items-center gap-2 hover:bg-slate-100"
              >
                <Share2 className="w-4 h-4" />
                Compartir
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                speakSpanish(
                  `Código Q R del círculo ${circleName}. Pide a tu familiar o vecino que escanee el código con su celular, o comparte el código ${inviteCode.split('').join(' ')}.`
                )
              }
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-400 bg-white text-slate-950 text-sm font-bold flex items-center gap-1.5 hover:bg-slate-100"
            >
              <Volume2 className="w-4 h-4" />
              Escuchar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface InviteQRModalProps {
  open: boolean;
  onClose: () => void;
  inviteCode: string;
  circleName: string;
  elderName: string;
  highContrast?: boolean;
}

export const InviteQRModal: React.FC<InviteQRModalProps> = ({
  open,
  onClose,
  inviteCode,
  circleName,
  elderName,
  highContrast = false,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="my-6 max-w-2xl w-full rounded-3xl bg-white border-2 border-slate-900 shadow-2xl overflow-hidden">
        <div className="bg-emerald-950 text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <QrCode className="w-6 h-6 shrink-0" />
            <div>
              <h2 id="qr-modal-title" className="text-xl font-extrabold">
                Código QR para Conectarse a {circleName}
              </h2>
              <p className="text-sm text-emerald-100">
                Círculo de cuidado de {elderName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de código QR"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          <InviteQRCard
            inviteCode={inviteCode}
            circleName={circleName}
            elderName={elderName}
            highContrast={highContrast}
          />
        </div>
      </div>
    </div>
  );
};
