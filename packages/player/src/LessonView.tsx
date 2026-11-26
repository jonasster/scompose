import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Block, BlocksLesson } from '@scomposer/schema';
import { flattenBlocks } from '@scomposer/schema/tree';
import { BlockView } from './blocks/BlockView';
import { usePlayerEnv } from './context';
import { IconArrowDown, IconCheck, IconLock } from './Icons';
import { isTrackable } from './progress';

export interface LessonViewProps {
  lesson: BlocksLesson;
  passedGates: string[];
  completedBlocks: string[];
  lessonDone: boolean;
  onPassGate: (gateId: string) => void;
  onCompleteBlock: (blockId: string) => void;
  blockState: Record<string, string>;
  onBlockState: (blockId: string, value: string) => void;
  /** called once the learner reaches the end of the (unlocked) lesson */
  onReachEnd: () => void;
}

/** Splits blocks into the visible part and stops at the first continue gate not yet passed. */
function visibleBlocks(blocks: Block[], passedGates: string[]): { shown: Block[]; gate: Block | null } {
  const shown: Block[] = [];
  for (const b of blocks) {
    if (b.type === 'continue' && !passedGates.includes(b.id)) return { shown, gate: b };
    shown.push(b);
  }
  return { shown, gate: null };
}

export function LessonView({ lesson, passedGates, completedBlocks, lessonDone, onPassGate, onCompleteBlock, onReachEnd, blockState, onBlockState }: LessonViewProps) {
  const { labels } = usePlayerEnv();
  const { shown, gate } = visibleBlocks(lesson.blocks, passedGates);
  const endRef = useRef<HTMLDivElement>(null);
  const gateAnchor = useRef<string | null>(null);

  // Reaching the bottom sentinel (only rendered when no gate is pending) completes the lesson.
  useEffect(() => {
    const el = endRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      onReachEnd();
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) onReachEnd();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [gate, onReachEnd]);

  // After passing a gate, move focus to the first newly revealed block.
  useEffect(() => {
    if (!gateAnchor.current) return;
    const idx = lesson.blocks.findIndex((b) => b.id === gateAnchor.current);
    const next = lesson.blocks[idx + 1];
    gateAnchor.current = null;
    if (!next) return;
    const el = document.querySelector<HTMLElement>(`[data-block-id="${next.id}"]`);
    if (el) {
      el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [passedGates, lesson.blocks]);

  // Numbered dividers count across the whole lesson, including those inside columns.
  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    let n = 0;
    for (const b of flattenBlocks(lesson.blocks)) if (b.type === 'divider' && b.variant === 'numbered') map.set(b.id, ++n);
    return map;
  }, [lesson.blocks]);
  const numberOf = useCallback((id: string) => numbers.get(id) ?? 1, [numbers]);
  const isCompleted = useCallback((id: string) => completedBlocks.includes(id), [completedBlocks]);

  const trackableAbove = gate ? flattenBlocks(shown).filter(isTrackable).every((b) => completedBlocks.includes(b.id)) : true;
  const gateEnabled = gate?.type === 'continue' && gate.mode === 'complete-above' ? trackableAbove : true;

  return (
    <div className="sb-lesson-blocks">
      {shown.length === 0 && !gate && <p className="sb-container sb-hint">{labels.emptyLesson}</p>}
      {shown.map((b) => {
        if (b.type === 'continue') return null;
        return (
          <BlockView
            key={b.id}
            block={b}
            numberOf={numberOf}
            isCompleted={isCompleted}
            onComplete={onCompleteBlock}
            getBlockState={(id) => blockState[id]}
            setBlockState={onBlockState}
          />
        );
      })}
      {gate && gate.type === 'continue' && (
        <div className="sb-container sb-gate">
          <button
            type="button"
            className={`sb-btn sb-btn-gate${gateEnabled ? '' : ' is-waiting'}`}
            disabled={!gateEnabled}
            aria-describedby={!gateEnabled ? `${gate.id}-hint` : undefined}
            onClick={() => {
              gateAnchor.current = gate.id;
              onPassGate(gate.id);
            }}
          >
            {gateEnabled ? <IconArrowDown className="sb-gate-arrow" /> : <IconLock width={18} height={18} />}
            {gate.label || labels.continue}
          </button>
          {!gateEnabled && (
            <p id={`${gate.id}-hint`} className="sb-hint">
              {labels.completeAbove}
            </p>
          )}
        </div>
      )}
      {!gate && (
        <div ref={endRef} className="sb-container sb-lesson-end">
          {lessonDone && shown.length > 0 && (
            <p className="sb-lesson-done" role="status">
              <span className="sb-lesson-done-icon">
                <IconCheck width={18} height={18} strokeWidth={3} />
              </span>
              {labels.lessonComplete}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
