import { useHashRoute, type View } from './hooks/useHashRoute';
import { BackupView } from './features/backup/BackupView';
import { PracticeView } from './features/practice/PracticeView';
import { StatsView } from './features/stats/StatsView';
import styles from './App.module.css';

const NAV: { view: View; label: string }[] = [
  { view: 'practicar', label: 'Practicar' },
  { view: 'estadisticas', label: 'Estadísticas' },
  { view: 'respaldo', label: 'Respaldo' },
];

export default function App() {
  const view = useHashRoute();

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <span className={`${styles.logo} jp`} lang="ja">
          かな
        </span>
        <nav className={styles.nav} aria-label="Secciones">
          {NAV.map((n) => (
            <a key={n.view} href={`#/${n.view}`} aria-current={view === n.view ? 'page' : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
      </header>

      <main>
        {/* La práctica se queda montada para no perder una sesión en curso al cambiar de vista. */}
        <div hidden={view !== 'practicar'}>
          <PracticeView active={view === 'practicar'} />
        </div>
        {view === 'estadisticas' && <StatsView />}
        {view === 'respaldo' && <BackupView />}
      </main>
    </div>
  );
}
