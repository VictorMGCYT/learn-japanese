import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Cuenta atrás hasta `endsAt` (epoch ms). Se basa en el reloj, no en contar ticks,
 * así sigue siendo exacta aunque el navegador ralentice la pestaña en segundo plano.
 * Llama a `onFinish` una sola vez al llegar a 0.
 */
export function useCountdown(endsAt: number | null, onFinish: () => void): number {
  const [remaining, setRemaining] = useState(() => (endsAt ? Math.max(0, endsAt - Date.now()) : 0));
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });

  // Layout effect: al cambiar endsAt (p. ej. al reanudar tras una pausa) se recalcula antes de
  // pintar, sin mostrar un valor viejo durante un fotograma.
  useLayoutEffect(() => {
    if (endsAt === null) {
      setRemaining(0);
      return;
    }
    let done = false;
    const tick = () => {
      const left = Math.max(0, endsAt - Date.now());
      setRemaining(left);
      if (left === 0 && !done) {
        done = true;
        onFinishRef.current();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [endsAt]);

  return remaining;
}

/** '7 s', '5 min', '4 min 32 s' */
export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} s`;
  return s === 0 ? `${m} min` : `${m} min ${s} s`;
}

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
