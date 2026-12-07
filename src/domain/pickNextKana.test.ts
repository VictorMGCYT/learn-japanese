import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEIGHT_CONFIG,
  excludedIds,
  kanaWeight,
  pickNextKana,
  weightFactors,
  type Candidate,
} from './pickNextKana';
import { emptyStats } from './stats';
import type { KanaStats } from './types';

const NOW = Date.UTC(2026, 11, 7, 12, 0, 0);
const MIN = 60_000;
const DAY = 86_400_000;

const stats = (over: Partial<KanaStats>): KanaStats => ({ ...emptyStats(), ...over });
const cand = (id: string, romaji = id): Candidate => ({ id, romaji: [romaji] });

/** PRNG determinista (mulberry32) para las pruebas estadísticas. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const w = (c: Candidate, s?: Partial<KanaStats>) =>
  kanaWeight(c, s ? stats(s) : undefined, NOW, DEFAULT_WEIGHT_CONFIG);

describe('kanaWeight', () => {
  it('un kana nuevo pesa 3 con la configuración por defecto', () => {
    expect(w(cand('ka'))).toBeCloseTo(3);
  });

  it('más errores → más peso', () => {
    const base = { attempts: 10, lastSeen: NOW };
    expect(w(cand('ka'), { ...base, errors: 6 })).toBeGreaterThan(w(cand('ka'), { ...base, errors: 1 }));
  });

  it('error reciente → más peso que un error antiguo', () => {
    const base = { attempts: 10, errors: 2, lastSeen: NOW };
    const recent = w(cand('ka'), { ...base, lastError: NOW - 2 * MIN });
    const old = w(cand('ka'), { ...base, lastError: NOW - 3 * 60 * MIN });
    expect(recent).toBeGreaterThan(old);
  });

  it('el efecto del error reciente se reduce a la mitad en 15 minutos', () => {
    const f0 = weightFactors(cand('ka'), stats({ lastError: NOW }), NOW);
    const f15 = weightFactors(cand('ka'), stats({ lastError: NOW - 15 * MIN }), NOW);
    expect(f0.recentError).toBeCloseTo(1);
    expect(f15.recentError).toBeCloseTo(0.5);
  });

  it('respuesta más lenta → más peso', () => {
    const base = { attempts: 10, errors: 1, streak: 3, lastSeen: NOW };
    expect(w(cand('ka'), { ...base, avgResponseMs: 3500 })).toBeGreaterThan(
      w(cand('ka'), { ...base, avgResponseMs: 1000 }),
    );
  });

  it('la lentitud se mide en ms por carácter del romaji canónico + Enter', () => {
    const base = { attempts: 10, errors: 1, streak: 3, lastSeen: NOW };
    // Mismo ritmo por pulsación (500 ms) → mismo peso: «ka»+Enter = 3, «kya»+Enter = 4.
    const ka = w(cand('か', 'ka'), { ...base, avgResponseMs: 1500 });
    const kya = w(cand('きゃ', 'kya'), { ...base, avgResponseMs: 2000 });
    expect(kya).toBeCloseTo(ka);

    // Mismo tiempo total: el yōon (más largo) se considera más rápido → menos peso.
    const ka2 = w(cand('か', 'ka'), { ...base, avgResponseMs: 2400 });
    const kya2 = w(cand('きゃ', 'kya'), { ...base, avgResponseMs: 2400 });
    expect(kya2).toBeLessThan(ka2);

    // Un yōon respondido con agilidad (< 400 ms/pulsación) no recibe penalización por lentitud.
    expect(weightFactors(cand('きゃ', 'kya'), stats({ avgResponseMs: 1500 }), NOW).slowness).toBe(0);
    // El romaji canónico es el primero: 'shi' (3 + Enter = 4), no 'si'.
    expect(
      weightFactors({ id: 'し', romaji: ['shi', 'si'] }, stats({ avgResponseMs: 3000 }), NOW).msPerChar,
    ).toBe(750);
  });

  it('calibración: «ka» en 2 s conserva la lentitud de antes y «a» en 1.3 s queda parecida', () => {
    const slow = (romaji: string, ms: number) =>
      weightFactors(cand(romaji, romaji), stats({ avgResponseMs: ms }), NOW).slowness;
    // Antes (÷ longitud, 600–1800): «ka» 2 s → 1/3.
    expect(slow('ka', 2000)).toBeCloseTo(1 / 3);
    expect(slow('a', 1300)).toBeCloseTo(slow('ka', 2000), 1);
    // Los kana de 2 letras conservan exactamente los extremos de antes: 1.2 s → 0, 3.6 s → 1.
    expect(slow('ka', 1200)).toBe(0);
    expect(slow('ka', 3600)).toBe(1);
    // Una vocal ya no se penaliza por ser corta: «a» en 0.8 s → 0.
    expect(slow('a', 800)).toBe(0);
  });

  it('racha alta → menos peso', () => {
    const base = { attempts: 20, errors: 1, lastSeen: NOW };
    expect(w(cand('ka'), { ...base, streak: 12 })).toBeLessThan(w(cand('ka'), { ...base, streak: 2 }));
  });

  it('olvido: un kana no visto en una semana pesa más que uno visto hoy', () => {
    const base = { attempts: 20, errors: 1, streak: 15 };
    const today = w(cand('ka'), { ...base, lastSeen: NOW - 10 * MIN });
    const week = w(cand('ka'), { ...base, lastSeen: NOW - 7 * DAY });
    const month = w(cand('ka'), { ...base, lastSeen: NOW - 30 * DAY });
    expect(week).toBeGreaterThan(today);
    expect(week).toBeCloseTo(month); // satura a los 7 días
  });

  it('nunca baja del peso mínimo', () => {
    const config = { ...DEFAULT_WEIGHT_CONFIG, streakWeight: 1000 };
    expect(kanaWeight(cand('ka'), stats({ attempts: 99, streak: 15, lastSeen: NOW }), NOW, config)).toBe(
      config.minWeight,
    );
  });
});

describe('excludedIds', () => {
  it('con 5 o más candidatos excluye los últimos 3', () => {
    expect([...excludedIds(5, ['a', 'b', 'c', 'd', 'e'])].sort()).toEqual(['c', 'd', 'e']);
  });

  it('con menos de 5 candidatos excluye solo el anterior', () => {
    expect([...excludedIds(4, ['a', 'b', 'c', 'd'])]).toEqual(['d']);
  });

  it('es configurable', () => {
    const cfg = { ...DEFAULT_WEIGHT_CONFIG, recentExclusionCount: 2, recentExclusionMinCandidates: 3 };
    expect([...excludedIds(3, ['a', 'b', 'c'], cfg)].sort()).toEqual(['b', 'c']);
    expect([...excludedIds(2, ['a', 'b', 'c'], cfg)]).toEqual(['c']);
  });

  it('siempre excluye al menos el anterior, aunque la cuenta sea 0', () => {
    const cfg = { ...DEFAULT_WEIGHT_CONFIG, recentExclusionCount: 0 };
    expect([...excludedIds(10, ['a', 'b'], cfg)]).toEqual(['b']);
  });
});

describe('pickNextKana', () => {
  const five = ['a', 'b', 'c', 'd', 'e'].map((id) => cand(id));

  it('devuelve null sin candidatos', () => {
    expect(pickNextKana([], {}, { now: NOW })).toBeNull();
  });

  it('con un solo candidato lo devuelve aunque sea el anterior', () => {
    expect(pickNextKana([cand('a')], {}, { now: NOW, history: ['a'] })).toBe('a');
  });

  it('nunca repite el anterior (2–4 candidatos)', () => {
    const rnd = seeded(1);
    for (const n of [2, 3, 4]) {
      const cs = five.slice(0, n);
      for (let i = 0; i < 2000; i++) {
        const last = cs[i % n]!.id;
        expect(pickNextKana(cs, {}, { now: NOW, history: [last], random: rnd })).not.toBe(last);
      }
    }
  });

  it('con 4 candidatos, los mostrados antes del anterior sí pueden salir', () => {
    const cs = five.slice(0, 4); // a b c d
    const seen = new Set<string>();
    const rnd = seeded(2);
    for (let i = 0; i < 2000; i++) {
      seen.add(pickNextKana(cs, {}, { now: NOW, history: ['a', 'b', 'c'], random: rnd })!);
    }
    expect(seen).toEqual(new Set(['a', 'b', 'd']));
  });

  it('con 5 o más candidatos nunca devuelve ninguno de los últimos 3', () => {
    const rnd = seeded(3);
    // Los excluidos son además los de más peso, para que la exclusión se note.
    const st = {
      c: stats({ attempts: 10, errors: 9, lastError: NOW }),
      d: stats({ attempts: 10, errors: 9, lastError: NOW }),
      e: stats({ attempts: 10, errors: 9, lastError: NOW }),
    };
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      const id = pickNextKana(five, st, { now: NOW, history: ['a', 'c', 'd', 'e'], random: rnd })!;
      seen.add(id);
    }
    expect(seen).toEqual(new Set(['a', 'b']));
  });

  it('la exclusión de los últimos 3 respeta WeightConfig', () => {
    const rnd = seeded(4);
    const seen = new Set<string>();
    for (let i = 0; i < 3000; i++) {
      seen.add(
        pickNextKana(five, {}, {
          now: NOW,
          history: ['c', 'd', 'e'],
          random: rnd,
          config: { recentExclusionMinCandidates: 6 }, // 5 < 6 → solo se excluye 'e'
        })!,
      );
    }
    expect(seen).toEqual(new Set(['a', 'b', 'c', 'd']));
  });

  it('es determinista con una fuente aleatoria fija', () => {
    const run = () => {
      const rnd = seeded(42);
      const history: string[] = [];
      for (let i = 0; i < 50; i++) history.push(pickNextKana(five, {}, { now: NOW, history, random: rnd })!);
      return history;
    };
    expect(run()).toEqual(run());
    expect(pickNextKana(five, {}, { now: NOW, random: () => 0 })).toBe('a');
    expect(pickNextKana(five, {}, { now: NOW, random: () => 0.999999 })).toBe('e');
  });

  it('la frecuencia sigue al peso y los dominados siguen apareciendo', () => {
    const cs = ['new', 'weak', 'mastered1', 'mastered2', 'mastered3'].map((id) => cand(id, 'ka'));
    const st: Record<string, KanaStats> = {
      weak: stats({ attempts: 10, errors: 5, lastSeen: NOW, lastError: NOW - 2 * MIN, avgResponseMs: 4000 }),
      mastered1: stats({ attempts: 30, errors: 1, streak: 15, lastSeen: NOW, lastError: NOW - 30 * DAY, avgResponseMs: 900 }),
      mastered2: stats({ attempts: 30, errors: 1, streak: 15, lastSeen: NOW, lastError: NOW - 30 * DAY, avgResponseMs: 900 }),
      mastered3: stats({ attempts: 30, errors: 1, streak: 15, lastSeen: NOW, lastError: NOW - 30 * DAY, avgResponseMs: 900 }),
    };
    const weights = Object.fromEntries(cs.map((c) => [c.id, kanaWeight(c, st[c.id], NOW)]));
    const total = Object.values(weights).reduce((a, b) => a + b, 0);

    const N = 20_000;
    const counts: Record<string, number> = {};
    const rnd = seeded(7);
    for (let i = 0; i < N; i++) {
      const id = pickNextKana(cs, st, { now: NOW, random: rnd })!; // sin historial: sin exclusiones
      counts[id] = (counts[id] ?? 0) + 1;
    }

    for (const c of cs) {
      expect((counts[c.id] ?? 0) / N).toBeCloseTo(weights[c.id]! / total, 1);
    }
    expect(counts.weak!).toBeGreaterThan(counts.new!);
    expect(counts.new!).toBeGreaterThan(counts.mastered1!);
    expect(counts.mastered1!).toBeGreaterThan(0);
  });
});
