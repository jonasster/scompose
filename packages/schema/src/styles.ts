import { DEFAULT_FONTS, type FontRoles } from '@scomposer/fonts';
import { contrastRatio, DEFAULT_BRAND, type BrandColor, type OrgBrand } from './brand';

/**
 * Course styles. A style sets the typography, palette, layout patterns and motion of the player
 * together; the CSS lives in packages/player/src/styles/. Campus carries the organisation's brand
 * (its colours come from the server's brand file) and is the only style allowed under the brand lock.
 * The other styles fix their fonts and offer their own accent palette.
 */
export const STYLE_IDS = ['campus', 'folio', 'field', 'signal', 'poster'] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export type StyleMode = 'dark' | 'light';

export interface StyleAccent extends BrandColor {
  /** a darker version used as text colour in a light mode (styles whose default mode is dark) */
  onLight?: string;
}

export interface StyleDef {
  id: StyleId;
  name: { da: string; en: string };
  /** one line on what the style is for, shown in the style picker */
  purpose: { da: string; en: string };
  /** fonts are fixed for every style but Campus (null = the author picks a font pair) */
  fonts: FontRoles | null;
  accents: StyleAccent[];
  defaultAccent: string;
  shape: 'soft' | 'round' | 'sharp';
  /** uppercase for small labels (eyebrows, counters) */
  detailUppercase: boolean;
  /** styles that come in a dark and a light version; the first is the default */
  modes?: StyleMode[];
}

const c = (hex: string, en: string, da: string, onLight?: string): StyleAccent => ({ hex, group: 'primary', name: { da, en }, ...(onLight ? { onLight } : {}) });

export const STYLES: Record<StyleId, StyleDef> = {
  campus: {
    id: 'campus',
    name: { da: 'Campus', en: 'Campus' },
    purpose: { da: 'Organisationens eget udtryk med brandets farver, til de fleste kurser.', en: 'Your organisation’s own look in its brand colours, for most courses.' },
    fonts: null,
    // replaced by the server's brand colours, see styleAccents()
    accents: DEFAULT_BRAND.colors,
    defaultAccent: DEFAULT_BRAND.defaultAccent,
    shape: 'soft',
    detailUppercase: true,
  },
  folio: {
    id: 'folio',
    name: { da: 'Folio', en: 'Folio' },
    purpose: { da: 'Læsetunge universitetskurser med noter og kilder i margenen.', en: 'Reading-heavy university courses, with notes and references in the margin.' },
    fonts: { heading: 'newsreader', body: 'newsreader', detail: 'public-sans' },
    accents: [c('#0e5e5a', 'Deep teal', 'Dyb petrol'), c('#1f3a8a', 'Ink blue', 'Blækblå'), c('#6b2d5c', 'Plum', 'Blomme'), c('#2f5d2a', 'Forest', 'Skovgrøn')],
    defaultAccent: '#0e5e5a',
    shape: 'sharp',
    detailUppercase: false,
  },
  field: {
    id: 'field',
    name: { da: 'Feltguide', en: 'Field guide' },
    purpose: { da: 'Procedurer og sikkerhed: trin for trin, med kendte sikkerhedsfarver.', en: 'Procedures and safety: step by step, with familiar safety-sign colours.' },
    fonts: { heading: 'archivo', body: 'atkinson-next', detail: 'archivo' },
    accents: [c('#22262a', 'Graphite', 'Grafit'), c('#1d4fd8', 'Mandatory blue', 'Påbudsblå'), c('#0a7a4b', 'Safe green', 'Sikkerhedsgrøn'), c('#b42032', 'Signal red', 'Signalrød')],
    defaultAccent: '#22262a',
    shape: 'sharp',
    detailUppercase: true,
  },
  signal: {
    id: 'signal',
    name: { da: 'Signal', en: 'Signal' },
    purpose: { da: 'Korte moduler om IT-sikkerhed med realistiske eksempler og vejledende feedback.', en: 'Short IT security modules with realistic examples and coaching feedback.' },
    fonts: { heading: 'ibm-plex-sans', body: 'ibm-plex-sans', detail: 'ibm-plex-mono' },
    accents: [
      c('#ffb547', 'Amber', 'Rav', '#8a5300'),
      c('#4cc9f0', 'Cyan', 'Cyan', '#0b6f8c'),
      c('#3fd69a', 'Green', 'Grøn', '#0f7a52'),
      c('#a78bfa', 'Violet', 'Violet', '#5b3fc4'),
    ],
    defaultAccent: '#ffb547',
    shape: 'soft',
    detailUppercase: false,
    modes: ['dark', 'light'],
  },
  poster: {
    id: 'poster',
    name: { da: 'Plakat', en: 'Poster' },
    purpose: { da: 'Kampagner og introforløb for brede målgrupper: farvestærkt og legende.', en: 'Campaigns and onboarding for broad audiences: bold and playful.' },
    fonts: { heading: 'bricolage', body: 'instrument-sans', detail: 'instrument-sans' },
    accents: [c('#2050d8', 'Pool blue', 'Poolblå'), c('#121212', 'Ink', 'Blæk'), c('#c2304f', 'Raspberry', 'Hindbær'), c('#6a3fc4', 'Grape', 'Drue')],
    defaultAccent: '#2050d8',
    shape: 'round',
    detailUppercase: false,
  },
};

