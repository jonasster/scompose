import { useEffect, useState } from 'react';
import { EMBED_SITES, newId, toToolEmbedUrl, type BlockOf } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { Segmented, Stepper, TextInput, Toggle } from './fields';

type Change<T> = (fn: (b: T) => void, key?: string) => void;

export function TableForm({ block, change }: { block: BlockOf<'table'>; change: Change<BlockOf<'table'>> }) {
  const { t } = useI18n();
  const k = (f: string) => `${block.id}-${f}`;
  const cols = Math.max(1, ...block.rows.map((r) => r.length));
  const grid = block.rows.map((r) => Array.from({ length: cols }, (_, c) => r[c] ?? ''));

  return (
    <>
      <TextInput label={t.tableCaption} help={t.tableCaptionHelp} value={block.caption} onChange={(v) => change((b) => void (b.caption = v), k('cap'))} />
      <Toggle label={t.tableHeaderRow} checked={block.headerRow} onChange={(v) => change((b) => void (b.headerRow = v))} />
      <Toggle label={t.tableHeaderColumn} checked={block.headerColumn} onChange={(v) => change((b) => void (b.headerColumn = v))} />
      <div className="field">
        <span className="field-label">{fmt(t.tableSize, { rows: grid.length, cols })}</span>
        <div className="table-edit" style={{ gridTemplateColumns: `repeat(${cols}, minmax(90px, 1fr)) 28px` }}>
          {grid.map((row, r) => (
            <div key={r} className="table-edit-row" role="group" aria-label={fmt(t.tableRowN, { n: r + 1 })}>
              {row.map((cell, c) => (
                <textarea
                  key={c}
                  rows={1}
                  className={`input table-cell${(block.headerRow && r === 0) || (block.headerColumn && c === 0) ? ' is-head' : ''}`}
                  value={cell}
                  aria-label={fmt(t.tableCell, { r: r + 1, c: c + 1 })}
                  onChange={(e) =>
                    change((b) => {
                      while (b.rows[r].length < cols) b.rows[r].push('');
                      b.rows[r][c] = e.target.value;
                    }, k(`c${r}-${c}`))
                  }
                />
              ))}
              <button type="button" className="icon-btn danger" disabled={grid.length < 2} onClick={() => change((b) => void b.rows.splice(r, 1))} aria-label={fmt(t.tableRemoveRow, { n: r + 1 })} title={fmt(t.tableRemoveRow, { n: r + 1 })}>
                ✕
              </button>
            </div>
          ))}
        </div>
        <div className="row">
          <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => void b.rows.push(Array(cols).fill('')))}>
            + {t.tableAddRow}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => b.rows.forEach((r) => { while (r.length < cols) r.push(''); r.push(''); }))}>
            + {t.tableAddColumn}
          </button>
          <button type="button" className="btn btn-small btn-ghost" disabled={cols < 2} onClick={() => change((b) => b.rows.forEach((r) => (r.length = Math.min(r.length, cols - 1))))}>
            − {t.tableRemoveColumn}
          </button>
        </div>
      </div>
    </>
  );
}

export function CodeForm({ block, change }: { block: BlockOf<'code'>; change: Change<BlockOf<'code'>> }) {
  const { t } = useI18n();
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <TextInput label={t.codeLanguage} placeholder="Python, R, SQL …" value={block.language} onChange={(v) => change((b) => void (b.language = v), k('lang'))} />
      <div className="field">
        <label className="field-label" htmlFor={k('code')}>
          {t.code}
        </label>
        <textarea
          id={k('code')}
          className="input input-mono"
          rows={10}
          spellCheck={false}
          value={block.code}
          onChange={(e) => change((b) => void (b.code = e.target.value), k('code'))}
          onKeyDown={(e) => {
            // Tab inserts two spaces instead of leaving the field; Escape then Tab still moves on.
            if (e.key !== 'Tab' || e.shiftKey) return;
            e.preventDefault();
            const el = e.currentTarget;
            const { selectionStart: s, selectionEnd: end, value } = el;
            const next = value.slice(0, s) + '  ' + value.slice(end);
            change((b) => void (b.code = next), k('code'));
            requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
          }}
        />
        <p className="field-help">{t.codeHelp}</p>
      </div>
      <TextInput label={t.caption} value={block.caption} onChange={(v) => change((b) => void (b.caption = v), k('cap'))} />
    </>
  );
}

