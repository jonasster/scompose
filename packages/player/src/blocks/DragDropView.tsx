import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { BlockOf, DragDropQuestion, DragItem, DropZone } from '@scomposer/schema';
import { fmt } from '../labels';
import { safeHtml, usePlayerEnv } from '../context';
import { IconCheck, IconX } from '../Icons';
import { Feedback, type QuestionViewProps } from './QuestionView';
import { scoreDragDrop, type Placement } from '../progress';

const TRAY = '__tray__';

interface Drag {
  itemId: string;
  /** pointer offset inside the chip, so it does not jump */
  dx: number;
  dy: number;
  x: number;
  y: number;
  width: number;
  moved: boolean;
}

export interface BoardData {
  image: string;
  alt: string;
  showZoneLabels: boolean;
  zones: DropZone[];
  items: DragItem[];
}

interface BoardProps {
  data: BoardData;
  placement: Placement;
  onPlace: (itemId: string, zoneId: string | null) => void;
  /** after submit: lock items and mark them right or wrong */
  submitted: boolean;
}

/**
 * The zones, the tray and the items. Learners drag items with a mouse or finger, or pick an item
 * (click, Enter or Space) and then pick a zone. Both paths work everywhere. Used by the
 * drag-and-drop block and by the drag-and-drop quiz question.
 */
export function DragDropBoard({ data, placement, onPlace, submitted }: BoardProps) {
  const { labels, resolveMedia } = usePlayerEnv();
  const [selected, setSelected] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hoverZone, setHoverZone] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (submitted) setSelected(null);
    if (!submitted && !Object.keys(placement).length) setAnnounce('');
  }, [submitted, placement]);

  const zoneName = (zoneId: string | null) => {
    if (!zoneId) return labels.ddTray;
    const i = data.zones.findIndex((z) => z.id === zoneId);
    return data.zones[i]?.label || fmt(labels.ddZone, { n: i + 1 });
  };
  const itemName = (item: DragItem) => item.text || item.alt || labels.ddItem;

  const place = (itemId: string, zoneId: string | null) => {
    const item = data.items.find((i) => i.id === itemId);
    if (!item || submitted) return;
    onPlace(itemId, zoneId);
    setSelected(null);
    setAnnounce(fmt(zoneId ? labels.ddPlaced : labels.ddReturned, { item: itemName(item), zone: zoneName(zoneId) }));
  };

  // Drop targets are found under the pointer, so zones need no per-element handlers during a drag.
  const targetAt = (x: number, y: number): string | null | undefined => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-dd-target]');
    if (!el || !rootRef.current?.contains(el)) return undefined;
    const t = el.dataset.ddTarget!;
    return t === TRAY ? null : t;
  };

  useEffect(() => {
    if (!drag) return;
    const onMove = (e: PointerEvent) => {
      const moved = drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6;
      setDrag((d) => (d ? { ...d, x: e.clientX, y: e.clientY, moved } : d));
      if (moved) {
        const t = targetAt(e.clientX, e.clientY);
        setHoverZone(t === undefined ? null : (t ?? TRAY));
      }
    };
    const onUp = (e: PointerEvent) => {
      if (drag.moved) {
        const t = targetAt(e.clientX, e.clientY);
        if (t !== undefined) place(drag.itemId, t);
      } else {
        setSelected((s) => (s === drag.itemId ? null : drag.itemId));
        const item = data.items.find((i) => i.id === drag.itemId);
        if (item) setAnnounce(fmt(labels.ddSelected, { item: itemName(item) }));
      }
      setDrag(null);
      setHoverZone(null);
    };
    const onCancel = () => {
      setDrag(null);
      setHoverZone(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag]);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelected(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const startDrag = (item: DragItem) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (submitted || e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.preventDefault();
    setDrag({ itemId: item.id, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, width: r.width, moved: false });
  };

  const hasImage = !!data.image;
  const selectedItem = data.items.find((i) => i.id === selected);

  const chip = (item: DragItem) => {
    const zoneId = placement[item.id] ?? null;
    const mark = submitted ? (zoneId === item.zoneId ? 'is-correct' : 'is-wrong') : '';
    const dragging = drag?.moved && drag.itemId === item.id;
    return (
      <button
        key={item.id}
        type="button"
        className={`sb-dd-item${selected === item.id ? ' is-selected' : ''}${dragging ? ' is-dragging' : ''} ${mark}`}
        aria-pressed={selected === item.id}
        aria-label={`${itemName(item)}${zoneId ? ` (${zoneName(zoneId)})` : ''}`}
        disabled={submitted}
        onPointerDown={startDrag(item)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          setSelected((s) => (s === item.id ? null : item.id));
          setAnnounce(fmt(labels.ddSelected, { item: itemName(item) }));
        }}
      >
        <ItemFace item={item} resolve={resolveMedia} />
        {submitted && (
          <span className="sb-dd-mark" aria-hidden="true">
            {mark === 'is-correct' ? <IconCheck width={14} height={14} strokeWidth={3} /> : <IconX width={14} height={14} strokeWidth={3} />}
          </span>
        )}
      </button>
    );
  };

  const zoneTarget = (zoneId: string, name: string) =>
    selectedItem && !submitted ? (
      <button type="button" className="sb-dd-target" onClick={() => place(selectedItem.id, zoneId)}>
        <span className="sb-sr-only">{fmt(labels.ddPlaceIn, { item: itemName(selectedItem), zone: name })}</span>
      </button>
    ) : null;

  const trayItems = data.items.filter((i) => !placement[i.id]);

  return (
    <div className={`sb-dd-wrap${selected ? ' has-selection' : ''}`} ref={rootRef}>
      <div className={hasImage ? 'sb-dd-board' : 'sb-dd-cats'} style={hasImage ? undefined : { ['--n' as string]: data.zones.length }}>
        {hasImage && <img className="sb-dd-image" src={resolveMedia(data.image)} alt={data.alt} draggable={false} />}
        {data.zones.map((z, i) => {
          const name = z.label || fmt(labels.ddZone, { n: i + 1 });
          const showLabel = !hasImage || data.showZoneLabels;
          return (
            <div
              key={z.id}
              role="group"
              aria-label={name}
              data-dd-target={z.id}
              className={`sb-dd-zone${hoverZone === z.id ? ' is-over' : ''}`}
              style={hasImage ? { left: `${z.x}%`, top: `${z.y}%`, width: `${z.w}%`, height: `${z.h}%` } : undefined}
            >
              {zoneTarget(z.id, name)}
              {showLabel && <span className="sb-dd-zone-label">{name}</span>}
              <div className="sb-dd-zone-items">{data.items.filter((it) => placement[it.id] === z.id).map(chip)}</div>
            </div>
          );
        })}
      </div>

      <div className={`sb-dd-tray${hoverZone === TRAY ? ' is-over' : ''}`} data-dd-target={TRAY} role="group" aria-label={labels.ddTray}>
        {selectedItem && placement[selectedItem.id] && !submitted && (
          <button type="button" className="sb-dd-target" onClick={() => place(selectedItem.id, null)}>
            <span className="sb-sr-only">{fmt(labels.ddPlaceIn, { item: itemName(selectedItem), zone: labels.ddTray })}</span>
          </button>
        )}
        {trayItems.length === 0 ? <span className="sb-dd-tray-empty">{labels.ddTrayEmpty}</span> : trayItems.map(chip)}
      </div>

      <p className="sb-sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      {drag?.moved &&
        (() => {
          const item = data.items.find((i) => i.id === drag.itemId);
          return item ? (
            <div className="sb-dd-ghost" aria-hidden="true" style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.width }}>
              <ItemFace item={item} resolve={resolveMedia} />
            </div>
          ) : null;
        })()}
    </div>
  );
}

