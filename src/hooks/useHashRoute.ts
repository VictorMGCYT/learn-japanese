import { useEffect, useState } from 'react';

export type View = 'practicar' | 'estadisticas' | 'respaldo';
const VIEWS: readonly View[] = ['practicar', 'estadisticas', 'respaldo'];

function readHash(): View {
  const name = window.location.hash.replace(/^#\/?/, '');
  return (VIEWS as readonly string[]).includes(name) ? (name as View) : 'practicar';
}

/** Navegación mínima por hash (#/practicar, #/estadisticas, #/respaldo). */
export function useHashRoute(): View {
  const [view, setView] = useState<View>(readHash);
  useEffect(() => {
    const onChange = () => {
      setView(readHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return view;
}
