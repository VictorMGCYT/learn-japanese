import type { KanaStats } from './types';

/** Tope por respuesta para el promedio: una pausa larga no debe distorsionarlo. */
export const RESPONSE_TIME_CAP_MS = 10_000;
/** Peso de la respuesta nueva en la media móvil exponencial. */
export const RESPONSE_TIME_EMA_ALPHA = 0.3;
/** masteryScore a partir del cual un kana se considera dominado. */
export const MASTERED_THRESHOLD = 0.8;

export interface AnswerResult {
  correct: boolean;
  /** null si no se pudo medir con fiabilidad (p. ej. el primer kana tras volver a la pestaña). */
  responseMs: number | null;
  /** epoch ms */
  at: number;
}

export function emptyStats(): KanaStats {
  return {
    attempts: 0,
    errors: 0,
    streak: 0,
    lastSeen: null,
    lastError: null,
    avgResponseMs: null,
  };
}

/** Devuelve las estadísticas actualizadas tras una respuesta (no muta la entrada). */
export function recordAnswer(prev: KanaStats | undefined, answer: AnswerResult): KanaStats {
  const s = prev ?? emptyStats();
  const responseMs =
    answer.responseMs === null ? null : Math.min(Math.max(answer.responseMs, 0), RESPONSE_TIME_CAP_MS);

  if (!answer.correct) {
    return {
      ...s,
      attempts: s.attempts + 1,
      errors: s.errors + 1,
      streak: 0,
      lastSeen: answer.at,
      lastError: answer.at,
    };
  }

  const avgResponseMs =
    responseMs === null
      ? s.avgResponseMs
      : s.avgResponseMs === null
        ? responseMs
        : RESPONSE_TIME_EMA_ALPHA * responseMs + (1 - RESPONSE_TIME_EMA_ALPHA) * s.avgResponseMs;

  return {
    ...s,
    attempts: s.attempts + 1,
    streak: s.streak + 1,
    lastSeen: answer.at,
    avgResponseMs,
  };
}

/**
 * Tasa de error suavizada (Laplace): (errores + 1) / (intentos + 2).
 * Un kana nunca visto vale 0.5; 1 fallo en 1 intento vale 0.67, no 1.
 */
export function smoothedErrorRate(s: KanaStats | undefined): number {
  const attempts = s?.attempts ?? 0;
  const errors = s?.errors ?? 0;
  return (errors + 1) / (attempts + 2);
}

/**
 * Dominio de 0 (lo fallo mucho) a 1 (dominado). null si nunca se ha practicado.
 * Combina precisión histórica (60 %) y racha actual (40 %, saturada en 8).
 */
export function masteryScore(s: KanaStats | undefined): number | null {
  if (!s || s.attempts === 0) return null;
  const accuracy = 1 - smoothedErrorRate(s);
  const streak = Math.min(s.streak, 8) / 8;
  return 0.6 * accuracy + 0.4 * streak;
}

export interface MistakeEntry {
  id: string;
  stats: KanaStats;
  errorRate: number;
}

/**
 * Los kana que más fallas: ordenados por tasa de error suavizada
 * (6/8 queda por encima de 10/200), desempate por nº de errores.
 */
export function topMistakes(
  statsById: Record<string, KanaStats>,
  limit = 10,
  filter?: (id: string) => boolean,
): MistakeEntry[] {
  return Object.entries(statsById)
    .filter(([id, s]) => s.errors > 0 && (!filter || filter(id)))
    .map(([id, s]) => ({ id, stats: s, errorRate: smoothedErrorRate(s) }))
    .sort((a, b) => b.errorRate - a.errorRate || b.stats.errors - a.stats.errors)
    .slice(0, limit);
}
