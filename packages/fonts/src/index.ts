/**
 * The approved typefaces. All are SIL Open Font License, self-hosted from Fontsource,
 * so packages work offline inside an LMS and never call a third-party font CDN.
 */
export const FONT_IDS = [
  'barlow', 'barlow-black', 'barlow-condensed', 'barlow-condensed-black', 'geist', 'geist-mono', 'inter', 'inter-tight',
  // fonts of the course styles (Folio, Field guide, Signal, Poster)
  'newsreader', 'public-sans', 'archivo', 'atkinson-next', 'ibm-plex-sans', 'ibm-plex-mono', 'bricolage', 'instrument-sans',
] as const;
export type FontId = (typeof FONT_IDS)[number];

export interface FontFile {
  /** npm package that ships the file */
  pkg: string;
  /** file name inside `<pkg>/files/` */
  file: string;
  subset: 'latin' | 'latin-ext';
  /** CSS font-weight value, a single weight or a range for variable fonts */
  weight: string;
  variable: boolean;
  /** CSS font-stretch range, for variable files that carry a width axis */
  stretch?: string;
}

export interface FontDef {
  id: FontId;
  label: string;
  /** CSS family name (matches what the Fontsource CSS declares, so the editor and packages agree) */
  family: string;
  fallback: string;
  /** typographic tuning when used for headings */
  headingWeight: number;
  headingTracking: string;
  /** a display cut (Black) that is only offered for headings */
  headingOnly?: boolean;
  /** only used by a course style; never offered in the font picker */
  styleOnly?: boolean;
  files: FontFile[];
}

const UNICODE: Record<FontFile['subset'], string> = {
  latin:
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext':
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
};

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const MONO = 'ui-monospace, "SFMono-Regular", Consolas, monospace';

function staticFiles(pkg: string, prefix: string, weights: number[]): FontFile[] {
  return weights.flatMap((w) =>
    (['latin', 'latin-ext'] as const).map((subset) => ({
      pkg,
      file: `${prefix}-${subset}-${w}-normal.woff2`,
      subset,
      weight: String(w),
      variable: false,
    })),
  );
}

/**
 * Fontsource variable files: `wght` holds the weight axis only; `standard` also holds the width and
 * optical-size axes. Those are about twice the size, so only styles that use the axes load them.
 */
function variableFiles(pkg: string, prefix: string, opts: { axes?: 'wght' | 'standard'; weight?: string; stretch?: string } = {}): FontFile[] {
  const { axes = 'wght', weight = '100 900', stretch } = opts;
  return (['latin', 'latin-ext'] as const).map((subset) => ({
    pkg,
    file: `${prefix}-${subset}-${axes}-normal.woff2`,
    subset,
    weight,
    variable: true,
    ...(stretch ? { stretch } : {}),
  }));
}

export const FONTS: Record<FontId, FontDef> = {
  barlow: {
    id: 'barlow',
    label: 'Barlow',
    family: 'Barlow',
    fallback: SANS,
    headingWeight: 700,
    headingTracking: '-0.01em',
    files: staticFiles('@fontsource/barlow', 'barlow', [400, 500, 600, 700]),
  },
  // Black cuts share the family name with the regular cut and only add the 900 files.
  'barlow-black': {
    id: 'barlow-black',
    label: 'Barlow Black',
    family: 'Barlow',
    fallback: SANS,
    headingWeight: 900,
    headingTracking: '-0.015em',
    headingOnly: true,
    files: staticFiles('@fontsource/barlow', 'barlow', [900]),
  },
  'barlow-condensed-black': {
    id: 'barlow-condensed-black',
    label: 'Barlow Condensed Black',
    family: 'Barlow Condensed',
    fallback: SANS,
    headingWeight: 900,
    headingTracking: '0',
    headingOnly: true,
    files: staticFiles('@fontsource/barlow-condensed', 'barlow-condensed', [900]),
  },
  'barlow-condensed': {
    id: 'barlow-condensed',
    label: 'Barlow Condensed',
    family: 'Barlow Condensed',
    fallback: SANS,
    headingWeight: 600,
    headingTracking: '0',
    files: staticFiles('@fontsource/barlow-condensed', 'barlow-condensed', [400, 500, 600, 700]),
  },
  geist: {
    id: 'geist',
    label: 'Geist',
    family: 'Geist Variable',
    fallback: SANS,
    headingWeight: 600,
    headingTracking: '-0.035em',
    files: variableFiles('@fontsource-variable/geist', 'geist'),
  },
  'geist-mono': {
    id: 'geist-mono',
    label: 'Geist Mono',
    family: 'Geist Mono Variable',
    fallback: MONO,
    headingWeight: 600,
    headingTracking: '-0.02em',
    files: variableFiles('@fontsource-variable/geist-mono', 'geist-mono'),
  },
  inter: {
    id: 'inter',
    label: 'Inter',
    family: 'Inter Variable',
    fallback: SANS,
    headingWeight: 700,
    headingTracking: '-0.025em',
    files: variableFiles('@fontsource-variable/inter', 'inter'),
  },
  'inter-tight': {
    id: 'inter-tight',
    label: 'Inter Tight',
    family: 'Inter Tight Variable',
    fallback: SANS,
    headingWeight: 700,
    headingTracking: '-0.03em',
    files: variableFiles('@fontsource-variable/inter-tight', 'inter-tight'),
  },

  // Course style fonts. Each style fixes its fonts, so these are not offered in the font picker.
  newsreader: {
    id: 'newsreader',
    label: 'Newsreader',
    family: 'Newsreader Variable',
    fallback: 'Georgia, "Times New Roman", serif',
    headingWeight: 600,
    headingTracking: '-0.01em',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/newsreader', 'newsreader', { axes: 'standard', weight: '200 800' }),
  },
  'public-sans': {
    id: 'public-sans',
    label: 'Public Sans',
    family: 'Public Sans Variable',
    fallback: SANS,
    headingWeight: 700,
    headingTracking: '-0.01em',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/public-sans', 'public-sans'),
  },
  archivo: {
    id: 'archivo',
    label: 'Archivo',
    family: 'Archivo Variable',
    fallback: SANS,
    headingWeight: 800,
    headingTracking: '-0.01em',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/archivo', 'archivo', { axes: 'standard', stretch: '62% 125%' }),
  },
  'atkinson-next': {
    id: 'atkinson-next',
    label: 'Atkinson Hyperlegible Next',
    family: 'Atkinson Hyperlegible Next Variable',
    fallback: SANS,
    headingWeight: 700,
    headingTracking: '0',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/atkinson-hyperlegible-next', 'atkinson-hyperlegible-next', { weight: '200 800' }),
  },
  'ibm-plex-sans': {
    id: 'ibm-plex-sans',
    label: 'IBM Plex Sans',
    family: 'IBM Plex Sans Variable',
    fallback: SANS,
    headingWeight: 600,
    headingTracking: '-0.01em',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/ibm-plex-sans', 'ibm-plex-sans', { weight: '100 700' }),
  },
  'ibm-plex-mono': {
    id: 'ibm-plex-mono',
    label: 'IBM Plex Mono',
    family: 'IBM Plex Mono',
    fallback: MONO,
    headingWeight: 500,
    headingTracking: '0',
    styleOnly: true,
    files: staticFiles('@fontsource/ibm-plex-mono', 'ibm-plex-mono', [400, 500, 600]),
  },
  bricolage: {
    id: 'bricolage',
    label: 'Bricolage Grotesque',
    family: 'Bricolage Grotesque Variable',
    fallback: SANS,
    headingWeight: 800,
    headingTracking: '-0.03em',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/bricolage-grotesque', 'bricolage-grotesque', { axes: 'standard', weight: '200 800', stretch: '75% 100%' }),
  },
  'instrument-sans': {
    id: 'instrument-sans',
    label: 'Instrument Sans',
    family: 'Instrument Sans Variable',
    fallback: SANS,
    headingWeight: 600,
    headingTracking: '-0.01em',
    styleOnly: true,
    files: variableFiles('@fontsource-variable/instrument-sans', 'instrument-sans', { weight: '400 700' }),
  },
};