export const styleOf = (theme: { style?: StyleId }): StyleDef => STYLES[theme.style ?? 'campus'] ?? STYLES.campus;

/** The mode a theme actually renders in (null for styles without modes). */
export function modeOf(theme: { style?: StyleId; mode?: StyleMode }): StyleMode | null {
  const s = styleOf(theme);
  if (!s.modes) return null;
  return theme.mode && s.modes.includes(theme.mode) ? theme.mode : s.modes[0];
}

/** The accent as rendered: in a light mode a dark-mode accent swaps to its darker partner. */
export function effectiveAccent(theme: { style?: StyleId; mode?: StyleMode; accent: string }): string {
  const s = styleOf(theme);
  if (s.modes && modeOf(theme) === 'light' && s.modes[0] === 'dark') {
    const a = s.accents.find((x) => x.hex.toLowerCase() === theme.accent.toLowerCase());
    if (a?.onLight) return a.onLight;
  }
  return theme.accent;
}

/** Page background of each style (and mode), for contrast checks. Must match the style CSS. */
const PAGE_BG: Record<StyleId, string> = { campus: '#ffffff', folio: '#f7f8f6', field: '#f3f4f1', signal: '#0f1724', poster: '#ffffff' };
export function pageBackground(theme: { style?: StyleId; mode?: StyleMode }): string {
  const s = styleOf(theme);
  if (s.id === 'signal' && modeOf(theme) === 'light') return '#f5f7fa';
  return PAGE_BG[s.id];
}

/** The accent is used for links and labels, so it needs 4.5:1 against the style's page background. */
export const accentReadableIn = (theme: { style?: StyleId; mode?: StyleMode; accent: string }) => contrastRatio(effectiveAccent(theme), pageBackground(theme)) >= 4.5;

/** The accents a style offers. Campus offers the organisation's brand colours. */
export const styleAccents = (id: StyleId, brand: OrgBrand = DEFAULT_BRAND): StyleAccent[] => (id === 'campus' ? brand.colors : STYLES[id].accents);

/**
 * The theme after switching to a style: its fonts, default accent and corner shape. Switching back
 * to Campus restores the brand's defaults. Everything else in the course stays as it is.
 */
export function applyStyle<T extends { style?: StyleId; accent: string; fonts: FontRoles; shape: 'soft' | 'round' | 'sharp'; mode?: StyleMode }>(
  theme: T,
  id: StyleId,
  brand: OrgBrand = DEFAULT_BRAND,
): T {
  const s = STYLES[id];
  const accent = id === 'campus' ? brand.defaultAccent : s.defaultAccent;
  return { ...theme, style: id, fonts: s.fonts ?? DEFAULT_FONTS, accent, shape: s.shape, mode: s.modes?.[0] };
}
