import { lazy, Suspense, useState } from 'react';
import { checkScenario, maxScenarioPoints, newId, sceneExcerpt, type BlockOf } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { Checkbox, ItemTools, move, TextInput } from './fields';
import { MediaField } from './MediaField';

// React Flow is only needed once an author opens the graph, so it loads on demand.
const ScenarioEditor = lazy(() => import('./ScenarioEditor').then((m) => ({ default: m.ScenarioEditor })));

export type Scenario = BlockOf<'scenario'>;

interface Props {
  courseId: string;
  block: Scenario;
  change: (fn: (b: Scenario) => void, key?: string) => void;
}

/** Problems worth fixing, as sentences. Shared by the panel and the graph editor. */
export function useScenarioProblems(block: Scenario): string[] {
  const { t } = useI18n();
  const check = checkScenario(block);
  const out: string[] = [];
  if (check.endings === 0) out.push(t.noEnding);
  if (block.requireSuccess && check.successEndings === 0) out.push(t.noSuccessEnding);
  if (check.unconnectedChoices > 0) out.push(fmt(t.unconnected, { n: check.unconnectedChoices }));
  for (const s of check.unreachable) out.push(fmt(t.unreachable, { scene: s.title || sceneExcerpt(s, 30) || t.untitledScene }));
  return out;
}

export function ScenarioProblems({ block }: { block: Scenario }) {
  const { t } = useI18n();
  const problems = useScenarioProblems(block);
  return (
    <div className={`scenario-problems${problems.length ? ' has-problems' : ''}`} role="status">
      <strong>{t.problems}</strong>
      {problems.length === 0 ? (
        <p className="ok">{t.noProblems}</p>
      ) : (
        <ul>
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ScenarioForm({ courseId, block, change }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  const endings = block.scenes.filter((s) => s.kind === 'ending').length;

  return (
    <>
      <TextInput label={t.title} value={block.title} onChange={(v) => change((b) => void (b.title = v), k('title'))} />
      <div className="field">
        <p className="field-help">{fmt(t.scenarioSummary, { scenes: block.scenes.length - endings, endings })}</p>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          {t.openScenarioEditor}
        </button>
      </div>
      <ScenarioProblems block={block} />
      <Checkbox label={t.requireSuccess} checked={block.requireSuccess} onChange={(v) => change((b) => void (b.requireSuccess = v))} />
      <Checkbox label={t.showScore} checked={block.showScore} onChange={(v) => change((b) => void (b.showScore = v))} />
      {block.showScore && <p className="field-help">{fmt(t.showScoreHelp, { max: maxScenarioPoints(block) })}</p>}

      <fieldset className="field">
        <legend className="field-label">{t.characters}</legend>
        {block.characters.map((ch, i) => (
          <div className="panel-item" key={ch.id}>
            <div className="choice-row">
              <input className="input" value={ch.name} aria-label={`${t.characterName} ${i + 1}`} placeholder={t.characterName} onChange={(e) => change((b) => void (b.characters[i].name = e.target.value), k(`cn-${ch.id}`))} />
              <ItemTools
                index={i}
                count={block.characters.length}
                labels={toolLabels}
                onMove={(to) => change((b) => move(b.characters, i, to))}
                onRemove={() =>
                  change((b) => {
                    b.characters.splice(i, 1);
                    b.scenes.forEach((s) => s.characterId === ch.id && (s.characterId = null));
                  })
                }
              />
            </div>
            <MediaField courseId={courseId} kind="image" accept="image/*" label={t.characterImage} value={ch.image} onChange={(v) => change((b) => void (b.characters[i].image = v))} />
          </div>
        ))}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => void b.characters.push({ id: newId(), name: '', image: '' }))}>
          + {t.addCharacter}
        </button>
      </fieldset>

      {open && (
        <Suspense fallback={null}>
          <ScenarioEditor courseId={courseId} block={block} change={change} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
