import { describe, expect, it } from 'vitest';
import { FONTS } from '@scomposer/fonts';
import { accentReadableIn, applyStyle, effectiveAccent, modeOf, STYLE_IDS, STYLES, Theme, themeProblems } from './index';

const base = Theme.parse({});

describe('course styles', () => {
  it('existing courses without a style are Campus', () => {
    expect(base.style).toBe('campus');
    expect(Theme.parse({ accent: '#211a52' }).style).toBe('campus');
  });

  it('every accent of every style is readable on that style’s page, in every mode', () => {
    for (const id of STYLE_IDS) {
      const s = STYLES[id];
      if (id === 'campus') continue; // Campus uses the brand palette, which has its own contrast warning
      for (const mode of s.modes ?? [undefined]) {
        for (const a of s.accents) {
          const theme = { ...applyStyle(base, id), mode, accent: a.hex };
          expect(accentReadableIn(theme), `${id} ${mode ?? ''} ${a.hex} → ${effectiveAccent(theme)}`).toBe(true);
        }
      }
    }
  });

  it('switching style sets its fonts, accent and corners, and switching back restores the brand defaults', () => {
    const folio = applyStyle(base, 'folio');
    expect(folio).toMatchObject({ style: 'folio', accent: STYLES.folio.defaultAccent, shape: 'sharp', fonts: STYLES.folio.fonts });
    for (const f of Object.values(folio.fonts)) expect(FONTS[f]).toBeDefined();
    const back = applyStyle(folio, 'campus');
    expect(back.fonts).toEqual(base.fonts);
    expect(back.accent).toBe(base.accent);
    expect(back.mode).toBeUndefined();
  });

  it('Signal defaults to dark and swaps to a darker accent in its light version', () => {
    const signal = applyStyle(base, 'signal');
    expect(modeOf(signal)).toBe('dark');
    expect(effectiveAccent(signal)).toBe('#ffb547');
    expect(effectiveAccent({ ...signal, mode: 'light' })).toBe('#8a5300');
    expect(modeOf(applyStyle(base, 'folio'))).toBeNull();
  });

  it('under the brand lock only Campus is allowed', () => {
    const lock = { locked: true, allowLight: false };
    expect(themeProblems(base, lock)).toEqual([]);
    expect(themeProblems(applyStyle(base, 'poster'), lock)).toContain('style');
    expect(themeProblems(applyStyle(base, 'poster'), { locked: false, allowLight: false })).toEqual([]);
  });
});