export interface FontRoles {
  heading: FontId;
  body: FontId;
  /** eyebrows, counters, captions, code */
  detail: FontId;
}

export interface FontPair {
  id: string;
  label: string;
  roles: FontRoles;
}

/** Curated pairings shown first in the editor. */
export const FONT_PAIRS: FontPair[] = [
  { id: 'barlow-geist', label: 'Barlow Black + Geist', roles: { heading: 'barlow-black', body: 'geist', detail: 'barlow' } },
  { id: 'condensed-inter', label: 'Barlow Condensed Black + Inter', roles: { heading: 'barlow-condensed-black', body: 'inter', detail: 'barlow-condensed' } },
  { id: 'inter', label: 'Inter Tight + Inter', roles: { heading: 'inter-tight', body: 'inter', detail: 'inter' } },
];

export const DEFAULT_FONTS: FontRoles = FONT_PAIRS[0].roles;

export const fontStack = (id: FontId) => `"${FONTS[id].family}", ${FONTS[id].fallback}`;

export const fontsUsed = (roles: FontRoles): FontId[] => [...new Set([roles.heading, roles.body, roles.detail])];

/** @font-face rules for the given fonts; `url` maps a file name to its URL in the package. */
export function fontFaceCss(ids: FontId[], url: (f: FontFile) => string): string {
  return ids
    .flatMap((id) =>
      FONTS[id].files.map(
        (f) => `@font-face {
  font-family: '${FONTS[id].family}';
  font-style: normal;
  font-display: swap;
  font-weight: ${f.weight};${f.stretch ? `\n  font-stretch: ${f.stretch};` : ''}
  src: url('${url(f)}') format('${f.variable ? 'woff2-variations' : 'woff2'}'), url('${url(f)}') format('woff2');
  unicode-range: ${UNICODE[f.subset]};
}`,
      ),
    )
    .join('\n');
}

export interface PackagedFonts {
  css: string;
  files: { path: string; data: Uint8Array }[];
}

/** Every font file the builder knows, with the package it comes from (used to copy them for deployment). */
export const allFontFiles = () => FONT_IDS.flatMap((id) => FONTS[id].files.map((f) => ({ pkg: f.pkg, file: f.file })));

/** The woff2 files for the given fonts plus a stylesheet that points at `assets/fonts/`. `read` loads one file. */
export async function packageFonts(ids: FontId[], read: (pkg: string, file: string) => Promise<Uint8Array>): Promise<PackagedFonts> {
  const files = await Promise.all(ids.flatMap((id) => FONTS[id].files.map(async (f) => ({ path: `assets/fonts/${f.file}`, data: await read(f.pkg, f.file) }))));
  // stylesheet lives in assets/, so URLs are relative to it
  return { css: fontFaceCss(ids, (f) => `fonts/${f.file}`), files };
}
