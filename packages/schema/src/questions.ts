import type { BlanksQuestion, HotspotQuestion, Question } from './blocks';

/**
 * A learner's answer, encoded the same way for every question kind so it can be
 * stored and passed around uniformly:
 * - choice kinds: the picked choice ids
 * - blanks: the text typed or picked for each blank, in order
 * - matching: for each pair (in authored order), the id of the pair whose right side was chosen ('' = none)
 * - ordering: item ids in the learner's order
 */
export type Response = string[];

export type BlankSegment = { kind: 'text'; text: string } | { kind: 'blank'; index: number; answers: string[] };

/** Splits blanks text into plain text and blanks. `*a/b*` is a blank accepting "a" or "b". */
export function parseBlanks(text: string): BlankSegment[] {
  const out: BlankSegment[] = [];
  const re = /\*([^*\n]+)\*/g;
  let last = 0;
  let index = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) });
    const answers = m[1].split('/').map((a) => a.trim()).filter(Boolean);
    if (answers.length) out.push({ kind: 'blank', index: index++, answers });
    else out.push({ kind: 'text', text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
  return out;
}

export function blanksOf(q: BlanksQuestion): string[][] {
  return parseBlanks(q.text).flatMap((s) => (s.kind === 'blank' ? [s.answers] : []));
}

const norm = (s: string, caseSensitive: boolean) => {
  const t = s.trim().replace(/\s+/g, ' ');
  return caseSensitive ? t : t.toLocaleLowerCase('da');
};

export interface Grade {
  correct: boolean;
  /** per part (choice, blank, pair or position), for marking answers after submit */
  parts: boolean[];
}

/** Grades a response. A question counts as correct only when every part is right. */
export function gradeQuestion(q: Question, response: Response): Grade {
  switch (q.kind) {
    case 'single':
    case 'multiple':
    case 'truefalse': {
      const picked = new Set(response);
      const parts = q.choices.map((c) => c.correct === picked.has(c.id));
      return { correct: parts.every(Boolean) && response.length > 0, parts };
    }
    case 'blanks': {
      const parts = blanksOf(q).map((answers, i) => answers.some((a) => norm(a, q.caseSensitive) === norm(response[i] ?? '', q.caseSensitive)));
      return { correct: parts.length > 0 && parts.every(Boolean), parts };
    }
    case 'matching': {
      const parts = q.pairs.map((p, i) => response[i] === p.id);
      return { correct: parts.every(Boolean), parts };
    }
    case 'ordering': {
      const parts = q.items.map((it, i) => response[i] === it.id);
      return { correct: response.length === q.items.length && parts.every(Boolean), parts };
    }
    case 'hotspot': {
      const hit = hotspotHit(q, response);
      const correct = !!hit?.correct;
      return { correct, parts: [correct] };
    }
    case 'dragdrop': {
      // response[i] = zone id for item i ('' = still in the tray); distractors must stay in the tray
      const parts = q.items.map((it, i) => (response[i] || null) === it.zoneId);
      return { correct: parts.every(Boolean), parts };
    }
  }
}

/** Encodes a hotspot answer (percent of the image, one decimal). */
export const hotspotResponse = (x: number, y: number): Response => [`${x.toFixed(1)},${y.toFixed(1)}`];

export function hotspotPoint(response: Response): { x: number; y: number } | null {
  const m = /^(-?[\d.]+),(-?[\d.]+)$/.exec(response[0] ?? '');
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null;
}

/** The area the learner's target is in. Correct areas win when areas overlap. */
export function hotspotHit(q: HotspotQuestion, response: Response) {
  const p = hotspotPoint(response);
  if (!p) return null;
  const inside = q.areas.filter((a) => p.x >= a.x && p.x <= a.x + a.w && p.y >= a.y && p.y <= a.y + a.h);
  return inside.find((a) => a.correct) ?? inside[0] ?? null;
}

/** Whether the learner has given enough of an answer to submit. */
export function isAnswered(q: Question, response: Response): boolean {
  switch (q.kind) {
    case 'blanks':
      return response.some((r) => r?.trim());
    case 'matching':
      return response.some(Boolean);
    case 'ordering':
      return response.length === q.items.length;
    case 'hotspot':
      return hotspotPoint(response) !== null;
    case 'dragdrop':
      return response.some(Boolean);
    default:
      return response.length > 0;
  }
}

/** Plain-text summary of a question, used as the LMS interaction description. */
export function questionText(q: Question): string {
  const prompt = q.prompt.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  if (q.kind === 'blanks' && !prompt) return q.text.replace(/\*([^*\n]+)\*/g, '___').slice(0, 250);
  return prompt;
}

/** 83 → "1:23", 3725 → "1:02:05" */
export function formatTime(seconds: number, opts: { precise?: boolean } = {}): string {
  // precise: keep tenths of a second ("0:05.5"), so editors show the time a cue really has.
  const tenths = Math.round(Math.max(0, seconds) * 10);
  const s = opts.precise ? Math.floor(tenths / 10) : Math.round(Math.max(0, seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const frac = opts.precise && tenths % 10 ? `.${tenths % 10}` : '';
  const sec = String(s % 60).padStart(2, '0') + frac;
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** "1:23", "01:02:05" or "83" → seconds; null when it cannot be read. */
export function parseTime(text: string): number | null {
  const parts = text.trim().split(':');
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Messages for the options the learner picked (choice questions only), in option order. */
export function answerFeedback(q: Question, response: Response): string[] {
  if (q.kind !== 'single' && q.kind !== 'multiple' && q.kind !== 'truefalse') return [];
  return q.choices.filter((c) => response.includes(c.id) && c.feedback?.trim()).map((c) => c.feedback.trim());
}

/** The questions for one quiz attempt: all of them, or a random draw when a bank size is set. */
export function questionsForAttempt<T>(questions: T[], opts: { shuffle: boolean; drawCount: number }, random = Math.random): T[] {
  const shuffle = (xs: T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const n = opts.drawCount > 0 ? Math.min(opts.drawCount, questions.length) : questions.length;
  if (n === questions.length) return opts.shuffle ? shuffle(questions) : [...questions];
  const picked = new Set(shuffle(questions).slice(0, n));
  const drawn = questions.filter((q) => picked.has(q));
  return opts.shuffle ? shuffle(drawn) : drawn;
}
