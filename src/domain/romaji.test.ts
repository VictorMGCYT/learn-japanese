import { describe, expect, it } from 'vitest';
import { ALL_KANA, ALL_ROWS, KANA_BY_ID, toKatakana } from '../data/kana';
import {
  canExtendToLongerVariant,
  isCorrectRomaji,
  normalizeRomaji,
  shouldAutoAccept,
} from './romaji';

const accepted = (id: string) => {
  const kana = KANA_BY_ID.get(id);
  if (!kana) throw new Error(`Kana desconocido: ${id}`);
  return kana.romaji;
};

const check = (id: string, input: string) => isCorrectRomaji(accepted(id), input);

describe('normalizeRomaji', () => {
  it('pasa a minúsculas y quita espacios', () => {
    expect(normalizeRomaji('  Shi ')).toBe('shi');
    expect(normalizeRomaji('K A')).toBe('ka');
  });

  it('convierte caracteres de ancho completo', () => {
    expect(normalizeRomaji('ｓｈｉ')).toBe('shi');
    expect(normalizeRomaji('ＫＡ')).toBe('ka');
  });

  it('unifica apóstrofos tipográficos', () => {
    expect(normalizeRomaji('n’')).toBe("n'");
    expect(normalizeRomaji('n‘')).toBe("n'");
  });
});

describe('isCorrectRomaji: variantes aceptadas', () => {
  const cases: [string, string[], string[]][] = [
    // kana, aceptadas, rechazadas
    ['し', ['shi', 'si'], ['chi', 'shu', 'sh']],
    ['ち', ['chi', 'ti'], ['shi', 'tchi']],
    ['つ', ['tsu', 'tu'], ['su', 'zu']],
    ['ふ', ['fu', 'hu'], ['ho', 'f']],
    ['じ', ['ji', 'zi'], ['di', 'chi']],
    ['ぢ', ['ji', 'di', 'zi'], ['chi', 'ti']],
    ['ず', ['zu'], ['du', 'tsu']],
    ['づ', ['zu', 'du'], ['tsu', 'dzu']],
    ['を', ['wo', 'o'], ['wa', 'u']],
    ['ん', ['n', 'nn', "n'", 'n’'], ['m', 'nnn', 'nu']],
    ['しゃ', ['sha', 'sya'], ['shya', 'shi']],
    ['しゅ', ['shu', 'syu'], ['shyu']],
    ['しょ', ['sho', 'syo'], ['shyo']],
    ['ちゃ', ['cha', 'tya', 'cya'], ['chya', 'ja']],
    ['ちょ', ['cho', 'tyo', 'cyo'], ['chyo']],
    ['じゃ', ['ja', 'zya', 'jya'], ['dya', 'jia']],
    ['じゅ', ['ju', 'zyu', 'jyu'], ['zu']],
    ['じょ', ['jo', 'zyo', 'jyo'], ['zo']],
    ['きゃ', ['kya'], ['kiya', 'ka']],
    ['か', ['ka', 'KA', ' ka '], ['ga', 'k', '']],
  ];

  for (const [kana, ok, ko] of cases) {
    it(`${kana} acepta ${ok.join(', ')}`, () => {
      for (const input of ok) expect(check(kana, input), `${kana} ← ${input}`).toBe(true);
    });
    it(`${kana} rechaza ${ko.map((x) => `"${x}"`).join(', ')}`, () => {
      for (const input of ko) expect(check(kana, input), `${kana} ← ${input}`).toBe(false);
    });
  }

  it('katakana acepta las mismas variantes que su hiragana', () => {
    for (const [kana, ok] of cases) {
      const kata = toKatakana(kana);
      for (const input of ok) expect(check(kata, input), `${kata} ← ${input}`).toBe(true);
    }
    expect(check('シ', 'si')).toBe(true);
    expect(check('ン', 'nn')).toBe(true);
    expect(check('ヲ', 'o')).toBe(true);
  });

  it('la respuesta vacía nunca es correcta', () => {
    expect(isCorrectRomaji(['a'], '')).toBe(false);
    expect(isCorrectRomaji(['a'], '   ')).toBe(false);
  });
});

describe('avanzar automáticamente al acertar', () => {
  it('ん: "n" puede alargarse a "nn", así que espera a Enter', () => {
    expect(canExtendToLongerVariant(accepted('ん'), 'n')).toBe(true);
    expect(shouldAutoAccept(accepted('ん'), 'n')).toBe(false);
    expect(isCorrectRomaji(accepted('ん'), 'n')).toBe(true); // con Enter sí vale
  });

  it('ん: "nn" y "n\'" se aceptan al instante', () => {
    expect(shouldAutoAccept(accepted('ん'), 'nn')).toBe(true);
    expect(shouldAutoAccept(accepted('ン'), "n'")).toBe(true);
  });

  it('acepta al instante variantes que no son prefijo de otra', () => {
    expect(shouldAutoAccept(accepted('し'), 'shi')).toBe(true);
    expect(shouldAutoAccept(accepted('し'), 'si')).toBe(true);
    expect(shouldAutoAccept(accepted('を'), 'o')).toBe(true);
    expect(shouldAutoAccept(accepted('じゃ'), 'ja')).toBe(true);
  });

  it('no acepta respuestas incompletas ni incorrectas', () => {
    expect(shouldAutoAccept(accepted('し'), 'sh')).toBe(false);
    expect(shouldAutoAccept(accepted('か'), 'k')).toBe(false);
    expect(shouldAutoAccept(accepted('か'), 'ga')).toBe(false);
    expect(shouldAutoAccept(accepted('か'), '')).toBe(false);
  });

  it('en toda la tabla, solo ん/ン tienen una variante que es prefijo de otra', () => {
    const ambiguous = ALL_KANA.filter((k) =>
      k.romaji.some((v) => canExtendToLongerVariant(k.romaji, v)),
    ).map((k) => k.id);
    expect(ambiguous.sort()).toEqual(['ん', 'ン'].sort());
  });
});

describe('tabla de kana', () => {
  it('tiene 104 kana por silabario (46 + 25 + 21 + 12)', () => {
    const count = (script: string, group?: string) =>
      ALL_KANA.filter((k) => k.script === script && (!group || k.group === group)).length;
    for (const script of ['hiragana', 'katakana']) {
      expect(count(script)).toBe(104);
      expect(count(script, 'basic')).toBe(46);
      expect(count(script, 'dakuten')).toBe(25);
      expect(count(script, 'yoon')).toBe(21);
      expect(count(script, 'yoonDakuten')).toBe(12);
    }
  });

  it('ids únicos y cada kana con al menos una variante en minúsculas ASCII', () => {
    expect(new Set(ALL_KANA.map((k) => k.id)).size).toBe(ALL_KANA.length);
    for (const k of ALL_KANA) {
      expect(k.romaji.length).toBeGreaterThan(0);
      for (const v of k.romaji) expect(v).toMatch(/^[a-z']+$/);
    }
  });

  it('cada katakana tiene exactamente las mismas variantes que su hiragana', () => {
    for (const k of ALL_KANA.filter((x) => x.script === 'hiragana')) {
      expect(KANA_BY_ID.get(toKatakana(k.id))?.romaji).toEqual(k.romaji);
    }
  });

  it('cada fila referencia kana existentes de su mismo silabario y grupo', () => {
    for (const row of ALL_ROWS) {
      for (const id of row.kanaIds) {
        const k = KANA_BY_ID.get(id);
        expect(k?.rowId).toBe(row.id);
        expect(k?.script).toBe(row.script);
        expect(k?.group).toBe(row.group);
      }
    }
  });
});
