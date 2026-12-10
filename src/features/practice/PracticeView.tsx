import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button, Card, Toggle, VolumeSlider } from '../../components/ui';
import { KANA_BY_ID, kanaForRows } from '../../data/kana';
import { pickNextKana } from '../../domain/pickNextKana';
import { isCorrectRomaji, normalizeRomaji, shouldAutoAccept } from '../../domain/romaji';
import type { KanaStats } from '../../domain/types';
import { formatClock, useCountdown } from '../../hooks/useCountdown';
import { progressStore, useProgress } from '../../hooks/useProgress';
import { useSpeech } from '../../hooks/useSpeech';
import { KanaSelector } from '../selector/KanaSelector';
import { playKana } from './playKana';
import {
  addAnswer,
  finishSession,
  pauseSession,
  remainingMs,
  resumeSession,
  startSession,
  type ActiveSession,
  type SessionSummaryData,
} from './session';
import { SessionSummary } from './SessionSummary';
import styles from './PracticeView.module.css';

/** Tiempo que se muestra la respuesta correcta tras un fallo. */
const FEEDBACK_MS = 1500;
/** Cuántos kana recientes se pasan a pickNextKana (excluye los últimos 3 según WeightConfig). */
const HISTORY_SIZE = 10;

type Feedback = { expected: string; given: string } | null;

