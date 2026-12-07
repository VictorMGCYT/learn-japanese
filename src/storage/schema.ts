import { DEFAULT_SELECTED_ROWS, ROW_BY_ID } from '../data/kana';
import type { KanaStats, ProgressData, SessionRecord, Settings } from '../domain/types';

export const SCHEMA_VERSION = 1;

export class ProgressFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProgressFormatError';
  }
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  volume: 0.5,
  autoPlayAudio: true,
  autoAdvance: false,
  sessionMinutes: 10,
  selectorTab: 'hiragana',
};

export function defaultProgress(): ProgressData {
  return {
    schemaVersion: SCHEMA_VERSION,
    selectedRows: [...DEFAULT_SELECTED_ROWS],
    kanaStats: {},
    sessions: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

// ── Validación tolerante: se descarta lo inválido y se completa con valores por defecto ──

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);

function parseKanaStats(v: unknown): KanaStats | null {
  if (!isObj(v) || !isNum(v.attempts) || !isNum(v.errors)) return null;
  return {
    attempts: Math.max(0, Math.floor(v.attempts)),
    errors: Math.max(0, Math.floor(v.errors)),
    streak: isNum(v.streak) ? Math.max(0, Math.floor(v.streak)) : 0,
    lastSeen: numOrNull(v.lastSeen),
    lastError: numOrNull(v.lastError),
    avgResponseMs: numOrNull(v.avgResponseMs),
  };
}

function parseSession(v: unknown): SessionRecord | null {
  if (!isObj(v) || typeof v.id !== 'string' || !isNum(v.startedAt)) return null;
  const mistakes: Record<string, number> = {};
  if (isObj(v.mistakes)) {
    for (const [k, n] of Object.entries(v.mistakes)) if (isNum(n)) mistakes[k] = n;
  }
  return {
    id: v.id,
    startedAt: v.startedAt,
    durationMs: isNum(v.durationMs) ? v.durationMs : 0,
    correct: isNum(v.correct) ? v.correct : 0,
    wrong: isNum(v.wrong) ? v.wrong : 0,
    mistakes,
  };
}

function parseSettings(v: unknown): Settings {
  const s = isObj(v) ? v : {};
  const d = DEFAULT_SETTINGS;
  return {
    volume: isNum(s.volume) ? Math.min(1, Math.max(0, s.volume)) : d.volume,
    autoPlayAudio: typeof s.autoPlayAudio === 'boolean' ? s.autoPlayAudio : d.autoPlayAudio,
    autoAdvance: typeof s.autoAdvance === 'boolean' ? s.autoAdvance : d.autoAdvance,
    sessionMinutes:
      isNum(s.sessionMinutes) && s.sessionMinutes >= 1 ? Math.min(180, Math.round(s.sessionMinutes)) : d.sessionMinutes,
    selectorTab: s.selectorTab === 'katakana' ? 'katakana' : 'hiragana',
  };
}

/**
 * Convierte datos desconocidos (localStorage o archivo importado) en un ProgressData válido.
 * Lanza ProgressFormatError si no parecen datos de esta app.
 */
export function parseProgress(raw: unknown): ProgressData {
  if (!isObj(raw)) throw new ProgressFormatError('El archivo no contiene un objeto JSON válido.');

  const version = raw.schemaVersion;
  if (!isNum(version)) throw new ProgressFormatError('No parece un respaldo de esta app (falta schemaVersion).');
  if (version > SCHEMA_VERSION) {
    throw new ProgressFormatError(
      `Este respaldo es de una versión más nueva de la app (v${version}); esta versión entiende hasta la v${SCHEMA_VERSION}.`,
    );
  }
  // Aquí irán las migraciones: if (version === 1) raw = migrateV1toV2(raw) …

  const kanaStats: Record<string, KanaStats> = {};
  if (isObj(raw.kanaStats)) {
    for (const [id, v] of Object.entries(raw.kanaStats)) {
      const s = parseKanaStats(v);
      if (s) kanaStats[id] = s;
    }
  }

  const selectedRows = Array.isArray(raw.selectedRows)
    ? raw.selectedRows.filter((r): r is string => typeof r === 'string' && ROW_BY_ID.has(r))
    : [...DEFAULT_SELECTED_ROWS];

  const sessions = Array.isArray(raw.sessions)
    ? raw.sessions.map(parseSession).filter((s): s is SessionRecord => s !== null)
    : [];

  return {
    schemaVersion: SCHEMA_VERSION,
    selectedRows: [...new Set(selectedRows)],
    kanaStats,
    sessions,
    settings: parseSettings(raw.settings),
  };
}

// ── Formato de exportación ──

export interface ExportFile {
  app: 'japones';
  exportedAt: string;
  data: ProgressData;
}

export function serializeExport(data: ProgressData, now = new Date()): string {
  const file: ExportFile = { app: 'japones', exportedAt: now.toISOString(), data };
  return JSON.stringify(file, null, 2);
}

/** Acepta el archivo exportado ({ app, data }) o un ProgressData suelto. */
export function parseImport(json: string): ProgressData {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new ProgressFormatError('El archivo no es un JSON válido.');
  }
  if (isObj(raw) && raw.app === 'japones' && 'data' in raw) return parseProgress(raw.data);
  return parseProgress(raw);
}
