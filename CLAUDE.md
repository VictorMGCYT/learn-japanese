# CLAUDE.md

App web local y personal para aprender japonés. Interfaz en español. Sin backend ni login.
Hoja de ruta por fases: 1) kana con repetición inteligente · 2) lecturas (`src/data/readings/`, JSON por nivel) · 3) exámenes con historial.
Antes de empezar una fase nueva, proponer estructura, tipos y algoritmos y **esperar aprobación**.

## Stack
- Vite + React 19 + TypeScript (`strict`, `noUncheckedIndexedAccess`). Vitest para tests.
- Estilos: **CSS Modules** (`*.module.css`) + variables globales en `src/styles/global.css`. No mezclar con otro sistema.
- Sin router: navegación por hash (`#/practicar`, `#/estadisticas`, `#/respaldo`) en `hooks/useHashRoute.ts`.
- Sin librerías de UI, estado ni gráficas. Añadir dependencias solo si hay una necesidad clara.
- Audio de los kana: MP3 pregrabados en `public/audio/<romaji>.mp3` (104, solo hiragana; el katakana usa el de su
  hiragana) mediante `features/practice/playKana.ts`. La tabla kana → archivo está en `data/kanaAudio.ts` y es copia
  del diccionario `KANA` de `generar_audios.py`, que es la fuente de verdad (ぢ = di, づ = du). Un test comprueba que
  coinciden y que los archivos existen. Con `autoPlayAudio` (activado por defecto) suena tras cada respuesta.
- Web Speech API (`hooks/useSpeech.ts`, voz `ja-JP` del sistema): respaldo de `playKana` y voz para palabras y
  frases. No cambiarla al tocar el audio de los kana. En Chrome Linux requiere `--enable-speech-dispatcher`.

```bash
npm run dev         # http://localhost:5173  (--host para el móvil)
npm run test:run    # tests una vez (npm test = watch)
npm run typecheck
npm run build
```
Antes de dar algo por terminado: `npm run typecheck && npm run test:run`.

## Estructura
```
src/
├── data/kana.ts         # 208 kana (104 por silabario), filas del selector y romaji aceptado
├── data/kanaAudio.ts    # kana → public/audio/<archivo>.mp3 (copia de la tabla de generar_audios.py)
├── data/readings/       # (Fase 2)
├── domain/              # lógica pura + tests
│   ├── types.ts         # Kana, KanaRow, KanaStats, SessionRecord, Settings, ProgressData
│   ├── romaji.ts        # normalizeRomaji, isCorrectRomaji, shouldAutoAccept
│   ├── stats.ts         # recordAnswer, smoothedErrorRate, masteryScore, topMistakes
│   ├── pickNextKana.ts  # selección ponderada + WeightConfig
│   └── architecture.test.ts  # vigila las reglas de dependencias de domain/
├── storage/             # ÚNICO acceso a persistencia: index.ts (API), localStorageAdapter.ts, schema.ts
├── hooks/               # useProgress (store global), useSpeech, useCountdown, useHashRoute
├── components/          # ui.tsx: Button, Card, Tabs, Toggle, VolumeSlider
└── features/            # practice/ (vista, session.ts puro, playKana.ts), selector/, stats/, backup/
```

## Reglas de arquitectura
- **`src/domain/` no depende de React ni del storage**, ni de hooks/features/components, ni usa
  `window`/`document`/`localStorage`. Todo entra por parámetros, incluidos `now` y `random`.
  `domain/architecture.test.ts` lo comprueba.
- Solo `src/storage/` lee y escribe datos. El resto usa `loadProgress`, `saveProgress`, `exportProgress` e `importProgress`.
  Para cambiar de backend se escribe otro `StorageAdapter`.
- `ProgressData` tiene `schemaVersion`. Al cambiar su forma: subir `SCHEMA_VERSION`, migrar en `parseProgress`
  (`storage/schema.ts`) y mantener la importación tolerante (descartar lo inválido, completar con valores por defecto).
- El estado global está en `hooks/useProgress.ts` (store + `useSyncExternalStore`). Se guarda en cada cambio, y
  `progressStore.getState()` es síncrono.
- `Kana.id` es el propio carácter (`'し'`, `'キャ'`) y es la clave de `kanaStats`. No cambiarlo, porque rompería los respaldos.

## Reglas de romaji
- Las variantes aceptadas están en `src/data/kana.ts`. `romaji[0]` es la canónica (Hepburn): se muestra al fallar
  y es la que mide la lentitud. El katakana se genera del hiragana (+0x60) y tiene las mismas variantes.
