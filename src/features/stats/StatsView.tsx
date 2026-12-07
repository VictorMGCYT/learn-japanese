import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, Tabs } from '../../components/ui';
import { ALL_KANA, GROUP_LABELS, GROUPS, KANA_BY_ID, rowsOf } from '../../data/kana';
import { masteryScore, MASTERED_THRESHOLD, smoothedErrorRate, topMistakes } from '../../domain/stats';
import type { KanaStats, Script } from '../../domain/types';
import { useProgress } from '../../hooks/useProgress';
import { formatDuration } from '../../hooks/useCountdown';
import styles from './StatsView.module.css';

const TABS = [
  { id: 'hiragana', label: 'Hiragana' },
  { id: 'katakana', label: 'Katakana' },
] as const satisfies readonly { id: Script; label: string }[];

/** Rojo (0) → amarillo → verde (1). Gris si nunca se ha practicado. */
export function masteryColor(score: number | null): { background: string; borderColor: string } {
  if (score === null) return { background: '#eef1f0', borderColor: '#dde3e0' };
  const hue = Math.round(score * 130);
  return { background: `hsl(${hue} 72% 84%)`, borderColor: `hsl(${hue} 50% 66%)` };
}

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
function timeAgo(ts: number | null): string {
  if (ts === null) return '—';
  const sec = Math.round((ts - Date.now()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 60) return rtf.format(sec, 'second');
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour');
  return rtf.format(Math.round(sec / 86400), 'day');
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function StatsView() {
  const { kanaStats, sessions } = useProgress();
  const [tab, setTab] = useState<Script>('hiragana');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedId) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [selectedId]);

  const totals = useMemo(() => {
    let attempts = 0;
    let errors = 0;
    let practiced = 0;
    let mastered = 0;
    for (const k of ALL_KANA) {
      const s = kanaStats[k.id];
      if (!s || s.attempts === 0) continue;
      practiced++;
      attempts += s.attempts;
      errors += s.errors;
      if ((masteryScore(s) ?? 0) >= MASTERED_THRESHOLD) mastered++;
    }
    return { attempts, errors, practiced, mastered };
  }, [kanaStats]);

  const worst = useMemo(() => topMistakes(kanaStats, 10, (id) => KANA_BY_ID.has(id)), [kanaStats]);
  const recentSessions = sessions.slice(-5).reverse();
  const selected = selectedId ? KANA_BY_ID.get(selectedId) : undefined;

  return (
    <div className={styles.page}>
      <Card>
        <dl className={styles.totals}>
          <div>
            <dt>Practicados</dt>
            <dd>
              {totals.practiced}
              <small>/{ALL_KANA.length}</small>
            </dd>
          </div>
          <div>
            <dt>Dominados</dt>
            <dd>{totals.mastered}</dd>
          </div>
          <div>
            <dt>Respuestas</dt>
            <dd>{totals.attempts}</dd>
          </div>
          <div>
            <dt>Precisión</dt>
            <dd>{totals.attempts > 0 ? pct(1 - totals.errors / totals.attempts) : '—'}</dd>
          </div>
        </dl>
      </Card>

      <Card>
        <h2 className={styles.h2}>Dominio por kana</h2>
        <Tabs label="Silabario" tabs={TABS} value={tab} onChange={setTab} />

        {GROUPS.map((group) => (
          <div key={group} className={styles.group}>
            <h3>{GROUP_LABELS[group][0]!.toUpperCase() + GROUP_LABELS[group].slice(1)}</h3>
            <div className={[styles.gridRows, group.startsWith('yoon') && styles.wide].filter(Boolean).join(' ')}>
              {rowsOf(tab, group).map((row) => (
                <div key={row.id} className={styles.gridCol}>
                  {row.kanaIds.map((id) => {
                    const score = masteryScore(kanaStats[id]);
                    return (
                      <button
                        key={id}
                        type="button"
                        className={[styles.cell, 'jp', id === selectedId && styles.cellSelected]
                          .filter(Boolean)
                          .join(' ')}
                        style={masteryColor(score)}
                        onClick={() => setSelectedId(id === selectedId ? null : id)}
                        aria-pressed={id === selectedId}
                        aria-label={`${id}: ${score === null ? 'sin practicar' : `dominio ${pct(score)}`}`}
                        lang="ja"
                      >
                        {id}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}

        <div className={styles.legend} aria-hidden="true">
          <span className={styles.legendEmpty} style={masteryColor(null)} />
          <span>Sin practicar</span>
          <span className={styles.legendBar} />
          <span>Lo fallo mucho → dominado</span>
        </div>

        <div ref={detailRef}>
          {selected && <KanaDetail id={selected.id} romaji={selected.romaji} stats={kanaStats[selected.id]} />}
        </div>
      </Card>

      <Card>
        <h2 className={styles.h2}>Los 10 que más fallas</h2>
        {worst.length === 0 ? (
          <p className={styles.muted}>Aún no hay errores registrados.</p>
        ) : (
          <ol className={styles.worst}>
            {worst.map((m) => (
              <li key={m.id}>
                <button type="button" className={styles.worstRow} onClick={() => {
                  setTab(KANA_BY_ID.get(m.id)!.script);
                  setSelectedId(m.id);
                }}>
                  <span className={`${styles.worstKana} jp`} lang="ja">
                    {m.id}
                  </span>
                  <span className={styles.worstRomaji}>{KANA_BY_ID.get(m.id)?.romaji[0]}</span>
                  <span className={styles.worstBar}>
                    <span style={{ width: pct(m.stats.errors / m.stats.attempts) }} />
                  </span>
                  <span className={styles.worstNums}>
                    {m.stats.errors}/{m.stats.attempts}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <h2 className={styles.h2}>Últimas sesiones</h2>
        {recentSessions.length === 0 ? (
          <p className={styles.muted}>Todavía no has completado ninguna sesión con tiempo.</p>
        ) : (
          <table className={styles.sessions}>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Duración</th>
                <th>✓</th>
                <th>✗</th>
                <th>Precisión</th>
              </tr>
            </thead>
            <tbody>
              {recentSessions.map((s) => (
                <tr key={s.id}>
                  <td>
                    {new Date(s.startedAt).toLocaleString('es', {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td>{formatDuration(s.durationMs)}</td>
                  <td>{s.correct}</td>
                  <td>{s.wrong}</td>
                  <td>{s.correct + s.wrong > 0 ? pct(s.correct / (s.correct + s.wrong)) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function KanaDetail({ id, romaji, stats }: { id: string; romaji: readonly string[]; stats: KanaStats | undefined }) {
  const score = masteryScore(stats);
  return (
    <div className={styles.detail}>
      <div className={styles.detailHead}>
        <span className={`${styles.detailKana} jp`} lang="ja" style={masteryColor(score)}>
          {id}
        </span>
        <div>
          <strong>{romaji[0]}</strong>
          {romaji.length > 1 && <span className={styles.muted}> · también {romaji.slice(1).join(', ')}</span>}
          <div className={styles.muted}>{score === null ? 'Sin practicar' : `Dominio ${pct(score)}`}</div>
        </div>
      </div>
      {stats && stats.attempts > 0 && (
        <dl className={styles.detailList}>
          <dt>Intentos</dt>
          <dd>{stats.attempts}</dd>
          <dt>Errores</dt>
          <dd>
            {stats.errors} ({pct(stats.errors / stats.attempts)})
          </dd>
          <dt>Racha actual</dt>
          <dd>{stats.streak}</dd>
          <dt>Tiempo medio</dt>
          <dd>{stats.avgResponseMs !== null ? `${(stats.avgResponseMs / 1000).toFixed(1)} s` : '—'}</dd>
          <dt>Visto por última vez</dt>
          <dd>{timeAgo(stats.lastSeen)}</dd>
          <dt>Último error</dt>
          <dd>{timeAgo(stats.lastError)}</dd>
          <dt>Tasa de error suavizada</dt>
          <dd>{pct(smoothedErrorRate(stats))}</dd>
        </dl>
      )}
    </div>
  );
}
