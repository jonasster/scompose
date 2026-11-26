import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  blockCatalog,
  cloneBlock,
  flattenBlocks,
  isContentBlock,
  newColumns,
  type Block,
  type BlocksLesson,
  type ColumnsBlock,
  type ContentBlock,
  type Course,
} from '@scomposer/schema';
import { BlockView, labelPacks, PlayerEnvContext, themeAttrs, themeStyle } from '@scomposer/player';
import { api, resolveMedia, type CourseSummary } from '../api';
import { SaveToLibraryDialog } from './Library';
import { fmt, useI18n } from '../i18n';
import { InsertMenu } from './InsertMenu';
import { useDragReorder } from './useDragReorder';

interface Props {
  course: Course;
  lesson: BlocksLesson;
  selectedBlockId: string | null;
  onSelectBlock: (id: string | null) => void;
  update: (fn: (c: Course) => void, key?: string) => void;
  readOnly: boolean;
  /** open review comments per top-level block */
  commentCounts?: Record<string, number>;
  onOpenComments?: () => void;
}

export function blockLabel(block: Block, lang: 'da' | 'en') {
  if (block.type === 'columns') return `${lang === 'da' ? 'Kolonner' : 'Columns'} ${block.layout.replace(/-/g, '/')}`;
  const specific =
    block.type === 'knowledge-check' ? `kc-${block.question.kind}` : block.type === 'flashcards' && block.variant === 'stack' ? 'flashcards-stack' : null;
  const entry =
    (specific ? blockCatalog.find((e) => e.key === specific) : undefined) ??
    blockCatalog.find((e) => e.type === block.type && 'variant' in block && e.key === (block as { variant: string }).variant) ??
    blockCatalog.find((e) => e.type === block.type);
  return entry?.label[lang] ?? block.type;
}

/** Where a new block goes: top level of the lesson, or inside a column. */
type InsertTarget = { kind: 'lesson'; index: number } | { kind: 'column'; columnsId: string; column: number };

const sameTarget = (a: InsertTarget | null, b: InsertTarget) =>
  !!a && a.kind === b.kind && (a.kind === 'lesson' ? a.index === (b as { index: number }).index : a.columnsId === (b as { columnsId: string }).columnsId && a.column === (b as { column: number }).column);

