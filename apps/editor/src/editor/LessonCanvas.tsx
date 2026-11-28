import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  blockCatalog,
  cloneBlock,
  findBlock,
  flattenBlocks,
  isContentBlock,
  newColumns,
  type Block,
  type BlocksLesson,
  type ColumnsBlock,
  type ContentBlock,
  type Course,
} from '@scomposer/schema';
import { BlockView, labelPacks, PlayerEnvContext, themeAttrs, themeStyle, type EditFieldSpec } from '@scomposer/player';
import { InlineField } from './InlineField';
import { api, resolveMedia, type CourseSummary } from '../api';
import { SaveToLibraryDialog } from './Library';
import { fmt, useI18n } from '../i18n';
import { InsertMenu } from './InsertMenu';
import { Menu } from './Menu';
import { DragDots } from './fields';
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

/**
 * Writes one field of a block, following a path of keys and item ids (see EditFieldSpec):
 * ['items', 'k3j9', 'html'] is the html of the item with id k3j9.
 */
export function setField(block: Block, path: string[], value: string) {
  let cur: unknown = block;
  for (const seg of path.slice(0, -1)) {
    cur = Array.isArray(cur) ? cur.find((x: { id?: string }) => x.id === seg) : (cur as Record<string, unknown>)?.[seg];
    if (cur == null) return;
  }
  (cur as Record<string, unknown>)[path[path.length - 1]] = value;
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

  /** ✎: select the block and put the caret in its first text on the canvas, if it has any (the keyboard's way in). */
  const editBlock = (id: string, from: HTMLElement) => {
    onSelectBlock(id);
    const holder = from.closest<HTMLElement>('.canvas-cell, .canvas-block');
    requestAnimationFrame(() => holder?.querySelector<HTMLElement>('.canvas-block-preview [data-edit-field], .canvas-gate [data-edit-field], .canvas-cell [data-edit-field]')?.focus());
  };

  // Text typed on the canvas: written into the block like the panel does, one undo step per field.
  const editField = (spec: EditFieldSpec) => {
    const hit = findBlock(course, spec.blockId);
    return (
      <InlineField
        key={`${spec.blockId}:${spec.path.join('.')}`}
        spec={spec}
        blockName={hit ? blockLabel(hit.block, lang) : ''}
        onChange={(v) =>
          update((c) => {
            const target = findBlock(c, spec.blockId);
            if (target) setField(target.block, spec.path, v);
          }, `${spec.blockId}-${spec.path.join('-')}`)
        }
      />
    );
  };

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
    const duplicate = () => {
      const copy = cloneBlock(child);
      withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index + 1, 0, copy));
      onSelectBlock(copy.id);
    };
    const remove = () => {
      withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index, 1));
      if (selected) onSelectBlock(null);
    };
    /** The block leaves the columns and goes into the lesson right after them. */
    const takeOut = () => {
      withLesson((l) => {
        const at = l.blocks.findIndex((x) => x.id === columns.id);
        const b = l.blocks[at];
        if (b?.type !== 'columns') return;
        const [moved] = b.columns[col].blocks.splice(index, 1);
        if (moved) l.blocks.splice(at + 1, 0, moved);
      });
      onSelectBlock(child.id);
    };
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
            <button type="button" className="icon-btn edit-btn" onClick={(e) => editBlock(child.id, e.currentTarget)} aria-label={t.edit} title={t.edit}>
              ✎
            </button>
            {/* in a narrow column only edit and "⋯" show; the rest is in the menu (see .cell-wide) */}
            <button type="button" className="icon-btn cell-wide" disabled={index === 0} onClick={() => withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index - 1, 0, b.columns[col].blocks.splice(index, 1)[0]))} aria-label={t.moveUp} title={t.moveUp}>
              ↑
            </button>
            <button type="button" className="icon-btn cell-wide" disabled={index === count - 1} onClick={() => withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index + 1, 0, b.columns[col].blocks.splice(index, 1)[0]))} aria-label={t.moveDown} title={t.moveDown}>
              ↓
            </button>
            <button type="button" className="icon-btn cell-wide" aria-label={t.duplicate} title={t.duplicate} onClick={duplicate}>
              ⧉
            </button>
            <button type="button" className="icon-btn danger cell-wide" aria-label={t.delete} title={t.delete} onClick={remove}>
              ✕
            </button>
            <Menu
              label={`${t.moreActions}: ${blockLabel(child, lang)}`}
              title={t.moreActions}
              className="icon-btn dots-btn"
              align="end"
              items={[
                { label: t.moveLeft, disabled: col === 0, onSelect: () => moveTo(col - 1) },
                { label: t.moveRight, disabled: col === columns.columns.length - 1, onSelect: () => moveTo(col + 1) },
                { label: t.takeOutOfColumns, onSelect: takeOut },
                { label: t.saveToLibrary, separator: true, onSelect: () => setSaving(child) },
                // in a narrow column these are only here
                { label: t.moveUp, className: 'cell-narrow', separator: true, disabled: index === 0, onSelect: () => withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index - 1, 0, b.columns[col].blocks.splice(index, 1)[0])) },
                { label: t.moveDown, className: 'cell-narrow', disabled: index === count - 1, onSelect: () => withColumns(columns.id, (b) => void b.columns[col].blocks.splice(index + 1, 0, b.columns[col].blocks.splice(index, 1)[0])) },
                { label: t.duplicate, className: 'cell-narrow', onSelect: duplicate },
                { label: t.delete, className: 'cell-narrow', danger: true, onSelect: remove },
              ]}
            >
              ⋯
            </Menu>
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
    <PlayerEnvContext.Provider value={{ labels: labelPacks[course.language], resolveMedia, editing: true, editField: readOnly ? undefined : editField }}>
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
                      <DragDots />
                    </span>
                    <span className="block-name">{blockLabel(block, lang)}</span>
                    <button type="button" className="icon-btn edit-btn" onClick={(e) => editBlock(block.id, e.currentTarget)} aria-label={t.edit} title={t.edit}>
                      ✎
                    </button>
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
                    <Menu
                      label={`${t.moreActions}: ${blockLabel(block, lang)}`}
                      title={t.moreActions}
                      className="icon-btn dots-btn"
                      align="end"
                      items={[
                        isContentBlock(block) && {
                          label: t.wrapInColumns,
                          onSelect: () => {
                            const wrapped = newColumns('50-50', (c) => (c === 0 ? [block] : []));
                            withLesson((l) => void l.blocks.splice(i, 1, structuredClone(wrapped)));
                            onSelectBlock(wrapped.id);
                          },
                        },
                        { label: t.moveToLesson, onSelect: () => setTransferFor(block.id) },
                        { label: t.saveToLibrary, onSelect: () => setSaving(block) },
                      ]}
                    >
                      ⋯
                    </Menu>
                    {transferFor === block.id && (
                      <div
                        className="transfer-menu"
                        role="dialog"
                        aria-label={t.moveToLesson}
                        ref={(el) => {
                          // opened from the "⋯" menu: focus its first choice
                          if (el && !el.contains(document.activeElement)) (el.querySelector<HTMLElement>('select') ?? el.querySelector<HTMLElement>('.transfer-head button'))?.focus();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.stopPropagation();
                            // back to the "⋯" button it was opened from
                            e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('.dots-btn')?.focus();
                            setTransferFor(null);
                          }
                        }}
                        onBlur={(e) => {
                          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setTransferFor(null);
                        }}
                      >
                        <div className="transfer-head">
                          <strong>{t.moveToLesson}</strong>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={t.close}
                            onClick={(e) => {
                              e.currentTarget.closest('.block-toolbar')?.querySelector<HTMLButtonElement>('.dots-btn')?.focus();
                              setTransferFor(null);
                            }}
                          >
                            ✕
                          </button>
                        </div>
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
                    {readOnly ? (
                      <span className="sb-btn" aria-hidden="true">
                        {block.label || labelPacks[course.language].continue}
                      </span>
                    ) : (
                      <span className="sb-btn">{editField({ blockId: block.id, path: ['label'], value: block.label, kind: 'line', role: 'label' })}</span>
                    )}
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
