import { blanksOf, gradeQuestion, hotspotHit, questionText, type Question } from '@scomposer/schema';
import type { InteractionRecord } from '@scomposer/scorm';

/** a, b, … z, then a1, b1 … so tokens stay short and valid in SCORM 1.2 patterns. */
const letter = (i: number) => String.fromCharCode(97 + (i % 26)) + (i >= 26 ? String(Math.floor(i / 26)) : '');

/**
 * Builds the LMS interaction record for an answered question. With partial credit, a partly right answer is
 * reported as the share earned (0–1), which SCORM 1.2 and 2004 both accept as a result.
 */
export function interactionFor(q: Question, response: string[], id: string, latencyMs?: number, partialCredit = false): InteractionRecord {
  const { correct, score } = gradeQuestion(q, response);
  const result: InteractionRecord['result'] = correct ? 'correct' : partialCredit && score > 0 ? Math.round(score * 10000) / 10000 : 'incorrect';
  const base = { id, description: questionText(q), result, latencyMs };
  switch (q.kind) {
    case 'truefalse':
      return {
        ...base,
        type: 'true-false',
        response,
        correct: q.choices.filter((c) => c.correct).map((c) => c.id),
        choices: q.choices.map((c) => c.id),
        trueFalseResponse: response[0] === q.choices[0].id,
        trueFalseCorrect: q.choices[0].correct,
      };
    case 'single':
    case 'multiple':
      return {
        ...base,
        type: 'choice',
        response,
        correct: q.choices.filter((c) => c.correct).map((c) => c.id),
        choices: q.choices.map((c) => c.id),
      };
    case 'blanks':
      return { ...base, type: 'fill-in', response: blanksOf(q).map((_, i) => (response[i] ?? '').trim()), correct: blanksOf(q).map((a) => a[0]) };
    case 'matching': {
      // left side numbered 1…n, right side lettered by its pair's position
      const index = new Map(q.pairs.map((p, i) => [p.id, i]));
      return {
        ...base,
        type: 'matching',
        response: q.pairs.flatMap((_, i) => (response[i] && index.has(response[i]) ? [`${i + 1}.${letter(index.get(response[i])!)}`] : [])),
        correct: q.pairs.map((_, i) => `${i + 1}.${letter(i)}`),
      };
    }
    case 'hotspot': {
      // Reported as a choice between the authored areas ("none" when the target is outside every area).
      const hit = hotspotHit(q, response);
      const firstCorrect = q.areas.find((a) => a.correct)?.id ?? q.areas[0].id;
      return {
        ...base,
        type: 'choice',
        response: [hit?.id ?? 'none'],
        correct: [hit?.correct ? hit.id : firstCorrect],
        choices: [...q.areas.map((a) => a.id), 'none'],
      };
    }
    case 'dragdrop': {
      // item i (numbered) → zone (lettered); distractors are left out of the correct pattern
      const zoneIndex = new Map(q.zones.map((z, i) => [z.id, i]));
      return {
        ...base,
        type: 'matching',
        response: q.items.flatMap((_, i) => (response[i] && zoneIndex.has(response[i]) ? [`${i + 1}.${letter(zoneIndex.get(response[i])!)}`] : [])),
        correct: q.items.flatMap((it, i) => (it.zoneId && zoneIndex.has(it.zoneId) ? [`${i + 1}.${letter(zoneIndex.get(it.zoneId)!)}`] : [])),
      };
    }
    case 'ordering': {
      const index = new Map(q.items.map((it, i) => [it.id, i]));
      return {
        ...base,
        type: 'sequencing',
        response: response.map((rid) => letter(index.get(rid) ?? 0)),
        correct: q.items.map((_, i) => letter(i)),
      };
    }
  }
}
