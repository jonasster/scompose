import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconX } from '../Icons';
import { fmt } from '../labels';

type Marker = BlockOf<'labeled-graphic'>['items'][number];
const GAP = 30; // px between the marker and its card

/** A marker with neither a title nor text would open an empty card, so learners don't see it (the accessibility checker warns the author). */
const hasContent = (m: Marker) => m.title.trim() !== '' || m.html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim() !== '';

/** An image with numbered (or plus) markers. Each marker opens a short card; on narrow screens the card sits below the image. */
export function LabeledGraphicView({ block }: { block: BlockOf<'labeled-graphic'> }) {
  const { labels, resolveMedia } = usePlayerEnv();
  const uid = useId();
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const items = block.items.filter(hasContent);
  const active = items.find((m) => m.id === open);
  const activeIndex = active ? items.indexOf(active) : -1;

  // Place the card beside its marker, then keep it inside the image (a marker near an edge would push it out).
  // On phones the stylesheet shows the card below the image and overrides these positions.
  useLayoutEffect(() => {
    const board = boardRef.current;
    const card = cardRef.current;
    if (!active || !board || !card) return;
    const place = () => {
      const w = board.clientWidth;
      const h = board.clientHeight;
      const cw = card.offsetWidth;
      const ch = card.offsetHeight;
      const mx = (active.x / 100) * w;
      const my = (active.y / 100) * h;
      const right = mx + GAP;
      const left = mx - GAP - cw;
      // Prefer the side with more room; fall back to the other side, then clamp.
      let x = active.x > 55 ? left : right;
      if (x + cw > w && left >= 0) x = left;
      if (x < 0 && right + cw <= w) x = right;
      x = Math.min(Math.max(x, 0), Math.max(w - cw, 0));
      const y = Math.min(Math.max(my - 24, 0), Math.max(h - ch, 0));
      card.style.left = `${x}px`;
      card.style.top = `${y}px`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(board);
    ro.observe(card);
    return () => ro.disconnect();
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(null);
      document.getElementById(`${uid}-m-${open}`)?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, uid]);

  const toggle = (id: string) => {
    setOpen((o) => (o === id ? null : id));
    setSeen((s) => ({ ...s, [id]: true }));
  };

  if (!block.image) return <div className="sb-lg-empty sb-hint">{block.alt || labels.emptyLesson}</div>;

  return (
    <div className="sb-lg">
      {/* Markers are positioned against the stage only, so a card shown below the image on phones cannot move them. */}
      <div className="sb-lg-board" ref={boardRef}>
        <div className="sb-lg-stage">
          <img className="sb-lg-image" src={resolveMedia(block.image)} alt={block.alt} draggable={false} />
          {items.map((m, i) => (
            <button
              key={m.id}
              id={`${uid}-m-${m.id}`}
              type="button"
              className={`sb-lg-marker${open === m.id ? ' is-open' : ''}${seen[m.id] ? ' is-seen' : ''} is-${block.markerStyle}`}
              style={{ left: `${m.x}%`, top: `${m.y}%`, ['--i' as string]: i }}
              aria-expanded={open === m.id}
              aria-controls={`${uid}-card`}
              aria-label={m.title || fmt(labels.markerN, { n: i + 1 })}
              onClick={() => toggle(m.id)}
            >
              <span aria-hidden="true">{block.markerStyle === 'number' ? i + 1 : '+'}</span>
            </button>
          ))}
        </div>
        {active && (
          <div
            id={`${uid}-card`}
            key={active.id}
            role="region"
            aria-label={active.title || fmt(labels.markerN, { n: activeIndex + 1 })}
            ref={cardRef}
            className="sb-lg-card"
          >
            <button type="button" className="sb-icon-btn sb-lg-close" onClick={() => toggle(active.id)} aria-label={labels.closeMarker}>
              <IconX width={16} height={16} />
            </button>
            {active.title && <h3 className="sb-lg-title">{active.title}</h3>}
            <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(active.html)} />
          </div>
        )}
      </div>
    </div>
  );
}
