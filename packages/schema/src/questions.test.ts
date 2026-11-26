import { describe, expect, it } from 'vitest';
import { blanksOf, cloneBlock, gradeQuestion, isAnswered, newQuestion, parseBlanks, type ChoiceQuestion, type Question } from './index';

describe('fill in the blanks', () => {
  it('parses blanks and alternatives', () => {
    const segs = parseBlanks('The *colour/color* of the *sky* is blue. **');
    expect(segs.filter((s) => s.kind === 'blank')).toEqual([
      { kind: 'blank', index: 0, answers: ['colour', 'color'] },
      { kind: 'blank', index: 1, answers: ['sky'] },
    ]);
    expect(segs[0]).toEqual({ kind: 'text', text: 'The ' });
  });

  it('grades with trimmed, case-insensitive matching by default', () => {
    const q = newQuestion('blanks', 'en') as Extract<Question, { kind: 'blanks' }>;
    expect(blanksOf(q)).toEqual([['1974'], ['Aalborg'], ['Copenhagen']]);
    expect(gradeQuestion(q, ['1974', ' aalborg ', 'COPENHAGEN']).correct).toBe(true);
    expect(gradeQuestion(q, ['1974', 'Aarhus', 'Copenhagen'])).toEqual({ correct: false, parts: [true, false, true] });
    expect(gradeQuestion({ ...q, caseSensitive: true }, ['1974', 'aalborg', 'Copenhagen']).correct).toBe(false);
    expect(isAnswered(q, ['', ''])).toBe(false);
    expect(isAnswered(q, ['', 'x'])).toBe(true);
  });
});

describe('matching and ordering', () => {
  it('matching is correct when every left item points at its own pair', () => {
    const q = newQuestion('matching') as Extract<Question, { kind: 'matching' }>;
    const right = q.pairs.map((p) => p.id);
    expect(gradeQuestion(q, right).correct).toBe(true);
    expect(gradeQuestion(q, [right[1], right[0], right[2]]).parts).toEqual([false, false, true]);
    expect(isAnswered(q, [])).toBe(false);
  });

  it('ordering compares positions', () => {
    const q = newQuestion('ordering') as Extract<Question, { kind: 'ordering' }>;
    const ids = q.items.map((i) => i.id);
    expect(gradeQuestion(q, ids).correct).toBe(true);
    expect(gradeQuestion(q, [ids[1], ids[0], ids[2], ids[3]]).parts).toEqual([false, false, true, true]);
    expect(isAnswered(q, ids.slice(1))).toBe(false);
  });

  it('cloning a matching question renews pair ids', () => {
    const block = { id: 'b', type: 'knowledge-check' as const, question: newQuestion('matching') };
    const copy = cloneBlock(block);
    if (copy.question.kind !== 'matching' || block.question.kind !== 'matching') throw new Error('kind');
    expect(copy.question.pairs[0].id).not.toBe(block.question.pairs[0].id);
    expect(copy.question.pairs[0].left).toBe(block.question.pairs[0].left);
  });
});

describe('choice questions keep their old behaviour', () => {
  it('single choice needs exactly the correct option', () => {
    const q = newQuestion('single') as ChoiceQuestion;
    const right = q.choices.find((c) => c.correct)!.id;
    const wrong = q.choices.find((c) => !c.correct)!.id;
    expect(gradeQuestion(q, [right]).correct).toBe(true);
    expect(gradeQuestion(q, [wrong]).correct).toBe(false);
    expect(gradeQuestion(q, []).correct).toBe(false);
  });
});

describe('hotspot', () => {
  it('is correct when the target lands in a correct area; correct areas win over wrong ones', async () => {
    const { hotspotResponse, hotspotHit } = await import('./questions');
    const q = newQuestion('hotspot') as Extract<Question, { kind: 'hotspot' }>;
    q.areas.push({ id: 'w', label: 'wrong', correct: false, x: 0, y: 0, w: 50, h: 50 });
    expect(gradeQuestion(q, hotspotResponse(50, 50)).correct).toBe(true); // inside both, correct wins
    expect(gradeQuestion(q, hotspotResponse(10, 10)).correct).toBe(false);
    expect(hotspotHit(q, hotspotResponse(10, 10))?.id).toBe('w');
    expect(hotspotHit(q, hotspotResponse(90, 90))).toBeNull();
    expect(isAnswered(q, [])).toBe(false);
    expect(isAnswered(q, hotspotResponse(1, 1))).toBe(true);
  });
});

describe('video time helpers', () => {
  it('formats and parses times', async () => {
    const { formatTime, parseTime } = await import('./questions');
    expect(formatTime(83)).toBe('1:23');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(5.5)).toBe('0:06');
    expect(formatTime(5.5, { precise: true })).toBe('0:05.5');
    expect(formatTime(5, { precise: true })).toBe('0:05');
    expect(formatTime(59.96, { precise: true })).toBe('1:00');
    expect(formatTime(3725.25, { precise: true })).toBe('1:02:05.3');
    expect(parseTime('0:05.5')).toBe(5.5);
    expect(parseTime('1:23')).toBe(83);
    expect(parseTime('01:02:05')).toBe(3725);
    expect(parseTime('83')).toBe(83);
    expect(parseTime('1:2x')).toBeNull();
    expect(parseTime('')).toBeNull();
  });
});

describe('question banks and answer feedback', () => {
  it('draws the configured number of distinct questions, keeping authored order unless shuffled', async () => {
    const { questionsForAttempt } = await import('./questions');
    const qs = [1, 2, 3, 4, 5, 6];
    const drawn = questionsForAttempt(qs, { shuffle: false, drawCount: 3 });
    expect(drawn).toHaveLength(3);
    expect(new Set(drawn).size).toBe(3);
    expect([...drawn].sort()).toEqual(drawn); // authored order
    expect(questionsForAttempt(qs, { shuffle: false, drawCount: 0 })).toEqual(qs);
    expect(questionsForAttempt(qs, { shuffle: false, drawCount: 99 })).toEqual(qs);
  });

  it('returns feedback for picked options only', async () => {
    const { answerFeedback } = await import('./questions');
    const q = newQuestion('multiple') as ChoiceQuestion;
    q.choices[0].feedback = 'Yes, A is right.';
    q.choices[2].feedback = 'C is a common mistake.';
    expect(answerFeedback(q, [q.choices[0].id, q.choices[1].id])).toEqual(['Yes, A is right.']);
    expect(answerFeedback(q, [q.choices[2].id])).toEqual(['C is a common mistake.']);
    expect(answerFeedback(newQuestion('ordering'), [])).toEqual([]);
  });
});

describe('drag and drop as a question', () => {
  it('grades each item by zone; distractors must stay in the tray', () => {
    const q = newQuestion('dragdrop') as Extract<Question, { kind: 'dragdrop' }>;
    const right = q.items.map((it) => it.zoneId ?? '');
    expect(gradeQuestion(q, right).correct).toBe(true);
    q.items[0].zoneId = null; // make item 1 a distractor
    expect(gradeQuestion(q, right).parts[0]).toBe(false);
    expect(gradeQuestion(q, ['', ...right.slice(1)]).correct).toBe(true);
    expect(isAnswered(q, ['', '', '', ''])).toBe(false);
  });
});
