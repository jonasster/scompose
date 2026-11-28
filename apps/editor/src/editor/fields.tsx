import { useId, type ReactNode } from 'react';

export function Field({ label, help, children }: { label: string; help?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children(id)}
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

export function TextInput({ label, value, onChange, help, placeholder }: { label: string; value: string; onChange: (v: string) => void; help?: string; placeholder?: string }) {
  return (
    <Field label={label} help={help}>
      {(id) => <input id={id} className="input" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

export function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      {(id) => <textarea id={id} className="input" rows={3} value={value} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

export function NumberInput({ label, value, onChange, min = 0, max = 100, help }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; help?: string }) {
  return (
    <Field label={label} help={help}>
      {(id) => (
        <input
          id={id}
          className="input input-number"
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
          }}
        />
      )}
    </Field>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <Field label={label}>
      {(id) => (
        <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, text]) => (
            <option key={v} value={v}>
              {text}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

export function Checkbox({ label, checked, onChange, help }: { label: string; checked: boolean; onChange: (v: boolean) => void; help?: string }) {
  const helpId = useId();
  return (
    <div className="checkbox-field">
      <label className="checkbox">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={help ? helpId : undefined} />
        <span>{label}</span>
      </label>
      {help && (
        <p id={helpId} className="field-help checkbox-help">
          {help}
        </p>
      )}
    </div>
  );
}

export function RadioGroup<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="field radio-group">
      <legend className="field-label">{label}</legend>
      {options.map(([v, text]) => (
        <label key={v} className="checkbox">
          <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Small toolbar for list items: reorder and remove. */
export function ItemTools({ index, count, onMove, onRemove, labels }: { index: number; count: number; onMove: (to: number) => void; onRemove?: () => void; labels: { up: string; down: string; remove: string } }) {
  return (
    <span className="item-tools">
      <button type="button" className="icon-btn" disabled={index === 0} onClick={() => onMove(index - 1)} aria-label={labels.up} title={labels.up}>
        ↑
      </button>
      <button type="button" className="icon-btn" disabled={index === count - 1} onClick={() => onMove(index + 1)} aria-label={labels.down} title={labels.down}>
        ↓
      </button>
      {onRemove && (
        <button type="button" className="icon-btn danger" onClick={onRemove} aria-label={labels.remove} title={labels.remove}>
          ✕
        </button>
      )}
    </span>
  );
}

export function move<T>(arr: T[], from: number, to: number) {
  const [item] = arr.splice(from, 1);
  arr.splice(to, 0, item);
}
