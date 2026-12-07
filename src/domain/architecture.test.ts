import { describe, expect, it } from 'vitest';

/**
 * Regla: src/domain/ es lógica pura. No depende de React, del storage, de hooks, de
 * features ni de components, y no toca APIs del navegador (window, document, localStorage).
 */
const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const FORBIDDEN_IMPORTS = [/^react(-dom)?(\/|$)/, /(^|\/)storage(\/|$)/, /(^|\/)(hooks|features|components)(\/|$)/];
const FORBIDDEN_GLOBALS = /\b(window|document|localStorage|sessionStorage|indexedDB|navigator)\b/;

function importsOf(code: string): string[] {
  const specs: string[] = [];
  const re = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(?\s*['"]([^'"]+)['"]/g;
  for (const m of code.matchAll(re)) specs.push((m[1] ?? m[2])!);
  return specs;
}

const withoutComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('arquitectura de src/domain', () => {
  it('encuentra los módulos del dominio', () => {
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(4);
  });

  for (const [file, code] of Object.entries(sources)) {
    it(`${file} no importa React, storage, hooks, features ni components`, () => {
      const bad = importsOf(code).filter((spec) => FORBIDDEN_IMPORTS.some((re) => re.test(spec)));
      expect(bad).toEqual([]);
    });

    it(`${file} no usa APIs del navegador`, () => {
      expect(withoutComments(code)).not.toMatch(FORBIDDEN_GLOBALS);
    });
  }
});
