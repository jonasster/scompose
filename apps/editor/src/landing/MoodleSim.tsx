import { useId, useState } from 'react';
import type { LandingCopy } from './copy';

type Mode = 'lessons' | 'quiz' | 'both';
type Version = '1.2' | '2004';

/** Scores of the learner's quiz attempts, in order: the first misses the pass mark, the second passes. */
const QUIZ_SCORES = [63, 92];
const PASS_MARK = 80;
const LESSONS = 3; // block lessons; the quiz is the fourth lesson
const TOTAL = LESSONS + 1;

interface Learner {
  done: boolean[];
  quiz: { best: number; attempts: number; passed: boolean } | null;
}

const fresh = (): Learner => ({ done: [true, false, false], quiz: null });

/** The same rules as the player (packages/player/src/progress.ts) and the SCORM runtime, for one quiz. */
export function simulate(mode: Mode, lessonPercent: number, l: Learner) {
  const finished = l.done.filter(Boolean).length + (l.quiz?.passed ? 1 : 0);
  const progress = finished / TOTAL;
  const lessonsOk = progress * 100 >= lessonPercent - 1e-9;
  const passed = !!l.quiz?.passed;
  const success: 'passed' | 'failed' | 'unknown' = mode === 'lessons' ? 'unknown' : passed ? 'passed' : l.quiz ? 'failed' : 'unknown';
  const complete = mode === 'lessons' ? lessonsOk : mode === 'quiz' ? passed : passed && lessonsOk;
  const status12 = success === 'failed' ? 'failed' : success === 'passed' && complete ? 'passed' : complete ? 'completed' : 'incomplete';
  return { finished, progress, lessonsOk, passed, success, complete, status12, score: l.quiz?.best };
}

const isDoneAt = (l: Learner, i: number) => (i < LESSONS ? l.done[i] : !!l.quiz?.passed);

