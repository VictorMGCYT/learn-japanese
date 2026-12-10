import type { Kana, KanaGroup, KanaRow, Script } from '../domain/types';

/**
 * Definición de las filas en hiragana. El katakana se genera desplazando
 * el punto de código (U+3041… → U+30A1…), así ambas tablas no se desincronizan.
 * Cada entrada: [carácter, ...romaji aceptados] (el primero es el canónico).
 */
type RowDef = { key: string; kana: [string, ...string[]][] };

const HIRAGANA_ROWS: Record<KanaGroup, RowDef[]> = {
  basic: [
    { key: 'a', kana: [['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o']] },
    { key: 'k', kana: [['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko']] },
    { key: 's', kana: [['さ', 'sa'], ['し', 'shi', 'si'], ['す', 'su'], ['せ', 'se'], ['そ', 'so']] },
    { key: 't', kana: [['た', 'ta'], ['ち', 'chi', 'ti'], ['つ', 'tsu', 'tu'], ['て', 'te'], ['と', 'to']] },
    { key: 'n', kana: [['な', 'na'], ['に', 'ni'], ['ぬ', 'nu'], ['ね', 'ne'], ['の', 'no']] },
    { key: 'h', kana: [['は', 'ha'], ['ひ', 'hi'], ['ふ', 'fu', 'hu'], ['へ', 'he'], ['ほ', 'ho']] },
    { key: 'm', kana: [['ま', 'ma'], ['み', 'mi'], ['む', 'mu'], ['め', 'me'], ['も', 'mo']] },
    { key: 'y', kana: [['や', 'ya'], ['ゆ', 'yu'], ['よ', 'yo']] },
    { key: 'r', kana: [['ら', 'ra'], ['り', 'ri'], ['る', 'ru'], ['れ', 're'], ['ろ', 'ro']] },
    { key: 'w', kana: [['わ', 'wa'], ['を', 'wo', 'o'], ['ん', 'n', 'nn', "n'"]] },
  ],
  dakuten: [
    { key: 'g', kana: [['が', 'ga'], ['ぎ', 'gi'], ['ぐ', 'gu'], ['げ', 'ge'], ['ご', 'go']] },
    { key: 'z', kana: [['ざ', 'za'], ['じ', 'ji', 'zi'], ['ず', 'zu'], ['ぜ', 'ze'], ['ぞ', 'zo']] },
    { key: 'd', kana: [['だ', 'da'], ['ぢ', 'ji', 'di', 'zi'], ['づ', 'zu', 'du'], ['で', 'de'], ['ど', 'do']] },
    { key: 'b', kana: [['ば', 'ba'], ['び', 'bi'], ['ぶ', 'bu'], ['べ', 'be'], ['ぼ', 'bo']] },
    { key: 'p', kana: [['ぱ', 'pa'], ['ぴ', 'pi'], ['ぷ', 'pu'], ['ぺ', 'pe'], ['ぽ', 'po']] },
  ],
  yoon: [
    { key: 'ky', kana: [['きゃ', 'kya'], ['きゅ', 'kyu'], ['きょ', 'kyo']] },
    { key: 'sh', kana: [['しゃ', 'sha', 'sya'], ['しゅ', 'shu', 'syu'], ['しょ', 'sho', 'syo']] },
    { key: 'ch', kana: [['ちゃ', 'cha', 'tya', 'cya'], ['ちゅ', 'chu', 'tyu', 'cyu'], ['ちょ', 'cho', 'tyo', 'cyo']] },
    { key: 'ny', kana: [['にゃ', 'nya'], ['にゅ', 'nyu'], ['にょ', 'nyo']] },
    { key: 'hy', kana: [['ひゃ', 'hya'], ['ひゅ', 'hyu'], ['ひょ', 'hyo']] },
    { key: 'my', kana: [['みゃ', 'mya'], ['みゅ', 'myu'], ['みょ', 'myo']] },
    { key: 'ry', kana: [['りゃ', 'rya'], ['りゅ', 'ryu'], ['りょ', 'ryo']] },
  ],
  yoonDakuten: [
    { key: 'gy', kana: [['ぎゃ', 'gya'], ['ぎゅ', 'gyu'], ['ぎょ', 'gyo']] },
    { key: 'j', kana: [['じゃ', 'ja', 'zya', 'jya'], ['じゅ', 'ju', 'zyu', 'jyu'], ['じょ', 'jo', 'zyo', 'jyo']] },
    { key: 'by', kana: [['びゃ', 'bya'], ['びゅ', 'byu'], ['びょ', 'byo']] },
    { key: 'py', kana: [['ぴゃ', 'pya'], ['ぴゅ', 'pyu'], ['ぴょ', 'pyo']] },
  ],
};

export const SCRIPTS: readonly Script[] = ['hiragana', 'katakana'];
export const GROUPS: readonly KanaGroup[] = ['basic', 'dakuten', 'yoon', 'yoonDakuten'];

export const SCRIPT_LABELS: Record<Script, string> = {
  hiragana: 'Hiragana',
  katakana: 'Katakana',
};

export const GROUP_LABELS: Record<KanaGroup, string> = {
  basic: 'básicos',
  dakuten: 'con dakuten',
  yoon: 'yōon',
  yoonDakuten: 'yōon con dakuten',
};

/** Hiragana → katakana desplazando el punto de código. */
export function toKatakana(text: string): string {
  return text.replace(/[ぁ-ゖ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60));
}

/** Katakana → hiragana (inverso de toKatakana). Lo que no es katakana se queda igual. */
export function toHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function build(): { kana: Kana[]; rows: KanaRow[] } {
  const kana: Kana[] = [];
  const rows: KanaRow[] = [];
  for (const script of SCRIPTS) {
    const prefix = script === 'hiragana' ? 'h' : 'k';
    for (const group of GROUPS) {
      for (const def of HIRAGANA_ROWS[group]) {
        const rowId = `${prefix}-${group}-${def.key}`;
        const ids: string[] = [];
        for (const [char, ...romaji] of def.kana) {
          const id = script === 'hiragana' ? char : toKatakana(char);
          ids.push(id);
          kana.push({ id, script, group, rowId, romaji });
        }
        rows.push({ id: rowId, script, group, kanaIds: ids });
      }
    }
  }
  return { kana, rows };
}

const built = build();

export const ALL_KANA: readonly Kana[] = built.kana;
export const ALL_ROWS: readonly KanaRow[] = built.rows;

export const KANA_BY_ID: ReadonlyMap<string, Kana> = new Map(ALL_KANA.map((k) => [k.id, k]));
export const ROW_BY_ID: ReadonlyMap<string, KanaRow> = new Map(ALL_ROWS.map((r) => [r.id, r]));

export function rowsOf(script: Script, group?: KanaGroup): KanaRow[] {
  return ALL_ROWS.filter((r) => r.script === script && (group === undefined || r.group === group));
}

/** Kana que pertenecen a las filas indicadas (ids desconocidos se ignoran). */
export function kanaForRows(rowIds: Iterable<string>): Kana[] {
  const result: Kana[] = [];
  for (const rowId of rowIds) {
    const row = ROW_BY_ID.get(rowId);
    if (!row) continue;
    for (const id of row.kanaIds) {
      const k = KANA_BY_ID.get(id);
      if (k) result.push(k);
    }
  }
  return result;
}

/** Selección inicial para un progreso nuevo: filas あ y か. */
export const DEFAULT_SELECTED_ROWS: readonly string[] = ['h-basic-a', 'h-basic-k'];
