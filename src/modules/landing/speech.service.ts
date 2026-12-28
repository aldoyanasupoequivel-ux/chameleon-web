export interface SpeechRecognitionResultEventLike {
  results: ArrayLike<{
    0: { transcript: string };
    isFinal: boolean;
  }>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

function getSpeechConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechSupported(): boolean {
  return getSpeechConstructor() !== null;
}

export interface VoiceCaptureCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onError: (message: string) => void;
  onEnd: () => void;
  lang?: string;
}

export function mapSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. You can continue typing your request directly.';
    case 'no-speech':
      return 'No speech was detected. Please try again or type your request.';
    case 'audio-capture':
      return 'No microphone was found on this device. Please type your request instead.';
    case 'network':
      return 'Speech recognition requires a network connection. Please type your request.';
    default:
      return 'Voice dictation could not complete. Please continue by typing.';
  }
}

export function startVoiceCapture(callbacks: VoiceCaptureCallbacks): (() => void) | null {
  const Ctor = getSpeechConstructor();
  if (!Ctor) {
    callbacks.onError('Voice dictation is not supported in this browser. Please type your request.');
    callbacks.onEnd();
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = callbacks.lang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onresult = (event) => {
    let combined = '';
    let isFinal = false;
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      combined += result[0]?.transcript ?? '';
      if (result.isFinal) isFinal = true;
    }
    callbacks.onTranscript(combined.trim(), isFinal);
  };

  recognition.onerror = (event) => {
    callbacks.onError(mapSpeechError(event.error));
  };

  recognition.onend = () => {
    callbacks.onEnd();
  };

  try {
    recognition.start();
  } catch (err) {
    callbacks.onError(err instanceof Error ? err.message : 'Unable to start voice recognition.');
    callbacks.onEnd();
    return null;
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      callbacks.onEnd();
    }
  };
}
