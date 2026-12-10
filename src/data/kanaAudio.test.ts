import { describe, expect, it } from 'vitest';
import { ALL_KANA, toHiragana, toKatakana } from './kana';
import { KANA_AUDIO, kanaAudioUrl } from './kanaAudio';

/** generar_audios.py (raíz del proyecto) es la fuente de verdad de la tabla kana → archivo. */
const pyScript = Object.values(
  import.meta.glob<string>('/generar_audios.py', { query: '?raw', import: 'default', eager: true }),
)[0];

/** Audios que hay de verdad en public/audio/ (solo los nombres; no se cargan). */
const audioFiles = new Set(
  Object.keys(import.meta.glob('/public/audio/*.mp3', { query: '?url' })).map((p) =>
    p.replace('/public/audio/', '').replace(/\.mp3$/, ''),
  ),
);

function parsePyKana(code: string): Map<string, string> {
  const block = /^KANA\s*=\s*\{([\s\S]*?)^\}/m.exec(code)?.[1] ?? '';
  return new Map([...block.matchAll(/"([^"]+)"\s*:\s*"([^"]+)"/g)].map((m) => [m[1]!, m[2]!]));
}

describe('toHiragana', () => {
  it('convierte katakana a hiragana y deja el resto igual', () => {
    expect(toHiragana('ル')).toBe('る');
    expect(toHiragana('キャ')).toBe('きゃ');
    expect(toHiragana('ヂ')).toBe('ぢ');
    expect(toHiragana('ン')).toBe('ん');
    expect(toHiragana('か')).toBe('か');
    expect(toHiragana('ka')).toBe('ka');
  });

  it('es el inverso de toKatakana en todos los kana de la app', () => {
    for (const k of ALL_KANA) expect(toHiragana(toKatakana(k.id))).toBe(toHiragana(k.id));
  });
});

describe('KANA_AUDIO', () => {
  it('coincide exactamente con el diccionario KANA de generar_audios.py', () => {
    expect(pyScript, 'falta generar_audios.py en la raíz del proyecto').toBeDefined();
    const py = parsePyKana(pyScript!);
    expect(py.size).toBe(104);
    expect(Object.fromEntries(KANA_AUDIO)).toEqual(Object.fromEntries(py));
  });

  it('cada entrada tiene su archivo en public/audio/ y no sobra ninguno', () => {
    expect(new Set(KANA_AUDIO.values())).toEqual(audioFiles);
  });

  it('cubre los 208 kana de la app (el katakana usa el audio de su hiragana)', () => {
    const missing = ALL_KANA.filter((k) => kanaAudioUrl(k.id) === null).map((k) => k.id);
    expect(missing).toEqual([]);
  });
});

describe('kanaAudioUrl', () => {
  it('devuelve /audio/<romaji>.mp3', () => {
    expect(kanaAudioUrl('か')).toBe('/audio/ka.mp3');
    expect(kanaAudioUrl('きゃ')).toBe('/audio/kya.mp3');
  });

  it('el katakana suena como su hiragana', () => {
    expect(kanaAudioUrl('ル')).toBe('/audio/ru.mp3');
    expect(kanaAudioUrl('キャ')).toBe('/audio/kya.mp3');
  });

  it('respeta los nombres especiales: ぢ = di, づ = du, じゃ = ja', () => {
    expect(kanaAudioUrl('ぢ')).toBe('/audio/di.mp3');
    expect(kanaAudioUrl('づ')).toBe('/audio/du.mp3');
    expect(kanaAudioUrl('じゃ')).toBe('/audio/ja.mp3');
    expect(kanaAudioUrl('ヂ')).toBe('/audio/di.mp3');
    expect(kanaAudioUrl('ヅ')).toBe('/audio/du.mp3');
    expect(kanaAudioUrl('ジャ')).toBe('/audio/ja.mp3');
  });

  it('devuelve null si no hay audio', () => {
    expect(kanaAudioUrl('ゔ')).toBeNull();
    expect(kanaAudioUrl('ヷ')).toBeNull();
    expect(kanaAudioUrl('constructor')).toBeNull();
    expect(kanaAudioUrl('')).toBeNull();
  });
});
