import { useId } from 'react';
import { accentReadable, contrastRatio, type BrandColor, type BrandLock } from '@scomposer/schema';
import { useBrand } from '../brand';
import { fmt, useI18n } from '../i18n';

const sameHex = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Swatches from the organisation's brand (the server's brand file), plus a free colour picker for exceptions.
 * With a brand lock, only the approved swatches are offered and the free picker is hidden.
 */
export function AccentPicker({ value, onChange, lock }: { value: string; onChange: (hex: string, key?: string) => void; lock?: BrandLock }) {
  const locked = !!lock?.locked;
  const showLight = !locked || lock!.allowLight;
  const { t, lang } = useI18n();
  const customId = useId();
  const brand = useBrand();
  const current = brand.colors.find((c) => sameHex(c.hex, value));
  const defaultColour = brand.colors.find((c) => sameHex(c.hex, brand.defaultAccent));
  const ratio = contrastRatio(value, '#ffffff');

  const primary = brand.colors.filter((c) => c.group === 'primary');
  const secondary = brand.colors.filter((c) => c.group === 'secondary' && accentReadable(c.hex));
  const light = brand.colors.filter((c) => c.group === 'secondary' && !accentReadable(c.hex));

  const swatches = (colors: BrandColor[]) => (
    <div className="swatches">
      {colors.map((c) => {
        const selected = sameHex(c.hex, value);
        return (
          <button
            key={c.hex}
            type="button"
            role="radio"
            aria-checked={selected}
            className={`swatch${selected ? ' is-selected' : ''}`}
            style={{ ['--swatch' as string]: c.hex }}
            title={`${c.name[lang]} · ${c.hex}`}
            aria-label={`${c.name[lang]} (${c.hex})`}
            onClick={() => onChange(c.hex)}
          />
        );
      })}
    </div>
  );

  return (
    <div className="field accent-picker" role="radiogroup" aria-label={t.accent}>
      <span className="field-label">{t.accent}</span>
      <p className="accent-current">
        <span className="swatch-dot" style={{ background: value }} aria-hidden="true" />
        <strong>{current ? current.name[lang] : t.accentCustom}</strong>
        <code>{value}</code>
      </p>
      {primary.length > 0 && (
        <>
          <span className="swatch-group-label">{t.accentPrimary}</span>
          {swatches(primary)}
        </>
      )}
      {secondary.length > 0 && (
        <>
          <span className="swatch-group-label">{t.accentSecondary}</span>
          {swatches(secondary)}
        </>
      )}
      {showLight && light.length > 0 && (
        <>
          <span className="swatch-group-label">{t.accentLight}</span>
          {swatches(light)}
        </>
      )}
      {!accentReadable(value) && (
        <p className="accent-warning" role="status">
          {fmt(t.accentLowContrast, { ratio: ratio.toFixed(1).replace('.', lang === 'da' ? ',' : '.') })}
        </p>
      )}
      {locked ? (
        <p className="field-help brand-locked">{t.brandLockedColours}</p>
      ) : (
      <details className="form-section" open={!current}>
        <summary>{t.accentCustom}</summary>
        <p className="field-help">{t.accentCustomHelp}</p>
        <div className="row">
          <input id={customId} type="color" value={value} aria-label={t.accentCustom} onChange={(e) => onChange(e.target.value, 'accent')} />
          <code>{value}</code>
          {!sameHex(value, brand.defaultAccent) && (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => onChange(brand.defaultAccent)}>
              {fmt(t.accentReset, { name: defaultColour?.name[lang] ?? brand.defaultAccent })}
            </button>
          )}
        </div>
      </details>
      )}
    </div>
  );
}
