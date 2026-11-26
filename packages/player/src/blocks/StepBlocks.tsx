import { useId, useRef, useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconArrowLeft, IconArrowRight } from '../Icons';
import { fmt } from '../labels';

/** One step at a time with previous/next and step dots. Arrow keys work while focus is in the block. */
export function ProcessView({ block }: { block: BlockOf<'process'> }) {
  const { labels, resolveMedia } = usePlayerEnv();
  const uid = useId();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const panelRef = useRef<HTMLDivElement>(null);
  const count = block.items.length;
  const i = Math.min(index, count - 1);
  const step = block.items[i];

  const go = (to: number) => {
    if (to < 0 || to >= count) return;
    setDir(to > i ? 1 : -1);
    setIndex(to);
    requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
  };

  return (
    <div
      className="sb-process"
      role="group"
      aria-roledescription={labels.process}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest('a, input, textarea')) return;
        if (e.key === 'ArrowRight') go(i + 1);
        else if (e.key === 'ArrowLeft') go(i - 1);
        else return;
        e.preventDefault();
      }}
    >
      <div className="sb-process-track" aria-hidden="true">
        <span style={{ transform: `scaleX(${(i + 1) / count})` }} />
      </div>
      <div
        ref={panelRef}
        key={step.id}
        id={`${uid}-panel`}
        tabIndex={-1}
        className={`sb-process-step ${dir > 0 ? 'from-right' : 'from-left'}`}
      >
        <p className="sb-eyebrow">{fmt(labels.stepOf, { n: i + 1, total: count })}</p>
        {step.image && <img className="sb-process-img" src={resolveMedia(step.image)} alt={step.alt} />}
        {step.title && <h3 className="sb-process-title">{step.title}</h3>}
        <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(step.html)} />
      </div>
      <div className="sb-process-nav">
        <button type="button" className="sb-btn sb-btn-ghost" disabled={i === 0} onClick={() => go(i - 1)}>
          <IconArrowLeft className="sb-btn-arrow-left" />
          {labels.previous}
        </button>
        <ol className="sb-process-dots" aria-label={labels.steps}>
          {block.items.map((s, k) => (
            <li key={s.id}>
              <button
                type="button"
                className={`sb-process-dot${k === i ? ' is-current' : ''}${k < i ? ' is-done' : ''}`}
                aria-current={k === i ? 'step' : undefined}
                aria-label={`${fmt(labels.stepOf, { n: k + 1, total: count })}${s.title ? `: ${s.title}` : ''}`}
                aria-controls={`${uid}-panel`}
                onClick={() => go(k)}
              />
            </li>
          ))}
        </ol>
        <button type="button" className="sb-btn" disabled={i === count - 1} onClick={() => go(i + 1)}>
          {labels.next}
          <IconArrowRight className="sb-btn-arrow" />
        </button>
      </div>
    </div>
  );
}

/** A vertical line of events; on wide screens they alternate left and right. */
export function TimelineView({ block }: { block: BlockOf<'timeline'> }) {
  const { resolveMedia } = usePlayerEnv();
  return (
    <ol className="sb-timeline" role="list">
      {block.items.map((ev, k) => (
        <li key={ev.id} className={`sb-tl-item ${k % 2 ? 'is-right' : 'is-left'}`} style={{ ['--i' as string]: k }}>
          <span className="sb-tl-dot" aria-hidden="true" />
          <div className="sb-tl-card">
            {ev.date && <p className="sb-tl-date">{ev.date}</p>}
            {ev.title && <h3 className="sb-tl-title">{ev.title}</h3>}
            {ev.image && <img className="sb-tl-img" src={resolveMedia(ev.image)} alt={ev.alt} />}
            <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(ev.html)} />
          </div>
        </li>
      ))}
    </ol>
  );
}
