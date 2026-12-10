# かな · Práctica de japonés

App web local para practicar hiragana y katakana con repetición inteligente. Sin backend: el progreso
se guarda en el navegador (localStorage) y se puede exportar/importar como JSON desde **Respaldo**.

## Uso

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev -- --host  # además accesible desde el móvil en la misma red (http://<IP-del-PC>:5173)
npm test             # tests en modo watch (npm run test:run para una sola pasada)
npm run build        # comprueba tipos y genera dist/
```

El progreso es **por navegador y dispositivo**: el del móvil y el del PC son distintos. Para pasarlo de uno
a otro, exporta en uno e importa en el otro.

## Estructura

```
src/
├── data/kana.ts              # los 208 kana, filas y variantes de romaji aceptadas
├── data/kanaAudio.ts         # kana → audio pregrabado (copia de la tabla de generar_audios.py)
├── domain/                   # lógica pura (sin React), con tests
│   ├── romaji.ts             # normalización, validación y "avanzar al acertar"
│   ├── stats.ts              # recordAnswer, masteryScore, topMistakes
│   └── pickNextKana.ts       # algoritmo de selección ponderada + WeightConfig
├── storage/                  # único acceso a la persistencia (adaptador localStorage)
├── hooks/                    # store de progreso, voz, cuenta atrás, navegación
└── features/                 # practice · selector · stats · backup
```

## Ajustar el algoritmo

Todos los coeficientes están en `DEFAULT_WEIGHT_CONFIG` (`src/domain/pickNextKana.ts`):

```
        (1 + 4·tasaError) · (1 + 3·errorReciente) · (1 + 1.5·lentitud) · (1 + olvido)
peso = ───────────────────────────────────────────────────────────────────────────────
                               1 + 0.4·min(racha, 15)
```

- **tasaError** = (errores + 1) / (intentos + 2)
- **errorReciente** = 0.5 ^ (minutos desde el último error / 15)
- **lentitud**: ms por pulsación (romaji canónico + Enter), de 400 (0) a 1200 (1)
- **olvido**: días sin verlo / 7, con un máximo de 1
- Peso mínimo 0.05. Se excluyen los últimos 3 kana mostrados si hay al menos 5 candidatos; si hay menos, solo el anterior.

Tras cambiarlos, `npm test` comprueba que se siguen cumpliendo las propiedades básicas.

## Audio

Los kana suenan con audios pregrabados: `public/audio/<romaji>.mp3`, que se sirven en `/audio/<romaji>.mp3`.
Son 104, todos de hiragana, y el katakana usa el audio de su hiragana (キャ → `kya.mp3`). Los genera
`generar_audios.py`, cuyo diccionario `KANA` es la fuente de verdad de los nombres (ぢ = `di`, づ = `du`, じゃ = `ja`).
`src/data/kanaAudio.ts` es una copia de esa tabla, y un test avisa si deja de coincidir con el script o con los archivos.

La voz del navegador (Web Speech API, voz `ja-JP` del sistema) queda como respaldo si un kana no tiene audio o el
archivo falla. En ese caso se avisa en la consola. También es la que usarán las palabras y frases de la Fase 2.

- **Chrome en Linux** no muestra voces del sistema salvo que se arranque con `google-chrome --enable-speech-dispatcher`.
  Con speech-dispatcher y espeak-ng instalados aparece una voz japonesa (suena robótica, pero sirve).
- **Firefox en Linux** usa speech-dispatcher sin flags.
- **Android/iOS** suelen traer voz japonesa. En Android puede que haya que descargarla en Ajustes → Texto a voz.