- `normalizeRomaji`: NFKC (ancho completo → normal), minúsculas, apóstrofos tipográficos → `'`, sin espacios.
- Variantes: し shi/si · ち chi/ti · つ tsu/tu · ふ fu/hu · じ ji/zi · ぢ ji/di/zi · づ zu/du · を wo/o · ん n/nn/n' ·
  yōon: sha/sya, cha/tya/cya, ja/zya/jya (y sus familias -u/-o). El resto, solo la forma Hepburn.
- **Avanzar automáticamente al acertar** (opción, desactivada por defecto): se acepta sin Enter si la entrada es válida **y**
  no es prefijo de otra variante más larga (`shouldAutoAccept`). Hoy solo ocurre con ん (n → nn), y hay un test que lo garantiza.

## Algoritmo de selección (`domain/pickNextKana.ts`)
```
        (1 + errorRateWeight·tasaError) · (1 + recentErrorWeight·errorReciente)
      · (1 + slownessWeight·lentitud)   · (1 + forgettingWeight·olvido)
peso = ─────────────────────────────────────────────────────────────────────
                    1 + streakWeight·min(racha, streakCap)

peso = max(peso, minWeight)
```
- `tasaError = (errores + 1) / (intentos + 2)`. Suavizada: un kana nuevo vale 0.5.
- `errorReciente = 0.5 ^ (min desde lastError / recentErrorHalfLifeMin)`. Vale 0 si nunca falló.
- `lentitud = clamp((msPorPulsación − fastMsPerChar) / (slowMsPerChar − fastMsPerChar), 0, 1)`, con
  `msPorPulsación = avgResponseMs / (len(romaji[0]) + 1)`. El +1 cuenta el Enter.
- `olvido = clamp(días desde lastSeen / forgettingFullDays, 0, 1)`. Vale 0 si nunca se vio.
- Exclusión: se descartan los últimos `recentExclusionCount` del historial si hay ≥ `recentExclusionMinCandidates`
  candidatos; si no, solo el anterior (nunca menos de 1). Con un único candidato se devuelve ese.
- Ruleta ponderada con `random` inyectable (tests deterministas).

| Parámetro de `WeightConfig` | Valor | Significado |
|---|---|---|
| `errorRateWeight` | 4 | Cuánto pesa la tasa de error suavizada. |
| `recentErrorWeight` | 3 | Cuánto pesa haber fallado hace poco. |
| `recentErrorHalfLifeMin` | 15 | Minutos para que el efecto de un error reciente baje a la mitad. |
| `slownessWeight` | 1.5 | Cuánto pesa responder lento. |
| `fastMsPerChar` | 400 | ms por pulsación (romaji canónico + Enter) por debajo de los cuales no hay penalización. |
| `slowMsPerChar` | 1200 | ms por pulsación con los que la lentitud llega al máximo. Con 400–1200 los kana de 2 letras van de 1.2 s a 3.6 s. |
| `forgettingWeight` | 1 | Cuánto pesa llevar tiempo sin ver el kana. |
| `forgettingFullDays` | 7 | Días sin verlo para que el olvido llegue al máximo. |
| `streakWeight` | 0.4 | Cuánto reduce el peso cada acierto consecutivo. |
| `streakCap` | 15 | Racha máxima que se tiene en cuenta. |
| `minWeight` | 0.05 | Peso mínimo: ningún kana desaparece del todo. |
| `recentExclusionCount` | 3 | Cuántos de los últimos kana mostrados se excluyen… |
| `recentExclusionMinCandidates` | 5 | …si hay al menos estos candidatos. Si hay menos, solo se excluye el anterior. |

## Tiempos, dominio y sesiones
- `avgResponseMs`: media móvil exponencial (α 0.3), solo con aciertos y con un tope de 10 s por respuesta (`domain/stats.ts`).
- `responseMs = null` (no se mide) en el primer kana tras cargar, tras volver de otra vista o tras volver a la pestaña del navegador.
- `masteryScore = 0.6·(1 − tasaError) + 0.4·min(racha, 8)/8`; un kana se considera dominado con ≥ `MASTERED_THRESHOLD` (0.8).
  Es `null` si el kana no se ha practicado.
- Sesión con tiempo (`features/practice/session.ts`, puro): se pausa con la pestaña oculta (`visibilitychange`), el
  final se desplaza lo que duró la pausa y la duración guardada excluye las pausas. La vista de práctica sigue montada
  al cambiar de sección, para no perder la sesión.
