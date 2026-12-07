import { useRef, useState, type ChangeEvent } from 'react';
import { Button, Card } from '../../components/ui';
import type { ProgressData } from '../../domain/types';
import { progressStore, useProgress } from '../../hooks/useProgress';
import { exportProgress, importProgress, ProgressFormatError } from '../../storage';
import styles from './BackupView.module.css';

const practicedCount = (p: ProgressData) => Object.values(p.kanaStats).filter((s) => s.attempts > 0).length;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const describe = (p: ProgressData) =>
  `${plural(practicedCount(p), 'kana practicado', 'kana practicados')} y ${plural(p.sessions.length, 'sesión', 'sesiones')}`;

function download(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Message = { kind: 'ok' | 'error'; text: string } | null;

export function BackupView() {
  const progress = useProgress();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; data: ProgressData } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  function onExport() {
    const date = new Date().toISOString().slice(0, 10);
    download(`japones-progreso-${date}.json`, exportProgress(progressStore.getState()));
    setMessage({ kind: 'ok', text: 'Respaldo descargado.' });
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    setMessage(null);
    try {
      const data = importProgress(await file.text());
      setPending({ name: file.name, data });
    } catch (err) {
      const text = err instanceof ProgressFormatError ? err.message : 'No se pudo leer el archivo.';
      setMessage({ kind: 'error', text });
    }
  }

  function confirmImport() {
    if (!pending) return;
    progressStore.replace(pending.data);
    setPending(null);
    setMessage({ kind: 'ok', text: 'Progreso importado correctamente.' });
  }

  return (
    <div className={styles.page}>
      <Card>
        <h2>Tu progreso</h2>
        <p className={styles.text}>
          Se guarda solo en este navegador. Si borras los datos de navegación lo pierdes, y no se comparte entre
          dispositivos: descarga un respaldo de vez en cuando e impórtalo donde lo necesites.
        </p>
        <p className={styles.text}>
          Ahora mismo: <strong>{describe(progress)}</strong>.
        </p>
        {message && (
          <p className={message.kind === 'ok' ? styles.ok : styles.error} role="status">
            {message.text}
          </p>
        )}
      </Card>

      <Card>
        <h2>Exportar</h2>
        <p className={styles.text}>Descarga todo tu progreso (estadísticas, sesiones, selección y ajustes) en un archivo JSON.</p>
        <Button onClick={onExport}>Descargar respaldo</Button>
      </Card>

      <Card>
        <h2>Importar</h2>
        <p className={styles.text}>Carga un respaldo descargado antes. Reemplaza el progreso actual.</p>
        {pending ? (
          <div className={styles.confirm}>
            <p>
              <strong>{pending.name}</strong> tiene {describe(pending.data)}. Reemplazará tu progreso actual (
              {describe(progress)}). ¿Continuar?
            </p>
            <div className={styles.actions}>
              <Button variant="danger" onClick={confirmImport}>
                Reemplazar
              </Button>
              <Button variant="outline" onClick={() => setPending(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={onFile}
              className="visually-hidden"
              tabIndex={-1}
            />
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              Elegir archivo…
            </Button>
          </>
        )}
      </Card>

      <Card>
        <h2>Borrar estadísticas</h2>
        <p className={styles.text}>Pone a cero las estadísticas de todos los kana y el historial de sesiones. Conserva la selección y los ajustes.</p>
        {confirmReset ? (
          <div className={styles.confirm}>
            <p>Esto no se puede deshacer (salvo que tengas un respaldo). ¿Borrar?</p>
            <div className={styles.actions}>
              <Button
                variant="danger"
                onClick={() => {
                  progressStore.resetStats();
                  setConfirmReset(false);
                  setMessage({ kind: 'ok', text: 'Estadísticas borradas.' });
                }}
              >
                Sí, borrar
              </Button>
              <Button variant="outline" onClick={() => setConfirmReset(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setConfirmReset(true)}>
            Borrar estadísticas…
          </Button>
        )}
      </Card>
    </div>
  );
}
