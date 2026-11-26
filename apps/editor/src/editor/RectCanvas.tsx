import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { resolveMedia } from '../api';

export interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 10) / 10;

interface Props<R extends Rect> {
  image: string;
  rects: R[];
  label: (r: R, i: number) => string;
  /** apply a geometry change; `key` groups a whole drag into one undo step */
  onRect: (id: string, patch: Partial<Rect>, key: string) => void;
  help: string;
  /** extra class per rectangle, e.g. to colour correct areas */
  rectClass?: (r: R) => string;
}

/**
 * A background image with draggable, resizable rectangles positioned in percent.
 * Used for drag-and-drop zones and hotspot areas. Arrow keys move the focused
 * rectangle (Shift resizes, Alt makes smaller steps), so it also works without a mouse.
 */
export function RectCanvas<R extends Rect>({ image, rects, label, onRect, help, rectClass }: Props<R>) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);

  const startDrag = (r: R, mode: 'move' | 'resize') => (e: ReactPointerEvent) => {
    const board = boardRef.current;
    if (!board || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setActive(r.id);
    const box = board.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, rx: r.x, ry: r.y, rw: r.w, rh: r.h };
    const key = `rect-${r.id}-${mode}-${Date.now()}`;
    const onMove = (ev: PointerEvent) => {
      const dx = ((ev.clientX - start.x) / box.width) * 100;
      const dy = ((ev.clientY - start.y) / box.height) * 100;
      if (mode === 'move') onRect(r.id, { x: round(clamp(start.rx + dx, 0, 100 - start.rw)), y: round(clamp(start.ry + dy, 0, 100 - start.rh)) }, key);
      else onRect(r.id, { w: round(clamp(start.rw + dx, 5, 100 - start.rx)), h: round(clamp(start.rh + dy, 5, 100 - start.ry)) }, key);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const onKey = (r: R) => (e: KeyboardEvent) => {
    const step = e.altKey ? 0.5 : 2;
    const d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    const key = `rect-key-${r.id}`;
    if (e.shiftKey) onRect(r.id, { w: round(clamp(r.w + d[0], 5, 100 - r.x)), h: round(clamp(r.h + d[1], 5, 100 - r.y)) }, key);
    else onRect(r.id, { x: round(clamp(r.x + d[0], 0, 100 - r.w)), y: round(clamp(r.y + d[1], 0, 100 - r.h)) }, key);
  };

  return (
    <>
      <div className="zone-canvas" ref={boardRef}>
        <img src={resolveMedia(image)} alt="" draggable={false} />
        {rects.map((r, i) => (
          <div
            key={r.id}
            role="button"
            tabIndex={0}
            aria-label={`${label(r, i)} (${Math.round(r.x)}%, ${Math.round(r.y)}%)`}
            className={`zone-rect${active === r.id ? ' is-active' : ''} ${rectClass?.(r) ?? ''}`}
            style={{ left: `${r.x}%`, top: `${r.y}%`, width: `${r.w}%`, height: `${r.h}%` }}
            onPointerDown={startDrag(r, 'move')}
            onFocus={() => setActive(r.id)}
            onKeyDown={onKey(r)}
          >
            <span className="zone-rect-label">
              {i + 1}. {label(r, i)}
            </span>
            <span className="zone-rect-handle" onPointerDown={startDrag(r, 'resize')} aria-hidden="true" />
          </div>
        ))}
      </div>
      <p className="field-help">{help}</p>
    </>
  );
}
