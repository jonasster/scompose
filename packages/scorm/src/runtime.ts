import {
  decodeState,
  encodeStateWithin,
  type LearnerState,
  SCORM12_SUSPEND_LIMIT,
  SCORM2004_SUSPEND_LIMIT,
} from './state';
import { scorm12Duration, scorm12Time, scorm2004Duration, scorm2004Timestamp } from './time';

export interface StatusReport {
  /** learner has met the completion rule */
  complete: boolean;
  /** pass/fail from graded quizzes, or unknown when not graded */
  success: 'passed' | 'failed' | 'unknown';
  /** 0..100, omitted when the course has no graded quiz attempt yet */
  scorePercent?: number;
  /** 0..1 share of lessons completed */
  progress: number;
}

export interface InteractionRecord {
  /** stable id, e.g. `<lessonId>_<questionId>` */
  id: string;
  type: 'choice' | 'true-false' | 'fill-in' | 'matching' | 'sequencing';
  description: string;
  /**
   * choice/true-false: selected choice ids (turned into letters for 1.2).
   * fill-in: the text per blank. matching: tokens like "1.a". sequencing: letters in the learner's order.
   */
  response: string[];
  /** same encoding as response, for the correct answer */
  correct: string[];
  /** every choice id in display order; SCORM 1.2 responses are letters a, b, c … by this order */
  choices?: string[];
  /** for true-false: whether the learner answered "true" */
  trueFalseResponse?: boolean;
  trueFalseCorrect?: boolean;
  /** a number (0–1) is a partly right answer in a quiz with partial credit */
  result: 'correct' | 'incorrect' | number;
  latencyMs?: number;
}

export interface LmsRuntime {
  readonly kind: 'scorm12' | 'scorm2004' | 'local';
  start(): LearnerState;
  saveState(state: LearnerState): void;
  reportStatus(status: StatusReport): void;
  recordInteraction(interaction: InteractionRecord): void;
  learnerName(): string | null;
  terminate(): void;
  /** debug log of every LMS call (shown in the preview debug panel) */
  log: string[];
}

interface Api12 {
  LMSInitialize(arg: ''): string;
  LMSFinish(arg: ''): string;
  LMSGetValue(key: string): string;
  LMSSetValue(key: string, value: string): string;
  LMSCommit(arg: ''): string;
  LMSGetLastError(): string;
  LMSGetErrorString(code: string): string;
}

interface Api2004 {
  Initialize(arg: ''): string;
  Terminate(arg: ''): string;
  GetValue(key: string): string;
  SetValue(key: string, value: string): string;
  Commit(arg: ''): string;
  GetLastError(): string;
  GetErrorString(code: string): string;
}

type Win = Window & { API?: Api12; API_1484_11?: Api2004 };

function searchChain<K extends 'API' | 'API_1484_11'>(start: Win | null, key: K): Win[K] | undefined {
  let win: Win | null = start;
  for (let i = 0; win && i < 12; i++) {
    try {
      if (win[key]) return win[key];
      if (win.parent === win) break;
      win = win.parent as Win;
    } catch {
      break; // cross-origin frame
    }
  }
  return undefined;
}

/** Standard SCORM API discovery: walk up parents, then the opener's chain. */
export function findApi<K extends 'API' | 'API_1484_11'>(key: K, from: Window = window): Win[K] | undefined {
  const found = searchChain(from as Win, key);
  if (found) return found;
  try {
    if (from.opener) return searchChain(from.opener as Win, key);
  } catch {
    /* ignore */
  }
  return undefined;
}

/** Throttles commits so frequent progress changes do not flood the LMS. */
function throttle(fn: () => void, ms: number) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const wrapped = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, ms);
  };
  wrapped.flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    fn();
  };
  return wrapped;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
/** A 0–1 share as a plain decimal for an interaction result: at most 4 decimals, no exponent ("0.5", "0.3333"). */
export const decimal = (n: number) => String(Math.round(clamp(n, 0, 1) * 10000) / 10000);

// SCORM 1.2 choice responses must be short tokens; map choice ids to a, b, c …
function letterTokens(all: string[], picked: string[]): string {
  return picked
    .map((id) => all.indexOf(id))
    .filter((i) => i >= 0)
    .map((i) => String.fromCharCode(97 + (i % 26)))
    .join(',');
}

