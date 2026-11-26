import { describe, expect, it } from 'vitest';
import { checkScenario, cloneBlock, migrateCourse, newCourse, newDragDrop, newScenario, newScene, removeScene } from './index';

describe('scenario helpers', () => {
  it('a new scenario has no problems', () => {
    const s = newScenario('en');
    expect(checkScenario(s)).toEqual({ unreachable: [], unconnectedChoices: 0, endings: 2, successEndings: 1 });
  });

  it('finds unreachable scenes and loose choices', () => {
    const s = newScenario('en');
    const orphan = newScene('scene', 'en');
    s.scenes.push(orphan);
    const check = checkScenario(s);
    expect(check.unreachable.map((x) => x.id)).toEqual([orphan.id]);
    expect(check.unconnectedChoices).toBe(1);
  });

  it('removing a scene disconnects choices but keeps the start scene', () => {
    const s = newScenario('en');
    const target = s.scenes[1].id;
    expect(removeScene(s, target)).toBe(true);
    expect(s.scenes[0].choices.some((c) => c.next === target)).toBe(false);
    expect(checkScenario(s).unconnectedChoices).toBe(1);
    expect(removeScene(s, s.startSceneId)).toBe(false);
  });

  it('cloning remaps scene, choice and character ids consistently', () => {
    const s = newScenario('da');
    const c = cloneBlock(s);
    const oldIds = new Set(s.scenes.map((x) => x.id));
    expect(c.scenes.every((x) => !oldIds.has(x.id))).toBe(true);
    expect(c.scenes.some((x) => x.id === c.startSceneId)).toBe(true);
    for (const scene of c.scenes) for (const ch of scene.choices) expect(c.scenes.some((x) => x.id === ch.next)).toBe(true);
    expect(c.scenes[0].characterId).toBe(c.characters[0].id);
    expect(checkScenario(c).unreachable).toEqual([]);
  });

  it('cloning drag-and-drop keeps items pointing at the copied zones', () => {
    const d = newDragDrop('en');
    d.items[0].zoneId = null;
    const c = cloneBlock(d);
    const zoneIds = new Set(c.zones.map((z) => z.id));
    expect(c.zones.every((z) => !d.zones.some((o) => o.id === z.id))).toBe(true);
    expect(c.items[0].zoneId).toBeNull();
    expect(c.items.slice(1).every((i) => i.zoneId && zoneIds.has(i.zoneId))).toBe(true);
  });

  it('scenarios are only valid at the top level of a lesson', () => {
    const course = newCourse('K') as any;
    const lesson = course.outline[0];
    lesson.blocks.push(newScenario());
    expect(() => migrateCourse(JSON.parse(JSON.stringify(course)))).not.toThrow();
    lesson.blocks.push({ id: 'cols', type: 'columns', layout: '50-50', align: 'start', width: 'wide', columns: [{ id: 'a', blocks: [newScenario()] }, { id: 'b', blocks: [] }] });
    expect(() => migrateCourse(JSON.parse(JSON.stringify(course)))).toThrow();
  });
});

describe('scenario points', () => {
  it('finds the best possible score over all paths', async () => {
    const { maxScenarioPoints } = await import('./scenario');
    const s = newScenario('en');
    expect(maxScenarioPoints(s)).toBe(1); // starter: choice A +1 to the good ending, B +0
    s.scenes[0].choices[1].points = 5;
    expect(maxScenarioPoints(s)).toBe(5);
    // a loop back to the start must not count forever
    s.scenes[0].choices.push({ id: 'loop', text: 'Again', feedback: '', next: s.startSceneId, points: 10 });
    expect(maxScenarioPoints(s)).toBe(5);
  });
});
