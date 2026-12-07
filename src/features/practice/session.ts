import type { SessionRecord } from '../../domain/types';
import { RESPONSE_TIME_CAP_MS } from '../../domain/stats';

/** Sesión en curso (en memoria; al terminar se guarda como SessionRecord). */
export interface ActiveSession {
  id: string;
  startedAt: number;
  endsAt: number;
  correct: number;
  wrong: number;
  mistakes: Record<string, number>;
  totalResponseMs: number;
  /** Respuestas con tiempo medido (las demás no entran en el promedio). */
  timedAnswers: number;
  /** epoch ms en que se pausó (pestaña oculta); null si está corriendo. */
  pausedAt: number | null;
  /** Tiempo total en pausa, para que no cuente como duración de la sesión. */
  pausedMs: number;
}

export interface SessionSummaryData extends SessionRecord {
  avgResponseMs: number | null;
}

/** Id sin crypto.randomUUID (no existe fuera de contextos seguros, p. ej. http://192.168.x.x desde el móvil). */
function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function startSession(minutes: number, now = Date.now()): ActiveSession {
  return {
    id: makeId(),
    startedAt: now,
    endsAt: now + minutes * 60_000,
    correct: 0,
    wrong: 0,
    mistakes: {},
    totalResponseMs: 0,
    timedAnswers: 0,
    pausedAt: null,
    pausedMs: 0,
  };
}

/** Congela la cuenta atrás (idempotente). */
export function pauseSession(s: ActiveSession, now = Date.now()): ActiveSession {
  return s.pausedAt !== null ? s : { ...s, pausedAt: now };
}

/** Reanuda la cuenta atrás: el final se desplaza lo que duró la pausa (idempotente). */
export function resumeSession(s: ActiveSession, now = Date.now()): ActiveSession {
  if (s.pausedAt === null) return s;
  const paused = Math.max(0, now - s.pausedAt);
  return { ...s, pausedAt: null, endsAt: s.endsAt + paused, pausedMs: s.pausedMs + paused };
}

/** Tiempo restante; mientras está en pausa no baja. */
export function remainingMs(s: ActiveSession, now = Date.now()): number {
  return Math.max(0, s.endsAt - (s.pausedAt ?? now));
}

export function addAnswer(
  s: ActiveSession,
  kanaId: string,
  correct: boolean,
  responseMs: number | null,
): ActiveSession {
  return {
    ...s,
    correct: s.correct + (correct ? 1 : 0),
    wrong: s.wrong + (correct ? 0 : 1),
    mistakes: correct ? s.mistakes : { ...s.mistakes, [kanaId]: (s.mistakes[kanaId] ?? 0) + 1 },
    totalResponseMs: s.totalResponseMs + (responseMs === null ? 0 : Math.min(responseMs, RESPONSE_TIME_CAP_MS)),
    timedAnswers: s.timedAnswers + (responseMs === null ? 0 : 1),
  };
}

export function finishSession(s: ActiveSession, now = Date.now()): SessionSummaryData {
  const end = Math.min(s.pausedAt ?? now, s.endsAt);
  return {
    id: s.id,
    startedAt: s.startedAt,
    // Tiempo activo: sin las pausas.
    durationMs: Math.max(0, end - s.startedAt - s.pausedMs),
    correct: s.correct,
    wrong: s.wrong,
    mistakes: s.mistakes,
    avgResponseMs: s.timedAnswers > 0 ? s.totalResponseMs / s.timedAnswers : null,
  };
}
