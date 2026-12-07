import { describe, expect, it } from 'vitest';
import { addAnswer, finishSession, pauseSession, remainingMs, resumeSession, startSession } from './session';

const T0 = 1_000_000;
const MIN = 60_000;

describe('sesión con tiempo', () => {
  it('la cuenta atrás no baja mientras está en pausa', () => {
    const s = pauseSession(startSession(10, T0), T0 + 2 * MIN);
    expect(remainingMs(s, T0 + 2 * MIN)).toBe(8 * MIN);
    expect(remainingMs(s, T0 + 30 * MIN)).toBe(8 * MIN);
  });

  it('al reanudar, el final se desplaza lo que duró la pausa', () => {
    let s = startSession(10, T0);
    s = pauseSession(s, T0 + 2 * MIN);
    s = resumeSession(s, T0 + 7 * MIN); // 5 min oculta
    expect(s.endsAt).toBe(T0 + 15 * MIN);
    expect(remainingMs(s, T0 + 7 * MIN)).toBe(8 * MIN);
  });

  it('pausar y reanudar son idempotentes', () => {
    let s = startSession(10, T0);
    s = pauseSession(s, T0 + MIN);
    s = pauseSession(s, T0 + 3 * MIN); // segundo "hidden": no cambia el inicio de la pausa
    expect(s.pausedAt).toBe(T0 + MIN);
    s = resumeSession(s, T0 + 4 * MIN);
    expect(resumeSession(s, T0 + 9 * MIN)).toBe(s);
  });

  it('la duración registrada excluye las pausas', () => {
    let s = startSession(10, T0);
    s = pauseSession(s, T0 + 2 * MIN);
    s = resumeSession(s, T0 + 7 * MIN);
    expect(finishSession(s, T0 + 9 * MIN).durationMs).toBe(4 * MIN);
    // Agotada: 10 min activos aunque haya pasado más tiempo real.
    expect(finishSession(s, T0 + 60 * MIN).durationMs).toBe(10 * MIN);
  });

  it('el tiempo medio solo usa las respuestas con tiempo medido', () => {
    let s = startSession(5, T0);
    s = addAnswer(s, 'あ', true, 1000);
    s = addAnswer(s, 'い', false, null);
    s = addAnswer(s, 'う', true, 3000);
    const r = finishSession(s, T0 + MIN);
    expect(r.avgResponseMs).toBe(2000);
    expect(r.correct).toBe(2);
    expect(r.mistakes).toEqual({ い: 1 });
  });
});
