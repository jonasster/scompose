import { useEffect, useMemo, useRef, useState } from 'react';
import { maxScenarioPoints, type BlockOf, type ScenarioChoice, type ScenarioScene } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconArrowRight, IconCheck, IconX } from '../Icons';
import { fmt } from '../labels';

type Scenario = BlockOf<'scenario'>;

/** Whether reaching this ending completes the block. */
export function endingCompletes(block: Scenario, scene: ScenarioScene): boolean {
  return scene.kind === 'ending' && (!block.requireSuccess || scene.outcome === 'success');
}

/** The background in effect for a scene: its own, or the nearest earlier one on the learner's path. */
function backgroundFor(block: Scenario, path: string[]): string {
  for (let i = path.length - 1; i >= 0; i--) {
    const bg = block.scenes.find((s) => s.id === path[i])?.background;
    if (bg) return bg;
  }
  return '';
}

/**
 * Saved position: "sceneId|choiceId,choiceId…" (the choices that earned points).
 * Unknown scenes (edited course) fall back to the start; an older numeric format keeps the scene only.
 */
function parseSaved(block: Scenario, saved: string | undefined): { sceneId: string; earned: string[] } | null {
  const [sceneId, pts] = (saved ?? '').split('|');
  if (!sceneId || !block.scenes.some((s) => s.id === sceneId)) return null;
  const known = new Set(block.scenes.flatMap((s) => s.choices.map((c) => c.id)));
  return { sceneId, earned: /^\d+$/.test(pts ?? '') ? [] : (pts ?? '').split(',').filter((id) => known.has(id)) };
}

export function ScenarioView({ block, onComplete, saved, onSave }: { block: Scenario; onComplete: () => void; saved?: string; onSave?: (value: string) => void }) {
  const { labels, resolveMedia, editing } = usePlayerEnv();
  const start = block.scenes.find((s) => s.id === block.startSceneId) ?? block.scenes[0];
  const resumed = editing ? null : parseSaved(block, saved);
  const [path, setPath] = useState<string[]>([resumed?.sceneId ?? start.id]);
  // Each choice's points count once, even if the learner loops back and picks it again.
  const [earned, setEarned] = useState<string[]>(resumed?.earned ?? []);
  const points = useMemo(() => {
    const byId = new Map(block.scenes.flatMap((s) => s.choices.map((c) => [c.id, c.points ?? 0] as const)));
    return earned.reduce((n, id) => n + (byId.get(id) ?? 0), 0);
  }, [earned, block.scenes]);
  const maxPoints = useMemo(() => maxScenarioPoints(block), [block]);
  const [pending, setPending] = useState<ScenarioChoice | null>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const currentId = path[path.length - 1];
  const scene = block.scenes.find((s) => s.id === currentId) ?? start;
  const character = block.characters.find((c) => c.id === scene.characterId);
  const background = backgroundFor(block, path);

  // Keep the learner's place (scene and points) in the LMS resume data. At the start there is nothing to keep.
  useEffect(() => {
    if (editing || !onSave) return;
    onSave(currentId === start.id && earned.length === 0 ? '' : `${currentId}|${earned.join(',')}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, earned]);

  // If the author deletes the scene the learner (or the editor canvas) is on, start over.
  useEffect(() => {
    if (!block.scenes.some((s) => s.id === currentId)) setPath([start.id]);
  }, [block.scenes, currentId, start.id]);

  useEffect(() => {
    if (scene.kind === 'ending' && endingCompletes(block, scene)) onComplete();
    // Move focus to the new scene after the learner acts (not on first render).
    if (moved.current) focusRef.current?.focus({ preventScroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, pending]);

  const go = (choice: ScenarioChoice) => {
    moved.current = true;
    if (choice.feedback && !pending) {
      setPending(choice);
      return;
    }
    setPending(null);
    if (choice.next && block.scenes.some((s) => s.id === choice.next)) {
      if (choice.points) setEarned((e) => (e.includes(choice.id) ? e : [...e, choice.id]));
      setPath((p) => [...p, choice.next!]);
    }
  };

  const restart = () => {
    moved.current = true;
    setPending(null);
    setEarned([]);
    setPath([start.id]);
  };

  const isEnding = scene.kind === 'ending';
  const deadEnd = !isEnding && !pending && scene.choices.every((c) => !c.next);
  const outcomeLabel = { success: labels.scenarioSuccess, failure: labels.scenarioFailure, neutral: labels.scenarioEnd }[scene.outcome];

  return (
    <div className={`sb-scn${isEnding ? ` is-ending is-${scene.outcome}` : ''}`} aria-label={block.title || labels.scenario} role="region">
      <div className={`sb-scn-stage${background ? ' has-bg' : ''}`}>
        {background && <img className="sb-scn-bg" src={resolveMedia(background)} alt="" aria-hidden="true" key={background} />}
        <div className="sb-scn-head">
          <span className="sb-eyebrow">{block.title || labels.scenario}</span>
          {path.length > 1 && !editing && (
            <span className="sb-scn-step" aria-hidden="true">
              {path.length}
            </span>
          )}
        </div>
        <div className="sb-scn-scene" key={`${currentId}-${path.length}-${pending ? 'fb' : 'q'}`} ref={focusRef} tabIndex={-1}>
          {character?.image && !isEnding && (
            <img className="sb-scn-character" src={resolveMedia(character.image)} alt="" aria-hidden="true" />
          )}
          <div className={`sb-scn-bubble${character && !isEnding ? ' has-speaker' : ''}`}>
            {isEnding && (
              <p className="sb-scn-outcome">
                <span className="sb-scn-outcome-icon" aria-hidden="true">
                  {scene.outcome === 'success' ? <IconCheck width={16} height={16} strokeWidth={3} /> : scene.outcome === 'failure' ? <IconX width={16} height={16} strokeWidth={3} /> : null}
                </span>
                {outcomeLabel}
              </p>
            )}
            {isEnding && block.showScore && maxPoints > 0 && <p className="sb-scn-points">{fmt(labels.scenarioPoints, { n: points, max: maxPoints })}</p>}
            {character && !isEnding && !pending && <p className="sb-scn-speaker">{character.name}</p>}
            {pending ? (
              <>
                <p className="sb-scn-you">
                  <span className="sb-sr-only">{labels.scenarioYouChose}: </span>“{pending.text}”
                </p>
                <p className="sb-scn-feedback">{pending.feedback}</p>
              </>
            ) : (
              <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(scene.html)} />
            )}
          </div>
        </div>
      </div>

      <div className="sb-scn-controls">
        {pending ? (
          <button type="button" className="sb-btn" onClick={() => go(pending)}>
            {labels.continue}
            <IconArrowRight className="sb-btn-arrow" />
          </button>
        ) : isEnding || deadEnd ? (
          <button type="button" className="sb-btn sb-btn-ghost" onClick={restart}>
            {labels.scenarioRestart}
          </button>
        ) : (
          <ul className="sb-scn-choices" role="list">
            {scene.choices.map((c, i) => (
              <li key={c.id} style={{ ['--i' as string]: i }}>
                <button type="button" className="sb-scn-choice" disabled={!c.next} onClick={() => go(c)}>
                  <span>{c.text}</span>
                  <IconArrowRight className="sb-scn-choice-arrow" width={18} height={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
