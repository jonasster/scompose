import { describe, expect, it } from 'vitest';
import { applyLayout, blockCatalog, cloneBlock, collectMediaIds, columnTracks, findBlock, flattenBlocks, migrateCourse, newColumns, newCourse } from './index';
import type { ColumnsBlock } from './blocks';

function courseWithColumns() {
  const course = newCourse('K');
  const lesson = course.outline[0];
  if (lesson.kind !== 'lesson' || lesson.lessonType !== 'blocks') throw new Error();
  const cols = newColumns('33-67', (i) => [
    { id: `img${i}`, type: 'image', variant: 'centered', src: `media:m${i}`, alt: 'x', decorative: false, caption: '', html: '' },
  ]);
  lesson.blocks.push(cols);
  return { course, lesson, cols };
}

describe('columns', () => {
  it('validates every layout preset from the catalogue', () => {
    const { course, lesson } = courseWithColumns();
    for (const e of blockCatalog.filter((x) => x.family === 'layout')) lesson.blocks.push(e.create('en'));
    expect(() => migrateCourse(JSON.parse(JSON.stringify(course)))).not.toThrow();
  });

  it('rejects nested columns and gates inside columns', () => {
    const { course, cols } = courseWithColumns();
    (cols.columns[0].blocks as unknown[]).push(newColumns('50-50'));
    expect(() => migrateCourse(JSON.parse(JSON.stringify(course)))).toThrow();
    const again = courseWithColumns();
    (again.cols.columns[0].blocks as unknown[]).push({ id: 'g', type: 'continue', mode: 'button', label: '' });
    expect(() => migrateCourse(JSON.parse(JSON.stringify(again.course)))).toThrow();
  });

  it('finds and flattens nested blocks', () => {
    const { course, lesson, cols } = courseWithColumns();
    const hit = findBlock(course, 'img1');
    expect(hit?.parent?.block.id).toBe(cols.id);
    expect(hit?.parent?.columnIndex).toBe(1);
    expect(flattenBlocks(lesson.blocks).map((b) => b.id)).toContain('img0');
    expect(collectMediaIds(course).sort()).toEqual(['m0', 'm1']);
  });

  it('keeps content when switching to fewer columns', () => {
    const block = newColumns('33-33-33', (i) => [{ id: `t${i}`, type: 'text', variant: 'paragraph', heading: '', html: `${i}` }]);
    applyLayout(block, '50-50');
    expect(block.columns).toHaveLength(2);
    expect(block.columns[1].blocks.map((b) => b.id)).toEqual(['t1', 't2']);
    applyLayout(block, '50-25-25');
    expect(block.columns).toHaveLength(3);
    expect(columnTracks(block)).toBe('minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)');
  });

  it('clones with fresh ids all the way down', () => {
    const { cols } = courseWithColumns();
    const copy = cloneBlock(cols) as ColumnsBlock;
    expect(copy.id).not.toBe(cols.id);
    expect(copy.columns[0].id).not.toBe(cols.columns[0].id);
    expect(copy.columns[0].blocks[0].id).not.toBe('img0');
  });
});
