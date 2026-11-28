import { describe, expect, it } from 'vitest';
import { newQuestion, type ChoiceQuestion, type Question } from '@scomposer/schema';
import { interactionFor } from './interactions';

describe('interaction records for quiz answers', () => {
  it('fill-in sends the typed text and the first accepted answers', () => {
    const q = newQuestion('blanks', 'en');
    const r = interactionFor(q, ['1974', ' aalborg ', 'Odense'], 'l1_q1', 1200);
    expect(r).toMatchObject({ type: 'fill-in', response: ['1974', 'aalborg', 'Odense'], correct: ['1974', 'Aalborg', 'Copenhagen'], result: 'incorrect', latencyMs: 1200 });
    expect(r.description).toBe('Fill in the blanks.');
  });

  it('matching sends number.letter pairs and skips unanswered items', () => {
    const q = newQuestion('matching') as Extract<Question, { kind: 'matching' }>;
    const [a, b, c] = q.pairs.map((p) => p.id);
    expect(interactionFor(q, [a, b, c], 'x')).toMatchObject({ type: 'matching', response: ['1.a', '2.b', '3.c'], correct: ['1.a', '2.b', '3.c'], result: 'correct' });
    expect(interactionFor(q, [b, '', a], 'x').response).toEqual(['1.b', '3.a']);
  });

  it('ordering sends letters in the learner order', () => {
    const q = newQuestion('ordering') as Extract<Question, { kind: 'ordering' }>;
    const ids = q.items.map((i) => i.id);
    expect(interactionFor(q, [ids[2], ids[0], ids[1], ids[3]], 'x')).toMatchObject({ type: 'sequencing', response: ['c', 'a', 'b', 'd'], correct: ['a', 'b', 'c', 'd'], result: 'incorrect' });
  });

  it('true/false keeps its own format', () => {
    const q = newQuestion('truefalse') as ChoiceQuestion;
    const r = interactionFor(q, [q.choices[1].id], 'x');
    expect(r).toMatchObject({ type: 'true-false', trueFalseResponse: false, trueFalseCorrect: true, result: 'incorrect' });
  });
});

describe('hotspot interaction', () => {
  it('reports the area hit as a choice', () => {
    const q = newQuestion('hotspot') as Extract<Question, { kind: 'hotspot' }>;
    const area = q.areas[0].id;
    expect(interactionFor(q, ['50.0,50.0'], 'x')).toMatchObject({ type: 'choice', response: [area], correct: [area], result: 'correct' });
    expect(interactionFor(q, ['1.0,1.0'], 'x')).toMatchObject({ response: ['none'], correct: [area], result: 'incorrect' });
  });
});

describe('drag and drop interaction', () => {
  it('reports item.zone pairs as matching', () => {
    const q = newQuestion('dragdrop') as Extract<Question, { kind: 'dragdrop' }>;
    const [a, b] = q.zones.map((z) => z.id);
    // starter content: items 1 and 3 belong in zone A, items 2 and 4 in zone B
    const r = interactionFor(q, [a, a, '', b], 'x');
    expect(r).toMatchObject({ type: 'matching', response: ['1.a', '2.a', '4.b'], correct: ['1.a', '2.b', '3.a', '4.b'], result: 'incorrect' });
  });
});

describe('interaction results with partial credit', () => {
  it('a partly right answer is reported as the share earned, only when the quiz gives partial credit', () => {
    const q = newQuestion('ordering') as Extract<Question, { kind: 'ordering' }>;
    const ids = q.items.map((i) => i.id);
    const half = [ids[0], ids[1], ids[3], ids[2]];
    expect(interactionFor(q, half, 'x', undefined, true).result).toBe(0.5);
    expect(interactionFor(q, half, 'x', undefined, false).result).toBe('incorrect');
    expect(interactionFor(q, ids, 'x', undefined, true).result).toBe('correct');
    expect(interactionFor(q, [ids[1], ids[0], ids[3], ids[2]], 'x', undefined, true).result).toBe('incorrect');
    const blanks = newQuestion('blanks', 'en');
    expect(interactionFor(blanks, ['1974', 'x', 'y'], 'x', undefined, true).result).toBe(0.3333);
  });
});
