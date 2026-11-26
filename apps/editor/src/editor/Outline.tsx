import { useState } from 'react';
import { newBlocksLesson, newQuizLesson, newSection, type BlocksLesson, type Course, type OutlineItem } from '@scomposer/schema';
import { useI18n } from '../i18n';
import { ItemTools, move } from './fields';
import { useDragReorder } from './useDragReorder';
import { LessonLibraryDialog, SaveToLibraryDialog } from './Library';

interface Props {
  course: Course;
  selectedId: string | null;
  onSelect: (id: string) => void;
  update: (fn: (c: Course) => void, key?: string) => void;
  readOnly: boolean;
}

export function Outline({ course, selectedId, onSelect, update, readOnly }: Props) {
  const { t } = useI18n();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [savingLesson, setSavingLesson] = useState<BlocksLesson | null>(null);
  const [pickLesson, setPickLesson] = useState(false);
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.delete };
  const drag = useDragReorder((from, to) => update((c) => move(c.outline, from, to)), 'outline');

  const insert = (item: OutlineItem) => {
    update((c) => {
      const at = selectedId ? c.outline.findIndex((i) => i.id === selectedId) + 1 : c.outline.length;
      c.outline.splice(at || c.outline.length, 0, item);
    });
    if (item.kind === 'lesson') onSelect(item.id);
    setRenaming(item.id);
  };

  let lessonNo = 0;
  return (
    <nav className="outline" aria-label={t.outline}>
      <h2 className="panel-title">{t.outline}</h2>
      <ol className="outline-list">
        {course.outline.map((item, i) => {
          if (item.kind === 'lesson') lessonNo += 1;
          const isSelected = item.id === selectedId;
          return (
            <li
              key={item.id}
              className={`outline-row ${item.kind === 'section' ? 'is-section' : ''} ${isSelected ? 'is-selected' : ''}${drag.markClass(i)}`}
              {...(readOnly || renaming === item.id ? {} : { ...drag.source(i), ...drag.target(i) })}
            >
              {renaming === item.id && !readOnly ? (
                <input
                  className="input outline-rename"
                  autoFocus
                  defaultValue={item.title}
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
                  onClick={() => item.kind === 'lesson' && onSelect(item.id)}
                  onDoubleClick={() => !readOnly && setRenaming(item.id)}
                >
                  {item.kind === 'lesson' && (
                    <span className={`outline-icon ${item.lessonType}`} aria-hidden="true">
                      {item.lessonType === 'quiz' ? '?' : lessonNo}
                    </span>
                  )}
                  <span className="outline-title">{item.title || t.untitled}</span>
                  <span className="sr-only">
                    {' '}
                    ({item.kind === 'section' ? t.section : item.lessonType === 'quiz' ? t.quiz : t.lesson})
                  </span>
                </button>
              )}
              {!readOnly && (
                <span className="outline-tools">
                  <button type="button" className="icon-btn" onClick={() => setRenaming(item.id)} aria-label={t.rename} title={t.rename}>
                    ✎
                  </button>
                  {item.kind === 'lesson' && item.lessonType === 'blocks' && (
                    <button type="button" className="icon-btn" onClick={() => setSavingLesson(item)} aria-label={`${t.saveAsTemplate}: ${item.title}`} title={t.saveAsTemplate}>
                      ☆
                    </button>
                  )}
                  <ItemTools
                    index={i}
                    count={course.outline.length}
                    labels={toolLabels}
                    onMove={(to) => update((c) => move(c.outline, i, to))}
                    onRemove={() => {
                      if (!window.confirm(`${t.delete} "${item.title}"?`)) return;
                      update((c) => void c.outline.splice(i, 1));
                    }}
                  />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {!readOnly && (
        <div className="outline-add">
          <button type="button" className="btn btn-small" onClick={() => insert(newBlocksLesson(t.lesson))}>
            + {t.addLesson}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => insert(newQuizLesson(t.quiz, course.language))}>
            + {t.addQuiz}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => insert(newSection(t.section))}>
            + {t.addSection}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setPickLesson(true)}>
            + {t.fromLibrary}
          </button>
        </div>
      )}
      {savingLesson && (
        <SaveToLibraryDialog courseId={course.id} payload={{ kind: 'lesson', lesson: savingLesson }} defaultTitle={savingLesson.title} onClose={() => setSavingLesson(null)} />
      )}
      {pickLesson && <LessonLibraryDialog courseId={course.id} onInsert={(lesson) => insert(lesson)} onClose={() => setPickLesson(false)} />}
    </nav>
  );
}
