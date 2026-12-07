import { useMemo } from 'react';
import { Button, Tabs } from '../../components/ui';
import { ALL_ROWS, GROUP_LABELS, GROUPS, kanaForRows, rowsOf, SCRIPT_LABELS } from '../../data/kana';
import type { KanaRow, Script } from '../../domain/types';
import { progressStore, useProgress } from '../../hooks/useProgress';
import styles from './KanaSelector.module.css';

const TABS = [
  { id: 'hiragana', label: 'Hiragana' },
  { id: 'katakana', label: 'Katakana' },
] as const satisfies readonly { id: Script; label: string }[];

export function KanaSelector() {
  const { selectedRows, settings } = useProgress();
  const selected = useMemo(() => new Set(selectedRows), [selectedRows]);
  const count = useMemo(() => kanaForRows(selectedRows).length, [selectedRows]);
  const tab = settings.selectorTab;

  const allIn = (rows: readonly KanaRow[]) => rows.length > 0 && rows.every((r) => selected.has(r.id));
  const toggleAll = (rows: readonly KanaRow[]) =>
    progressStore.setRowsSelected(
      rows.map((r) => r.id),
      !allIn(rows),
    );

  const hira = rowsOf('hiragana');
  const kata = rowsOf('katakana');

  return (
    <section className={styles.selector} aria-labelledby="selector-title">
      <h2 id="selector-title" className={styles.title}>
        Selector de kana
      </h2>
      <p className={styles.count}>
        {count === 0 ? 'Ningún kana seleccionado' : `${count} kana seleccionados`}
      </p>

      <div className={styles.globalButtons}>
        <Button variant="outline" onClick={() => toggleAll(ALL_ROWS)}>
          {allIn(ALL_ROWS) ? 'Quitar todo' : 'Seleccionar todo'}
        </Button>
        <Button variant="outline" onClick={() => toggleAll(hira)}>
          {allIn(hira) ? 'Quitar todo el hiragana' : 'Seleccionar todo el hiragana'}
        </Button>
        <Button variant="outline" onClick={() => toggleAll(kata)}>
          {allIn(kata) ? 'Quitar todo el katakana' : 'Seleccionar todo el katakana'}
        </Button>
      </div>

      <Tabs
        label="Silabario"
        tabs={TABS}
        value={tab}
        onChange={(t) => progressStore.updateSettings({ selectorTab: t })}
      />

      {GROUPS.map((group) => {
        const rows = rowsOf(tab, group);
        return (
          <div key={group} className={styles.group}>
            <div className={styles.groupHeader}>
              <h3>
                {SCRIPT_LABELS[tab]} {GROUP_LABELS[group]}
              </h3>
              <Button variant="link" onClick={() => toggleAll(rows)}>
                {allIn(rows) ? 'Quitar todos' : 'Seleccionar todos'}
              </Button>
            </div>
            <div className={[styles.columns, group.startsWith('yoon') && styles.wide].filter(Boolean).join(' ')}>
              {rows.map((row) => (
                <RowColumn key={row.id} row={row} checked={selected.has(row.id)} />
              ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function RowColumn({ row, checked }: { row: KanaRow; checked: boolean }) {
  return (
    <label className={[styles.column, checked && styles.checked].filter(Boolean).join(' ')}>
      <input
        type="checkbox"
        checked={checked}
        onChange={() => progressStore.toggleRow(row.id)}
        aria-label={`Fila ${row.kanaIds.join(' ')}`}
      />
      <span className={`${styles.chars} jp`} aria-hidden="true">
        {row.kanaIds.map((id) => (
          <span key={id}>{id}</span>
        ))}
      </span>
    </label>
  );
}
