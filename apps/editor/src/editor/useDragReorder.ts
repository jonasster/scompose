import { useState, type DragEvent } from 'react';

export interface DropMark {
  index: number;
  side: 'before' | 'after';
}

/**
 * Reordering a list with the browser's native drag and drop (mouse and pen).
 * Keyboard users keep the move up/down buttons. `onMove(from, to)` gets the final index.
 */
export function useDragReorder(onMove: (from: number, to: number) => void, scope: string) {
  const [from, setFrom] = useState<number | null>(null);
  const [mark, setMark] = useState<DropMark | null>(null);
  const type = `application/x-sb-${scope}`;

  const reset = () => {
    setFrom(null);
    setMark(null);
  };

  /** Spread on the element that starts the drag (a handle or the whole row). */
  const source = (index: number, dragImage?: () => HTMLElement | null) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData(type, String(index));
      const img = dragImage?.();
      if (img) e.dataTransfer.setDragImage(img, 24, 24);
      setFrom(index);
    },
    onDragEnd: reset,
  });

  /** Spread on each item that can be dropped onto; the drop lands before or after it depending on the pointer. */
  const target = (index: number) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (from === null || !e.dataTransfer.types.includes(type)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const r = e.currentTarget.getBoundingClientRect();
      const side = e.clientY < r.top + r.height / 2 ? 'before' : 'after';
      if (mark?.index !== index || mark.side !== side) setMark({ index, side });
    },
    onDrop: (e: DragEvent) => {
      if (from === null || !mark) return;
      e.preventDefault();
      let to = mark.index + (mark.side === 'after' ? 1 : 0);
      if (from < to) to -= 1;
      if (to !== from) onMove(from, to);
      reset();
    },
  });

  /** Class for showing the drop line and the item being dragged. */
  const markClass = (index: number) =>
    `${from === index ? ' is-dragging' : ''}${mark?.index === index && from !== null ? ` drop-${mark.side}` : ''}`;

  return { source, target, markClass, dragging: from !== null };
}
