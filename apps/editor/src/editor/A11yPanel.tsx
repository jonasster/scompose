import { useMemo } from 'react';
import { checkCourseA11y, type A11yIssue, type Course } from '@scomposer/schema';
import { fmt, useI18n, type Strings } from '../i18n';
import { Modal } from '../Modal';
import { blockLabel } from './LessonCanvas';
import { findBlock } from '@scomposer/schema';

/** Issue text in the editor language; `detail` is an item number when the rule is about one item in a block. */
export function issueText(t: Strings, issue: A11yIssue): string {
  const msg = t[`a11y_${issue.rule}` as keyof Strings] as string;
  return issue.detail ? `${msg} ${fmt(t.a11yItem, { n: issue.detail })}` : msg;
}

export function useA11yIssues(course: Course | null) {
  return useMemo(() => (course ? checkCourseA11y(course) : []), [course]);
}

/** The accessibility check: every issue, grouped by lesson; clicking one opens the block. */
export function A11yPanel({ course, onGo, onClose }: { course: Course; onGo: (lessonId: string, blockId?: string) => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const issues = useA11yIssues(course);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const courseLevel = issues.filter((i) => !i.lessonId);
  const lessons = course.outline.filter((o) => o.kind === 'lesson' && issues.some((i) => i.lessonId === o.id));

  return (
    <Modal title={t.a11yTitle} onClose={onClose} wide>
      <p className={issues.length ? '' : 'ok'}>
        {issues.length ? fmt(t.a11ySummary, { errors, warnings: issues.length - errors }) : t.a11yNone}
      </p>
      <p className="field-help">{t.a11yHelp}</p>
      {courseLevel.map((i, k) => (
        <p key={k} className={`a11y-issue is-${i.severity}`}>
          <span className="a11y-sev">{i.severity === 'error' ? t.a11yError : t.a11yWarning}</span>
          {issueText(t, i)}
        </p>
      ))}
      {lessons.map((l) => (
        <section key={l.id} className="a11y-lesson">
          <h3>{l.title || t.untitled}</h3>
          <ul>
            {issues
              .filter((i) => i.lessonId === l.id)
              .map((i, k) => {
                const hit = i.blockId ? findBlock(course, i.blockId) : null;
                return (
                  <li key={k}>
                    <button type="button" className={`a11y-issue is-${i.severity}`} onClick={() => onGo(l.id, i.blockId)}>
                      <span className="a11y-sev">{i.severity === 'error' ? t.a11yError : t.a11yWarning}</span>
                      <span>
                        {hit && <strong>{blockLabel(hit.block, lang)}: </strong>}
                        {issueText(t, i)}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </Modal>
  );
}
