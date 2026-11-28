import { createContext, useContext, type ReactNode } from 'react';
import DOMPurify from 'dompurify';
import type { Labels } from './labels';
import { labelPacks } from './labels';

export type MediaResolver = (ref: string) => string;

/** What a piece of author text is, so the editor can name it and show a placeholder. */
export type FieldRole = 'heading' | 'text' | 'caption' | 'attribution' | 'label' | 'title' | 'item';

/**
 * One piece of author text that the editor canvas can make editable in place. `path` leads from the
 * block to the field: object keys, and the id of an item where it passes through a list of items
 * (e.g. ['items', 'k3j9', 'html']).
 */
export interface EditFieldSpec {
  blockId: string;
  path: string[];
  value: string;
  /** rich: formatted HTML; line: one line of plain text (headings, titles, labels) */
  kind: 'rich' | 'line';
  role: FieldRole;
  /** rich text without lists or headings */
  minimal?: boolean;
}

export interface PlayerEnv {
  labels: Labels;
  resolveMedia: MediaResolver;
  /** true inside the editor canvas: no tracking, gates do not hide content */
  editing: boolean;
  /**
   * Set by the editor canvas (not in the player or in packages): renders an in-place editor for a
   * field. Views call it through `richField` / `lineField`, so outside the editor nothing changes.
   */
  editField?: (spec: EditFieldSpec) => ReactNode;
}

export const PlayerEnvContext = createContext<PlayerEnv>({
  labels: labelPacks.da,
  resolveMedia: (r) => r,
  editing: false,
});

export const usePlayerEnv = () => useContext(PlayerEnvContext);

export function safeHtml(html: string): { __html: string } {
  return { __html: DOMPurify.sanitize(html, { ADD_ATTR: ['target'] }) };
}

type Spec = Omit<EditFieldSpec, 'kind'>;

/** Props for the element that shows rich author text: the editor's in-place field, or the sanitized HTML. */
export function richField(env: PlayerEnv, spec: Spec): { children: ReactNode } | { dangerouslySetInnerHTML: { __html: string } } {
  return env.editField ? { children: env.editField({ ...spec, kind: 'rich' }) } : { dangerouslySetInnerHTML: safeHtml(spec.value) };
}

/** Children for an element that shows one line of author text. */
export function lineField(env: PlayerEnv, spec: Spec): ReactNode {
  return env.editField ? env.editField({ ...spec, kind: 'line' }) : spec.value;
}

/** Whether an optional field (a caption, an attribution) should be drawn: when it has text, or in the editor to type into. */
export const showField = (env: PlayerEnv, value: string) => !!env.editField || value.trim() !== '';

export function readableTextOn(hex: string): string {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return '#ffffff';
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.4 ? '#111111' : '#ffffff';
}
