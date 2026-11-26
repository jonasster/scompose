import LZString from 'lz-string';

/** Learner progress persisted to suspend_data (SCORM) or localStorage (preview). */
export interface LearnerState {
  /** id of the lesson the learner was last on */
  location: string | null;
  /** lesson ids the learner has completed */
  completedLessons: string[];
  /** continue-gate block ids that have been passed */
  passedGates: string[];
  /** trackable block ids (knowledge checks, required videos) that are complete */
  completedBlocks: string[];
  /** quiz lesson id -> result */
  quizzes: Record<string, { best: number; attempts: number; passed: boolean }>;
  /** small per-block saved state, e.g. where a learner is in a scenario ("sceneId|points") */
  blockState: Record<string, string>;
}

export const emptyState = (): LearnerState => ({
  location: null,
  completedLessons: [],
  passedGates: [],
  completedBlocks: [],
  quizzes: {},
  blockState: {},
});

/** SCORM 1.2 caps cmi.suspend_data at 4096 characters. */
export const SCORM12_SUSPEND_LIMIT = 4096;
export const SCORM2004_SUSPEND_LIMIT = 64000;

interface Packed {
  v: 1;
  l?: string;
  c?: string[];
  g?: string[];
  b?: string[];
  q?: Record<string, [number, number, 0 | 1]>;
  s?: Record<string, string>;
}

export function encodeState(state: LearnerState): string {
  const packed: Packed = { v: 1 };
  if (state.location) packed.l = state.location;
  if (state.completedLessons.length) packed.c = state.completedLessons;
  if (state.passedGates.length) packed.g = state.passedGates;
  if (state.completedBlocks.length) packed.b = state.completedBlocks;
  const q = Object.entries(state.quizzes);
  if (q.length) packed.q = Object.fromEntries(q.map(([k, r]) => [k, [r.best, r.attempts, r.passed ? 1 : 0]]));
  if (state.blockState && Object.keys(state.blockState).length) packed.s = state.blockState;
  return LZString.compressToBase64(JSON.stringify(packed));
}

export function decodeState(raw: string | null | undefined): LearnerState {
  if (!raw) return emptyState();
  try {
    const json = LZString.decompressFromBase64(raw);
    if (!json) return emptyState();
    const p = JSON.parse(json) as Packed;
    if (p.v !== 1) return emptyState();
    return {
      location: p.l ?? null,
      completedLessons: p.c ?? [],
      passedGates: p.g ?? [],
      completedBlocks: p.b ?? [],
      quizzes: Object.fromEntries(
        Object.entries(p.q ?? {}).map(([k, [best, attempts, passed]]) => [k, { best, attempts, passed: passed === 1 }]),
      ),
      blockState: p.s ?? {},
    };
  } catch {
    return emptyState();
  }
}

/**
 * Encodes the state, dropping the least important detail if it would exceed
 * the LMS limit. Lesson completion and quiz results are always kept.
 */
export function encodeStateWithin(state: LearnerState, limit: number): string {
  let encoded = encodeState(state);
  if (encoded.length <= limit) return encoded;
  // least important first: where a learner was inside a scenario
  encoded = encodeState({ ...state, blockState: {} });
  if (encoded.length <= limit) return encoded;
  encoded = encodeState({ ...state, blockState: {}, completedBlocks: [] });
  if (encoded.length <= limit) return encoded;
  return encodeState({ ...state, blockState: {}, completedBlocks: [], passedGates: [] });
}
