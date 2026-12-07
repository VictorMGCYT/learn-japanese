import { Button } from '../../components/ui';
import { KANA_BY_ID } from '../../data/kana';
import { formatDuration } from '../../hooks/useCountdown';
import type { SessionSummaryData } from './session';
import styles from './PracticeView.module.css';

export function SessionSummary({ summary, onClose }: { summary: SessionSummaryData; onClose: () => void }) {
  const answered = summary.correct + summary.wrong;
  const accuracy = answered > 0 ? Math.round((summary.correct / answered) * 100) : 0;
  const worst = Object.entries(summary.mistakes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  return (
    <div className={styles.summary}>
      <h2>Resumen de la sesión</h2>
      {answered === 0 ? (
        <p className={styles.hint}>No respondiste ningún kana en esta sesión.</p>
      ) : (
        <>
          <dl className={styles.summaryStats}>
            <div>
              <dt>Aciertos</dt>
              <dd className={styles.ok}>{summary.correct}</dd>
            </div>
            <div>
              <dt>Errores</dt>
              <dd className={styles.ko}>{summary.wrong}</dd>
            </div>
            <div>
              <dt>Precisión</dt>
              <dd>{accuracy}%</dd>
            </div>
            <div>
              <dt>Tiempo medio</dt>
              <dd>{summary.avgResponseMs !== null ? `${(summary.avgResponseMs / 1000).toFixed(1)} s` : '—'}</dd>
            </div>
          </dl>
          <p className={styles.hint}>
            {answered} respuestas en {formatDuration(summary.durationMs)}
          </p>
          {worst.length > 0 ? (
            <>
              <h3 className={styles.summarySub}>Los que más fallaste</h3>
              <ul className={styles.worstList}>
                {worst.map(([id, n]) => (
                  <li key={id}>
                    <span className="jp" lang="ja">
                      {id}
                    </span>
                    <small>{KANA_BY_ID.get(id)?.romaji[0]}</small>
                    <em>×{n}</em>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className={styles.perfect}>¡Sin errores!</p>
          )}
        </>
      )}
      <Button onClick={onClose}>Cerrar</Button>
    </div>
  );
}
