import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@scomposer/schema';

/**
 * Every text colour of every course style must reach WCAG AA (4.5:1) on the backgrounds text sits on.
 * The values are read from the CSS itself, so a new style or a changed colour is checked too.
 */

const dir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '');
const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');

/** Custom properties declared directly in the first rule whose selector is exactly `selector`. */
function vars(css: string, selector: string): Record<string, string> {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  const body = css.slice(at + selector.length + 2, css.indexOf('\n}', at));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/^\s*(--sb-[\w-]+):\s*([^;]+);/gm)) out[m[1]] = m[2].trim();
  return out;
}

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Resolves a hex colour, or `color-mix(in srgb, var(--x) N%, #hex)` with the style's own values. */
function resolve(value: string, all: Record<string, string>, depth = 0): string | null {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (depth > 4) return null;
  const v = /^var\((--sb-[\w-]+)\)$/.exec(value);
  if (v) return all[v[1]] ? resolve(all[v[1]], all, depth + 1) : null;
  const m = /^color-mix\(in srgb, (.+?) (\d+)%, (.+)\)$/.exec(value);
  if (!m) return null;
  const a = resolve(m[1], all, depth + 1);
  const b = resolve(m[3], all, depth + 1);
  if (!a || !b) return null;
  const p = Number(m[2]) / 100;
  return '#' + hex(a).map((x, i) => Math.round(x * p + hex(b)[i] * (1 - p)).toString(16).padStart(2, '0')).join('');
}

const player = read('player.css');
const base = vars(player, '.sb-player');
const styles: [string, Record<string, string>][] = [
  ['campus', base],
  ['folio', { ...base, ...vars(read('styles/folio.css'), '.sb-player[data-sb-style="folio"]') }],
  ['field', { ...base, ...vars(read('styles/field.css'), '.sb-player[data-sb-style="field"]') }],
  ['poster', { ...base, ...vars(read('styles/poster.css'), '.sb-player[data-sb-style="poster"]') }],
  ['signal', { ...base, ...vars(read('styles/signal.css'), '.sb-player[data-sb-style="signal"]') }],
  [
    'signal light',
    {
      ...base,
      ...vars(read('styles/signal.css'), '.sb-player[data-sb-style="signal"]'),
      ...vars(read('styles/signal.css'), '.sb-player[data-sb-style="signal"][data-sb-mode="light"]'),
    },
  ],
];

const TEXT = ['--sb-ink', '--sb-muted', '--sb-faint', '--sb-correct', '--sb-wrong'];
const BACKGROUNDS = ['--sb-bg', '--sb-card', '--sb-surface'];

describe('course style colours', () => {
  for (const [name, all] of styles) {
    it(`${name}: every text colour reaches 4.5:1 on page, card and surface`, () => {
      const low: string[] = [];
      for (const t of TEXT) {
        const fg = resolve(all[t], all);
        expect(fg, `${name} ${t}`).not.toBeNull();
        for (const b of BACKGROUNDS) {
          const bg = resolve(all[b], all);
          expect(bg, `${name} ${b}`).not.toBeNull();
          const r = contrastRatio(fg!, bg!);
          if (r < 4.5) low.push(`${t} ${fg} on ${b} ${bg}: ${r.toFixed(2)}`);
        }
      }
      expect(low).toEqual([]);
    });
  }
});