export function createScorm12Runtime(api: Api12): LmsRuntime {
  const log: string[] = [];
  const startedAt = Date.now();
  let terminated = false;
  let lastComplete = false;

  const set = (k: string, v: string) => {
    const ok = api.LMSSetValue(k, v);
    log.push(`LMSSetValue(${k}, ${v.length > 80 ? v.slice(0, 80) + '…' : v}) → ${ok}`);
    if (ok !== 'true') log.push(`  error ${api.LMSGetLastError()}: ${api.LMSGetErrorString(api.LMSGetLastError())}`);
  };
  const get = (k: string) => {
    const v = api.LMSGetValue(k);
    log.push(`LMSGetValue(${k}) → ${v.length > 80 ? v.slice(0, 80) + '…' : v}`);
    return v;
  };
  const commit = throttle(() => {
    log.push(`LMSCommit → ${api.LMSCommit('')}`);
  }, 1500);

  return {
    kind: 'scorm12',
    log,
    start() {
      log.push(`LMSInitialize → ${api.LMSInitialize('')}`);
      const status = get('cmi.core.lesson_status');
      if (status === 'not attempted' || status === '') set('cmi.core.lesson_status', 'incomplete');
      lastComplete = ['completed', 'passed'].includes(status);
      const state = decodeState(get('cmi.suspend_data'));
      if (!state.location) state.location = get('cmi.core.lesson_location') || null;
      return state;
    },
    saveState(state) {
      set('cmi.suspend_data', encodeStateWithin(state, SCORM12_SUSPEND_LIMIT));
      if (state.location) set('cmi.core.lesson_location', state.location);
      commit();
    },
    reportStatus(s) {
      if (s.scorePercent !== undefined) {
        set('cmi.core.score.min', '0');
        set('cmi.core.score.max', '100');
        set('cmi.core.score.raw', String(Math.round(clamp(s.scorePercent, 0, 100))));
      }
      let status: string;
      if (s.success === 'failed') status = 'failed';
      else if (s.success === 'passed' && s.complete) status = 'passed';
      else if (s.complete) status = 'completed';
      else status = 'incomplete';
      // never downgrade a finished attempt back to incomplete
      if (lastComplete && status === 'incomplete') return commit();
      lastComplete = status === 'completed' || status === 'passed';
      set('cmi.core.lesson_status', status);
      commit();
    },
    recordInteraction(i) {
      const n = Number(api.LMSGetValue('cmi.interactions._count')) || 0;
      const p = `cmi.interactions.${n}`;
      set(`${p}.id`, i.id.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 255));
      set(`${p}.type`, i.type);
      set(`${p}.time`, scorm12Time(new Date()));
      set(`${p}.weighting`, '1');
      if (i.type === 'true-false') {
        set(`${p}.student_response`, i.trueFalseResponse ? 't' : 'f');
        set(`${p}.correct_responses.0.pattern`, i.trueFalseCorrect ? 't' : 'f');
      } else if (i.type !== 'choice') {
        // fill-in, matching and sequencing are comma-separated in 1.2 (CMIString255)
        const join = (xs: string[]) => xs.map((x) => (i.type === 'fill-in' ? x.replace(/,/g, ' ') : x)).join(',').slice(0, 255);
        set(`${p}.student_response`, join(i.response));
        set(`${p}.correct_responses.0.pattern`, join(i.correct));
      } else {
        const all = i.choices ?? [...new Set([...i.correct, ...i.response])];
        set(`${p}.student_response`, letterTokens(all, i.response));
        set(`${p}.correct_responses.0.pattern`, letterTokens(all, i.correct));
      }
      // 1.2 result: correct, wrong, unanticipated, neutral or a CMIDecimal
      set(`${p}.result`, typeof i.result === 'number' ? decimal(i.result) : i.result === 'correct' ? 'correct' : 'wrong');
      if (i.latencyMs !== undefined) set(`${p}.latency`, scorm12Duration(i.latencyMs));
      commit();
    },
    learnerName() {
      return api.LMSGetValue('cmi.core.student_name') || null;
    },
    terminate() {
      if (terminated) return;
      terminated = true;
      set('cmi.core.session_time', scorm12Duration(Date.now() - startedAt));
      set('cmi.core.exit', lastComplete ? '' : 'suspend');
      commit.flush();
      log.push(`LMSFinish → ${api.LMSFinish('')}`);
    },
  };
}