export function LessonCanvas({ course, lesson, selectedBlockId, onSelectBlock, update, readOnly, commentCounts, onOpenComments }: Props) {
  const { t, lang } = useI18n();
  const [insertAt, setInsertAt] = useState<InsertTarget | null>(null);
  const drag = useDragReorder((from, to) => withLesson((l) => void l.blocks.splice(to, 0, l.blocks.splice(from, 1)[0])), 'blocks');

  const withLesson = (fn: (l: BlocksLesson) => void) =>
    update((c) => {
      const l = c.outline.find((i) => i.id === lesson.id);
      if (l && l.kind === 'lesson' && l.lessonType === 'blocks') fn(l);
    });

  const withColumns = (columnsId: string, fn: (b: ColumnsBlock) => void) =>
    withLesson((l) => {
      const b = l.blocks.find((x) => x.id === columnsId);
      if (b?.type === 'columns') fn(b);
    });

  // Move or copy a top-level block to the end of another blocks lesson.
  const otherLessons = course.outline.filter((it): it is BlocksLesson => it.kind === 'lesson' && it.lessonType === 'blocks' && it.id !== lesson.id);
  const [transferFor, setTransferFor] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);
  // Other courses the user can open, for "copy to another course" (loaded when the panel first opens).
  const [courseList, setCourseList] = useState<CourseSummary[] | null>(null);
  const [copyCourse, setCopyCourse] = useState('');
  const [saving, setSaving] = useState<Block | null>(null);
  useEffect(() => {
    if (transferFor && !courseList) void api.courses().then((r) => setCourseList(r.courses.filter((c) => c.id !== course.id)));
  }, [transferFor, courseList, course.id]);

  const copyToCourse = async (block: Block) => {
    const target = courseList?.find((c) => c.id === copyCourse) ?? courseList?.[0];
    if (!target) return;
    try {
      const r = await api.importBlocks(target.id, {
        sourceCourseId: course.id,
        blocks: [block],
        newLessonTitle: fmt(t.copiedLessonTitle, { course: course.title }),
      });
      setNotice(fmt(t.copiedToCourse, { course: target.title, lesson: r.lessonTitle }));
    } catch (e) {
      setNotice((e as Error).message);
    }
    setTransferFor(null);
  };

  const insertMany = (index: number, blocks: Block[]) => {
    withLesson((l) => void l.blocks.splice(index, 0, ...blocks));
    setInsertAt(null);
    if (blocks[0]) onSelectBlock(blocks[0].id);
  };

  const transfer = (block: Block, mode: 'move' | 'copy') => {
    const target = otherLessons.find((l) => l.id === transferTo) ?? otherLessons[0];
    if (!target) return;
    const moved = mode === 'copy' ? cloneBlock(block) : block;
    update((c) => {
      const from = c.outline.find((x) => x.id === lesson.id);
      const to = c.outline.find((x) => x.id === target.id);
      if (!from || !to || from.kind !== 'lesson' || to.kind !== 'lesson' || from.lessonType !== 'blocks' || to.lessonType !== 'blocks') return;
      if (mode === 'move') {
        const i = from.blocks.findIndex((b) => b.id === block.id);
        if (i < 0) return;
        from.blocks.splice(i, 1);
      }
      to.blocks.push(structuredClone(moved));
    });
    setTransferFor(null);
    if (mode === 'move' && selectedBlockId === block.id) onSelectBlock(null);
    setNotice(fmt(mode === 'move' ? t.moved : t.copied, { lesson: target.title || t.untitled }));
  };

  const insert = (target: InsertTarget, block: Block) => {
    if (target.kind === 'lesson') withLesson((l) => void l.blocks.splice(target.index, 0, block));
    else if (isContentBlock(block)) withColumns(target.columnsId, (b) => void b.columns[target.column].blocks.push(block));
    setInsertAt(null);
    onSelectBlock(block.id);
  };

  const menu = (target: InsertTarget) =>
    sameTarget(insertAt, target) && (
      <InsertMenu
        contentLang={course.language}
        inColumn={target.kind === 'column'}
        onPick={(b) => insert(target, b)}
        onPickLibrary={
          target.kind === 'lesson'
            ? async (item) => {
                const r = await api.insertFromLibrary(course.id, item.id);
                if (r.kind === 'blocks') insertMany(target.index, r.blocks);
              }
            : undefined
        }
        onClose={() => setInsertAt(null)}
      />
    );

  const insertLine = (index: number) => {
    const target: InsertTarget = { kind: 'lesson', index };
    return readOnly ? null : (
      <div className={`insert-line${sameTarget(insertAt, target) ? ' is-open' : ''}`}>
        <button type="button" className="insert-btn" aria-label={t.insertBlock} title={t.insertBlock} onClick={() => setInsertAt(sameTarget(insertAt, target) ? null : target)}>
          +
        </button>
        {menu(target)}
      </div>
    );
  };

  // Numbered dividers count across the lesson, including inside columns.
  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    let n = 0;
    for (const b of flattenBlocks(lesson.blocks)) if (b.type === 'divider' && b.variant === 'numbered') map.set(b.id, ++n);
    return map;
  }, [lesson.blocks]);
  const numberOf = (id: string) => numbers.get(id) ?? 1;

  /** Toolbar + selection frame for a block inside a column. */
  const renderCell = (columns: ColumnsBlock) => (child: ContentBlock, col: number, index: number, content: ReactNode) => {
    const selected = child.id === selectedBlockId;
    const count = columns.columns[col].blocks.length;
    const moveTo = (toCol: number) =>
      withColumns(columns.id, (b) => {
        const [moved] = b.columns[col].blocks.splice(index, 1);
        const target = b.columns[toCol].blocks;
        target.splice(Math.min(index, target.length), 0, moved);
      });
    return (
      <div
        className={`canvas-cell${selected ? ' is-selected' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectBlock(child.id);
        }}
      >
        {!readOnly && (
          <div className="block-toolbar cell-toolbar" onClick={(e) => e.stopPropagation()}>
            <span className="block-name">{blockLabel(child, lang)}</span>
            <button type="button" className="icon-btn" disabled={col === 0} onClick={() => moveTo(col - 1)} aria-label={t.moveLeft} title={t.moveLeft}>
              ←
            </button>
            <button type="button" className="icon-btn" disabled={index === 0} onClick={() => withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index - 1, 0, b.columns[col].blocks.splice(index, 1)[0]))} aria-label={t.moveUp} title={t.moveUp}>
              ↑
            </button>
            <button type="button" className="icon-btn" disabled={index === count - 1} onClick={() => withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index + 1, 0, b.columns[col].blocks.splice(index, 1)[0]))} aria-label={t.moveDown} title={t.moveDown}>
              ↓
            </button>
            <button type="button" className="icon-btn" disabled={col === columns.columns.length - 1} onClick={() => moveTo(col + 1)} aria-label={t.moveRight} title={t.moveRight}>
              →
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t.duplicate}
              title={t.duplicate}
              onClick={() => {
                const copy = cloneBlock(child);
                withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index + 1, 0, copy));
                onSelectBlock(copy.id);
              }}
            >
              ⧉
            </button>
            <button
              type="button"
              className="icon-btn danger"
              aria-label={t.delete}
              title={t.delete}
              onClick={() => {
                withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index, 1));
                if (selected) onSelectBlock(null);
              }}
            >
              ✕
            </button>
          </div>
        )}
        {content}
      </div>
    );
  };

  const renderColumnEnd = (columns: ColumnsBlock) => (col: number) => {
    if (readOnly) return null;
    const target: InsertTarget = { kind: 'column', columnsId: columns.id, column: col };
    const empty = columns.columns[col].blocks.length === 0;
    return (
      <div className={`column-add${empty ? ' is-empty' : ''}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="column-add-btn" onClick={() => setInsertAt(sameTarget(insertAt, target) ? null : target)}>
          + {empty ? t.emptyColumn : t.addToColumn}
        </button>
        {menu(target)}
      </div>
    );
  };

  return (
    <PlayerEnvContext.Provider value={{ labels: labelPacks[course.language], resolveMedia, editing: true }}>
      <div className="canvas sb-player" style={themeStyle(course.theme)} {...themeAttrs(course.theme)}>
        {notice && (
          <p className="canvas-notice" role="status">
            {notice}
          </p>
        )}
        <header className="sb-container canvas-lesson-header">
          <input
            className="canvas-title"
            value={lesson.title}
            readOnly={readOnly}
            aria-label={t.title}
            onChange={(e) => withLesson((l) => void (l.title = e.target.value))}
          />
        </header>

        {lesson.blocks.length === 0 && (
          <div className="canvas-empty">
            <p>{t.emptyLesson}</p>
            {!readOnly && (
              <div className="insert-line is-open is-inline">
                <button type="button" className="btn" onClick={() => setInsertAt({ kind: 'lesson', index: 0 })}>
                  + {t.addBlock}
                </button>
                {menu({ kind: 'lesson', index: 0 })}
              </div>
            )}
          </div>
        )}

        {lesson.blocks.map((block, i) => {
          const selected = block.id === selectedBlockId;
          return (
            <div key={block.id}>
              {i === 0 && insertLine(0)}
              <div
                id={`canvas-${block.id}`}
                className={`canvas-block${selected ? ' is-selected' : ''}${block.type === 'columns' ? ' is-columns' : ''}${drag.markClass(i)}`}
                onClick={() => onSelectBlock(block.id)}
                {...(readOnly ? {} : drag.target(i))}
              >
                {!!commentCounts?.[block.id] && (
                  <button
                    type="button"
                    className="comment-badge"
                    title={t.comments}
                    aria-label={`${t.comments}: ${commentCounts[block.id]}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenComments?.();
                    }}
                  >
                    💬 {commentCounts[block.id]}
                  </button>
                )}
                {!readOnly && (
                  <div className="block-toolbar" onClick={(e) => e.stopPropagation()}>
                    <span
                      className="drag-handle"
                      title={t.dragToMove}
                      aria-hidden="true"
                      {...drag.source(i, () => document.getElementById(`canvas-${block.id}`))}
                    >
                      ⠿
                    </span>
                    <span className="block-name">{blockLabel(block, lang)}</span>
                    <button type="button" className="icon-btn" onClick={() => onSelectBlock(block.id)} aria-label={t.edit} title={t.edit}>
                      ✎
                    </button>
                    {isContentBlock(block) && (
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={t.wrapInColumns}
                        title={t.wrapInColumns}
                        onClick={() => {
                          const wrapped = newColumns('50-50', (c) => (c === 0 ? [block] : []));
                          withLesson((l) => void l.blocks.splice(i, 1, structuredClone(wrapped)));
                          onSelectBlock(wrapped.id);
                        }}
                      >
                        ▥
                      </button>
                    )}
                    <button type="button" className="icon-btn" disabled={i === 0} aria-label={t.moveUp} title={t.moveUp} onClick={() => withLesson((l) => void l.blocks.splice(i - 1, 0, l.blocks.splice(i, 1)[0]))}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={i === lesson.blocks.length - 1}
                      aria-label={t.moveDown}
                      title={t.moveDown}
                      onClick={() => withLesson((l) => void l.blocks.splice(i + 1, 0, l.blocks.splice(i, 1)[0]))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t.duplicate}
                      title={t.duplicate}
                      onClick={() => {
                        const copy = cloneBlock(block);
                        withLesson((l) => void l.blocks.splice(i + 1, 0, copy));
                        onSelectBlock(copy.id);
                      }}
                    >
                      ⧉
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={t.moveToLesson}
                      title={t.moveToLesson}
                      aria-expanded={transferFor === block.id}
                      onClick={() => setTransferFor(transferFor === block.id ? null : block.id)}
                    >
                      ⇄
                    </button>
                    <button type="button" className="icon-btn" aria-label={t.saveToLibrary} title={t.saveToLibrary} onClick={() => setSaving(block)}>
                      ☆
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={t.delete}
                      title={t.delete}
                      onClick={() => {
                        withLesson((l) => void l.blocks.splice(i, 1));
                        if (selected) onSelectBlock(null);
                      }}
                    >
                      ✕
                    </button>
                    {transferFor === block.id && (
                      <div className="transfer-menu" role="dialog" aria-label={t.moveToLesson}>
                        {otherLessons.length > 0 && (
                          <>
                            <label className="field-label" htmlFor={`transfer-${block.id}`}>
                              {t.thisCourse}
                            </label>
                            <select id={`transfer-${block.id}`} className="input" value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
                              {otherLessons.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.title || t.untitled}
                                </option>
                              ))}
                            </select>
                            <div className="row">
                              <button type="button" className="btn btn-small" onClick={() => transfer(block, 'move')}>
                                {t.moveTo}
                              </button>
                              <button type="button" className="btn btn-small btn-ghost" onClick={() => transfer(block, 'copy')}>
                                {t.copyTo}
                              </button>
                            </div>
                          </>
                        )}
                        <label className="field-label transfer-course-label" htmlFor={`transfer-course-${block.id}`}>
                          {t.otherCourse}
                        </label>
                        {!courseList ? (
                          <p className="muted">{t.loading}</p>
                        ) : courseList.length === 0 ? (
                          <p className="muted">—</p>
                        ) : (
                          <>
                            <select id={`transfer-course-${block.id}`} className="input" value={copyCourse} onChange={(e) => setCopyCourse(e.target.value)}>
                              {courseList.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.title}
                                </option>
                              ))}
                            </select>
                            <button type="button" className="btn btn-small btn-ghost" onClick={() => void copyToCourse(block)}>
                              {t.copyToCourse}
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
                {block.type === 'continue' ? (
                  <div className="sb-container sb-gate canvas-gate">
                    <span className="sb-btn" aria-hidden="true">
                      {block.label || labelPacks[course.language].continue}
                    </span>
                    <p className="sb-hint">{t.continueGate}</p>
                  </div>
                ) : (
                  <div className="canvas-block-preview">
                    <BlockView
                      block={block}
                      numberOf={numberOf}
                      renderCell={block.type === 'columns' ? renderCell(block) : undefined}
                      renderColumnEnd={block.type === 'columns' ? renderColumnEnd(block) : undefined}
                    />
                  </div>
                )}
              </div>
              {insertLine(i + 1)}
            </div>
          );
        })}
      </div>
      {saving && (
        <SaveToLibraryDialog
          courseId={course.id}
          payload={{ kind: 'blocks', blocks: [saving] }}
          defaultTitle={blockLabel(saving, lang)}
          onClose={(ok) => {
            setSaving(null);
            if (ok) setNotice(t.libSaved);
          }}
        />
      )}
    </PlayerEnvContext.Provider>
  );
}
