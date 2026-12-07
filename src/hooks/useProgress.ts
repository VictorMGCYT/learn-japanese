import { useSyncExternalStore } from 'react';
import { recordAnswer, type AnswerResult } from '../domain/stats';
import type { KanaStats, ProgressData, SessionRecord, Settings } from '../domain/types';
import { defaultProgress, loadProgress, saveProgress } from '../storage';

/**
 * Store mínimo del progreso: estado en memoria + guardado inmediato en cada cambio.
 * getState() es síncrono, así la práctica puede elegir el siguiente kana con las
 * estadísticas recién actualizadas.
 */
let state: ProgressData = loadProgress();
const listeners = new Set<() => void>();

function setState(update: (prev: ProgressData) => ProgressData): void {
  const next = update(state);
  if (next === state) return;
  state = next;
  saveProgress(state);
  listeners.forEach((l) => l());
}

export const progressStore = {
  getState: (): ProgressData => state,

  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Registra una respuesta y devuelve el mapa de estadísticas actualizado. */
  recordAnswer(kanaId: string, answer: AnswerResult): Record<string, KanaStats> {
    setState((p) => ({
      ...p,
      kanaStats: { ...p.kanaStats, [kanaId]: recordAnswer(p.kanaStats[kanaId], answer) },
    }));
    return state.kanaStats;
  },

  /** Marca o desmarca un conjunto de filas. */
  setRowsSelected(rowIds: readonly string[], selected: boolean): void {
    setState((p) => {
      const set = new Set(p.selectedRows);
      for (const id of rowIds) {
        if (selected) set.add(id);
        else set.delete(id);
      }
      return { ...p, selectedRows: [...set] };
    });
  },

  toggleRow(rowId: string): void {
    const selected = state.selectedRows.includes(rowId);
    progressStore.setRowsSelected([rowId], !selected);
  },

  updateSettings(patch: Partial<Settings>): void {
    setState((p) => ({ ...p, settings: { ...p.settings, ...patch } }));
  },

  addSession(session: SessionRecord): void {
    setState((p) => ({ ...p, sessions: [...p.sessions, session] }));
  },

  /** Reemplaza todo el progreso (importar). */
  replace(data: ProgressData): void {
    setState(() => data);
  },

  /** Borra estadísticas y sesiones; conserva la selección y los ajustes. */
  resetStats(): void {
    setState((p) => ({ ...defaultProgress(), selectedRows: p.selectedRows, settings: p.settings }));
  },
};

export function useProgress(): ProgressData {
  return useSyncExternalStore(progressStore.subscribe, progressStore.getState);
}
