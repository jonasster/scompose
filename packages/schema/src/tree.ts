import type { Block, ColumnsBlock, ContentBlock } from './blocks';
import { COLUMN_LAYOUTS, type ColumnLayout } from './layouts';
import type { Course } from './course';
import { newId } from './ids';

/** Every block in reading order, including blocks nested inside columns (containers come before their children). */
export function flattenBlocks(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    out.push(b);
    if (b.type === 'columns') for (const col of b.columns) out.push(...col.blocks);
  }
  return out;
}

export interface BlockLocation {
  lessonId: string;
  /** the array that holds the block (lesson blocks or a column's blocks) */
  container: Block[];
  index: number;
  block: Block;
  /** set when the block sits inside a columns block */
  parent?: { block: ColumnsBlock; columnIndex: number };
}

/** Finds a block anywhere in the course. Works on immer drafts too, so callers can mutate the result. */
export function findBlock(course: Course, blockId: string): BlockLocation | null {
  for (const item of course.outline) {
    if (item.kind !== 'lesson' || item.lessonType !== 'blocks') continue;
    for (let i = 0; i < item.blocks.length; i++) {
      const b = item.blocks[i];
      if (b.id === blockId) return { lessonId: item.id, container: item.blocks, index: i, block: b };
      if (b.type !== 'columns') continue;
      for (let c = 0; c < b.columns.length; c++) {
        const col = b.columns[c].blocks as Block[];
        const j = col.findIndex((x) => x.id === blockId);
        if (j >= 0) return { lessonId: item.id, container: col, index: j, block: col[j], parent: { block: b, columnIndex: c } };
      }
    }
  }
  return null;
}

/** Blocks that may be placed inside a column. */
export const isContentBlock = (b: Block): b is ContentBlock =>
  b.type !== 'columns' && b.type !== 'continue' && b.type !== 'scenario';

export function newColumns(layout: ColumnLayout, fill: (index: number, count: number) => ContentBlock[] = () => []): ColumnsBlock {
  const count = COLUMN_LAYOUTS[layout].length;
  return {
    id: newId(),
    type: 'columns',
    layout,
    align: 'start',
    width: 'wide',
    columns: Array.from({ length: count }, (_, i) => ({ id: newId(), blocks: fill(i, count) })),
  };
}

/**
 * Switches a columns block to another layout. Adds empty columns when needed;
 * when there are fewer columns, the extra columns' blocks move into the last one so nothing is lost.
 */
export function applyLayout(block: ColumnsBlock, layout: ColumnLayout): void {
  const count = COLUMN_LAYOUTS[layout].length;
  block.layout = layout;
  while (block.columns.length < count) block.columns.push({ id: newId(), blocks: [] });
  if (block.columns.length > count) {
    const extra = block.columns.splice(count);
    block.columns[count - 1].blocks.push(...extra.flatMap((c) => c.blocks));
  }
}

/** Grid track sizes for a layout, guarded against a column count that does not match. */
export function columnTracks(block: ColumnsBlock): string {
  const weights = COLUMN_LAYOUTS[block.layout] ?? COLUMN_LAYOUTS['50-50'];
  return block.columns.map((_, i) => `minmax(0, ${weights[i] ?? 1}fr)`).join(' ');
}
