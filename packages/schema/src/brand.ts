import { z } from 'zod';
import { FONT_PAIRS } from '@scomposer/fonts';

/**
 * The organisation's brand: the accent colours authors pick from in the Campus style, and the colours
 * an admin can lock courses to. Each server loads its own from a JSON file (BRAND_FILE, see
 * brands/README.md); without one it uses DEFAULT_BRAND below.
 */
export interface BrandColor {
  hex: string;
  name: { da: string; en: string };
  group: 'primary' | 'secondary';
}

export interface OrgBrand {
  /** shown to admins next to the brand lock, e.g. "Example University" */
  name: string;
  colors: BrandColor[];
  /** accent of new courses and of the Campus style; one of the colours */
  defaultAccent: string;
}

const Hex = z.string().regex(/^#[0-9a-f]{6}$/i, 'a colour must be a 6-digit hex code like #1e3a5f');

export const BrandFile = z
  .object({
    name: z.string().trim().min(1).max(80),
    colors: z
      .array(z.object({ hex: Hex, group: z.enum(['primary', 'secondary']).default('primary'), name: z.object({ da: z.string().min(1), en: z.string().min(1) }) }))
      .min(1),
    defaultAccent: Hex.optional(),
  })
  .transform((b, ctx): OrgBrand => {
    const colors = b.colors.map((c) => ({ ...c, hex: c.hex.toLowerCase() }));
    const defaultAccent = (b.defaultAccent ?? colors[0].hex).toLowerCase();
    if (!colors.some((c) => c.hex === defaultAccent)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['defaultAccent'], message: 'defaultAccent must be one of the colours' });
    }
    return { name: b.name, colors, defaultAccent };
  });

/** Reads a brand file's contents. Throws with a readable message when the file is not valid. */
export function parseBrand(json: unknown): OrgBrand {
  const r = BrandFile.safeParse(json);
  if (!r.success) throw new Error(`Invalid brand file: ${r.error.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`).join('; ')}`);
  return r.data;
}

const color = (hex: string, group: BrandColor['group'], en: string, da: string): BrandColor => ({ hex, group, name: { da, en } });

/** A neutral palette for servers without a brand file. */
export const DEFAULT_BRAND: OrgBrand = {
  name: 'Default',
  defaultAccent: '#1e3a5f',
  colors: [
    color('#1e3a5f', 'primary', 'Navy', 'Marineblå'),
    color('#4338ca', 'primary', 'Indigo', 'Indigo'),
    color('#475569', 'primary', 'Slate', 'Skifergrå'),

    color('#0f766e', 'secondary', 'Teal', 'Petrol'),
    color('#15803d', 'secondary', 'Green', 'Grøn'),
    color('#0369a1', 'secondary', 'Ocean blue', 'Havblå'),
    color('#7e22ce', 'secondary', 'Plum', 'Blomme'),
    color('#b91c1c', 'secondary', 'Crimson', 'Karminrød'),
    color('#c2410c', 'secondary', 'Rust', 'Rust'),
    color('#f59e0b', 'secondary', 'Amber', 'Rav'),
    color('#38bdf8', 'secondary', 'Sky blue', 'Himmelblå'),
    color('#34d399', 'secondary', 'Mint', 'Mint'),
    color('#fb7185', 'secondary', 'Coral', 'Koral'),
  ],
};

export const DEFAULT_ACCENT = DEFAULT_BRAND.defaultAccent;

function luminance(hex: string): number | null {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return null;
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two hex colours (1–21). Returns 1 for invalid input. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return 1;
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** The accent is also used for text and links on white, so it needs WCAG AA contrast (4.5:1) against white. */
export const accentReadable = (hex: string) => contrastRatio(hex, '#ffffff') >= 4.5;

/** Organisation-wide brand lock, set by an admin. */
export interface BrandLock {
  locked: boolean;
  /** allow the light secondary colours (low contrast as text) */
  allowLight: boolean;
}

export const DEFAULT_BRAND_LOCK: BrandLock = { locked: false, allowLight: false };

/** Accent colours allowed under the lock. */
export function allowedAccents(lock: BrandLock, brand: OrgBrand = DEFAULT_BRAND): BrandColor[] {
  return brand.colors.filter((c) => lock.allowLight || accentReadable(c.hex));
}

/** What in a theme breaks the brand lock (empty = allowed). */
export function themeProblems(
  theme: { accent: string; fonts: { heading: string; body: string; detail: string }; style?: string },
  lock: BrandLock,
  brand: OrgBrand = DEFAULT_BRAND,
): ('accent' | 'fonts' | 'style')[] {
  if (!lock.locked) return [];
  const out: ('accent' | 'fonts' | 'style')[] = [];
  // Only the Campus style carries the organisation's brand.
  if (theme.style && theme.style !== 'campus') out.push('style');
  if (!allowedAccents(lock, brand).some((c) => c.hex.toLowerCase() === theme.accent.toLowerCase())) out.push('accent');
  const f = theme.fonts;
  if (!FONT_PAIRS.some((p) => p.roles.heading === f.heading && p.roles.body === f.body && p.roles.detail === f.detail)) out.push('fonts');
  return out;
}
