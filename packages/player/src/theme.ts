import type { CSSProperties } from 'react';
import { effectiveAccent, modeOf, styleOf, type Theme } from '@scomposer/schema';
import { FONTS, fontStack } from '@scomposer/fonts';
import { readableTextOn } from './context';

const radius = { sharp: ['4px', '6px', '6px'], soft: ['10px', '16px', '999px'], round: ['16px', '28px', '999px'] } as const;

/** CSS custom properties for a course theme. Used by the player and the editor canvas. */
export function themeStyle(theme: Theme): CSSProperties {
  const fonts = theme.fonts;
  const heading = FONTS[fonts.heading] ?? FONTS.inter;
  const [r, rLg, rBtn] = radius[theme.shape] ?? radius.soft;
  const style = styleOf(theme);
  const accent = effectiveAccent(theme);
  const uppercase = style.id === 'campus' ? fonts.detail !== 'geist-mono' : style.detailUppercase;
  return {
    '--sb-accent': accent,
    '--sb-on-accent': readableTextOn(accent),
    '--sb-font-body': fontStack(fonts.body),
    '--sb-font-heading': fontStack(fonts.heading),
    '--sb-font-detail': fontStack(fonts.detail),
    '--sb-heading-weight': String(heading.headingWeight),
    '--sb-heading-tracking': heading.headingTracking,
    '--sb-detail-case': uppercase ? 'uppercase' : 'none',
    '--sb-radius': r,
    '--sb-radius-lg': rLg,
    '--sb-radius-btn': rBtn,
  } as CSSProperties;
}

/** Attributes the style stylesheets key on: which style, and dark or light where a style has both. */
export function themeAttrs(theme: Theme): Record<string, string> {
  const mode = modeOf(theme);
  return { 'data-sb-style': styleOf(theme).id, ...(mode ? { 'data-sb-mode': mode } : {}) };
}