/** The drag-and-drop block: the board plus its own submit, score and try-again. */
export function DragDropView({ block, onComplete }: { block: BlockOf<'drag-drop'>; onComplete: () => void }) {
  const { labels } = usePlayerEnv();
  const uid = useId();
  const [placement, setPlacement] = useState<Placement>({});
  const [submitted, setSubmitted] = useState(false);
  const { correct, right } = scoreDragDrop(block.items, placement);
  const placedCount = block.items.filter((i) => placement[i.id]).length;

  return (
    <div className={`sb-kc sb-dd${submitted ? (correct ? ' was-correct' : ' was-wrong') : ''}`}>
      <p className="sb-eyebrow">{labels.dragDrop}</p>
      {block.prompt && <h3 id={`${uid}-prompt`} className="sb-question-prompt sb-rich" dangerouslySetInnerHTML={safeHtml(block.prompt)} />}
      <p className="sb-hint sb-dd-hint">{labels.ddHint}</p>
      <DragDropBoard data={block} placement={placement} onPlace={(id, z) => setPlacement((p) => ({ ...p, [id]: z }))} submitted={submitted} />
      {submitted && (
        <>
          <p className="sb-hint">{fmt(labels.ddScore, { n: right, total: block.items.length })}</p>
          <Feedback correct={correct} text={correct ? block.feedbackCorrect : block.feedbackIncorrect} />
        </>
      )}
      <div className="sb-actions">
        {!submitted ? (
          <button
            type="button"
            className="sb-btn"
            disabled={placedCount === 0}
            onClick={() => {
              setSubmitted(true);
              onComplete();
            }}
          >
            {labels.submit}
          </button>
        ) : (
          <button
            type="button"
            className="sb-btn sb-btn-ghost"
            onClick={() => {
              setSubmitted(false);
              setPlacement({});
            }}
          >
            {labels.tryAgain}
          </button>
        )}
      </div>
    </div>
  );
}

/** Drag and drop inside a knowledge check or quiz: the response is the zone id per item ('' = tray). */
export function DragDropQuestionView({ question: q, picked, onPick, submitted, headingLevel = 3 }: QuestionViewProps & { question: DragDropQuestion }) {
  const { labels } = usePlayerEnv();
  const uid = useId();
  const H = headingLevel === 2 ? 'h2' : 'h3';
  const placement: Placement = Object.fromEntries(q.items.map((it, i) => [it.id, picked[i] || null]));
  const onPlace = (itemId: string, zoneId: string | null) =>
    onPick(q.items.map((it, i) => (it.id === itemId ? (zoneId ?? '') : (picked[i] ?? ''))));
  return (
    <div className="sb-question sb-dd" role="group" aria-labelledby={`${uid}-prompt`}>
      {q.prompt && <H id={`${uid}-prompt`} className="sb-question-prompt sb-rich" dangerouslySetInnerHTML={safeHtml(q.prompt)} />}
      <p className="sb-hint sb-dd-hint">{labels.ddHint}</p>
      <DragDropBoard data={q} placement={placement} onPlace={onPlace} submitted={submitted} />
    </div>
  );
}

function ItemFace({ item, resolve }: { item: DragItem; resolve: (r: string) => string }) {
  return (
    <>
      {item.image && <img src={resolve(item.image)} alt="" draggable={false} />}
      {item.text && <span>{item.text}</span>}
    </>
  );
}
