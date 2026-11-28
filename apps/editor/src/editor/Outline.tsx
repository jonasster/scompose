import { useState } from 'react';
import { cloneBlock, cloneQuestion, newBlocksLesson, newId, newQuizLesson, newSection, type BlocksLesson, type Course, type OutlineItem } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { DragDots, move } from './fields';
import { Menu } from './Menu';
import { useDragReorder } from './useDragReorder';
import { LessonLibraryDialog, SaveToLibraryDialog } from './Library';

interface Props {
  course: Course;
  selectedId: string | null;
  onSelect: (id: string) => void;
  update: (fn: (c: Course) => void, key?: string) => void;
  readOnly: boolean;
}

/** A copy of a lesson with fresh ids all the way down, so it can live next to the original. */
function copyOf(item: OutlineItem, title: string): OutlineItem {
  const copy = structuredClone(item);
  copy.id = newId();
  copy.title = title;
  if (copy.kind === 'lesson' && copy.lessonType === 'blocks') copy.blocks = copy.blocks.map((b) => cloneBlock(b));
  if (copy.kind === 'lesson' && copy.lessonType === 'quiz') copy.quiz.questions = copy.quiz.questions.map((q) => cloneQuestion(q));
  return copy;
}

export function Outline({ course, selectedId, onSelect, update, readOnly }: Props) {
  const { t } = useI18n();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [savingLesson, setSavingLesson] = useState<BlocksLesson | null>(null);
  const [pickLesson, setPickLesson] = useState(false);
  /** sections folded away in this session */
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const drag = useDragReorder((from, to) => update((c) => move(c.outline, from, to)), 'outline');

  const insert = (item: OutlineItem, after = selectedId) => {
    update((c) => {
      const at = after ? c.outline.findIndex((i) => i.id === after) + 1 : c.outline.length;
      c.outline.splice(at || c.outline.length, 0, item);
    });
    if (item.kind === 'lesson') onSelect(item.id);
    return item;
  };
  const toggle = (id: string) =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  let lessonNo = 0;
  let hiddenBy: string | null = null;
  return (
    <nav className="outline" aria-label={t.outline}>
      <h2 className="panel-title">{t.outline}</h2>
      <ol className="outline-list">
        {course.outline.map((item, i) => {
          if (item.kind === 'lesson') lessonNo += 1;
          if (item.kind === 'section') hiddenBy = collapsed.has(item.id) ? item.id : null;
          else if (hiddenBy) return null;
          const isSelected = item.id === selectedId;
          const isCollapsed = item.kind === 'section' && collapsed.has(item.id);
          const title = item.title || t.untitled;
          return (
            <li
              key={item.id}
              className={`outline-row ${item.kind === 'section' ? 'is-section' : ''} ${isSelected ? 'is-selected' : ''}${drag.markClass(i)}`}
              {...(readOnly || renaming === item.id ? {} : { ...drag.source(i), ...drag.target(i) })}
            >
              {!readOnly && (
                <span className="drag-handle outline-handle" title={t.dragToReorder} aria-hidden="true">
                  <DragDots />
                </span>
              )}
              {item.kind === 'section' && (
                <button
                  type="button"
                  className="outline-fold"
                  aria-expanded={!isCollapsed}
                  aria-label={fmt(isCollapsed ? t.expandSection : t.collapseSection, { title })}
                  onClick={() => toggle(item.id)}
                >
                  <span className={`outline-chevron${isCollapsed ? ' is-collapsed' : ''}`} aria-hidden="true" />
                </button>
              )}
              {renaming === item.id && !readOnly ? (
                <input
                  className="input outline-rename"
                  autoFocus
                  defaultValue={item.title}
                  // the name is selected, so typing replaces it (a new lesson is called "Lesson")
                  onFocus={(e) => e.target.select()}
                  aria-label={t.rename}
                  onBlur={(e) => {
                    const v = e.target.value.trim() || t.untitled;
                    update((c) => void (c.outline[i].title = v));
                    setRenaming(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') setRenaming(null);
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="outline-item"
                  aria-current={isSelected ? 'true' : undefined}
                  onClick={() => (item.kind === 'lesson' ? onSelect(item.id) : toggle(item.id))}
                  onDoubleClick={() => !readOnly && setRenaming(item.id)}
                >
                  {item.kind === 'lesson' && (
                    <span className={`outline-icon ${item.lessonType}`} aria-hidden="true">
                      {item.lessonType === 'quiz' ? '?' : lessonNo}
                    </span>
                  )}
                  <span className="outline-title">{title}</span>
                  <span className="sr-only">
                    {' '}
                    ({item.kind === 'section' ? t.section : item.lessonType === 'quiz' ? t.quiz : t.lesson})
                  </span>
                </button>
              )}
              {!readOnly && renaming !== item.id && (
                <Menu
                  label={fmt(t.lessonActions, { title })}
                  title={t.moreActions}
                  className="icon-btn dots-btn outline-more"
                  align="end"
                  items={[
                    { label: t.rename, onSelect: () => setRenaming(item.id) },
                    item.kind === 'lesson' && { label: t.duplicate, onSelect: () => setRenaming(insert(copyOf(item, fmt(t.lessonCopy, { title })), item.id).id) },
                    item.kind === 'lesson' && item.lessonType === 'blocks' && { label: t.saveAsTemplate, onSelect: () => setSavingLesson(item) },
                    { label: t.moveUp, disabled: i === 0, separator: true, onSelect: () => update((c) => move(c.outline, i, i - 1)) },
                    { label: t.moveDown, disabled: i === course.outline.length - 1, onSelect: () => update((c) => move(c.outline, i, i + 1)) },
                    {
                      label: t.delete,
                      danger: true,
                      separator: true,
                      onSelect: () => {
                        if (!window.confirm(`${t.delete} "${item.title}"?`)) return;
                        update((c) => void c.outline.splice(i, 1));
                      },
                    },
                  ]}
                >
                  ⋯
                </Menu>
              )}
            </li>
          );
        })}
      </ol>
      {!readOnly && (
        <div className="outline-add">
          <Menu
            className="btn btn-small"
            items={[
              { label: t.addLesson, onSelect: () => setRenaming(insert(newBlocksLesson(t.lesson)).id) },
              { label: t.addQuiz, onSelect: () => setRenaming(insert(newQuizLesson(t.quiz, course.language)).id) },
              { label: t.addSection, onSelect: () => setRenaming(insert(newSection(t.section)).id) },
              { label: t.fromLibrary, separator: true, onSelect: () => setPickLesson(true) },
            ]}
          >
            + {t.addMenu}
            <span className="menu-caret" aria-hidden="true" />
          </Menu>
        </div>
      )}
      {savingLesson && (
        <SaveToLibraryDialog courseId={course.id} payload={{ kind: 'lesson', lesson: savingLesson }} defaultTitle={savingLesson.title} onClose={() => setSavingLesson(null)} />
      )}
      {pickLesson && <LessonLibraryDialog courseId={course.id} onInsert={(lesson) => setRenaming(insert(lesson).id)} onClose={() => setPickLesson(false)} />}
    </nav>
  );
}
