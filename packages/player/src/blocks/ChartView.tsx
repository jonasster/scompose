import { useEffect, useId, useRef, useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { usePlayerEnv } from '../context';

/** Series colours after the course accent: dark colours that keep contrast on white. */
const PALETTE = ['#007fa3', '#bb5b17', '#0e8563', '#cc445b', '#97701f', '#54616e', '#4114ef', '#a16547'];
const colour = (i: number) => (i === 0 ? 'var(--sb-accent)' : PALETTE[(i - 1) % PALETTE.length]);

/** Round axis steps: 1, 2, 2.5 or 5 times a power of ten, about five ticks. */
function niceScale(min: number, max: number) {
  if (min === max) max = min + 1;
  const raw = (max - min) / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return { lo, hi, ticks };
}

const fit = (text: string, px: number, size: number) => {
  const max = Math.max(3, Math.floor(px / (size * 0.58)));
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
};

/** Bar, line or pie chart in SVG with a data table for screen readers and anyone who prefers numbers. */
export function ChartView({ block }: { block: BlockOf<'chart'> }) {
  const { labels: L } = usePlayerEnv();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lang = (typeof document !== 'undefined' && document.documentElement.lang) || 'da';
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const show = (v: number | null | undefined) => (v == null ? '–' : `${nf.format(v)}${block.unit}`);
  const series = block.variant === 'pie-chart' ? block.series.slice(0, 1) : block.series;
  const small = width < 480;
  const font = small ? 11 : 13;
  const height = block.variant === 'pie-chart' ? Math.min(360, Math.max(220, width * 0.6)) : Math.min(380, Math.max(220, width * 0.55));
  const legend = block.variant === 'pie-chart' ? block.labels.map((l, i) => ({ name: l, c: colour(i) })) : series.length > 1 ? series.map((s, i) => ({ name: s.name, c: colour(i) })) : [];

  let body: React.ReactNode;
  if (block.variant === 'pie-chart') {
    const vals = block.labels.map((_, i) => Math.max(0, series[0]?.values[i] ?? 0));
    const total = vals.reduce((a, b) => a + b, 0) || 1;
    const r = height / 2 - 12;
    const cx = width / 2;
    const cy = height / 2;
    let angle = -Math.PI / 2;
    body = vals.map((v, i) => {
      const share = v / total;
      const a0 = angle;
      const a1 = (angle += share * Math.PI * 2);
      const mid = (a0 + a1) / 2;
      const p = (a: number, rr = r) => `${cx + rr * Math.cos(a)} ${cy + rr * Math.sin(a)}`;
      const d = share >= 0.9999 ? `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0` : `M ${cx} ${cy} L ${p(a0)} A ${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${p(a1)} Z`;
      if (!v) return null;
      return (
        <g key={i}>
          <path d={d} fill={colour(i)} stroke="var(--sb-surface, #fff)" strokeWidth={2}>
            <title>{`${block.labels[i]}: ${show(v)} (${Math.round(share * 100)} %)`}</title>
          </path>
          {block.showValues && share >= 0.06 && (
            <text x={cx + r * 0.64 * Math.cos(mid)} y={cy + r * 0.64 * Math.sin(mid)} className="sb-chart-onfill" textAnchor="middle" dominantBaseline="middle" fontSize={font}>
              {Math.round(share * 100)} %
            </text>
          )}
        </g>
      );
    });
  } else {
    const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
    const { lo, hi, ticks } = niceScale(Math.min(0, ...all), Math.max(0, ...all, 1));
    const left = Math.max(...ticks.map((t) => show(t).length)) * font * 0.6 + 12;
    const m = { top: 20, right: 12, bottom: font * 2.4, left };
    const w = width - m.left - m.right;
    const h = height - m.top - m.bottom;
    const y = (v: number) => m.top + h - ((v - lo) / (hi - lo)) * h;
    const band = w / block.labels.length;
    const grid = ticks.map((t) => (
      <g key={t}>
        <line x1={m.left} x2={width - m.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'sb-chart-zero' : 'sb-chart-grid'} />
        <text x={m.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={font} className="sb-chart-axis">
          {show(t)}
        </text>
      </g>
    ));
    const xLabels = block.labels.map((l, i) => (
      <text key={i} x={m.left + band * (i + 0.5)} y={height - font * 0.9} textAnchor="middle" fontSize={font} className="sb-chart-axis">
        <title>{l}</title>
        {fit(l, band - 4, font)}
      </text>
    ));
    if (block.variant === 'bar-chart') {
      const inner = Math.min(band * 0.8, 36 * series.length + 8);
      const bw = inner / series.length;
      body = (
        <>
          {grid}
          {block.labels.map((l, i) =>
            series.map((s, si) => {
              const v = s.values[i];
              if (v == null) return null;
              const x = m.left + band * i + (band - inner) / 2 + bw * si;
              const top = Math.min(y(v), y(0));
              return (
                <g key={`${i}-${si}`}>
                  <rect x={x + 1} y={top} width={Math.max(1, bw - 2)} height={Math.max(1, Math.abs(y(v) - y(0)))} rx={2} fill={colour(si)}>
                    <title>{`${l}${s.name ? ` · ${s.name}` : ''}: ${show(v)}`}</title>
                  </rect>
                  {block.showValues && bw >= font * 1.6 && (
                    <text x={x + bw / 2} y={v >= 0 ? top - 5 : top + Math.abs(y(v) - y(0)) + font} textAnchor="middle" fontSize={font - 1} className="sb-chart-value">
                      {show(v)}
                    </text>
                  )}
                </g>
              );
            }),
          )}
          {xLabels}
        </>
      );
    } else {
      body = (
        <>
          {grid}
          {series.map((s, si) => {
            const pts = s.values.map((v, i) => (v == null ? null : ([m.left + band * (i + 0.5), y(v)] as const)));
            // Gaps in the data break the line.
            const d = pts.reduce((acc, p, i) => (p ? `${acc}${i === 0 || !pts[i - 1] ? 'M' : 'L'}${p[0]} ${p[1]} ` : acc), '');
            return (
              <g key={s.id}>
                <path d={d} fill="none" stroke={colour(si)} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
                {pts.map(
                  (p, i) =>
                    p && (
                      <g key={i}>
                        <circle cx={p[0]} cy={p[1]} r={4.5} fill="var(--sb-surface, #fff)" stroke={colour(si)} strokeWidth={2.5}>
                          <title>{`${block.labels[i]}${s.name ? ` · ${s.name}` : ''}: ${show(s.values[i])}`}</title>
                        </circle>
                        {block.showValues && series.length === 1 && (
                          <text x={p[0]} y={p[1] - 10} textAnchor="middle" fontSize={font - 1} className="sb-chart-value">
                            {show(s.values[i])}
                          </text>
                        )}
                      </g>
                    ),
                )}
              </g>
            );
          })}
          {xLabels}
        </>
      );
    }
  }

  return (
    <figure className={`sb-chart sb-chart-${block.variant}`}>
      {block.title && (
        <figcaption id={`${id}-t`} className="sb-chart-title">
          {block.title}
        </figcaption>
      )}
      {block.description && (
        <p id={`${id}-d`} className="sb-chart-desc">
          {block.description}
        </p>
      )}
      <div ref={box} className="sb-chart-box">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={block.title ? `${id}-t` : undefined} aria-describedby={block.description ? `${id}-d` : undefined}>
          {body}
        </svg>
      </div>
      {legend.length > 0 && (
        <ul className="sb-chart-legend" aria-hidden="true">
          {legend.map((l, i) => (
            <li key={i}>
              <span className="sb-chart-swatch" style={{ background: l.c }} />
              {l.name}
            </li>
          ))}
        </ul>
      )}
      <details className="sb-chart-data">
        <summary>{L.chartData}</summary>
        <div className="sb-table-scroll">
          <table className="sb-table">
            {block.title && <caption className="sb-sr-only">{block.title}</caption>}
            <thead>
              <tr>
                <th scope="col">{L.chartCategory}</th>
                {series.map((s, i) => (
                  <th key={s.id} scope="col">
                    {s.name || `${i + 1}`}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.labels.map((l, i) => (
                <tr key={i}>
                  <th scope="row">{l}</th>
                  {series.map((s) => (
                    <td key={s.id}>{show(s.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
