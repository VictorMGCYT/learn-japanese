import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playKana, stopKana } from './playKana';

/** Sustituto mínimo de HTMLAudioElement: guarda lo que se le pide y deja controlar play(). */
class FakeAudio {
  static instances: FakeAudio[] = [];
  /** Cada play() devuelve la promesa que produzca esto. */
  static playResult: () => Promise<void> = () => Promise.resolve();

  volume = 1;
  paused = true;
  constructor(public src: string) {
    FakeAudio.instances.push(this);
  }
  play() {
    this.paused = false;
    return FakeAudio.playResult();
  }
  pause() {
    this.paused = true;
  }
}

/** Promesa de play() que se resuelve o se rechaza a mano. */
function deferred() {
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((_, rej) => (reject = rej));
  return { promise, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

let fallback: ReturnType<typeof vi.fn<(kana: string) => void>>;
let warn: ReturnType<typeof vi.spyOn>;
let cancelSpeech: ReturnType<typeof vi.fn>;

beforeEach(() => {
  FakeAudio.instances = [];
  FakeAudio.playResult = () => Promise.resolve();
  vi.stubGlobal('Audio', FakeAudio);
  cancelSpeech = vi.fn();
  vi.stubGlobal('speechSynthesis', { cancel: cancelSpeech });
  fallback = vi.fn<(kana: string) => void>();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  stopKana();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('playKana', () => {
  it('reproduce /audio/<romaji>.mp3 con el volumen indicado', () => {
    playKana('か', { volume: 0.4, fallback });
    expect(FakeAudio.instances).toHaveLength(1);
    expect(FakeAudio.instances[0]!.src).toBe('/audio/ka.mp3');
    expect(FakeAudio.instances[0]!.volume).toBe(0.4);
    expect(FakeAudio.instances[0]!.paused).toBe(false);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('el katakana usa el audio de su hiragana', () => {
    playKana('ル', { volume: 1, fallback });
    playKana('キャ', { volume: 1, fallback });
    playKana('ヂ', { volume: 1, fallback });
    expect(FakeAudio.instances.map((a) => a.src)).toEqual(['/audio/ru.mp3', '/audio/kya.mp3', '/audio/di.mp3']);
  });

  it('detiene el audio anterior al pulsar otro', () => {
    playKana('か', { volume: 1, fallback });
    playKana('き', { volume: 1, fallback });
    const [first, second] = FakeAudio.instances;
    expect(first!.paused).toBe(true);
    expect(second!.paused).toBe(false);
  });

  it('con volumen 0 no suena nada, pero corta lo anterior', () => {
    playKana('か', { volume: 1, fallback });
    playKana('き', { volume: 0, fallback });
    expect(FakeAudio.instances).toHaveLength(1);
    expect(FakeAudio.instances[0]!.paused).toBe(true);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('si el kana no está en la tabla, usa la voz del navegador y avisa', () => {
    playKana('ゔ', { volume: 1, fallback });
    expect(FakeAudio.instances).toHaveLength(0);
    expect(fallback).toHaveBeenCalledWith('ゔ');
    expect(warn).toHaveBeenCalledOnce();
  });

  it('si el archivo falla, usa la voz del navegador y avisa', async () => {
    FakeAudio.playResult = () => Promise.reject(new Error('NotSupportedError'));
    playKana('カ', { volume: 1, fallback });
    await flush();
    expect(fallback).toHaveBeenCalledWith('カ');
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0]![0])).toContain('/audio/ka.mp3');
  });

  it('cortar un audio porque llega otro no cuenta como fallo', async () => {
    const first = deferred();
    FakeAudio.playResult = () => first.promise;
    playKana('か', { volume: 1, fallback });
    FakeAudio.playResult = () => Promise.resolve();
    playKana('き', { volume: 1, fallback });
    first.reject(new Error('AbortError: play() interrupted by pause()'));
    await flush();
    expect(fallback).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('si sonaba la voz de respaldo, la corta al pulsar otro', () => {
    playKana('ゔ', { volume: 1, fallback });
    expect(cancelSpeech).not.toHaveBeenCalled();
    playKana('か', { volume: 1, fallback });
    expect(cancelSpeech).toHaveBeenCalledOnce();
  });

  it('no toca la voz del navegador si no la usó', () => {
    playKana('か', { volume: 1, fallback });
    playKana('き', { volume: 1, fallback });
    stopKana();
    expect(cancelSpeech).not.toHaveBeenCalled();
  });
});