export function PracticeView({ active }: { active: boolean }) {
  const { selectedRows, settings } = useProgress();
  const pool = useMemo(() => kanaForRows(selectedRows), [selectedRows]);
  const poolRef = useRef(pool);

  const [currentId, setCurrentId] = useState<string | null>(null);
  const currentIdRef = useRef<string | null>(null);
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [flash, setFlash] = useState(0);

  const historyRef = useRef<string[]>([]);
  /** Momento en que apareció el kana; null = no se puede medir con fiabilidad (recién cargada o de vuelta). */
  const shownAtRef = useRef<number | null>(null);
  const feedbackTimer = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // La sesión vive en un ref (lectura síncrona) y en estado (para pintar).
  const sessionRef = useRef<ActiveSession | null>(null);
  const [session, setSessionState] = useState<ActiveSession | null>(null);
  const setSession = useCallback((s: ActiveSession | null) => {
    sessionRef.current = s;
    setSessionState(s);
  }, []);
  const [summary, setSummary] = useState<SessionSummaryData | null>(null);

  // Los kana suenan con audios pregrabados; la voz del navegador queda solo como respaldo.
  const speech = useSpeech(settings.volume);
  const pronounce = (kana: string) => playKana(kana, { volume: settings.volume, fallback: speech.speak });
  const current = currentId ? (KANA_BY_ID.get(currentId) ?? null) : null;

  const clearFeedbackTimer = () => {
    if (feedbackTimer.current !== null) {
      window.clearTimeout(feedbackTimer.current);
      feedbackTimer.current = null;
    }
  };

  const advance = useCallback((stats: Record<string, KanaStats>) => {
    clearFeedbackTimer();
    const next = pickNextKana(poolRef.current, stats, { now: Date.now(), history: historyRef.current });
    if (next) historyRef.current = [...historyRef.current, next].slice(-HISTORY_SIZE);
    currentIdRef.current = next;
    setCurrentId(next);
    setInput('');
    setFeedback(null);
    shownAtRef.current = performance.now();
  }, []);

  // Si cambia la selección y el kana actual ya no está, elegir otro.
  useEffect(() => {
    poolRef.current = pool;
    const id = currentIdRef.current;
    if (!id || !pool.some((k) => k.id === id)) advance(progressStore.getState().kanaStats);
  }, [pool, advance]);

  useEffect(() => clearFeedbackTimer, []);

  // Al cargar o al volver de otra vista no sabemos desde cuándo está mirando el kana:
  // esa respuesta cuenta como acierto/error, pero sin tiempo.
  useEffect(() => {
    if (!active) return;
    shownAtRef.current = null;
    inputRef.current?.focus({ preventScroll: true });
  }, [active]);

  // Pestaña del navegador oculta: pausar la cuenta atrás. Al volver: reanudarla, y el primer
  // kana tampoco mide tiempo.
  useEffect(() => {
    const onVisibilityChange = () => {
      const s = sessionRef.current;
      if (document.visibilityState === 'hidden') {
        if (s) setSession(pauseSession(s));
      } else {
        shownAtRef.current = null;
        if (s) setSession(resumeSession(s));
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [setSession]);

  function submit(value: string) {
    if (!current) return;
    if (feedback) {
      // Enter durante la corrección: pasar ya al siguiente.
      advance(progressStore.getState().kanaStats);
      return;
    }
    if (normalizeRomaji(value) === '') return;

    const correct = isCorrectRomaji(current.romaji, value);
    const responseMs = shownAtRef.current === null ? null : performance.now() - shownAtRef.current;
    const stats = progressStore.recordAnswer(current.id, { correct, responseMs, at: Date.now() });

    const s = sessionRef.current;
    if (s && remainingMs(s) > 0) setSession(addAnswer(s, current.id, correct, responseMs));

    // Se pronuncia el kana respondido (acierto o fallo). Si se responde rápido, playKana()
    // corta el audio anterior para que no se encimen.
    if (settings.autoPlayAudio) pronounce(current.id);

    if (correct) {
      setFlash((n) => n + 1);
      advance(stats);
    } else {
      setFeedback({ expected: current.romaji[0] ?? '', given: value.trim() });
      feedbackTimer.current = window.setTimeout(() => advance(progressStore.getState().kanaStats), FEEDBACK_MS);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit(input);
  }

  function onChange(value: string) {
    if (feedback) return;
    setInput(value);
    if (settings.autoAdvance && current && shouldAutoAccept(current.romaji, value)) submit(value);
  }

  // ── Sesión con tiempo ──
  function start() {
    setSummary(null);
    setSession(startSession(settings.sessionMinutes));
    shownAtRef.current = performance.now();
    inputRef.current?.focus();
  }

  const end = useCallback(() => {
    const s = sessionRef.current;
    if (!s) return;
    const result = finishSession(s);
    setSession(null);
    if (result.correct + result.wrong > 0) {
      const { avgResponseMs: _avg, ...record } = result;
      progressStore.addSession(record);
    }
    setSummary(result);
  }, [setSession]);

  // En pausa no hay reloj corriendo: se muestra el tiempo congelado.
  const liveRemaining = useCountdown(session && session.pausedAt === null ? session.endsAt : null, end);
  const remaining = session?.pausedAt != null ? remainingMs(session) : liveRemaining;

  const empty = pool.length === 0;

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <Card className={styles.options}>
          <VolumeSlider value={settings.volume} onChange={(volume) => progressStore.updateSettings({ volume })} />
          <details className={styles.more}>
            <summary>Opciones</summary>
            <Toggle
              label="Avanzar automáticamente al acertar"
              hint="Sin pulsar Enter. Con ん, «n» espera a Enter por si escribes «nn»."
              checked={settings.autoAdvance}
              onChange={(autoAdvance) => progressStore.updateSettings({ autoAdvance })}
            />
            <Toggle
              label="Pronunciar al responder"
              hint="Suena el kana que acabas de contestar, aciertes o falles."
              checked={settings.autoPlayAudio}
              onChange={(autoPlayAudio) => progressStore.updateSettings({ autoPlayAudio })}
            />
          </details>
        </Card>

        <Card className={styles.kanaCard}>
          {flash > 0 && <span key={flash} className={styles.flash} aria-hidden="true" />}
          <button
            type="button"
            className={styles.speak}
            onClick={() => {
              if (current) pronounce(current.id);
              inputRef.current?.focus({ preventScroll: true });
            }}
            disabled={!current}
            title="Escuchar pronunciación"
            aria-label="Escuchar pronunciación"
          >
            <SpeakerIcon />
          </button>
          {current ? (
            <div className={`${styles.kana} jp`} lang="ja" aria-live="polite">
              {current.id}
            </div>
          ) : (
            <p className={styles.emptyMsg}>Selecciona al menos una fila en el selector de abajo para empezar.</p>
          )}
          <div className={styles.feedback} aria-live="assertive">
            {feedback && (
              <>
                <span className={styles.given}>{feedback.given}</span>
                <span className={styles.arrow}>→</span>
                <strong className={styles.expected}>{feedback.expected}</strong>
              </>
            )}
          </div>
        </Card>

        <form onSubmit={onSubmit} className={styles.answerForm}>
          <label htmlFor="answer" className="visually-hidden">
            Romaji del kana
          </label>
          <input
            id="answer"
            ref={inputRef}
            className={[styles.answer, feedback && styles.answerWrong].filter(Boolean).join(' ')}
            value={feedback ? feedback.given : input}
            onChange={(e) => onChange(e.target.value)}
            readOnly={feedback !== null}
            disabled={empty}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            placeholder={empty ? '' : 'romaji + Enter'}
          />
        </form>

        <Card className={styles.sessionCard}>
          {summary ? (
            <SessionSummary summary={summary} onClose={() => setSummary(null)} />
          ) : session ? (
            <div className={styles.sessionActive}>
              <div className={styles.clock} aria-label="Tiempo restante">
                {formatClock(remaining)}
              </div>
              <div className={styles.score}>
                <span className={styles.ok}>✓ {session.correct}</span>
                <span className={styles.ko}>✗ {session.wrong}</span>
              </div>
              <Button variant="outline" onClick={end}>
                Terminar
              </Button>
            </div>
          ) : (
            <div className={styles.sessionSetup}>
              <h2>Sesión con tiempo</h2>
              <div className={styles.minutesRow}>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={180}
                  className={styles.minutes}
                  value={settings.sessionMinutes}
                  onChange={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (n >= 1 && n <= 180) progressStore.updateSettings({ sessionMinutes: n });
                  }}
                  aria-label="Minutos"
                />
                <span>min</span>
              </div>
              <Button onClick={start} disabled={empty} className={styles.startButton}>
                Empezar
              </Button>
              <p className={styles.hint}>Sin sesión también puedes practicar libremente: todo cuenta para tus estadísticas.</p>
            </div>
          )}
        </Card>
      </div>

      <div className={styles.selectorWrap}>
        <KanaSelector />
      </div>
    </div>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.03v8.05A4.5 4.5 0 0 0 16.5 12zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"
      />
    </svg>
  );
}
