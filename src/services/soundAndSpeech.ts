import type { AlertColor } from '../types/huehuetl';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playAlertChime(color: AlertColor | 'call'): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const patterns: Record<AlertColor | 'call', number[]> = {
      red: [880, 660, 880, 660, 980],
      yellow: [587.33, 659.25, 587.33],
      green: [523.25, 659.25, 783.99],
      blue: [659.25, 783.99, 987.77],
      gray: [440, 523.25],
      call: [783.99, 987.77, 783.99, 987.77],
    };

    const freqs = patterns[color];
    const now = ctx.currentTime;

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = color === 'red' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(color === 'red' ? 0.25 : 0.16, now + idx * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.16);
    });
  } catch {
    // Ignore audio context autoplay blocks safely
  }
}

const MALE_VOICE_HINTS = [
  'jorge',
  'carlos',
  'raul',
  'raúl',
  'diego',
  'juan',
  'pablo',
  'alonso',
  'rodrigo',
  'andres',
  'andrés',
  'pedro',
  'tomas',
  'tomás',
  'enrique',
  'miguel',
  'mateo',
  'male',
  'hombre',
  'masculin',
];

const FEMALE_VOICE_HINTS = [
  'dalia',
  'sabina',
  'paulina',
  'angelica',
  'angélica',
  'sofia',
  'sofía',
  'valeria',
  'salome',
  'salomé',
  'ximena',
  'camila',
  'valentina',
  'lucia',
  'lucía',
  'elena',
  'paloma',
  'marisol',
  'carmen',
  'monica',
  'mónica',
  'female',
  'mujer',
  'femenin',
];

let preferredVoiceUri: string | null = null;

function scoreMexicanFemaleVoice(voice: SpeechSynthesisVoice): number {
  const lang = voice.lang.toLowerCase().replace('_', '-');
  const name = voice.name.toLowerCase();

  if (!lang.startsWith('es')) return -1000;
  if (MALE_VOICE_HINTS.some((hint) => name.includes(hint))) return -500;

  let score = 0;
  if (lang === 'es-mx') score += 120;
  else if (lang === 'es-419' || lang === 'es-us') score += 50;
  else score += 20;

  if (name.includes('mexico') || name.includes('méxico') || name.includes('mexican')) {
    score += 70;
  }
  if (FEMALE_VOICE_HINTS.some((hint) => name.includes(hint))) {
    score += 90;
  }
  if (name.includes('natural') || name.includes('google')) {
    score += 15;
  }
  return score;
}

export function getAvailableSpanishFemaleVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => {
      const lang = v.lang.toLowerCase().replace('_', '-');
      const name = v.name.toLowerCase();
      return lang.startsWith('es') && !MALE_VOICE_HINTS.some((h) => name.includes(h));
    })
    .sort((a, b) => scoreMexicanFemaleVoice(b) - scoreMexicanFemaleVoice(a));
}

export function pickMexicanFemaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  if (preferredVoiceUri) {
    const manual = voices.find((v) => v.voiceURI === preferredVoiceUri);
    if (manual) return manual;
  }

  const ranked = [...voices]
    .filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('es'))
    .sort((a, b) => scoreMexicanFemaleVoice(b) - scoreMexicanFemaleVoice(a));

  return ranked[0] || null;
}

export function setPreferredMexicanVoice(voiceUri: string | null): void {
  preferredVoiceUri = voiceUri;
}

export function getActiveMexicanVoiceLabel(): string {
  const voice = pickMexicanFemaleVoice();
  if (!voice) return 'Español de México · Voz femenina predeterminada';
  return `${voice.name} (${voice.lang})`;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    window.speechSynthesis.getVoices();
  });
}

function speakWithSelectedVoice(text: string): void {
  const utterance = new SpeechSynthesisUtterance(text);
  const selectedVoice = pickMexicanFemaleVoice();
  if (selectedVoice) {
    utterance.voice = selectedVoice;
    utterance.lang = selectedVoice.lang || 'es-MX';
  } else {
    utterance.lang = 'es-MX';
  }
  utterance.rate = 0.92;
  utterance.pitch = selectedVoice ? 1.05 : 1.12;
  window.speechSynthesis.speak(utterance);
}

export function speakSpanish(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      speakWithSelectedVoice(text);
      return;
    }

    let spoken = false;
    const handleVoicesReady = () => {
      if (spoken) return;
      spoken = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoicesReady);
      speakWithSelectedVoice(text);
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesReady);
    window.setTimeout(handleVoicesReady, 220);
  } catch {
    // Ignore speech synthesis failures
  }
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  return Notification.requestPermission();
}

export async function showVisualPushNotification(title: string, body: string): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'red-huehueteotl-alert',
        });
        return;
      }
    }
    new Notification(title, { body, icon: '/pwa-192x192.png' });
  } catch {
    // Fallback gracefully
  }
}

export interface SpeechCommandSession {
  stop: () => void;
}

export function startSpanishVoiceCommand(
  onTranscript: (transcript: string) => void,
  onError: (msg: string) => void,
  onEnd: () => void
): SpeechCommandSession | null {
  if (typeof window === 'undefined') return null;
  const SR =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike })
      .webkitSpeechRecognition;

  if (!SR) {
    onError('El navegador actual no soporta reconocimiento de voz directo. Use los botones rápidos.');
    return null;
  }

  const recognition = new SR();
  recognition.lang = 'es-MX';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || '';
    if (transcript) {
      onTranscript(transcript);
    }
  };
  recognition.onerror = () => {
    onError('No pude escuchar con claridad. Intenta de nuevo cerca del micrófono.');
  };
  recognition.onend = () => {
    onEnd();
  };

  recognition.start();
  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
  };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
