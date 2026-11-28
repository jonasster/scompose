import { useEffect, useId, useMemo, useState, useRef } from 'react';
import { gradeQuestion, parseBlanks, type BlanksQuestion, type ChoiceQuestion, type MatchingQuestion, type OrderingQuestion, type Question } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconCheck, IconGrip, IconPartial, IconX } from '../Icons';
import { fmt } from '../labels';
import { HotspotView } from './HotspotView';
import { DragDropQuestionView } from './DragDropView';

export interface QuestionViewProps {
  question: Question;
  /** the learner's response, encoded as described in @scomposer/schema questions.ts */
  picked: string[];
  onPick: (response: string[]) => void;
  /** after submit: lock inputs and mark answers */
  submitted: boolean;
  revealAnswers: boolean;
  headingLevel?: 2 | 3;
}

/** Shared by inline knowledge checks and graded quiz lessons. */
export function QuestionView(props: QuestionViewProps) {
  const { question: q } = props;
  switch (q.kind) {
    case 'blanks':
      return <BlanksView {...props} question={q} />;
    case 'matching':
      return <MatchingView {...props} question={q} />;
    case 'ordering':
      return <OrderingView {...props} question={q} />;
    case 'hotspot':
      return <HotspotView {...props} question={q} />;
    case 'dragdrop':
      return <DragDropQuestionView {...props} question={q} />;
    default:
      return <ChoiceView {...props} question={q} />;
  }
}

function Prompt({ id, html, level, hint, hintId }: { id: string; html: string; level: 2 | 3; hint: string; hintId: string }) {
  const H = level === 2 ? 'h2' : 'h3';
  return (
    <>
      {html && <H id={id} className="sb-question-prompt sb-rich" dangerouslySetInnerHTML={safeHtml(html)} />}
      <p id={hintId} className="sb-hint sb-detail">
        {hint}
      </p>
    </>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <span className={`sb-q-mark ${ok ? 'is-correct' : 'is-wrong'}`} aria-hidden="true">
      {ok ? <IconCheck width={14} height={14} strokeWidth={3} /> : <IconX width={14} height={14} strokeWidth={3} />}
    </span>
  );
}

