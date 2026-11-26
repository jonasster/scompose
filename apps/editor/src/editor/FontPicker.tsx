import { FONT_IDS, FONT_PAIRS, FONTS, fontStack, type FontId } from '@scomposer/fonts';
import type { ThemeFonts } from '@scomposer/schema';
import { useI18n } from '../i18n';
import { Select } from './fields';

const same = (a: ThemeFonts, b: ThemeFonts) => a.heading === b.heading && a.body === b.body && a.detail === b.detail;

/** Curated pairings as live specimens, plus per-role selects for custom combinations. */
/** With a brand lock, only the curated pairs are offered (no custom combination). */
export function FontPicker({ value, accent, onChange, locked }: { value: ThemeFonts; accent: string; onChange: (v: ThemeFonts) => void; locked?: boolean }) {
  const { t } = useI18n();
  const isCustom = !FONT_PAIRS.some((p) => same(p.roles, value));
  // Fonts that belong to a course style are set by choosing that style, not here.
  const all = FONT_IDS.filter((id) => !FONTS[id].styleOnly).map((id) => [id, FONTS[id].label] as [FontId, string]);
  // Black cuts are display faces: offered for headings only.
  const textOptions = all.filter(([id]) => !FONTS[id].headingOnly);

  return (
    <div className="font-picker">
      <span className="field-label">{t.fontPairs}</span>
      <div className="font-pairs" role="radiogroup" aria-label={t.fontPairs}>
        {FONT_PAIRS.map((p) => {
          const selected = same(p.roles, value);
          const h = FONTS[p.roles.heading];
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`font-pair${selected ? ' is-selected' : ''}`}
              style={{ ['--accent' as string]: accent }}
              onClick={() => onChange({ ...p.roles })}
            >
              <span
                className="font-pair-specimen"
                style={{ fontFamily: fontStack(p.roles.heading), fontWeight: h.headingWeight, letterSpacing: h.headingTracking }}
              >
                Aa
              </span>
              <span className="font-pair-body">
                <span className="font-pair-eyebrow" style={{ fontFamily: fontStack(p.roles.detail), textTransform: p.roles.detail === 'geist-mono' ? 'none' : 'uppercase' }}>
                  {t.lesson} 01
                </span>
                <span className="font-pair-heading" style={{ fontFamily: fontStack(p.roles.heading), fontWeight: h.headingWeight, letterSpacing: h.headingTracking }}>
                  {t.fontSampleHeading}
                </span>
                <span className="font-pair-text" style={{ fontFamily: fontStack(p.roles.body) }}>
                  {t.fontSampleBody}
                </span>
                <span className="font-pair-name">{p.label}</span>
              </span>
            </button>
          );
        })}
      </div>
      {locked ? (
        <p className="field-help brand-locked">{t.brandLockedFonts}</p>
      ) : (
      <details className="form-section" open={isCustom}>
        <summary>{t.fontCustom}</summary>
        <div className="row">
          <Select label={t.fontHeading} value={value.heading} options={all} onChange={(v) => onChange({ ...value, heading: v })} />
          <Select label={t.fontBody} value={value.body} options={textOptions} onChange={(v) => onChange({ ...value, body: v })} />
          <Select label={t.fontDetail} value={value.detail} options={textOptions} onChange={(v) => onChange({ ...value, detail: v })} />
        </div>
      </details>
      )}
    </div>
  );
}
