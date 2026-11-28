import { useState } from 'react';
import { newQuestion, questionText, type Course, type Question, type QuizLesson } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { ItemTools, move, Stepper, Toggle } from './fields';
import { QuestionEditor } from './QuestionEditor';

interface Props {
  lesson: QuizLesson;
  contentLang: 'da' | 'en';
  courseId: string;
  update: (fn: (c: Course) => void, key?: string) => void;
  readOnly: boolean;
}

export function QuizEditor({ lesson, update, readOnly, contentLang, courseId }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | null>(lesson.quiz.questions[0]?.id ?? null);
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.delete };
  const [newKind, setNewKind] = useState<Question['kind']>('single');

  const withQuiz = (fn: (l: QuizLesson) => void, key?: string) =>
    update((c) => {
      const l = c.outline.find((i) => i.id === lesson.id);
      if (l && l.kind === 'lesson' && l.lessonType === 'quiz') fn(l);
    }, key);

  const add = (kind: Question['kind']) => {
    const q = newQuestion(kind, contentLang);
    withQuiz((l) => void l.quiz.questions.push(q));
    setOpen(q.id);
  };

  const s = lesson.quiz;
  return (
    <div className="quiz-editor">
      <input
        className="canvas-title"
        value={lesson.title}
        readOnly={readOnly}
        aria-label={t.title}
        onChange={(e) => withQuiz((l) => void (l.title = e.target.value), 'quiz-title')}
      />
      <fieldset className="card quiz-settings" disabled={readOnly}>
        <legend>{t.quizSettings}</legend>
        <div className="row">
          <Stepper label={t.passPercent} unit="%" value={s.passPercent} step={5} onChange={(v) => withQuiz((l) => void (l.quiz.passPercent = v), 'pass')} />
          <Stepper label={t.attempts} help={t.attemptsHelp} value={s.attempts} max={20} onChange={(v) => withQuiz((l) => void (l.quiz.attempts = v), 'attempts')} />
        </div>
        <Stepper
          label={t.drawCount}
          help={s.drawCount > 0 ? fmt(t.drawCountHelp, { n: Math.min(s.drawCount, s.questions.length), total: s.questions.length }) : t.drawCountAll}
          value={s.drawCount}
          max={Math.max(0, s.questions.length)}
          onChange={(v) => withQuiz((l) => void (l.quiz.drawCount = v), 'draw')}
        />
        <Toggle label={t.shuffle} checked={s.shuffle} onChange={(v) => withQuiz((l) => void (l.quiz.shuffle = v))} />
        <Toggle label={t.revealAnswers} checked={s.revealAnswers} onChange={(v) => withQuiz((l) => void (l.quiz.revealAnswers = v))} />
        <Toggle
          label={t.partialCredit}
          help={s.partialCredit ? t.partialCreditOn : t.partialCreditOff}
          checked={s.partialCredit}
          onChange={(v) => withQuiz((l) => void (l.quiz.partialCredit = v))}
        />
      </fieldset>

      <h2 className="panel-title">
        {t.questions} ({s.questions.length})
      </h2>
      <ol className="question-list">
        {s.questions.map((q, i) => (
          <li key={q.id} className="card question-card">
            <div className="question-card-head">
              <button type="button" className="question-toggle" aria-expanded={open === q.id} onClick={() => setOpen(open === q.id ? null : q.id)}>
                <strong>{i + 1}.</strong> <span>{questionText(q) || t.question}</span>
              </button>
              {!readOnly && (
                <ItemTools
                  index={i}
                  count={s.questions.length}
                  labels={toolLabels}
                  onMove={(to) => withQuiz((l) => move(l.quiz.questions, i, to))}
                  onRemove={s.questions.length > 1 ? () => withQuiz((l) => void l.quiz.questions.splice(i, 1)) : undefined}
                />
              )}
            </div>
            {open === q.id && (
              <fieldset disabled={readOnly} className="plain">
                <QuestionEditor
                  question={q}
                  contentLang={contentLang}
                  courseId={courseId}
                  change={(fn, key) =>
                    withQuiz((l) => {
                      const target = l.quiz.questions.find((x) => x.id === q.id);
                      if (target) fn(target);
                    }, key)
                  }
                />
              </fieldset>
            )}
          </li>
        ))}
      </ol>
      {!readOnly && (
        <div className="row add-question">
          <select className="input" value={newKind} aria-label={t.questionType} onChange={(e) => setNewKind(e.target.value as Question['kind'])}>
            {(
              [
                ['single', t.single],
                ['multiple', t.multiple],
                ['truefalse', t.truefalse],
                ['blanks', t.blanks],
                ['matching', t.matching],
                ['ordering', t.ordering],
                ['hotspot', t.hotspot],
                ['dragdrop', t.dragDropQuestion],
              ] as [Question['kind'], string][]
            ).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-small" onClick={() => add(newKind)}>
            + {t.addQuestion}
          </button>
        </div>
      )}
    </div>
  );
}
