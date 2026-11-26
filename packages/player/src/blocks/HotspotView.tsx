import { useId, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { hotspotHit, hotspotPoint, hotspotResponse, type HotspotQuestion } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconCheck, IconX } from '../Icons';
import { fmt } from '../labels';
import type { QuestionViewProps } from './QuestionView';

const clamp = (v: number) => Math.min(100, Math.max(0, v));

/**
 * Click or tap the image to place a target. The target is a focusable button that
 * arrow keys move (Shift = bigger steps), so the question also works with a keyboard.
 */
export function HotspotView({ question: q, picked, onPick, submitted, revealAnswers, headingLevel = 3 }: QuestionViewProps & { question: HotspotQuestion }) {
  const { labels, resolveMedia } = usePlayerEnv();
  const uid = useId();
  const boardRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef<HTMLButtonElement>(null);
  const point = hotspotPoint(picked);
  const H = headingLevel === 2 ? 'h2' : 'h3';
  const hit = submitted ? hotspotHit(q, picked) : null;
  const correct = !!hit?.correct;

  const place = (e: MouseEvent<HTMLDivElement>) => {
    if (submitted || !boardRef.current) return;
    const r = boardRef.current.getBoundingClientRect();
    onPick(hotspotResponse(clamp(((e.clientX - r.left) / r.width) * 100), clamp(((e.clientY - r.top) / r.height) * 100)));
    requestAnimationFrame(() => targetRef.current?.focus({ preventScroll: true }));
  };

  const nudge = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (submitted) return;
    const step = e.shiftKey ? 8 : 2;
    const d = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, number[]>)[e.key];
    if (!d) return;
    e.preventDefault();
    const p = point ?? { x: 50, y: 50 };
    onPick(hotspotResponse(clamp(p.x + d[0]), clamp(p.y + d[1])));
  };

  if (!q.image) return <p className="sb-hint">{labels.hotspotNoImage}</p>;
  const shown = point ?? { x: 50, y: 50 };

  return (
    <div className="sb-question sb-hotspot" role="group" aria-labelledby={`${uid}-prompt`} aria-describedby={`${uid}-hint`}>
      {q.prompt && <H id={`${uid}-prompt`} className="sb-question-prompt sb-rich" dangerouslySetInnerHTML={safeHtml(q.prompt)} />}
      <p id={`${uid}-hint`} className="sb-hint sb-detail">
        {labels.hotspotHint}
      </p>
      <div className={`sb-hs-board${submitted ? ' is-submitted' : ''}`} ref={boardRef} onClick={place}>
        <img className="sb-hs-image" src={resolveMedia(q.image)} alt={q.alt} draggable={false} />
        {submitted &&
          revealAnswers &&
          q.areas
            .filter((a) => a.correct)
            .map((a) => (
              <span key={a.id} className="sb-hs-area" aria-hidden="true" style={{ left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` }} />
            ))}
        <button
          ref={targetRef}
          type="button"
          className={`sb-hs-target${point ? ' is-placed' : ''}${submitted ? (correct ? ' is-correct' : ' is-wrong') : ''}`}
          style={{ left: `${shown.x}%`, top: `${shown.y}%` }}
          disabled={submitted}
          aria-label={point ? fmt(labels.hotspotTargetAt, { x: Math.round(point.x), y: Math.round(point.y) }) : labels.hotspotTarget}
          onClick={(e) => {
            e.stopPropagation();
            if (!point) onPick(hotspotResponse(shown.x, shown.y));
          }}
          onKeyDown={nudge}
        >
          {submitted ? correct ? <IconCheck width={16} height={16} strokeWidth={3} /> : <IconX width={16} height={16} strokeWidth={3} /> : <span className="sb-hs-dot" />}
        </button>
      </div>
    </div>
  );
}