export function createScorm2004Runtime(api: Api2004): LmsRuntime {
  const log: string[] = [];
  const startedAt = Date.now();
  let terminated = false;
  let lastComplete = false;

  const set = (k: string, v: string) => {
    const ok = api.SetValue(k, v);
    log.push(`SetValue(${k}, ${v.length > 80 ? v.slice(0, 80) + '…' : v}) → ${ok}`);
    if (ok !== 'true') log.push(`  error ${api.GetLastError()}: ${api.GetErrorString(api.GetLastError())}`);
  };
  const get = (k: string) => {
    const v = api.GetValue(k);
    log.push(`GetValue(${k}) → ${v.length > 80 ? v.slice(0, 80) + '…' : v}`);
    return v;
  };
  const commit = throttle(() => {
    log.push(`Commit → ${api.Commit('')}`);
  }, 1500);

  return {
    kind: 'scorm2004',
    log,
    start() {
      log.push(`Initialize → ${api.Initialize('')}`);
      const completion = get('cmi.completion_status');
      lastComplete = completion === 'completed';
      if (completion === 'not attempted' || completion === 'unknown' || completion === '') {
        set('cmi.completion_status', 'incomplete');
      }
      const state = decodeState(get('cmi.suspend_data'));
      if (!state.location) state.location = get('cmi.location') || null;
      return state;
    },
    saveState(state) {
      set('cmi.suspend_data', encodeStateWithin(state, SCORM2004_SUSPEND_LIMIT));
      if (state.location) set('cmi.location', state.location);
      commit();
    },
    reportStatus(s) {
      set('cmi.progress_measure', clamp(s.progress, 0, 1).toFixed(2));
      if (s.scorePercent !== undefined) {
        const pct = clamp(s.scorePercent, 0, 100);
        set('cmi.score.min', '0');
        set('cmi.score.max', '100');
        set('cmi.score.raw', String(Math.round(pct)));
        set('cmi.score.scaled', (pct / 100).toFixed(2));
      }
      if (s.complete || !lastComplete) {
        set('cmi.completion_status', s.complete ? 'completed' : 'incomplete');
        lastComplete = s.complete;
      }
      if (s.success !== 'unknown') set('cmi.success_status', s.success);
      commit();
    },
    recordInteraction(i) {
      const n = Number(api.GetValue('cmi.interactions._count')) || 0;
      const p = `cmi.interactions.${n}`;
      set(`${p}.id`, i.id.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 4000));
      set(`${p}.type`, i.type);
      set(`${p}.timestamp`, scorm2004Timestamp(new Date()));
      set(`${p}.weighting`, '1');
      set(`${p}.description`, i.description.slice(0, 250));
      if (i.type === 'true-false') {
        set(`${p}.correct_responses.0.pattern`, i.trueFalseCorrect ? 'true' : 'false');
        set(`${p}.learner_response`, i.trueFalseResponse ? 'true' : 'false');
      } else if (i.type === 'matching') {
        const fmt = (xs: string[]) => xs.map((x) => x.replace('.', '[.]')).join('[,]');
        set(`${p}.correct_responses.0.pattern`, fmt(i.correct));
        set(`${p}.learner_response`, fmt(i.response));
      } else if (i.type === 'fill-in') {
        const fmt = (xs: string[]) => xs.map((x) => x.replace(/\[[,.]\]/g, ' ').slice(0, 250)).join('[,]');
        set(`${p}.correct_responses.0.pattern`, `{case_matters=false}${fmt(i.correct)}`);
        set(`${p}.learner_response`, fmt(i.response));
      } else {
        set(`${p}.correct_responses.0.pattern`, i.correct.join('[,]'));
        set(`${p}.learner_response`, i.response.join('[,]'));
      }
      // 2004 result: correct, incorrect, unanticipated, neutral or a real(10,7)
      set(`${p}.result`, typeof i.result === 'number' ? decimal(i.result) : i.result);
      if (i.latencyMs !== undefined) set(`${p}.latency`, scorm2004Duration(i.latencyMs));
      commit();
    },
    learnerName() {
      return api.GetValue('cmi.learner_name') || null;
    },
    terminate() {
      if (terminated) return;
      terminated = true;
      set('cmi.session_time', scorm2004Duration(Date.now() - startedAt));
      set('cmi.exit', lastComplete ? 'normal' : 'suspend');
      commit.flush();
      log.push(`Terminate → ${api.Terminate('')}`);
    },
  };
}

/** Runtime without an LMS: keeps progress in localStorage (editor preview, review links). */
export function createLocalRuntime(storageKey: string): LmsRuntime {
  const log: string[] = [];
  const read = () => {
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  };
  return {
    kind: 'local',
    log,
    start() {
      log.push('local runtime started');
      return decodeState(read());
    },
    saveState(state) {
      try {
        localStorage.setItem(storageKey, encodeStateWithin(state, SCORM2004_SUSPEND_LIMIT));
      } catch {
        /* storage unavailable: progress lives only in memory */
      }
    },
    reportStatus(s) {
      log.push(`status ${JSON.stringify(s)}`);
    },
    recordInteraction(i) {
      log.push(`interaction ${i.id}: ${i.result}`);
    },
    learnerName() {
      return null;
    },
    terminate() {
      log.push('terminated');
    },
  };
}

/** Picks the LMS API that exists, preferring the version the package was built for. */
export function detectRuntime(preferred: '1.2' | '2004', fallbackKey: string): LmsRuntime {
  const api2004 = findApi('API_1484_11');
  const api12 = findApi('API');
  if (preferred === '2004' && api2004) return createScorm2004Runtime(api2004);
  if (api12) return createScorm12Runtime(api12);
  if (api2004) return createScorm2004Runtime(api2004);
  return createLocalRuntime(fallbackKey);
}
