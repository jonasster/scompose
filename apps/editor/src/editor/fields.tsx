import { useEffect, useId, useState, type DragEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n';

/*
 * The editor's form controls. Pick by the shape of the choice:
 *   2–5 short options            → Segmented
 *   options that are about looks → VariantTiles (a small drawing each) or Swatches (colours)
 *   on / off                     → Toggle (a switch); Checkbox only for picking several things from a list
 *   a number with a unit         → Stepper
 *   a long list (fonts, people)  → Select
 * Every choice control is a group of native radio inputs, so arrow keys, Tab and screen readers behave
 * as they do for any radio group, and tests can find them by role.
 */

export function Field({ label, help, children }: { label: string; help?: string; children: (id: string, helpId?: string) => ReactNode }) {
  const id = useId();
  const helpId = useId();
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {children(id, help ? helpId : undefined)}
      {help && (
        <p id={helpId} className="field-help">
          {help}
        </p>
      )}
    </div>
  );
}

export function TextInput({ label, value, onChange, help, placeholder }: { label: string; value: string; onChange: (v: string) => void; help?: string; placeholder?: string }) {
  return (
    <Field label={label} help={help}>
      {(id, helpId) => <input id={id} className="input" value={value} placeholder={placeholder} aria-describedby={helpId} onChange={(e) => onChange(e.target.value)} />}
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
      {(id, helpId) => (
        <input
          id={id}
          className="input input-number"
          type="number"
          min={min}
          max={max}
          value={value}
          aria-describedby={helpId}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isNaN(n)) onChange(Math.min(max, Math.max(min, n)));
          }}
        />
      )}
    </Field>
  );
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/**
 * A number with − and + buttons and its unit beside it. Typing is free; the value is kept
 * within min and max, and a number out of range is pulled back when the field loses focus.
 */
export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit,
  help,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  help?: string;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const set = (n: number) => onChange(clamp(n, min, max));
  return (
    <Field label={label} help={help}>
      {(id, helpId) => (
        <div className="stepper">
          <button type="button" className="stepper-btn" aria-label={`${t.decrease}: ${label}`} disabled={value <= min} onClick={() => set(value - step)}>
            −
          </button>
          <input
            id={id}
            className="stepper-input"
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            step={step}
            value={draft}
            aria-describedby={helpId}
            onChange={(e) => {
              setDraft(e.target.value);
              const n = Number(e.target.value);
              if (e.target.value !== '' && !Number.isNaN(n) && n >= min && n <= max) onChange(n);
            }}
            onBlur={() => {
              const n = Number(draft);
              const next = draft === '' || Number.isNaN(n) ? value : clamp(n, min, max);
              if (next !== value) onChange(next);
              setDraft(String(next));
            }}
          />
          {unit && (
            <span className="stepper-unit" aria-hidden="true">
              {unit}
            </span>
          )}
          <button type="button" className="stepper-btn" aria-label={`${t.increase}: ${label}`} disabled={value >= max} onClick={() => set(value + step)}>
            +
          </button>
        </div>
      )}
    </Field>
  );
}

