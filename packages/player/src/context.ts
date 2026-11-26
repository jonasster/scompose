import { createContext, useContext } from 'react';
import DOMPurify from 'dompurify';
import type { Labels } from './labels';
import { labelPacks } from './labels';

export type MediaResolver = (ref: string) => string;

export interface PlayerEnv {
  labels: Labels;
  resolveMedia: MediaResolver;
  /** true inside the editor canvas: no tracking, gates do not hide content */
  editing: boolean;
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
