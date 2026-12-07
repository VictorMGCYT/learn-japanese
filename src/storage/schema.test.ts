import { describe, expect, it } from 'vitest';
import { defaultProgress, parseImport, parseProgress, ProgressFormatError, serializeExport } from './schema';

describe('exportar / importar', () => {
  it('ida y vuelta conserva los datos', () => {
    const data = defaultProgress();
    data.selectedRows = ['h-basic-a', 'k-yoon-sh'];
    data.kanaStats['し'] = { attempts: 4, errors: 1, streak: 2, lastSeen: 5, lastError: 3, avgResponseMs: 1500 };
    data.sessions.push({ id: 's1', startedAt: 1, durationMs: 60_000, correct: 3, wrong: 1, mistakes: { し: 1 } });
    data.settings.autoAdvance = true;
    expect(parseImport(serializeExport(data))).toEqual(data);
  });

  it('rechaza JSON inválido o ajeno con un mensaje legible', () => {
    expect(() => parseImport('no es json')).toThrow(ProgressFormatError);
    expect(() => parseImport('[1,2,3]')).toThrow(ProgressFormatError);
    expect(() => parseImport('{"foo":1}')).toThrow(/schemaVersion/);
  });

  it('rechaza respaldos de una versión más nueva', () => {
    expect(() => parseProgress({ schemaVersion: 99 })).toThrow(/versión más nueva/);
  });

  it('completa lo que falta y descarta lo inválido', () => {
    const p = parseProgress({
      schemaVersion: 1,
      selectedRows: ['h-basic-a', 'fila-inventada', 42, 'h-basic-a'],
      kanaStats: { あ: { attempts: 2, errors: 1 }, い: 'basura' },
      settings: { volume: 7 },
    });
    expect(p.selectedRows).toEqual(['h-basic-a']);
    expect(Object.keys(p.kanaStats)).toEqual(['あ']);
    expect(p.kanaStats['あ']?.streak).toBe(0);
    expect(p.settings.volume).toBe(1);
    expect(p.settings.autoAdvance).toBe(false);
    expect(p.sessions).toEqual([]);
  });
});
