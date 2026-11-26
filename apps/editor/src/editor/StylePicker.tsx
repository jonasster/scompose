import { FONTS, fontStack } from '@scomposer/fonts';
import { applyStyle, modeOf, STYLE_IDS, STYLES, styleAccents, styleOf, type BrandLock, type StyleId, type Theme } from '@scomposer/schema';
import { useBrand } from '../brand';
import { useI18n } from '../i18n';
import { RadioGroup } from './fields';

/** What each style card shows as its specimen: background, text and the face colours. Campus is drawn from the brand. */
const SPECIMEN: Record<Exclude<StyleId, 'campus'>, { bg: string; ink: string; bar: string[] }> = {
  folio: { bg: '#f7f8f6', ink: '#1b1f24', bar: ['#0e5e5a', '#f4e27a', '#d9dcd6'] },
  field: { bg: '#f3f4f1', ink: '#22262a', bar: ['#22262a', '#ffd400', '#1d4fd8'] },
  signal: { bg: '#0f1724', ink: '#e6ebf2', bar: ['#ffb547', '#3fd69a', '#172235'] },
  poster: { bg: '#2050d8', ink: '#ffffff', bar: ['#ff6b6b', '#ffc145', '#b79cff'] },
};

const sameHex = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Course style: Campus (the organisation's brand colours and a font pair) or one of four styles with fixed
 * fonts and their own palette. Under the brand lock only Campus can be chosen.
 */
export function StylePicker({ theme, onChange, lock }: { theme: Theme; onChange: (next: Theme) => void; lock: BrandLock }) {
  const { t, lang } = useI18n();
  const brand = useBrand();
  const current = styleOf(theme);
  const campusBar = [brand.defaultAccent, ...brand.colors.map((c) => c.hex).filter((h) => h !== brand.defaultAccent).slice(0, 1), '#f3f3f8'];
  const specimen = (id: StyleId) => (id === 'campus' ? { bg: brand.defaultAccent, ink: '#ffffff', bar: campusBar } : SPECIMEN[id]);

  return (
    <div className="field style-picker">
      <span className="field-label" id="style-picker-label">
        {t.courseStyle}
      </span>
      <p className="field-help">{t.courseStyleHelp}</p>
      <div className="style-cards" role="radiogroup" aria-labelledby="style-picker-label">
        {STYLE_IDS.map((id) => {
          const s = STYLES[id];
          const sp = specimen(id);
          const selected = current.id === id;
          const blocked = lock.locked && id !== 'campus';
          const headingFont = s.fonts ? fontStack(s.fonts.heading) : fontStack(theme.fonts.heading);
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={blocked}
              className={`style-card${selected ? ' is-selected' : ''}`}
              onClick={() => !selected && onChange(applyStyle(theme, id, brand))}
            >
              <span className="style-card-specimen" style={{ background: sp.bg, color: sp.ink, fontFamily: headingFont }} aria-hidden="true">
                <span className="style-card-aa">Aa</span>
                <span className="style-card-bar">
                  {sp.bar.map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                </span>
              </span>
              <span className="style-card-body">
                <span className="style-card-name">{s.name[lang]}</span>
                <span className="style-card-purpose">{s.purpose[lang]}</span>
              </span>
            </button>
          );
        })}
      </div>
      {lock.locked && <p className="field-help brand-locked">{t.styleLocked}</p>}

      {current.modes && (
        <RadioGroup
          label={t.styleMode}
          value={modeOf(theme) ?? current.modes[0]}
          onChange={(v) => onChange({ ...theme, mode: v })}
          options={current.modes.map((m) => [m, m === 'dark' ? t.styleModeDark : t.styleModeLight] as [typeof m, string])}
        />
      )}

      {current.fonts && (
        <>
          <div className="field" role="radiogroup" aria-label={t.accent}>
            <span className="field-label">{t.accent}</span>
            <div className="swatches">
              {styleAccents(current.id, brand).map((c) => {
                const on = sameHex(c.hex, theme.accent);
                return (
                  <button
                    key={c.hex}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`swatch${on ? ' is-selected' : ''}`}
                    style={{ ['--swatch' as string]: c.hex }}
                    title={`${c.name[lang]} · ${c.hex}`}
                    aria-label={`${c.name[lang]} (${c.hex})`}
                    onClick={() => onChange({ ...theme, accent: c.hex })}
                  />
                );
              })}
            </div>
            <p className="field-help">{t.styleAccentHelp}</p>
          </div>
          <p className="field-help style-fonts">
            {t.styleFonts}: <strong>{[...new Set([current.fonts.heading, current.fonts.body, current.fonts.detail])].map((f) => FONTS[f].label).join(' + ')}</strong>
          </p>
        </>
      )}
    </div>
  );
}
