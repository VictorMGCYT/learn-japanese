import { describe, expect, it } from 'vitest';
import {
  emptyStats,
  masteryScore,
  recordAnswer,
  RESPONSE_TIME_CAP_MS,
  smoothedErrorRate,
  topMistakes,
} from './stats';
import type { KanaStats } from './types';

const stats = (over: Partial<KanaStats>): KanaStats => ({ ...emptyStats(), ...over });

describe('recordAnswer', () => {
  it('un acierto suma intento y racha, y fija el tiempo medio', () => {
    const s = recordAnswer(undefined, { correct: true, responseMs: 1200, at: 1000 });
    expect(s).toEqual({
      attempts: 1,
      errors: 0,
      streak: 1,
      lastSeen: 1000,
      lastError: null,
      avgResponseMs: 1200,
    });
  });

  it('un error reinicia la racha y registra el momento del error', () => {
    const prev = stats({ attempts: 5, streak: 5, avgResponseMs: 900, lastSeen: 10 });
    const s = recordAnswer(prev, { correct: false, responseMs: 3000, at: 2000 });
    expect(s.attempts).toBe(6);
    expect(s.errors).toBe(1);
    expect(s.streak).toBe(0);
    expect(s.lastError).toBe(2000);
    expect(s.lastSeen).toBe(2000);
    expect(s.avgResponseMs).toBe(900); // los errores no tocan el tiempo medio
  });

  it('el tiempo medio es una media móvil exponencial', () => {
    const prev = stats({ attempts: 1, streak: 1, avgResponseMs: 1000 });
    const s = recordAnswer(prev, { correct: true, responseMs: 2000, at: 0 });
    expect(s.avgResponseMs).toBeCloseTo(0.3 * 2000 + 0.7 * 1000);
  });

  it('limita las respuestas muy lentas al tope', () => {
    const s = recordAnswer(undefined, { correct: true, responseMs: 60_000, at: 0 });
    expect(s.avgResponseMs).toBe(RESPONSE_TIME_CAP_MS);
  });

  it('un acierto sin tiempo medible cuenta, pero no altera el tiempo medio', () => {
    const prev = stats({ attempts: 3, streak: 3, avgResponseMs: 1100 });
    const s = recordAnswer(prev, { correct: true, responseMs: null, at: 7 });
    expect(s.attempts).toBe(4);
    expect(s.streak).toBe(4);
    expect(s.avgResponseMs).toBe(1100);
    expect(recordAnswer(undefined, { correct: true, responseMs: null, at: 7 }).avgResponseMs).toBeNull();
  });

  it('no muta la entrada', () => {
    const prev = stats({ attempts: 1 });
    recordAnswer(prev, { correct: false, responseMs: 1, at: 1 });
    expect(prev.attempts).toBe(1);
  });
});

describe('smoothedErrorRate / masteryScore', () => {
  it('un kana nuevo tiene tasa 0.5 y dominio null', () => {
    expect(smoothedErrorRate(undefined)).toBe(0.5);
    expect(masteryScore(undefined)).toBeNull();
    expect(masteryScore(emptyStats())).toBeNull();
  });

  it('el dominio sube con precisión y racha', () => {
    const bad = masteryScore(stats({ attempts: 10, errors: 6, streak: 0 }))!;
    const mid = masteryScore(stats({ attempts: 10, errors: 2, streak: 2 }))!;
    const good = masteryScore(stats({ attempts: 20, errors: 0, streak: 12 }))!;
    expect(bad).toBeLessThan(mid);
    expect(mid).toBeLessThan(good);
    expect(good).toBeGreaterThan(0.9);
    expect(bad).toBeLessThan(0.3);
  });
});

describe('topMistakes', () => {
  it('ordena por tasa de error suavizada, no por errores absolutos', () => {
    const list = topMistakes({
      a: stats({ attempts: 200, errors: 10 }),
      b: stats({ attempts: 8, errors: 6 }),
      c: stats({ attempts: 5, errors: 0 }),
    });
    expect(list.map((x) => x.id)).toEqual(['b', 'a']);
  });

  it('respeta el límite y el filtro', () => {
    const map: Record<string, KanaStats> = {};
    for (let i = 0; i < 15; i++) map[`k${i}`] = stats({ attempts: 10, errors: i + 1 });
    expect(topMistakes(map)).toHaveLength(10);
    expect(topMistakes(map, 10, (id) => id === 'k3').map((x) => x.id)).toEqual(['k3']);
  });
});
