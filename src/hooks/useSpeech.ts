import { useCallback, useEffect, useState } from 'react';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

function findJapaneseVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const ja = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith('ja'));
  return ja.find((v) => v.lang.replace('_', '-') === 'ja-JP') ?? ja[0] ?? null;
}

/**
 * Pronunciación con Web Speech API (voz ja-JP).
 * `available` es false si el navegador no trae ninguna voz japonesa.
 */
export function useSpeech(volume: number) {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(() =>
    supported ? findJapaneseVoice() : null,
  );

  useEffect(() => {
    if (!supported) return;
    // Las voces cargan de forma asíncrona (Chrome) → escuchar el evento.
    const update = () => setVoice(findJapaneseVoice());
    update();
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!supported || !voice || volume <= 0) return;
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.volume = volume;
      u.rate = 0.85;
      synth.speak(u);
    },
    [voice, volume],
  );

  return { supported, available: voice !== null, speak };
}
