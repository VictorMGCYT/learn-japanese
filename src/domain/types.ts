// ── Contenido estático ──────────────────────────────────────────────

export type Script = 'hiragana' | 'katakana';
export type KanaGroup = 'basic' | 'dakuten' | 'yoon' | 'yoonDakuten';

export interface Kana {
  /** El propio carácter ('し', 'キャ'): único y estable, es la clave de las estadísticas. */
  id: string;
  script: Script;
  group: KanaGroup;
  /** Fila del silabario (columna con checkbox en el selector). */
  rowId: string;
  /** Romanizaciones aceptadas. La [0] es la canónica (Hepburn), la que se muestra al fallar. */
  romaji: readonly string[];
}

export interface KanaRow {
  /** 'h-basic-k', 'k-yoon-sh'… */
  id: string;
  script: Script;
  group: KanaGroup;
  kanaIds: readonly string[];
}

// ── Progreso persistido ─────────────────────────────────────────────

export interface KanaStats {
  attempts: number;
  errors: number;
  /** Aciertos consecutivos; vuelve a 0 al fallar. */
  streak: number;
  /** epoch ms */
  lastSeen: number | null;
  lastError: number | null;
  /** Media móvil exponencial del tiempo de respuesta, solo en aciertos. */
  avgResponseMs: number | null;
}

export interface SessionRecord {
  id: string;
  startedAt: number;
  durationMs: number;
  correct: number;
  wrong: number;
  /** kanaId → nº de errores en la sesión */
  mistakes: Record<string, number>;
}

export interface Settings {
  /** 0–1 */
  volume: number;
  /** Pronunciar el kana cuando fallas (junto con la respuesta correcta). */
  autoPlayAudio: boolean;
  /** Aceptar sin Enter en cuanto la respuesta coincide con una variante válida. */
  autoAdvance: boolean;
  sessionMinutes: number;
  selectorTab: Script;
}

export interface ProgressData {
  schemaVersion: 1;
  /** KanaRow.id seleccionados */
  selectedRows: string[];
  /** clave = Kana.id */
  kanaStats: Record<string, KanaStats>;
  sessions: SessionRecord[];
  settings: Settings;
}