/** Deterministic shuffle so the order is stable across renders for one question. */
function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function ChoiceView({ question, picked, onPick, submitted, revealAnswers, headingLevel = 3 }: QuestionViewProps & { question: ChoiceQuestion }) {
  const { labels } = usePlayerEnv();
  const uid = useId();
  const multiple = question.kind === 'multiple';
  const promptId = `${uid}-prompt`;

  const toggle = (id: string) => {
    if (submitted) return;
    if (multiple) onPick(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id]);
    else onPick([id]);
  };

  return (
    <fieldset className="sb-question" aria-labelledby={promptId} aria-describedby={`${uid}-hint`}>
      <Prompt id={promptId} html={question.prompt} level={headingLevel} hint={multiple ? labels.selectMany : labels.selectOne} hintId={`${uid}-hint`} />
      <ul className={`sb-choices${question.kind === 'truefalse' ? ' sb-choices-tf' : ''}`} role="list">
        {question.choices.map((c, i) => {
          const isPicked = picked.includes(c.id);
          const reveal = submitted && revealAnswers;
          const mark = reveal ? (c.correct ? 'is-correct' : isPicked ? 'is-wrong' : 'is-dim') : submitted && isPicked ? 'is-locked' : '';
          return (
            <li key={c.id} style={{ ['--i' as string]: i }}>
              <label className={`sb-choice ${isPicked ? 'is-picked' : ''} ${mark} ${multiple ? 'is-multi' : ''}`}>
                <input
                  type={multiple ? 'checkbox' : 'radio'}
                  name={`${uid}-choice`}
                  className="sb-choice-input"
                  checked={isPicked}
                  disabled={submitted}
                  onChange={() => toggle(c.id)}
                />
                <span className="sb-choice-key" aria-hidden="true">
                  {reveal && c.correct ? (
                    <IconCheck width={16} height={16} strokeWidth={3} />
                  ) : reveal && isPicked ? (
                    <IconX width={16} height={16} strokeWidth={3} />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </span>
                <span className="sb-choice-text">{c.text}</span>
                {reveal && c.correct && <span className="sb-sr-only"> ({labels.correctAnswer})</span>}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

function BlanksView({ question, picked, onPick, submitted, revealAnswers, headingLevel = 3 }: QuestionViewProps & { question: BlanksQuestion }) {
  const { labels } = usePlayerEnv();
  const uid = useId();
  const segments = useMemo(() => parseBlanks(question.text), [question.text]);
  const blankCount = segments.filter((s) => s.kind === 'blank').length;
  const grade = submitted ? gradeQuestion(question, picked) : null;
  // In select mode every blank offers the same list: all first answers plus distractors, shuffled.
  const options = useMemo(() => {
    const words = new Set<string>();
    for (const s of segments) if (s.kind === 'blank') words.add(s.answers[0]);
    for (const d of question.distractors) if (d.trim()) words.add(d.trim());
    return seededShuffle([...words], question.id);
  }, [segments, question.distractors, question.id]);

  const set = (i: number, value: string) => {
    const next = Array.from({ length: blankCount }, (_, k) => picked[k] ?? '');
    next[i] = value;
    onPick(next);
  };

  return (
    <fieldset className="sb-question sb-blanks" aria-labelledby={`${uid}-prompt`} aria-describedby={`${uid}-hint`}>
      <Prompt id={`${uid}-prompt`} html={question.prompt} level={headingLevel} hint={question.mode === 'select' ? labels.blanksPick : labels.blanksType} hintId={`${uid}-hint`} />
      <p className="sb-blanks-text">
        {segments.map((s, k) => {
          if (s.kind === 'text') return <span key={k}>{s.text}</span>;
          const ok = grade?.parts[s.index];
          const value = picked[s.index] ?? '';
          const cls = `sb-blank${grade ? (ok ? ' is-correct' : ' is-wrong') : ''}`;
          const label = fmt(labels.blankN, { n: s.index + 1 });
          return (
            <span key={k} className="sb-blank-wrap">
              {question.mode === 'select' ? (
                <select className={cls} value={value} disabled={submitted} aria-label={label} onChange={(e) => set(s.index, e.target.value)}>
                  <option value="">—</option>
                  {options.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  className={cls}
                  value={value}
                  disabled={submitted}
                  aria-label={label}
                  autoComplete="off"
                  spellCheck={false}
                  size={Math.max(4, Math.min(24, Math.max(...s.answers.map((a) => a.length)) + 2))}
                  onChange={(e) => set(s.index, e.target.value)}
                />
              )}
              {grade && <Mark ok={!!ok} />}
              {grade && !ok && revealAnswers && (
                <span className="sb-blank-answer">
                  <span className="sb-sr-only">{labels.correctAnswer}: </span>
                  {s.answers[0]}
                </span>
              )}
            </span>
          );
        })}
      </p>
    </fieldset>
  );
}

function MatchingView({ question, picked, onPick, submitted, revealAnswers, headingLevel = 3 }: QuestionViewProps & { question: MatchingQuestion }) {
  const { labels } = usePlayerEnv();
  const uid = useId();
  const options = useMemo(() => seededShuffle(question.pairs, question.id), [question.pairs, question.id]);
  const grade = submitted ? gradeQuestion(question, picked) : null;

  const set = (i: number, pairId: string) => {
    const next = question.pairs.map((_, k) => picked[k] ?? '');
    next[i] = pairId;
    onPick(next);
  };

  return (
    <fieldset className="sb-question sb-matching" aria-labelledby={`${uid}-prompt`} aria-describedby={`${uid}-hint`}>
      <Prompt id={`${uid}-prompt`} html={question.prompt} level={headingLevel} hint={labels.matchHint} hintId={`${uid}-hint`} />
      <ol className="sb-match-list" role="list">
        {question.pairs.map((p, i) => {
          const ok = grade?.parts[i];
          const selectId = `${uid}-m${i}`;
          return (
            <li key={p.id} className={`sb-match-row${grade ? (ok ? ' is-correct' : ' is-wrong') : ''}`} style={{ ['--i' as string]: i }}>
              <label className="sb-match-left" htmlFor={selectId}>
                {p.left}
              </label>
              <span className="sb-match-arrow" aria-hidden="true" />
              <span className="sb-match-right">
                <select id={selectId} className="sb-select" value={picked[i] ?? ''} disabled={submitted} onChange={(e) => set(i, e.target.value)}>
                  <option value="">{labels.choose}</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.right}
                    </option>
                  ))}
                </select>
                {grade && <Mark ok={!!ok} />}
              </span>
              {grade && !ok && revealAnswers && (
                <span className="sb-match-answer">
                  {labels.correctAnswer}: {p.right}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}

function OrderingView({ question, picked, onPick, submitted, revealAnswers, headingLevel = 3 }: QuestionViewProps & { question: OrderingQuestion }) {
  const { labels } = usePlayerEnv();
  const uid = useId();
  const [announce, setAnnounce] = useState('');
  const ids = question.items.map((i) => i.id);
  const valid = picked.length === ids.length && ids.every((id) => picked.includes(id));

  // Start from a shuffled order that is not already correct.
  useEffect(() => {
    if (valid) return;
    let order = seededShuffle(ids, `${question.id}-${Date.now()}`);
    if (order.every((id, i) => id === ids[i])) order = [...order.slice(1), order[0]];
    onPick(order);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid, question.id]);

  const order = valid ? picked : ids;
  const grade = submitted ? gradeQuestion(question, order) : null;
  const byId = new Map(question.items.map((it) => [it.id, it]));

  const move = (from: number, to: number, byPointer = false) => {
    if (to < 0 || to >= order.length || submitted) return;
    const next = [...order];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    onPick(next);
    setAnnounce(fmt(labels.orderMoved, { item: byId.get(it)?.text ?? '', n: to + 1, total: order.length }));
    if (!byPointer) requestAnimationFrame(() => document.getElementById(`${uid}-${it}-${to < from ? 'up' : 'down'}`)?.focus());
  };

  // Drag by the grip with mouse, pen or finger: the item follows the pointer and swaps
  // places with a neighbour once it passes the neighbour's middle.
  const els = useRef(new Map<string, HTMLLIElement>());
  const [drag, setDrag] = useState<{ id: string; pointer: number; startY: number; dy: number } | null>(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  const onGripDown = (e: React.PointerEvent, id: string) => {
    if (submitted || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* pointer already gone */
    }
    setDrag({ id, pointer: e.pointerId, startY: e.clientY, dy: 0 });
  };
  const onGripMove = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    let { startY } = drag;
    const cur = orderRef.current;
    const i = cur.indexOf(drag.id);
    const dy = e.clientY - startY;
    const me = els.current.get(drag.id)?.getBoundingClientRect();
    const nextEl = els.current.get(cur[i + 1]);
    const prevEl = els.current.get(cur[i - 1]);
    if (me && dy > 0 && nextEl) {
      const n = nextEl.getBoundingClientRect();
      if (dy > n.height / 2 + (n.top - me.bottom)) {
        startY += n.bottom - me.bottom;
        move(i, i + 1, true);
      }
    } else if (me && dy < 0 && prevEl) {
      const p = prevEl.getBoundingClientRect();
      if (-dy > p.height / 2 + (me.top - p.bottom)) {
        startY -= me.top - p.top;
        move(i, i - 1, true);
      }
    }
    setDrag({ ...drag, startY, dy: e.clientY - startY });
  };
  const onGripUp = (e: React.PointerEvent) => {
    if (drag && e.pointerId === drag.pointer) setDrag(null);
  };

  return (
    <fieldset className="sb-question sb-ordering" aria-labelledby={`${uid}-prompt`} aria-describedby={`${uid}-hint`}>
      <Prompt id={`${uid}-prompt`} html={question.prompt} level={headingLevel} hint={labels.orderHint} hintId={`${uid}-hint`} />
      <ol className="sb-order-list" role="list">
        {order.map((id, i) => {
          const item = byId.get(id);
          if (!item) return null;
          const ok = grade?.parts[i];
          const correctPos = ids.indexOf(id) + 1;
          return (
            <li
              key={id}
              ref={(el) => void (el ? els.current.set(id, el) : els.current.delete(id))}
              className={`sb-order-item${grade ? (ok ? ' is-correct' : ' is-wrong') : ''}${drag?.id === id ? ' is-dragging' : ''}`}
              style={drag?.id === id ? { transform: `translateY(${drag.dy}px)` } : undefined}
            >
              {!submitted && (
                <span className="sb-order-grip" aria-hidden="true" onPointerDown={(e) => onGripDown(e, id)} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}>
                  <IconGrip />
                </span>
              )}
              <span className="sb-order-num" aria-hidden="true">
                {i + 1}
              </span>
              <span className="sb-order-text">{item.text}</span>
              {grade && !ok && revealAnswers && <span className="sb-order-answer">{fmt(labels.orderShouldBe, { n: correctPos })}</span>}
              {grade && <Mark ok={!!ok} />}
              {!submitted && (
                <span className="sb-order-tools">
                  <button type="button" id={`${uid}-${id}-up`} className="sb-icon-btn sb-order-btn" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={fmt(labels.moveItemUp, { item: item.text })}>
                    ↑
                  </button>
                  <button type="button" id={`${uid}-${id}-down`} className="sb-icon-btn sb-order-btn" disabled={i === order.length - 1} onClick={() => move(i, i + 1)} aria-label={fmt(labels.moveItemDown, { item: item.text })}>
                    ↓
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="sb-sr-only" role="status" aria-live="polite">
        {announce}
      </p>
    </fieldset>
  );
}

/** `text` may hold several messages: the question's own feedback plus feedback for the picked options. */
/** `partial`: the share earned (0–1) when a quiz gives partial credit and the answer is partly right. */
export function Feedback({ correct, partial, text }: { correct: boolean; partial?: number | null; text: string | string[] }) {
  const { labels } = usePlayerEnv();
  const isPartial = !correct && !!partial && partial > 0;
  const messages = [...(isPartial ? [fmt(labels.partialPoints, { percent: Math.round(partial! * 100) })] : []), ...(Array.isArray(text) ? text : [text])].filter((m) => m?.trim());
  const state = correct ? 'is-correct' : isPartial ? 'is-partial' : 'is-wrong';
  return (
    <div className={`sb-feedback ${state}`} role="status">
      <span className="sb-feedback-icon" aria-hidden="true">
        {correct ? <IconCheck width={18} height={18} strokeWidth={3} /> : isPartial ? <IconPartial width={18} height={18} strokeWidth={3} /> : <IconX width={18} height={18} strokeWidth={3} />}
      </span>
      <div>
        <strong>{correct ? labels.correct : isPartial ? labels.partlyCorrect : labels.incorrect}</strong>
        {messages.map((m, i) => (
          <p key={i}>{m}</p>
        ))}
      </div>
    </div>
  );
}