export function EmbedForm({ block, change }: { block: BlockOf<'embed'>; change: Change<BlockOf<'embed'>> }) {
  const { t } = useI18n();
  const k = (f: string) => `${block.id}-${f}`;
  const ok = block.url ? toToolEmbedUrl(block.url) : null;
  return (
    <>
      <TextInput label={t.embedAddress} placeholder="https://forms.office.com/…" value={block.url} onChange={(v) => change((b) => void (b.url = v), k('url'))} />
      {block.url && !ok && <p className="error">{t.embedNotAllowed}</p>}
      {ok && <p className="ok">{fmt(t.embedAllowed, { site: ok.site })}</p>}
      <p className="field-help">
        {t.embedSites} {EMBED_SITES.map((s) => s.name).join(', ')}.
      </p>
      <TextInput label={t.embedTitle} help={t.embedTitleHelp} value={block.title} onChange={(v) => change((b) => void (b.title = v), k('title'))} />
      {ok && !block.title.trim() && <p className="error">{t.embedTitleMissing}</p>}
      <Stepper label={t.embedHeight} min={200} max={1200} step={50} unit="px" value={block.height} onChange={(v) => change((b) => void (b.height = v), k('h'))} />
    </>
  );
}

const parseNum = (s: string) => {
  const v = s.trim().replace(/\s/g, '').replace(',', '.');
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/** A number field that accepts Danish decimal commas and keeps what is typed until it parses. */
function NumCell({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  const [text, setText] = useState(value == null ? '' : String(value).replace('.', ','));
  useEffect(() => {
    if (parseNum(text) !== value) setText(value == null ? '' : String(value).replace('.', ','));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const bad = parseNum(text) === undefined;
  return (
    <input
      className={`input table-cell${bad ? ' is-invalid' : ''}`}
      inputMode="decimal"
      value={text}
      aria-label={label}
      aria-invalid={bad || undefined}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNum(e.target.value);
        if (n !== undefined) onChange(n);
      }}
    />
  );
}

/** Reads rows copied from Excel or Sheets (tabs) or CSV (semicolons/commas): header row = series, first column = labels. */
export function parsePastedChart(text: string) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return null;
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim()));
  const names = rows[0].slice(1);
  if (!names.length) return null;
  return {
    labels: rows.slice(1).map((r) => r[0] ?? ''),
    series: names.map((name, si) => ({ id: newId(), name, values: rows.slice(1).map((r) => parseNum(r[si + 1] ?? '') ?? null) })),
  };
}

