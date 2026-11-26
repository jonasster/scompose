import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Course, Lesson } from '@scomposer/schema';
import { createLocalRuntime, type InteractionRecord, type LearnerState, type LmsRuntime } from '@scomposer/scorm';
import { PlayerEnvContext, usePlayerEnv, type MediaResolver } from './context';
import { IconArrowLeft, IconArrowRight, IconCheck, IconLock, IconMenu, IconX } from './Icons';
import { fmt, labelPacks } from './labels';
import { LessonView } from './LessonView';
import { confetti, useScrollProgress } from './motion';
import { QuizView } from './QuizView';
import { evaluate, isUnlocked, lessonsOf, quizExhausted } from './progress';
import { themeAttrs, themeStyle } from './theme';

export interface PlayerProps {
  course: Course;
  runtime?: LmsRuntime;
  resolveMedia?: MediaResolver;
  /** open directly on this lesson (editor "preview from here") */
  startLessonId?: string;
  /** told which lesson is open (null = the course overview), e.g. for review comments */
  onViewChange?: (lessonId: string | null) => void;
}

function ProgressRing({ value, size = 44 }: { value: number; size?: number }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <svg className="sb-pring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} className="sb-pring-track" />
      <circle cx={size / 2} cy={size / 2} r={r} className="sb-pring-value" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
}

