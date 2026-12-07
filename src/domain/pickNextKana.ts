import type { Kana, KanaStats } from './types';
import { smoothedErrorRate } from './stats';

/**
 * Coeficientes del algoritmo de repetición. Todos los ajustes en un solo sitio.
 *
 *          (1 + errorRateWeight·tasaError) · (1 + recentErrorWeight·errorReciente)
 *        · (1 + slownessWeight·lentitud)   · (1 + forgettingWeight·olvido)
 * peso = ───────────────────────────────────────────────────────────────────────
 *                        1 + streakWeight·min(racha, streakCap)
 *
 * peso = max(peso, minWeight)
 */
export interface WeightConfig {
  errorRateWeight: number;
  recentErrorWeight: number;
  /** Minutos para que el efecto de un error reciente se reduzca a la mitad. */
  recentErrorHalfLifeMin: number;
  slownessWeight: number;
  /**
   * ms por carácter a partir de los cuales empieza a contar como lento. Los caracteres son los del
   * romaji canónico + 1 por el Enter: «ka» = 3, «a» = 2, «kya» = 4.
   */
  fastMsPerChar: number;
  /** ms por carácter (mismo conteo) con los que la lentitud llega a su máximo. */
  slowMsPerChar: number;
  forgettingWeight: number;
  /** Días sin ver un kana para que el factor de olvido llegue a su máximo. */
  forgettingFullDays: number;
  streakWeight: number;
  streakCap: number;
  /** Peso mínimo: ningún kana desaparece del todo. */
  minWeight: number;
  /** Cuántos de los últimos kana mostrados se excluyen… */
  recentExclusionCount: number;
  /** …siempre que haya al menos este número de candidatos. Si hay menos, solo se excluye el anterior. */
  recentExclusionMinCandidates: number;
}

export const DEFAULT_WEIGHT_CONFIG: Readonly<WeightConfig> = {
  errorRateWeight: 4,
  recentErrorWeight: 3,
  recentErrorHalfLifeMin: 15,
  slownessWeight: 1.5,
  // Con 400–1200, los kana de 2 letras conservan la escala anterior (1.2 s → 0, 3.6 s → 1):
  // «ka» en 2 s ≈ 0.33 y «a» en 1.3 s ≈ 0.31.
  fastMsPerChar: 400,
  slowMsPerChar: 1200,
  forgettingWeight: 1,
  forgettingFullDays: 7,
  streakWeight: 0.4,
  streakCap: 15,
  minWeight: 0.05,
  recentExclusionCount: 3,
  recentExclusionMinCandidates: 5,
};

/** Lo mínimo que el algoritmo necesita de un kana. */
export type Candidate = Pick<Kana, 'id' | 'romaji'>;

export interface PickContext {
  /** epoch ms */
  now: number;
  /** Ids mostrados recientemente, el más reciente al final. */
  history?: readonly string[];
  /** Fuente de aleatoriedad en [0, 1). Inyectable para tests deterministas. */
  random?: () => number;
  config?: Partial<WeightConfig>;
}

const MINUTE = 60_000;
const DAY = 86_400_000;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Factores individuales (0–1), expuestos para tests y depuración. */
export function weightFactors(
  candidate: Candidate,
  stats: KanaStats | undefined,
  now: number,
  config: WeightConfig = DEFAULT_WEIGHT_CONFIG,
) {
  const errorRate = smoothedErrorRate(stats);

  const recentError =
    stats?.lastError != null
      ? Math.pow(0.5, Math.max(0, now - stats.lastError) / MINUTE / config.recentErrorHalfLifeMin)
      : 0;

  // Lentitud normalizada por lo que hay que teclear (romaji canónico + Enter), para no
  // penalizar a los yōon por ser largos ni a las vocales por ser cortas.
  const keystrokes = (candidate.romaji[0]?.length ?? 1) + 1;
  const msPerChar = stats?.avgResponseMs != null ? stats.avgResponseMs / keystrokes : null;
  const slowness =
    msPerChar !== null
      ? clamp01((msPerChar - config.fastMsPerChar) / (config.slowMsPerChar - config.fastMsPerChar))
      : 0;

  const forgetting =
    stats?.lastSeen != null
      ? clamp01(Math.max(0, now - stats.lastSeen) / DAY / config.forgettingFullDays)
      : 0;

  const streak = Math.min(stats?.streak ?? 0, config.streakCap);

  return { errorRate, recentError, slowness, msPerChar, forgetting, streak };
}

/** Peso de un kana sin tener en cuenta las exclusiones por historial. */
export function kanaWeight(
  candidate: Candidate,
  stats: KanaStats | undefined,
  now: number,
  config: WeightConfig = DEFAULT_WEIGHT_CONFIG,
): number {
  const f = weightFactors(candidate, stats, now, config);
  const numerator =
    (1 + config.errorRateWeight * f.errorRate) *
    (1 + config.recentErrorWeight * f.recentError) *
    (1 + config.slownessWeight * f.slowness) *
    (1 + config.forgettingWeight * f.forgetting);
  const denominator = 1 + config.streakWeight * f.streak;
  return Math.max(numerator / denominator, config.minWeight);
}

/**
 * Ids que no pueden salir ahora: los últimos `recentExclusionCount` mostrados si hay
 * al menos `recentExclusionMinCandidates` candidatos; si no, solo el anterior.
 */
export function excludedIds(
  candidateCount: number,
  history: readonly string[],
  config: WeightConfig = DEFAULT_WEIGHT_CONFIG,
): Set<string> {
  const n =
    candidateCount >= config.recentExclusionMinCandidates
      ? Math.max(1, config.recentExclusionCount)
      : 1;
  return new Set(history.slice(-n));
}

/**
 * Elige el siguiente kana por selección ponderada (ruleta).
 * Devuelve null si no hay candidatos. Nunca repite el anterior salvo que sea el único.
 */
export function pickNextKana(
  candidates: readonly Candidate[],
  stats: Readonly<Record<string, KanaStats | undefined>>,
  ctx: PickContext,
): string | null {
  if (candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0]!.id;

  const config: WeightConfig = { ...DEFAULT_WEIGHT_CONFIG, ...ctx.config };
  const random = ctx.random ?? Math.random;
  const excluded = excludedIds(candidates.length, ctx.history ?? [], config);

  let eligible = candidates.filter((c) => !excluded.has(c.id));
  if (eligible.length === 0) eligible = [...candidates]; // red de seguridad

  const weights = eligible.map((c) => kanaWeight(c, stats[c.id], ctx.now, config));
  const total = weights.reduce((a, b) => a + b, 0);

  let r = random() * total;
  for (let i = 0; i < eligible.length; i++) {
    r -= weights[i]!;
    if (r < 0) return eligible[i]!.id;
  }
  return eligible[eligible.length - 1]!.id;
}
