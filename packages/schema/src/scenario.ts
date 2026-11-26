import type { ScenarioBlock, ScenarioScene } from './blocks';

export interface ScenarioCheck {
  /** scenes the learner can never get to from the start scene */
  unreachable: ScenarioScene[];
  /** choices with no target scene */
  unconnectedChoices: number;
  endings: number;
  successEndings: number;
}

/** Finds problems an author should fix before publishing a scenario. */
export function checkScenario(block: ScenarioBlock): ScenarioCheck {
  const byId = new Map(block.scenes.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const queue = byId.has(block.startSceneId) ? [block.startSceneId] : [];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of byId.get(id)?.choices ?? []) if (c.next && byId.has(c.next) && !seen.has(c.next)) queue.push(c.next);
  }
  const scenes = block.scenes.filter((s) => s.kind === 'scene');
  const endings = block.scenes.filter((s) => s.kind === 'ending');
  return {
    unreachable: block.scenes.filter((s) => !seen.has(s.id)),
    unconnectedChoices: scenes.reduce((n, s) => n + s.choices.filter((c) => !c.next || !byId.has(c.next)).length, 0),
    endings: endings.length,
    successEndings: endings.filter((e) => e.outcome === 'success').length,
  };
}

/** Removes a scene and disconnects every choice that pointed at it. The start scene cannot be removed. */
export function removeScene(block: ScenarioBlock, sceneId: string): boolean {
  if (sceneId === block.startSceneId) return false;
  const i = block.scenes.findIndex((s) => s.id === sceneId);
  if (i < 0) return false;
  block.scenes.splice(i, 1);
  for (const s of block.scenes) for (const c of s.choices) if (c.next === sceneId) c.next = null;
  return true;
}

/** Plain text of a scene for labels in the editor. */
export function sceneExcerpt(scene: ScenarioScene, max = 60): string {
  const text = scene.html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** The most points any path from the start scene to an ending can collect (each scene visited at most once per path). */
export function maxScenarioPoints(block: ScenarioBlock): number {
  const byId = new Map(block.scenes.map((s) => [s.id, s]));
  // -Infinity marks a route that never reaches an ending (dead end or a loop back to a visited scene).
  const best = (id: string, seen: Set<string>): number => {
    const scene = byId.get(id);
    if (!scene || seen.has(id)) return -Infinity;
    if (scene.kind === 'ending') return 0;
    const next = new Set(seen).add(id);
    let max = -Infinity;
    for (const c of scene.choices) if (c.next) max = Math.max(max, (c.points ?? 0) + best(c.next, next));
    return max;
  };
  const result = best(block.startSceneId, new Set());
  return Number.isFinite(result) ? Math.max(0, result) : 0;
}
