/**
 * Validación de respuestas en romaji.
 *
 * Las variantes aceptadas por cada kana viven en la tabla de datos (src/data/kana.ts);
 * aquí solo se normaliza la entrada y se compara.
 */

/**
 * Normaliza lo que escribe el usuario:
 * - ancho completo → normal ('ｓｈｉ' → 'shi') vía NFKC
 * - minúsculas (los teclados móviles suelen poner mayúscula inicial)
 * - apóstrofos tipográficos → ' (iOS convierte ' en ’)
 * - sin espacios
 */
export function normalizeRomaji(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/\s+/g, '');
}

/** ¿La entrada coincide con alguna de las variantes aceptadas? */
export function isCorrectRomaji(accepted: readonly string[], input: string): boolean {
  const value = normalizeRomaji(input);
  if (value === '') return false;
  return accepted.some((variant) => variant === value);
}

/**
 * ¿La entrada todavía puede alargarse hasta otra variante válida?
 * Ej.: para ん, 'n' es prefijo de 'nn' y de "n'".
 */
export function canExtendToLongerVariant(accepted: readonly string[], input: string): boolean {
  const value = normalizeRomaji(input);
  return accepted.some((variant) => variant.length > value.length && variant.startsWith(value));
}

/**
 * Para el modo "avanzar automáticamente al acertar": aceptar sin Enter solo si la
 * respuesta ya es válida y no puede convertirse en otra variante válida más larga.
 * En ese caso (ん: 'n' → 'nn') se espera a Enter.
 */
export function shouldAutoAccept(accepted: readonly string[], input: string): boolean {
  return isCorrectRomaji(accepted, input) && !canExtendToLongerVariant(accepted, input);
}
