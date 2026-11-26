import { describe, expect, it } from 'vitest';
import { newBlocksLesson, newCourse, newQuizLesson } from '@scomposer/schema';
import { emptyState } from '@scomposer/scorm';
import { evaluate, isUnlocked, scoreDragDrop, scoreQuestion } from './progress';

function courseWithQuiz(mode: 'lessons' | 'quiz' | 'both') {
  const c = newCourse('K');
  c.outline.push(newBlocksLesson('L2'), newQuizLesson('Q'));
  c.settings.completion.mode = mode;
  return c;
}

describe('evaluate', () => {
  it('lessons mode completes at the lesson threshold', () => {
    const c = courseWithQuiz('lessons');
    c.settings.completion.lessonPercent = 60;
    const ids = c.outline.map((i) => i.id);
    expect(evaluate(c, { ...emptyState(), completedLessons: [ids[0]] }).complete).toBe(false);
    const r = evaluate(c, { ...emptyState(), completedLessons: [ids[0], ids[1]] });
    expect(r.complete).toBe(true);
    expect(r.success).toBe('unknown');
  });

  it('quiz mode reports pass/fail and score', () => {
    const c = courseWithQuiz('quiz');
    const qid = c.outline[2].id;
    const failed = evaluate(c, { ...emptyState(), quizzes: { [qid]: { best: 40, attempts: 1, passed: false } } });
    expect(failed).toMatchObject({ complete: false, success: 'failed', scorePercent: 40 });
    const passed = evaluate(c, { ...emptyState(), quizzes: { [qid]: { best: 90, attempts: 2, passed: true } } });
    expect(passed).toMatchObject({ complete: true, success: 'passed', scorePercent: 90 });
  });

  it('both mode needs lessons and quiz', () => {
    const c = courseWithQuiz('both');
    const qid = c.outline[2].id;
    const r = evaluate(c, { ...emptyState(), quizzes: { [qid]: { best: 90, attempts: 1, passed: true } } });
    expect(r.complete).toBe(false);
  });

  it('falls back to lessons mode without quizzes', () => {
    const c = newCourse('K');
    c.settings.completion.mode = 'quiz';
    expect(evaluate(c, { ...emptyState(), completedLessons: [c.outline[0].id] }).complete).toBe(true);
  });
});

describe('navigation', () => {
  it('restricted mode locks later lessons', () => {
    const c = courseWithQuiz('lessons');
    c.settings.navigation = 'restricted';
    const [a, b] = c.outline.map((i) => i.id);
    expect(isUnlocked(c, emptyState(), a)).toBe(true);
    expect(isUnlocked(c, emptyState(), b)).toBe(false);
    expect(isUnlocked(c, { ...emptyState(), completedLessons: [a] }, b)).toBe(true);
  });
});

describe('scoreQuestion', () => {
  it('requires the exact set', () => {
    expect(scoreQuestion(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(scoreQuestion(['a', 'b'], ['a'])).toBe(false);
    expect(scoreQuestion(['a'], ['a', 'c'])).toBe(false);
  });
});

describe('drag and drop scoring', () => {
  const items = [
    { id: 'a', text: 'A', image: '', alt: '', zoneId: 'z1' },
    { id: 'b', text: 'B', image: '', alt: '', zoneId: 'z2' },
    { id: 'd', text: 'Distractor', image: '', alt: '', zoneId: null },
  ];
  it('is correct when items sit in their zones and distractors stay out', () => {
    expect(scoreDragDrop(items, { a: 'z1', b: 'z2' })).toEqual({ correct: true, right: 3 });
    expect(scoreDragDrop(items, { a: 'z1', b: 'z2', d: null })).toEqual({ correct: true, right: 3 });
  });
  it('counts wrong placements and placed distractors', () => {
    expect(scoreDragDrop(items, { a: 'z2', b: 'z2', d: 'z1' })).toEqual({ correct: false, right: 1 });
    expect(scoreDragDrop(items, {})).toEqual({ correct: false, right: 1 });
  });
});