export function Player({ course, runtime: given, resolveMedia = (r) => r, startLessonId, onViewChange }: PlayerProps) {
  const runtime = useMemo(() => given ?? createLocalRuntime(`sb-course-${course.id}`), [given, course.id]);
  const labels = labelPacks[course.language] ?? labelPacks.da;
  const lessons = useMemo(() => lessonsOf(course), [course]);

  const [state, setState] = useState<LearnerState>(() => runtime.start());
  const [view, setView] = useState<string | null>(() => startLessonId ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => onViewChange?.(view), [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const headingRef = useRef<HTMLHeadingElement>(null);
  const status = evaluate(course, state);
  const wasComplete = useRef(status.complete);

  // Persist state and status whenever progress changes.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      runtime.reportStatus(evaluate(course, state));
      return;
    }
    runtime.saveState(state);
    runtime.reportStatus(evaluate(course, state));
  }, [state, course, runtime]);

  // Celebrate the moment the course becomes complete (not when resuming a finished course).
  useEffect(() => {
    if (status.complete && !wasComplete.current) setTimeout(() => confetti(course.theme.accent, { x: 0.5, y: 0.7 }), 300);
    wasComplete.current = status.complete;
  }, [status.complete, course.theme.accent]);

  useEffect(() => {
    const end = () => {
      runtime.saveState(state);
      runtime.terminate();
    };
    window.addEventListener('pagehide', end);
    window.addEventListener('beforeunload', end);
    return () => {
      window.removeEventListener('pagehide', end);
      window.removeEventListener('beforeunload', end);
    };
  }, [runtime, state]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const update = useCallback((fn: (s: LearnerState) => LearnerState) => setState(fn), []);

  const open = (lessonId: string | null) => {
    setView(lessonId);
    setMenuOpen(false);
    if (lessonId) update((s) => ({ ...s, location: lessonId }));
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0 });
      headingRef.current?.focus({ preventScroll: true });
    });
  };

  const completeLesson = useCallback(
    (id: string) => update((s) => (s.completedLessons.includes(id) ? s : { ...s, completedLessons: [...s.completedLessons, id] })),
    [update],
  );

  const percent = Math.round(status.progress * 100);
  const current = lessons.find((l) => l.id === view) ?? null;
  const currentIndex = current ? lessons.indexOf(current) : -1;
  const nextLesson = currentIndex >= 0 ? lessons[currentIndex + 1] : undefined;
  const prevLesson = currentIndex > 0 ? lessons[currentIndex - 1] : undefined;
  const reading = useScrollProgress(view !== null);

  const outline = (compact: boolean) => {
    let n = 0;
    return (
      <nav aria-label={labels.lessons} className={`sb-outline${compact ? ' is-compact' : ''}`}>
        <ol>
          {course.outline.map((item) => {
            if (item.kind === 'section') {
              return (
                <li key={item.id} className="sb-outline-section">
                  {item.title}
                </li>
              );
            }
            n += 1;
            const unlocked = isUnlocked(course, state, item.id);
            const done = state.completedLessons.includes(item.id);
            const isCurrent = item.id === view;
            return (
              <li key={item.id} style={{ ['--i' as string]: n }}>
                <button
                  type="button"
                  className={`sb-outline-lesson${isCurrent ? ' is-current' : ''}${done ? ' is-done' : ''}${unlocked ? '' : ' is-locked'}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  disabled={!unlocked}
                  title={unlocked ? undefined : labels.locked}
                  onClick={() => open(item.id)}
                >
                  <span className="sb-outline-status" aria-hidden="true">
                    {done ? <IconCheck width={14} height={14} strokeWidth={3} /> : unlocked ? String(n).padStart(2, '0') : <IconLock width={14} height={14} />}
                  </span>
                  <span className="sb-outline-text">
                    <span className="sb-outline-title">{item.title}</span>
                    {!compact && item.lessonType === 'quiz' && <span className="sb-outline-meta">{labels.quiz}</span>}
                  </span>
                  {!compact && unlocked && <IconArrowRight className="sb-outline-go" width={18} height={18} />}
                  {done && <span className="sb-sr-only"> ({labels.lessonComplete})</span>}
                  {!unlocked && <span className="sb-sr-only"> ({labels.locked})</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    );
  };

  const firstOpen = lessons.find((l) => !state.completedLessons.includes(l.id) && isUnlocked(course, state, l.id)) ?? lessons[0];
  const resumeTarget = state.location && lessons.some((l) => l.id === state.location) ? state.location : null;
  const started = !!resumeTarget || state.completedLessons.length > 0;

  return (
    <PlayerEnvContext.Provider value={{ labels, resolveMedia, editing: false }}>
      <div className="sb-player sb-motion" style={themeStyle(course.theme)} {...themeAttrs(course.theme)} lang={course.language}>
        {view === null ? (
          <main className="sb-cover">
            <div className={`sb-cover-hero${course.theme.coverImage ? ' has-image' : ''}`}>
              {course.theme.coverImage && (
                <img className="sb-cover-img" src={resolveMedia(course.theme.coverImage)} alt="" aria-hidden="true" />
              )}
              <div className="sb-cover-glow" aria-hidden="true" />
              <div className="sb-cover-inner">
                <p className="sb-eyebrow sb-cover-eyebrow">
                  {started ? labels.welcomeBack : fmt(labels.lessonCount, { n: lessons.length })}
                  {course.author && ` · ${course.author}`}
                </p>
                <h1 ref={headingRef} tabIndex={-1} className="sb-cover-title">
                  {course.title}
                </h1>
                {course.description && <p className="sb-cover-desc">{course.description}</p>}
                <div className="sb-cover-actions">
                  <button type="button" className="sb-btn sb-btn-lg sb-btn-light" onClick={() => open(resumeTarget ?? firstOpen?.id ?? null)}>
                    {started ? labels.resume : labels.start}
                    <IconArrowRight className="sb-btn-arrow" />
                  </button>
                  {started && (
                    <div className="sb-cover-progress">
                      <ProgressRing value={status.progress} size={48} />
                      <span>
                        <strong>{percent} %</strong> {labels.progress}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="sb-container sb-cover-outline">
              <h2 className="sb-eyebrow">{labels.lessons}</h2>
              {outline(false)}
            </div>
          </main>
        ) : (
          <div className={`sb-shell${menuOpen ? ' menu-open' : ''}`}>
            <div className="sb-reading" aria-hidden="true">
              <span style={{ transform: `scaleX(${reading})` }} />
            </div>
            <aside className="sb-sidebar" id="sb-sidebar" aria-label={labels.lessons}>
              <div className="sb-sidebar-head">
                <button type="button" className="sb-sidebar-title" onClick={() => open(null)}>
                  {course.title}
                </button>
                <button type="button" className="sb-icon-btn sb-sidebar-close" onClick={() => setMenuOpen(false)} aria-label={labels.closeMenu}>
                  <IconX />
                </button>
              </div>
              <div className="sb-sidebar-progress">
                <ProgressRing value={status.progress} size={40} />
                <span>
                  <strong>{percent} %</strong> {labels.progress}
                </span>
              </div>
              {outline(true)}
            </aside>
            <button type="button" className="sb-scrim" aria-hidden="true" tabIndex={-1} onClick={() => setMenuOpen(false)} />
            <div className="sb-content">
              <header className="sb-topbar">
                <button type="button" className="sb-icon-btn" aria-expanded={menuOpen} aria-controls="sb-sidebar" onClick={() => setMenuOpen((o) => !o)} aria-label={labels.menu}>
                  <IconMenu />
                </button>
                <span className="sb-topbar-title">{course.title}</span>
                <span className="sb-topbar-pct">{percent} %</span>
              </header>
              <main className="sb-main">
                {current && (
                  <LessonFrame
                    key={current.id}
                    lesson={current}
                    index={currentIndex}
                    total={lessons.length}
                    accent={course.theme.accent}
                    headingRef={headingRef}
                    state={state}
                    update={update}
                    onLessonDone={completeLesson}
                    onInteraction={(r) => runtime.recordInteraction(r)}
                  />
                )}
                <div className="sb-container sb-lesson-nav">
                  {nextLesson ? (
                    <button
                      type="button"
                      className="sb-next-card"
                      disabled={!isUnlocked(course, state, nextLesson.id)}
                      onClick={() => open(nextLesson.id)}
                    >
                      <span className="sb-next-text">
                        <span className="sb-eyebrow">{isUnlocked(course, state, nextLesson.id) ? labels.upNext : labels.locked}</span>
                        <span className="sb-next-title">{nextLesson.title}</span>
                      </span>
                      <span className="sb-next-arrow" aria-hidden="true">
                        {isUnlocked(course, state, nextLesson.id) ? <IconArrowRight /> : <IconLock />}
                      </span>
                    </button>
                  ) : (
                    status.complete && (
                      <div className="sb-finish" role="status">
                        <span className="sb-finish-icon">
                          <IconCheck width={28} height={28} strokeWidth={3} />
                        </span>
                        <p>{labels.courseComplete}</p>
                      </div>
                    )
                  )}
                  {prevLesson && (
                    <button type="button" className="sb-btn sb-btn-ghost sb-prev" onClick={() => open(prevLesson.id)}>
                      <IconArrowLeft className="sb-btn-arrow-left" />
                      {labels.previousLesson}
                    </button>
                  )}
                </div>
              </main>
            </div>
          </div>
        )}
      </div>
    </PlayerEnvContext.Provider>
  );
}

interface LessonFrameProps {
  lesson: Lesson;
  index: number;
  total: number;
  accent: string;
  headingRef: React.RefObject<HTMLHeadingElement>;
  state: LearnerState;
  update: (fn: (s: LearnerState) => LearnerState) => void;
  onLessonDone: (id: string) => void;
  onInteraction: (r: InteractionRecord) => void;
}

function LessonFrame({ lesson, index, total, accent, headingRef, state, update, onLessonDone, onInteraction }: LessonFrameProps) {
  const reachEnd = useCallback(() => onLessonDone(lesson.id), [lesson.id, onLessonDone]);
  const addTo = (key: 'passedGates' | 'completedBlocks') => (id: string) =>
    update((s) => (s[key].includes(id) ? s : { ...s, [key]: [...s[key], id] }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const passGate = useCallback(addTo('passedGates'), [update]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const completeBlock = useCallback(addTo('completedBlocks'), [update]);
  const labels = usePlayerLabels();

  return (
    // data-tone and the lesson number let styles vary each lesson (Poster colours, Folio section numbers).
    <article className="sb-lesson" data-tone={index % 4} style={{ '--sb-lesson-num': `"${index + 1}"` } as CSSProperties}>
      <header className="sb-container sb-lesson-header">
        <p className="sb-eyebrow">
          {lesson.lessonType === 'quiz' ? labels.quiz : fmt(labels.lessonOf, { n: index + 1, total })}
        </p>
        <h1 ref={headingRef} tabIndex={-1} className="sb-lesson-title">
          {lesson.title}
        </h1>
      </header>
      {lesson.lessonType === 'blocks' ? (
        <LessonView
          lesson={lesson}
          passedGates={state.passedGates}
          completedBlocks={state.completedBlocks}
          lessonDone={state.completedLessons.includes(lesson.id)}
          onPassGate={passGate}
          onCompleteBlock={completeBlock}
          blockState={state.blockState ?? {}}
          onBlockState={(id, value) =>
            update((s) => {
              const next = { ...(s.blockState ?? {}) };
              if (value) next[id] = value;
              else delete next[id];
              return { ...s, blockState: next };
            })
          }
          onReachEnd={reachEnd}
        />
      ) : (
        <QuizView
          lesson={lesson}
          accent={accent}
          previous={state.quizzes[lesson.id]}
          onInteraction={onInteraction}
          onFinish={(score, passed) =>
            update((s) => {
              const prev = s.quizzes[lesson.id];
              const result = {
                best: Math.max(prev?.best ?? 0, score),
                attempts: (prev?.attempts ?? 0) + 1,
                passed: passed || !!prev?.passed,
              };
              const next = { ...s, quizzes: { ...s.quizzes, [lesson.id]: result } };
              const finished = result.passed || quizExhausted(lesson, next);
              if (finished && !next.completedLessons.includes(lesson.id)) {
                next.completedLessons = [...next.completedLessons, lesson.id];
              }
              return next;
            })
          }
        />
      )}
    </article>
  );
}

const usePlayerLabels = () => usePlayerEnv().labels;