/** An interactive model of a course's progress settings and what Moodle records for them. */
export function MoodleSim({ c }: { c: LandingCopy['moodle'] }) {
  const uid = useId();
  const [nav, setNav] = useState<'free' | 'restricted'>('free');
  const [mode, setMode] = useState<Mode>('both');
  const [pct, setPct] = useState(100);
  const [version, setVersion] = useState<Version>('1.2');
  const [learner, setLearner] = useState<Learner>(fresh);
  const [message, setMessage] = useState<{ text: string; n: number } | null>(null);

  const r = simulate(mode, pct, learner);
  const moodleDone = version === '1.2' ? r.status12 === 'passed' || r.status12 === 'completed' : r.complete;
  const unlocked = (i: number) => nav === 'free' || Array.from({ length: i }, (_, k) => isDoneAt(learner, k)).every(Boolean);
  const say = (text: string) => setMessage((m) => ({ text, n: (m?.n ?? 0) + 1 }));

  const openLesson = (i: number) => {
    if (!unlocked(i)) {
      // name the first earlier lesson the learner still has to finish
      const blocking = Array.from({ length: i }, (_, k) => k).find((k) => !isDoneAt(learner, k)) ?? i - 1;
      say(c.lockedMsg(blocking + 1));
      return;
    }
    if (i < LESSONS) {
      if (learner.done[i]) return say(c.alreadyDone);
      setLearner((l) => ({ ...l, done: l.done.map((d, k) => d || k === i) }));
      say(c.finishedMsg(c.lessons[i]));
      return;
    }
    if (learner.quiz?.passed) return say(c.alreadyPassed);
    const attempt = learner.quiz?.attempts ?? 0;
    const score = QUIZ_SCORES[Math.min(attempt, QUIZ_SCORES.length - 1)];
    const passed = score >= PASS_MARK;
    setLearner((l) => ({ ...l, quiz: { best: Math.max(l.quiz?.best ?? 0, score), attempts: attempt + 1, passed: passed || !!l.quiz?.passed } }));
    say(passed ? c.quizPassedMsg(score) : c.quizFailedMsg(score, PASS_MARK));
  };

  const reset = () => {
    setLearner(fresh());
    setMessage(null);
  };

  // Why the course is (not) complete yet, in one sentence.
  const needs: string[] = [];
  if (mode !== 'quiz' && !r.lessonsOk) needs.push(c.needLessons(pct, Math.round(r.progress * 100)));
  if (mode !== 'lessons' && !r.passed) needs.push(learner.quiz ? c.needPassFailed(learner.quiz.best, PASS_MARK) : c.needPass);
  const summary = moodleDone ? c.summaryDone : `${c.summaryTodo} ${needs.join(' ')}`;

  const fields =
    version === '1.2'
      ? [['cmi.core.lesson_status', r.status12]]
      : [
          ['cmi.completion_status', r.complete ? 'completed' : 'incomplete'],
          ['cmi.success_status', r.success],
        ];
  if (r.score !== undefined) fields.push([version === '1.2' ? 'cmi.core.score.raw' : 'cmi.score.raw', String(r.score)]);

  const statusLabel = version === '1.2' ? c.status12[r.status12 as keyof typeof c.status12] : `${c.status2004.completion[r.complete ? 'completed' : 'incomplete']} · ${c.status2004.success[r.success]}`;

  return (
    <div className="km-sim">
      {/* 1. The settings, as in the editor's course settings */}
      <section className="km-card km-settings" aria-labelledby={`${uid}-s`}>
        <h3 id={`${uid}-s`} className="km-card-title">
          <span className="km-num" aria-hidden="true">1</span>
          {c.settingsTitle}
        </h3>
        <fieldset className="km-field">
          <legend>{c.navigation}</legend>
          <div className="km-seg">
            {(['free', 'restricted'] as const).map((v) => (
              <label key={v}>
                <input type="radio" name={`${uid}-nav`} value={v} checked={nav === v} onChange={() => setNav(v)} />
                <span>{c.navOptions[v]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="km-field">
          <legend>{c.completeWhen}</legend>
          <div className="km-options">
            {(['lessons', 'quiz', 'both'] as const).map((v) => (
              <label key={v} className="km-option">
                <input type="radio" name={`${uid}-mode`} value={v} checked={mode === v} onChange={() => setMode(v)} />
                <span>{c.modes[v]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className={`km-field${mode === 'quiz' ? ' km-off' : ''}`}>
          <label className="km-range-label" htmlFor={`${uid}-pct`}>
            <span>{c.share}</span>
            <output htmlFor={`${uid}-pct`}>{pct} %</output>
          </label>
          <input
            id={`${uid}-pct`}
            className="km-range"
            type="range"
            min={25}
            max={100}
            step={25}
            value={pct}
            disabled={mode === 'quiz'}
            onChange={(e) => setPct(Number(e.target.value))}
            style={{ ['--v' as string]: `${((pct - 25) / 75) * 100}%` }}
          />
        </div>
        <fieldset className="km-field">
          <legend>{c.version}</legend>
          <div className="km-seg">
            {(['1.2', '2004'] as const).map((v) => (
              <label key={v}>
                <input type="radio" name={`${uid}-ver`} value={v} checked={version === v} onChange={() => setVersion(v)} />
                <span>SCORM {v}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      {/* 2. A learner moving through the course */}
      <section className="km-card km-learner" aria-labelledby={`${uid}-l`}>
        <h3 id={`${uid}-l`} className="km-card-title">
          <span className="km-num" aria-hidden="true">2</span>
          {c.learnerTitle}
        </h3>
        <p className="km-hint">{c.learnerHint}</p>
        <ol className="km-lessons">
          {c.lessons.map((name, i) => {
            const quiz = i === LESSONS;
            const done = isDoneAt(learner, i);
            const open = unlocked(i);
            const failed = quiz && learner.quiz && !learner.quiz.passed;
            const state = done ? 'done' : open ? (failed ? 'failed' : 'open') : 'locked';
            const detail = quiz && learner.quiz ? `${learner.quiz.best} %` : c.lessonState[state];
            return (
              <li key={name}>
                <button
                  type="button"
                  className={`km-lesson km-${state}${quiz ? ' km-quiz' : ''}`}
                  onClick={() => openLesson(i)}
                >
                  <span className="km-lesson-icon" aria-hidden="true">
                    {state === 'done' ? <Tick /> : state === 'locked' ? <Lock /> : quiz ? '?' : i + 1}
                  </span>
                  <span className="km-lesson-name">{name}</span>
                  <span className="km-lesson-state">{detail}</span>
                  {open && !done && <span className="km-lesson-go" aria-hidden="true">{quiz ? c.take : c.finish}</span>}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="km-message" aria-live="polite">
          {message && (
            <span key={message.n} className="km-message-text">
              {message.text}
            </span>
          )}
        </p>
        <button type="button" className="km-reset" onClick={reset}>
          {c.reset}
        </button>
      </section>

      {/* 3. What Moodle shows and stores */}
      <section className="km-card km-moodle" aria-labelledby={`${uid}-m`}>
        <h3 id={`${uid}-m`} className="km-card-title">
          <span className="km-num" aria-hidden="true">3</span>
          {c.moodleTitle}
        </h3>
        <div className="km-activity">
          <span className="km-activity-icon" aria-hidden="true">
            <PackageIcon />
          </span>
          <span className="km-activity-text">
            <span className="km-activity-type">{c.activityType}</span>
            <span className="km-activity-name">{c.activityName}</span>
          </span>
          <span key={String(moodleDone)} className={`km-badge ${moodleDone ? 'km-badge-done' : 'km-badge-todo'}`}>
            {moodleDone && <Tick />}
            {moodleDone ? c.badgeDone : c.badgeTodo}
          </span>
        </div>
        <p className="km-condition">
          <span>{c.conditionLabel}</span> {version === '1.2' ? c.condition12 : c.condition2004}
        </p>
        <dl className="km-facts">
          <div>
            <dt>{c.factStatus}</dt>
            <dd>{statusLabel}</dd>
          </div>
          <div>
            <dt>{c.factGrade}</dt>
            <dd>{r.score === undefined ? '–' : `${r.score.toFixed(2)} / 100`}</dd>
          </div>
          <div className="km-fact-progress">
            <dt>{c.factLessons}</dt>
            <dd>
              <span className="km-bar" aria-hidden="true">
                <span className="km-bar-fill" style={{ clipPath: `inset(0 ${100 - r.progress * 100}% 0 0 round 4px)` }} />
                {mode !== 'quiz' && <span className="km-bar-mark" style={{ ['--p' as string]: pct }} />}
              </span>
              <span>{c.lessonsOf(r.finished, TOTAL)}</span>
            </dd>
          </div>
        </dl>
        <pre className="km-data" translate="no" aria-label={c.dataLabel}>
          {fields.map(([k, v]) => (
            <span key={k}>
              {k} = <b>"{v}"</b>
              {'\n'}
            </span>
          ))}
        </pre>
        <p className="km-summary" aria-live="polite">
          {summary}
        </p>
      </section>
    </div>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Lock() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" focusable="false">
      <rect x="3" y="7" width="10" height="7.5" rx="1.8" fill="currentColor" />
      <path d="M5.3 7V5.2a2.7 2.7 0 0 1 5.4 0V7" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function PackageIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M4 8.5 12 13l8-4.5M12 13v7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}
