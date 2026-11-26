import { COLUMN_LAYOUT_IDS, COLUMN_LAYOUTS, type ColumnLayout } from '@scomposer/schema';

/** Small proportional bars that show a layout at a glance. */
export function LayoutIcon({ layout }: { layout: ColumnLayout }) {
  return (
    <span className="layout-icon" aria-hidden="true">
      {COLUMN_LAYOUTS[layout].map((w, i) => (
        <span key={i} style={{ flexGrow: w }} />
      ))}
    </span>
  );
}

export const layoutLabel = (l: ColumnLayout) => l.replace(/-/g, ' / ');

export function LayoutPicker({ value, onChange, label }: { value: ColumnLayout; onChange: (l: ColumnLayout) => void; label: string }) {
  const groups: [string, ColumnLayout[]][] = [
    ['2', COLUMN_LAYOUT_IDS.filter((l) => COLUMN_LAYOUTS[l].length === 2)],
    ['3', COLUMN_LAYOUT_IDS.filter((l) => COLUMN_LAYOUTS[l].length === 3)],
  ];
  return (
    <fieldset className="field layout-picker">
      <legend className="field-label">{label}</legend>
      {groups.map(([n, layouts]) => (
        <div key={n} className="layout-grid" role="radiogroup" aria-label={`${label}: ${n}`}>
          {layouts.map((l) => (
            <button key={l} type="button" role="radio" aria-checked={value === l} className={`layout-option${value === l ? ' is-selected' : ''}`} onClick={() => onChange(l)}>
              <LayoutIcon layout={l} />
              <span>{layoutLabel(l)}</span>
            </button>
          ))}
        </div>
      ))}
    </fieldset>
  );
}
