import { kanaAudioUrl } from '../../data/kanaAudio';

export interface PlayKanaOptions {
  /** Volumen de 0 a 1. Con 0 no suena nada. */
  volume: number;
  /** Respaldo (voz del navegador) si no hay audio para el kana o el archivo falla. */
  fallback: (kana: string) => void;
}

/** Lo último que se mandó a sonar, para cortarlo si llega otro kana. */
let currentAudio: HTMLAudioElement | null = null;
let fallbackSpeaking = false;

/** Corta el kana que esté sonando, sea el MP3 o la voz de respaldo. */
export function stopKana(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (fallbackSpeaking) {
    fallbackSpeaking = false;
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
}

/**
 * Pronuncia un kana con su audio pregrabado (/audio/<romaji>.mp3). El katakana usa el audio de su
 * hiragana. Corta lo que estuviera sonando, para que no se encimen al responder rápido.
 * Si el kana no tiene audio o el archivo falla, avisa en consola y usa `fallback`.
 */
export function playKana(kana: string, { volume, fallback }: PlayKanaOptions): void {
  stopKana();
  if (volume <= 0) return;

  const useFallback = (reason: string, err?: unknown) => {
    console.warn(`[playKana] ${reason}; se usa la voz del navegador.`, ...(err === undefined ? [] : [err]));
    fallbackSpeaking = true;
    fallback(kana);
  };

  const url = kanaAudioUrl(kana);
  if (url === null) {
    useFallback(`No hay audio pregrabado para «${kana}»`);
    return;
  }

  const audio = new Audio(url);
  audio.volume = Math.min(volume, 1);
  currentAudio = audio;
  audio.play().catch((err: unknown) => {
    // Si ya no es el actual, es que se cortó porque llegó otro kana: no es un fallo.
    if (currentAudio !== audio) return;
    currentAudio = null;
    useFallback(`No se pudo reproducir ${url} («${kana}»)`, err);
  });
}