export function Select<T extends string>({ label, value, options, onChange, help }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; help?: string }) {
  return (
    <Field label={label} help={help}>
      {(id, helpId) => (
        <select id={id} className="input" value={value} aria-describedby={helpId} onChange={(e) => onChange(e.target.value as T)}>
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

/** For picking several things from a list. A single on/off setting is a Toggle. */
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

/** An on/off setting: the label on the left, a switch on the right. It takes effect at once. */
export function Toggle({ label, checked, onChange, help }: { label: string; checked: boolean; onChange: (v: boolean) => void; help?: string }) {
  const helpId = useId();
  return (
    <div className="toggle-field">
      <label className="toggle">
        <span className="toggle-label">{label}</span>
        <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={help ? helpId : undefined} />
      </label>
      {help && (
        <p id={helpId} className="field-help">
          {help}
        </p>
      )}
    </div>
  );
}

/** A vertical list of radio buttons, for options that need a sentence each. */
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

/** Shared shell for the radio-based pickers below: a fieldset whose options are styled labels around hidden radios. */
function ChoiceGroup({ label, help, className, hideLabel, children }: { label: string; help?: string; className: string; hideLabel?: boolean; children: (name: string) => ReactNode }) {
  const name = useId();
  const helpId = useId();
  return (
    <fieldset className="field" aria-describedby={help ? helpId : undefined}>
      <legend className={hideLabel ? "sr-only" : "field-label"}>{label}</legend>
      <div className={className}>{children(name)}</div>
      {help && (
        <p id={helpId} className="field-help">
          {help}
        </p>
      )}
    </fieldset>
  );
}

/** Two to five short options side by side; one is always chosen. */
export function Segmented<T extends string>({ label, value, options, onChange, help, hideLabel }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; help?: string; hideLabel?: boolean }) {
  return (
    <ChoiceGroup label={label} help={help} className="seg-group" hideLabel={hideLabel}>
      {(name) =>
        options.map(([v, text]) => (
          <label key={v} className="seg">
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{text}</span>
          </label>
        ))
      }
    </ChoiceGroup>
  );
}

export interface Tile<T extends string> {
  value: T;
  label: string;
  /** a small drawing of what the option looks like (see variantArt.tsx) */
  art: ReactNode;
}

/** Options that differ in how they look: each one shows a small drawing above its name. */
/** `hideLabel` keeps the label for screen readers only, for tiles under a heading that already says it. */
export function VariantTiles<T extends string>({ label, value, options, onChange, help, hideLabel }: { label: string; value: T; options: Tile<T>[]; onChange: (v: T) => void; help?: string; hideLabel?: boolean }) {
  return (
    <ChoiceGroup label={label} help={help} className="tiles" hideLabel={hideLabel}>
      {(name) =>
        options.map((o) => (
          <label key={o.value} className="tile">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className="tile-art" aria-hidden="true">
              {o.art}
            </span>
            <span className="tile-label">{o.label}</span>
          </label>
        ))
      }
    </ChoiceGroup>
  );
}

export interface Swatch<T extends string> {
  value: T;
  label: string;
  /** a CSS colour; 'none' draws an empty, struck-through chip */
  color: string;
}

/** A colour choice, shown as chips with their names. */
export function Swatches<T extends string>({ label, value, options, onChange, help }: { label: string; value: T; options: Swatch<T>[]; onChange: (v: T) => void; help?: string }) {
  return (
    <ChoiceGroup label={label} help={help} className="chip-group">
      {(name) =>
        options.map((o) => (
          <label key={o.value} className="chip">
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span className={`chip-dot${o.color === 'none' ? ' is-none' : ''}`} style={o.color === 'none' ? undefined : { background: o.color }} aria-hidden="true" />
            <span className="chip-label">{o.label}</span>
          </label>
        ))
      }
    </ChoiceGroup>
  );
}

/** A titled group of settings that folds away. `open` sets how it starts; `summary` is shown beside the title, e.g. the current value. */
export function Section({ title, open, summary, children }: { title: string; open?: boolean; summary?: ReactNode; children: ReactNode }) {
  // Whether it starts open. After that the author decides, so a section never closes under them
  // (the Accessibility section turns Done while its switch is being used).
  const [startOpen] = useState(open);
  return (
    <details className="settings-section" open={startOpen}>
      <summary>
        <span className="settings-section-title">{title}</span>
        {summary != null && <span className="settings-section-summary">{summary}</span>}
      </summary>
      <div className="settings-section-body">{children}</div>
    </details>
  );
}

/** Whether rich text has any words in it (an empty editor leaves `<p></p>`). */
export const hasText = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() !== '';

/**
 * The Accessibility section of a block's settings (alt text, captions, transcript). It starts open
 * while something is missing, and says in its summary whether it is done.
 */
export function A11ySection({ done, children }: { done: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <Section title={t.accessibility} open={!done} summary={<span className={done ? 'is-done' : 'is-missing'}>{done ? t.a11yDone : t.a11yNeedsWork}</span>}>
      {children}
    </Section>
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

/** The six dots of a drag handle (drawn: the "⠿" glyph is missing from the editor's font). */
export function DragDots() {
  return (
    <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" focusable="false" aria-hidden="true">
      {[3, 8, 13].flatMap((y) => [<circle key={`a${y}`} cx="2.5" cy={y} r="1.5" />, <circle key={`b${y}`} cx="7.5" cy={y} r="1.5" />])}
    </svg>
  );
}

/** What useDragReorder gives for one item, passed on to an ItemCard. */
export interface ItemDrag {
  source: { draggable: boolean; onDragStart: (e: DragEvent) => void; onDragEnd: () => void };
  target: { onDragOver: (e: DragEvent<HTMLElement>) => void; onDrop: (e: DragEvent) => void };
  markClass: string;
}

/**
 * One item of a repeated list (a card, a step, a tab): a head with a drag handle, its title and
 * the reorder tools, and the item's fields below. The handle is for the mouse; the arrow buttons
 * do the same from the keyboard.
 */
export function ItemCard({
  title,
  index,
  count,
  onMove,
  onRemove,
  labels,
  drag,
  children,
}: {
  title: ReactNode;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove?: () => void;
  labels: { up: string; down: string; remove: string };
  drag?: ItemDrag;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className={`item-card${drag?.markClass ?? ''}`} {...drag?.target}>
      <div className="item-card-head">
        {drag && (
          <span className="drag-handle" title={t.dragToReorder} aria-hidden="true" {...drag.source}>
            <DragDots />
          </span>
        )}
        <div className="item-card-title">{title}</div>
        <ItemTools index={index} count={count} onMove={onMove} onRemove={onRemove} labels={labels} />
      </div>
      {children && <div className="item-card-body">{children}</div>}
    </div>
  );
}

export function move<T>(arr: T[], from: number, to: number) {
  const [item] = arr.splice(from, 1);
  arr.splice(to, 0, item);
}
