import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { answerFeedback, formatTime, gradeQuestion, isAnswered, type BlockOf } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconArrowRight, IconCheck, IconCollapse, IconExpand } from '../Icons';
import { fmt } from '../labels';
import { Feedback, QuestionView } from './QuestionView';

type Block = BlockOf<'interactive-video'>;
type Cue = Block['items'][number];

/** Playback that moves forward by less than this counts as "reaching" a cue; bigger jumps are seeks. */
const MAX_STEP = 1.5;

export function InteractiveVideoView({ block, completed, onComplete }: { block: Block; completed: boolean; onComplete: () => void }) {
  const { labels, resolveMedia, editing } = usePlayerEnv();
  const videoRef = useRef<HTMLVideoElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const lastTime = useRef(0);
  const cues = useMemo(() => [...block.items].sort((a, b) => a.time - b.time), [block.items]);
  const questions = cues.filter((c) => c.kind === 'question' && c.question);
  const [duration, setDuration] = useState(0);
  const [open, setOpen] = useState<Cue | null>(null);
  const [seen, setSeen] = useState<Record<string, boolean>>({});
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [ended, setEnded] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const [isFs, setIsFs] = useState(false);
  /** cue whose card did not fit over the video; it stays below the video until that cue closes */
  const [belowFor, setBelowFor] = useState<string | null>(null);
  const fsSupported = typeof document !== 'undefined' && !!document.fullscreenEnabled && !editing;

  useEffect(() => {
    const onFs = () => setIsFs(document.fullscreenElement === frameRef.current);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void frameRef.current?.requestFullscreen().catch(() => undefined);
  };

  // On a small video the card would have to scroll inside it; show it below the video instead.
  useLayoutEffect(() => {
    if (!open || isFs || belowFor === open.id) return;
    const panel = panelRef.current;
    const video = videoRef.current;
    if (panel && video && panel.scrollHeight + 32 > video.clientHeight) setBelowFor(open.id);
  }, [open, answers, submitted, isFs, belowFor]);
  const overlayInside = isFs || !open || belowFor !== open.id;

  const answeredAll = questions.every((c) => submitted[c.id]);
  useEffect(() => {
    if (completed || editing || !block.src) return;
    if (questions.length ? answeredAll : ended) onComplete();
  }, [answeredAll, ended, questions.length, completed, editing, block.src, onComplete]);

  const show = (cue: Cue) => {
    const v = videoRef.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean; webkitExitFullscreen?: () => void }) | null;
    // A browser's own video fullscreen (Firefox, iOS) would cover the card, so leave it first.
    if (v && document.fullscreenElement === v) void document.exitFullscreen().catch(() => undefined);
    else if (v?.webkitDisplayingFullscreen) v.webkitExitFullscreen?.();
    v?.pause();
    setOpen(cue);
    setSeen((s) => ({ ...s, [cue.id]: true }));
    requestAnimationFrame(() => panelRef.current?.focus());
  };

  const onTime = () => {
    const v = videoRef.current;
    if (!v || open) return;
    const now = v.currentTime;
    const prev = lastTime.current;
    lastTime.current = now;
    if (now <= prev || now - prev > MAX_STEP) return;
    const hit = cues.find((c) => c.time > prev && c.time <= now && !seen[c.id]);
    if (hit) show(hit);
  };

  const resume = () => {
    const cue = open;
    setOpen(null);
    const v = videoRef.current;
    if (!v) return;
    if (cue) {
      v.currentTime = Math.max(v.currentTime, cue.time);
      lastTime.current = v.currentTime;
    }
    v.focus();
    void v.play().catch(() => undefined);
  };

  const jump = (cue: Cue) => {
    const v = videoRef.current;
    if (v) {
      v.currentTime = cue.time;
      lastTime.current = cue.time;
    }
    show(cue);
  };

  if (!block.src) return <div className="sb-img-placeholder sb-video-placeholder" aria-hidden="true" />;

  const q = open?.question;
  const response = open ? (answers[open.id] ?? []) : [];
  const isSubmitted = open ? !!submitted[open.id] : false;
  const grade = q && isSubmitted ? gradeQuestion(q, response) : null;

  const cueCard = open ? (
    <div className={`sb-ivideo-overlay${overlayInside ? '' : ' is-below'}`}>
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="false" aria-label={open.title || (q ? labels.question : labels.note)} className="sb-ivideo-panel">
        <p className="sb-eyebrow">
          {formatTime(open.time)} · {q ? labels.question : labels.note}
        </p>
        {open.title && <h3 className="sb-ivideo-title">{open.title}</h3>}
        {q ? (
          <>
            <QuestionView
              question={q}
              picked={response}
              onPick={(r) => setAnswers((a) => ({ ...a, [open.id]: r }))}
              submitted={isSubmitted}
              revealAnswers
            />
            {grade && <Feedback correct={grade.correct} text={[grade.correct ? q.feedbackCorrect : q.feedbackIncorrect, ...answerFeedback(q, response)]} />}
          </>
        ) : (
          <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(open.html)} />
        )}
        <div className="sb-actions">
          {q && !isSubmitted ? (
            <button
              type="button"
              className="sb-btn"
              disabled={!isAnswered(q, response)}
              onClick={() => {
                setSubmitted((s) => ({ ...s, [open.id]: true }));
                // the Submit button is replaced, so keep keyboard focus on the button that takes its place
                requestAnimationFrame(() => continueRef.current?.focus());
              }}
            >
              {labels.submit}
            </button>
          ) : (
            <button ref={continueRef} type="button" className="sb-btn" onClick={resume}>
              {labels.continueVideo}
              <IconArrowRight className="sb-btn-arrow" />
            </button>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <figure className="sb-media sb-ivideo">
      <div ref={frameRef} className={`sb-video-frame sb-ivideo-frame${open ? ' has-cue' : ''}${isFs ? ' is-fullscreen' : ''}`}>
        <video
          ref={videoRef}
          className="sb-video"
          controls
          // our own fullscreen button keeps the question card visible; native video fullscreen would hide it
          controlsList="nofullscreen"
          playsInline
          preload="metadata"
          src={resolveMedia(block.src)}
          poster={block.poster ? resolveMedia(block.poster) : undefined}
          aria-label={block.title || undefined}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={onTime}
          onSeeked={(e) => (lastTime.current = e.currentTarget.currentTime)}
          onEnded={() => setEnded(true)}
        >
          {block.captions.map((t, i) => (
            <track key={t.src + i} kind="captions" src={resolveMedia(t.src)} srcLang={t.lang} label={t.label} default={i === 0} />
          ))}
        </video>
        {overlayInside ? cueCard : null}
        {fsSupported && (
          <button type="button" className="sb-icon-btn sb-ivideo-fs" onClick={toggleFullscreen} aria-label={isFs ? labels.exitFullscreen : labels.fullscreen} title={isFs ? labels.exitFullscreen : labels.fullscreen}>
            {isFs ? <IconCollapse /> : <IconExpand />}
          </button>
        )}
      </div>
      {overlayInside ? null : cueCard}
      {cues.length > 0 && duration > 0 && (
        <div className="sb-ivideo-cues" aria-label={labels.videoCues} role="group">
          {cues.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={`sb-ivideo-cue is-${c.kind}${seen[c.id] ? ' is-seen' : ''}${submitted[c.id] ? ' is-done' : ''}`}
              style={{ left: `${Math.min(100, (c.time / duration) * 100)}%` }}
              onClick={() => jump(c)}
              aria-label={fmt(labels.cueAt, { n: i + 1, time: formatTime(c.time), kind: c.kind === 'question' ? labels.question : labels.note })}
              title={`${formatTime(c.time)} ${c.title}`}
            >
              {submitted[c.id] ? <IconCheck width={10} height={10} strokeWidth={4} /> : c.kind === 'question' ? '?' : 'i'}
            </button>
          ))}
        </div>
      )}
      {(block.title || questions.length > 0) && (
        <figcaption className="sb-caption">
          {block.title}
          {questions.length > 0 && (
            <span className="sb-ivideo-count">
              {fmt(labels.questionsAnswered, { n: questions.filter((c) => submitted[c.id]).length, total: questions.length })}
            </span>
          )}
        </figcaption>
      )}
      {block.transcript && (
        <details className="sb-transcript">
          <summary>{labels.transcript}</summary>
          <div className="sb-rich" dangerouslySetInnerHTML={safeHtml(block.transcript)} />
        </details>
      )}
    </figure>
  );
}