export function ChartForm({ block, change }: { block: BlockOf<'chart'>; change: Change<BlockOf<'chart'>> }) {
  const { t } = useI18n();
  const k = (f: string) => `${block.id}-${f}`;
  const [paste, setPaste] = useState<string | null>(null);
  const pie = block.variant === 'pie-chart';
  const series = pie ? block.series.slice(0, 1) : block.series;
  const cols = series.length;

  return (
    <>
      <Segmented
        label={t.chartType}
        value={block.variant}
        options={[
          ['bar-chart', t.chartBar],
          ['line-chart', t.chartLine],
          ['pie-chart', t.chartPie],
        ]}
        onChange={(v) => change((b) => void (b.variant = v))}
      />
      <TextInput label={t.chartTitle} value={block.title} onChange={(v) => change((b) => void (b.title = v), k('title'))} />
      <TextInput label={t.chartDescription} help={t.chartDescriptionHelp} value={block.description} onChange={(v) => change((b) => void (b.description = v), k('desc'))} />
      <TextInput label={t.chartUnit} help={t.chartUnitHelp} value={block.unit} onChange={(v) => change((b) => void (b.unit = v), k('unit'))} />
      <Toggle label={t.chartShowValues} checked={block.showValues} onChange={(v) => change((b) => void (b.showValues = v))} />

      <div className="field">
        <span className="field-label">{t.chartData}</span>
        {pie && block.series.length > 1 && <p className="field-help">{t.chartPieFirstSeries}</p>}
        <div className="table-edit chart-edit" style={{ gridTemplateColumns: `minmax(110px, 1.4fr) repeat(${cols}, minmax(80px, 1fr)) 28px` }}>
          <div className="table-edit-row" role="group" aria-label={t.chartSeries}>
            <span className="chart-edit-corner">{t.chartCategory}</span>
            {series.map((s, si) => (
              <div key={s.id} className="chart-edit-series">
                <input
                  className="input table-cell is-head"
                  value={s.name}
                  aria-label={fmt(t.chartSeriesName, { n: si + 1 })}
                  onChange={(e) => change((b) => void (b.series[si].name = e.target.value), k(`s${si}`))}
                />
                {!pie && block.series.length > 1 && (
                  <button type="button" className="icon-btn danger" onClick={() => change((b) => void b.series.splice(si, 1))} aria-label={fmt(t.chartRemoveSeries, { n: si + 1 })} title={fmt(t.chartRemoveSeries, { n: si + 1 })}>
                    ✕
                  </button>
                )}
              </div>
            ))}
            <span />
          </div>
          {block.labels.map((label, r) => (
            <div key={r} className="table-edit-row" role="group" aria-label={fmt(t.tableRowN, { n: r + 1 })}>
              <input className="input table-cell" value={label} aria-label={fmt(t.chartLabelN, { n: r + 1 })} onChange={(e) => change((b) => void (b.labels[r] = e.target.value), k(`l${r}`))} />
              {series.map((s, si) => (
                <NumCell
                  key={s.id}
                  value={s.values[r] ?? null}
                  label={`${label || r + 1} · ${s.name || si + 1}`}
                  onChange={(v) =>
                    change((b) => {
                      while (b.series[si].values.length <= r) b.series[si].values.push(null);
                      b.series[si].values[r] = v;
                    }, k(`v${r}-${si}`))
                  }
                />
              ))}
              <button
                type="button"
                className="icon-btn danger"
                disabled={block.labels.length < 2}
                onClick={() =>
                  change((b) => {
                    b.labels.splice(r, 1);
                    b.series.forEach((s) => void s.values.splice(r, 1));
                  })
                }
                aria-label={fmt(t.tableRemoveRow, { n: r + 1 })}
                title={fmt(t.tableRemoveRow, { n: r + 1 })}
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <div className="row">
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={() =>
              change((b) => {
                b.labels.push('');
                b.series.forEach((s) => void s.values.push(null));
              })
            }
          >
            + {t.tableAddRow}
          </button>
          {!pie && (
            <button
              type="button"
              className="btn btn-small btn-ghost"
              disabled={block.series.length >= 8}
              onClick={() => change((b) => void b.series.push({ id: newId(), name: `${t.chartSeries} ${b.series.length + 1}`, values: b.labels.map(() => null) }))}
            >
              + {t.chartAddSeries}
            </button>
          )}
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setPaste(paste === null ? '' : null)} aria-expanded={paste !== null}>
            {t.chartPaste}
          </button>
        </div>
        {paste !== null && (
          <div className="chart-paste">
            <p className="field-help">{t.chartPasteHelp}</p>
            <textarea className="input" rows={5} value={paste} aria-label={t.chartPaste} onChange={(e) => setPaste(e.target.value)} />
            <div className="row">
              <button
                type="button"
                className="btn btn-small"
                disabled={!parsePastedChart(paste)}
                onClick={() => {
                  const data = parsePastedChart(paste);
                  if (!data) return;
                  change((b) => {
                    b.labels = data.labels;
                    b.series = data.series;
                  });
                  setPaste(null);
                }}
              >
                {t.chartUseData}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
