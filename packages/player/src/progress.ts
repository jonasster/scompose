import type { Block, Course, DragItem, Lesson, QuizLesson } from '@scomposer/schema';
import type { LearnerState, StatusReport } from '@scomposer/scorm';

export const lessonsOf = (course: Course): Lesson[] =>
  course.outline.filter((i): i is Lesson => i.kind === 'lesson');

/** Blocks the learner must "complete" (answer, watch) before a complete-above gate opens. */
export function isTrackable(block: Block): boolean {
  if (block.type === 'knowledge-check' || block.type === 'drag-drop' || block.type === 'scenario') return true;
  if (block.type === 'interactive-video') return !!block.src;
  if (block.type === 'video') return block.source === 'upload' && block.requiredPercent > 0;
  return false;
}

export function quizExhausted(quiz: QuizLesson, state: LearnerState): boolean {
  const r = state.quizzes[quiz.id];
  return !!r && !r.passed && quiz.quiz.attempts > 0 && r.attempts >= quiz.quiz.attempts;
}

/** In restricted navigation a lesson unlocks once every earlier lesson is complete. */
export function isUnlocked(course: Course, state: LearnerState, lessonId: string): boolean {
  if (course.settings.navigation === 'free') return true;
  for (const l of lessonsOf(course)) {
    if (l.id === lessonId) return true;
    if (!state.completedLessons.includes(l.id)) return false;
  }
  return true;
}

/** Translates learner state into what gets reported to the LMS. */
export function evaluate(course: Course, state: LearnerState): StatusReport {
  const lessons = lessonsOf(course);
  const done = lessons.filter((l) => state.completedLessons.includes(l.id)).length;
  const progress = lessons.length ? done / lessons.length : 1;
  const quizzes = lessons.filter((l): l is QuizLesson => l.lessonType === 'quiz');
  const attempted = quizzes.filter((q) => state.quizzes[q.id]);

  const scorePercent = attempted.length
    ? quizzes.reduce((sum, q) => sum + (state.quizzes[q.id]?.best ?? 0), 0) / quizzes.length
    : undefined;

  let mode = course.settings.completion.mode;
  if (mode !== 'lessons' && quizzes.length === 0) mode = 'lessons';

  const lessonsOk = progress * 100 >= course.settings.completion.lessonPercent - 1e-9;
  const allPassed = quizzes.length > 0 && quizzes.every((q) => state.quizzes[q.id]?.passed);
  const anyFailed = attempted.some((q) => !state.quizzes[q.id].passed);

  if (mode === 'lessons') return { complete: lessonsOk, success: 'unknown', scorePercent, progress };

  const success = allPassed ? 'passed' : anyFailed ? 'failed' : 'unknown';
  const complete = mode === 'quiz' ? allPassed : allPassed && lessonsOk;
  return { complete, success, scorePercent, progress };
}

export function scoreQuestion(correctIds: string[], picked: string[]): boolean {
  if (correctIds.length !== picked.length) return false;
  const set = new Set(picked);
  return correctIds.every((id) => set.has(id));
}

/** item id -> zone id it was dropped on (null or missing = still in the tray) */
export type Placement = Record<string, string | null>;

/** Correct when every item sits in its own zone and every distractor stays in the tray. */
export function scoreDragDrop(items: DragItem[], placement: Placement): { correct: boolean; right: number } {
  const right = items.filter((i) => (placement[i.id] ?? null) === i.zoneId).length;
  return { correct: right === items.length, right };
}
