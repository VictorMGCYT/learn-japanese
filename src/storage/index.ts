/**
 * Único punto de acceso a la persistencia. El resto de la app solo usa estas funciones,
 * así cambiar localStorage por IndexedDB (u otra cosa) es escribir otro adaptador.
 */
import type { ProgressData } from '../domain/types';
import { localStorageAdapter } from './localStorageAdapter';
import { defaultProgress, parseImport, parseProgress, serializeExport } from './schema';

export interface StorageAdapter {
  /** Datos guardados ya parseados como JSON, o null si no hay nada. Puede lanzar si están corruptos. */
  load(): unknown;
  /** Texto bruto guardado (para hacer copia si está corrupto). */
  loadRaw(): string | null;
  save(data: ProgressData): void;
  /** Guarda aparte un contenido que no se pudo leer, para no perderlo. */
  backupRaw(text: string): void;
}

let adapter: StorageAdapter = localStorageAdapter;

export function setStorageAdapter(next: StorageAdapter): void {
  adapter = next;
}

/** Nunca lanza: si los datos guardados están dañados, los aparta y empieza de cero. */
export function loadProgress(): ProgressData {
  try {
    const raw = adapter.load();
    return raw === null ? defaultProgress() : parseProgress(raw);
  } catch (err) {
    console.error('[storage] No se pudo leer el progreso guardado; se guarda una copia aparte.', err);
    try {
      const text = adapter.loadRaw();
      if (text) adapter.backupRaw(text);
    } catch {
      /* sin espacio o sin acceso: no hay más que hacer */
    }
    return defaultProgress();
  }
}

export function saveProgress(data: ProgressData): boolean {
  try {
    adapter.save(data);
    return true;
  } catch (err) {
    console.error('[storage] No se pudo guardar el progreso.', err);
    return false;
  }
}

export function exportProgress(data: ProgressData): string {
  return serializeExport(data);
}

/** Lanza ProgressFormatError con un mensaje legible si el archivo no es válido. */
export function importProgress(json: string): ProgressData {
  return parseImport(json);
}

export { defaultProgress, ProgressFormatError } from './schema';
