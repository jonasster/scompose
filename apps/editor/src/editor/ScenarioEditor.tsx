import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type FinalConnectionState,
  type EdgeChange,
  type Node,
  type NodeChange,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { newId, newScene, removeScene, sceneExcerpt, type ScenarioScene } from '@scomposer/schema';
import { useI18n } from '../i18n';
import { ItemCard, move, Segmented, Select, Stepper, TextArea, TextInput } from './fields';
import { Menu } from './Menu';
import { useDragReorder } from './useDragReorder';
import { MediaField } from './MediaField';
import { RichText } from './RichText';
import { ScenarioProblems, type Scenario } from './ScenarioForm';

interface Props {
  courseId: string;
  block: Scenario;
  change: (fn: (b: Scenario) => void, key?: string) => void;
  onClose: () => void;
}

interface SceneData extends Record<string, unknown> {
  scene: ScenarioScene;
  isStart: boolean;
  speaker: string;
  labels: { start: string; ending: string; outcome: string; untitled: string; notConnected: string };
}
type SceneNode = Node<SceneData, 'scene'>;

/** One scene in the graph: its text, and a connection dot per choice. */
const SceneNodeView = memo(function SceneNodeView({ data, selected }: NodeProps<SceneNode>) {
  const { scene, isStart, speaker, labels } = data;
  const ending = scene.kind === 'ending';
  const text = sceneExcerpt(scene, 90);
  return (
    <div className={`scn-node${ending ? ` is-ending is-${scene.outcome}` : ''}${selected ? ' is-selected' : ''}${isStart ? ' is-start' : ''}`}>
      <Handle type="target" position={Position.Left} className="scn-handle-in" />
      <div className="scn-node-head">
        {isStart && <span className="scn-badge is-start">{labels.start}</span>}
        {ending && <span className={`scn-badge is-${scene.outcome}`}>{labels.ending} · {labels.outcome}</span>}
        <span className="scn-node-title">{scene.title || labels.untitled}</span>
      </div>
      {(speaker || text) && (
        <p className="scn-node-text">
          {speaker && <strong>{speaker}: </strong>}
          {text}
        </p>
      )}
      {!ending && (
        <ul className="scn-node-choices">
          {scene.choices.map((c) => (
            <li key={c.id} className={c.next ? '' : 'is-open'}>
              <span>{c.text || '…'}</span>
              <Handle type="source" id={c.id} position={Position.Right} className="scn-handle-out" title={c.next ? undefined : labels.notConnected} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

const nodeTypes = { scene: SceneNodeView };

export function ScenarioEditor(props: Props) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    const before = document.activeElement as HTMLElement | null;
    if (d && !d.open) d.showModal();
    return () => before?.focus?.();
  }, []);

  return (
    <dialog
      ref={ref}
      className="modal modal-full"
      aria-labelledby="scn-title"
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
    >
      <header className="modal-head">
        <h2 id="scn-title">
          {t.scenarioEditor}
          {props.block.title && <span className="muted"> · {props.block.title}</span>}
        </h2>
        <button type="button" className="btn btn-small" onClick={props.onClose}>
          {t.close}
        </button>
      </header>
      <ReactFlowProvider>
        <EditorBody {...props} />
      </ReactFlowProvider>
    </dialog>
  );
}

function EditorBody({ courseId, block, change }: Props) {
  const { t } = useI18n();
  const flow = useReactFlow();
  const [selectedId, setSelectedId] = useState<string | null>(block.startSceneId);
  const [view, setView] = useState<'graph' | 'list'>('graph');
  const [nodes, setNodes] = useState<SceneNode[]>([]);
  const selected = block.scenes.find((s) => s.id === selectedId) ?? null;

  const outcomeLabel = useCallback(
    (o: ScenarioScene['outcome']) => ({ success: t.outcomeSuccess, neutral: t.outcomeNeutral, failure: t.outcomeFailure })[o],
    [t],
  );

  // Rebuild node data from the document, keeping React Flow's own state (measured size, drag state).
  useEffect(() => {
    setNodes((prev) =>
      block.scenes.map((s) => {
        const old = prev.find((n) => n.id === s.id);
        const data: SceneData = {
          scene: s,
          isStart: s.id === block.startSceneId,
          speaker: s.kind === 'scene' ? (block.characters.find((c) => c.id === s.characterId)?.name ?? '') : '',
          labels: { start: t.startScene, ending: t.ending, outcome: outcomeLabel(s.outcome), untitled: t.untitledScene, notConnected: t.notConnected },
        };
        const position = old?.dragging ? old.position : s.pos;
        // a name for screen readers when Tab reaches the scene in the diagram
        const ariaLabel = s.kind === 'ending' ? `${t.ending} (${outcomeLabel(s.outcome)}): ${s.title || t.untitledScene}` : `${t.scene}: ${s.title || t.untitledScene}`;
        return old ? { ...old, position, data, ariaLabel, selected: s.id === selectedId } : { id: s.id, type: 'scene', position, data, ariaLabel, selected: s.id === selectedId };
      }),
    );
  }, [block, selectedId, t, outcomeLabel]);

  const edges = useMemo<Edge[]>(
    () =>
      block.scenes.flatMap((s) =>
        s.choices
          .filter((c) => c.next && block.scenes.some((x) => x.id === c.next))
          .map((c) => ({ id: c.id, source: s.id, sourceHandle: c.id, target: c.next!, type: 'smoothstep', animated: s.id === selectedId })),
      ),
    [block.scenes, selectedId],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange<SceneNode>[]) => {
      setNodes((nds) => applyNodeChanges(changes, nds));
      for (const c of changes) if (c.type === 'select' && c.selected) setSelectedId(c.id);
    },
    [],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const removed = changes.filter((c) => c.type === 'remove').map((c) => c.id);
      if (!removed.length) return;
      change((b) => b.scenes.forEach((s) => s.choices.forEach((c) => removed.includes(c.id) && (c.next = null))));
    },
    [change],
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      if (!conn.sourceHandle || conn.source === conn.target) return;
      change((b) => {
        const choice = b.scenes.find((s) => s.id === conn.source)?.choices.find((c) => c.id === conn.sourceHandle);
        if (choice) choice.next = conn.target;
      });
    },
    [change],
  );

  // React Flow only accepts drops on the small target dot; also accept a drop anywhere on a scene.
  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (state.isValid || !state.fromNode || !state.fromHandle?.id || state.fromHandle.type !== 'source') return;
      const point = 'changedTouches' in event ? event.changedTouches[0] : event;
      const target = document.elementFromPoint(point.clientX, point.clientY)?.closest<HTMLElement>('.react-flow__node')?.dataset.id;
      if (target && target !== state.fromNode.id) onConnect({ source: state.fromNode.id, sourceHandle: state.fromHandle.id, target, targetHandle: null });
    },
    [onConnect],
  );

  /** A free spot next to the selected scene (or below everything). */
  const spotFor = (from: ScenarioScene | null) => {
    if (from) {
      const below = block.scenes.filter((s) => Math.abs(s.pos.x - (from.pos.x + 340)) < 100).length;
      return { x: from.pos.x + 340, y: from.pos.y + below * 170 };
    }
    const maxY = Math.max(0, ...block.scenes.map((s) => s.pos.y));
    return { x: 0, y: maxY + 200 };
  };

  const addScene = (kind: 'scene' | 'ending', linkFrom?: { sceneId: string; choiceId: string }) => {
    const from = linkFrom ? block.scenes.find((s) => s.id === linkFrom.sceneId) ?? null : selected;
    const scene = newScene(kind, 'da', spotFor(from));
    change((b) => {
      b.scenes.push(scene);
      if (linkFrom) {
        const c = b.scenes.find((s) => s.id === linkFrom.sceneId)?.choices.find((x) => x.id === linkFrom.choiceId);
        if (c) c.next = scene.id;
      }
    });
    if (!linkFrom) {
      setSelectedId(scene.id);
      requestAnimationFrame(() => flow.setCenter(scene.pos.x + 130, scene.pos.y + 60, { zoom: flow.getZoom(), duration: 300 }));
    }
  };

  const deleteScene = (id: string) => {
    change((b) => void removeScene(b, id));
    if (selectedId === id) setSelectedId(block.startSceneId);
  };

  return (
    <div className="scn-editor">
      <div className="scn-graph">
        <div className="scn-toolbar">
          <button type="button" className="btn btn-small" onClick={() => addScene('scene')}>
            + {t.addScene}
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => addScene('ending')}>
            + {t.addEnding}
          </button>
          <span className="field-help">{view === 'graph' ? `${t.graphHelp} ${t.graphKeyboard}` : t.listHelp}</span>
          <div className="scn-view-switch">
            <Segmented
              hideLabel
              label={t.scenarioView}
              value={view}
              onChange={setView}
              options={[
                ['graph', t.viewDiagram],
                ['list', t.viewList],
              ]}
            />
          </div>
        </div>
        {view === 'list' ? (
          <ScenarioList block={block} selectedId={selectedId} onSelect={setSelectedId} />
        ) : (
        <ReactFlow<SceneNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onConnectEnd={onConnectEnd}
          connectionRadius={36}
          onNodeDragStop={(_, __, dragged) =>
            change((b) => {
              for (const n of dragged) {
                const s = b.scenes.find((x) => x.id === n.id);
                if (s) s.pos = { x: Math.round(n.position.x), y: Math.round(n.position.y) };
              }
            })
          }
          onBeforeDelete={async ({ nodes: ns, edges: es }) => {
            // Scenes are deleted from the side panel; the Delete key only removes connections.
            return ns.length ? { nodes: [], edges: es } : true;
          }}
          onPaneClick={() => setSelectedId(null)}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} size={1} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable nodeStrokeWidth={3} />
        </ReactFlow>
        )}
      </div>

      <aside className="scn-side">
        <ScenarioProblems block={block} />
        {!selected ? (
          <p className="muted">{t.selectScene}</p>
        ) : (
          <SceneForm
            key={selected.id}
            courseId={courseId}
            block={block}
            scene={selected}
            change={change}
            onAddLinked={(choiceId, kind) => addScene(kind, { sceneId: selected.id, choiceId })}
            onDelete={() => deleteScene(selected.id)}
            onSelect={setSelectedId}
          />
        )}
      </aside>
    </div>
  );
}

interface SceneFormProps {
  courseId: string;
  block: Scenario;
  scene: ScenarioScene;
  change: Props['change'];
  onAddLinked: (choiceId: string, kind: 'scene' | 'ending') => void;
  onDelete: () => void;
  onSelect: (id: string) => void;
}

function SceneForm({ courseId, block, scene, change, onAddLinked, onDelete, onSelect }: SceneFormProps) {
  const { t } = useI18n();
  const k = (f: string) => `${scene.id}-${f}`;
  const edit = (fn: (s: ScenarioScene) => void, key?: string) =>
    change((b) => {
      const s = b.scenes.find((x) => x.id === scene.id);
      if (s) fn(s);
    }, key);
  const isStart = scene.id === block.startSceneId;
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const sceneName = (s: ScenarioScene) => s.title || sceneExcerpt(s, 40) || t.untitledScene;
  const targets = block.scenes.filter((s) => s.id !== scene.id);
  const drag = useDragReorder((from, to) => edit((s) => move(s.choices, from, to)), `choices-${scene.id}`);

  return (
    <div className="scn-form">
      <div className="scn-form-head">
        <h3 className="scn-form-title">
          {scene.kind === 'ending' ? t.ending : t.scene}
          {isStart && <span className="scn-badge is-start">{t.startScene}</span>}
        </h3>
        {/* the start scene can't be deleted or made start again, so it has no menu */}
        {!isStart && (
          <Menu
            label={`${t.moreActions}: ${sceneName(scene)}`}
            title={t.moreActions}
            className="icon-btn dots-btn"
            align="end"
            items={[
              scene.kind === 'scene' && { label: t.setAsStart, onSelect: () => change((b) => void (b.startSceneId = scene.id)) },
              { label: t.deleteScene, danger: true, separator: scene.kind === 'scene', onSelect: onDelete },
            ]}
          >
            ⋯
          </Menu>
        )}
      </div>
      <TextInput label={t.sceneTitle} value={scene.title} onChange={(v) => edit((s) => void (s.title = v), k('title'))} />
      {scene.kind === 'ending' ? (
        <div className="scn-outcome">
        <Segmented
          label={t.outcome}
          value={scene.outcome}
          onChange={(v) => edit((s) => void (s.outcome = v))}
          options={[
            ['success', t.outcomeSuccess],
            ['neutral', t.outcomeNeutral],
            ['failure', t.outcomeFailure],
          ]}
        />
        </div>
      ) : (
        <Select
          label={t.sceneCharacter}
          value={scene.characterId ?? ''}
          onChange={(v) => edit((s) => void (s.characterId = v || null))}
          options={[['', t.narration], ...block.characters.map((c, i): [string, string] => [c.id, c.name || `${t.characterName} ${i + 1}`])]}
        />
      )}
      <div className="field">
        <span className="field-label">{t.sceneText}</span>
        <RichText label={t.sceneText} value={scene.html} minimal onChange={(v) => edit((s) => void (s.html = v), k('html'))} />
      </div>
      <MediaField courseId={courseId} kind="image" accept="image/*" label={t.sceneBackground} value={scene.background} onChange={(v) => edit((s) => void (s.background = v))} />

      {scene.kind === 'scene' && (
        <fieldset className="field">
          <legend className="field-label">{t.choices}</legend>
          {scene.choices.map((c, i) => (
            <ItemCard
              key={c.id}
              index={i}
              count={scene.choices.length}
              labels={toolLabels}
              drag={{ source: drag.source(i), target: drag.target(i), markClass: drag.markClass(i) }}
              onMove={(to) => edit((s) => move(s.choices, i, to))}
              onRemove={scene.choices.length > 1 ? () => edit((s) => void s.choices.splice(i, 1)) : undefined}
              title={<input className="input" value={c.text} aria-label={`${t.choiceText} ${i + 1}`} placeholder={t.choiceText} onChange={(e) => edit((s) => void (s.choices[i].text = e.target.value), k(`ct-${c.id}`))} />}
            >
              {/* where the choice leads: an existing scene, or a new one made and linked in one go */}
              <div className="field">
                <label className="field-label" htmlFor={`next-${c.id}`}>
                  {t.goesTo}
                </label>
                <div className="scn-next">
                  <select id={`next-${c.id}`} className="input" value={c.next ?? ''} onChange={(e) => edit((s) => void (s.choices[i].next = e.target.value || null))}>
                    <option value="">{t.notConnected}</option>
                    {targets.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.kind === 'ending' ? `${t.ending}: ` : ''}
                        {sceneName(s)}
                      </option>
                    ))}
                  </select>
                  {c.next && (
                    <button type="button" className="icon-btn" onClick={() => onSelect(c.next!)} aria-label={`${t.open}: ${sceneName(block.scenes.find((s) => s.id === c.next) ?? scene)}`} title={t.open}>
                      →
                    </button>
                  )}
                </div>
                {!c.next && (
                  <div className="scn-next-new">
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => onAddLinked(c.id, 'scene')}>
                      {t.newSceneTarget}
                    </button>
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => onAddLinked(c.id, 'ending')}>
                      {t.newEndingTarget}
                    </button>
                  </div>
                )}
              </div>
              <TextArea label={t.choiceFeedback} value={c.feedback} onChange={(v) => edit((s) => void (s.choices[i].feedback = v), k(`cf-${c.id}`))} />
              {block.showScore && (
                <Stepper label={t.choicePoints} min={-100} max={100} value={c.points ?? 0} onChange={(v) => edit((s) => void (s.choices[i].points = v), k(`cp-${c.id}`))} />
              )}
            </ItemCard>
          ))}
          <button type="button" className="btn btn-small btn-ghost" onClick={() => edit((s) => void s.choices.push({ id: newId(), text: '', feedback: '', next: null, points: 0 }))}>
            + {t.addChoice}
          </button>
        </fieldset>
      )}
    </div>
  );
}

/** Scenes in reading order: breadth-first from the start scene, then scenes nothing leads to. */
function scenesInOrder(block: Scenario): ScenarioScene[] {
  const byId = new Map(block.scenes.map((s) => [s.id, s]));
  const order: ScenarioScene[] = [];
  const seen = new Set<string>();
  const queue = [block.startSceneId];
  while (queue.length) {
    const id = queue.shift()!;
    const s = byId.get(id);
    if (!s || seen.has(id)) continue;
    seen.add(id);
    order.push(s);
    for (const c of s.choices) if (c.next) queue.push(c.next);
  }
  return [...order, ...block.scenes.filter((s) => !seen.has(s.id))];
}

/** A text view of the whole scenario: every scene with its text and where each choice leads. */
function ScenarioList({ block, selectedId, onSelect }: { block: Scenario; selectedId: string | null; onSelect: (id: string) => void }) {
  const { t } = useI18n();
  const byId = new Map(block.scenes.map((s) => [s.id, s]));
  const name = (s: ScenarioScene) => s.title || sceneExcerpt(s, 40) || t.untitledScene;
  const outcome = { success: t.outcomeSuccess, neutral: t.outcomeNeutral, failure: t.outcomeFailure };
  return (
    <ol className="scn-list">
      {scenesInOrder(block).map((s) => {
        const speaker = block.characters.find((c) => c.id === s.characterId)?.name;
        return (
          <li key={s.id}>
            <button type="button" className={`scn-list-item${s.id === selectedId ? ' is-selected' : ''}`} onClick={() => onSelect(s.id)}>
              <span className="scn-node-head">
                {s.id === block.startSceneId && <span className="scn-badge is-start">{t.startScene}</span>}
                {s.kind === 'ending' && <span className={`scn-badge is-${s.outcome}`}>{t.ending} · {outcome[s.outcome]}</span>}
                <strong>{name(s)}</strong>
              </span>
              {(speaker || sceneExcerpt(s, 200)) && (
                <span className="scn-list-text">
                  {speaker && <strong>{speaker}: </strong>}
                  {sceneExcerpt(s, 200)}
                </span>
              )}
              {s.kind === 'scene' && (
                <ul className="scn-list-choices">
                  {s.choices.map((c) => (
                    <li key={c.id} className={c.next ? '' : 'is-open'}>
                      {c.text || '…'} → {c.next && byId.get(c.next) ? name(byId.get(c.next)!) : t.notConnected}
                      {block.showScore && c.points ? ` (${c.points > 0 ? '+' : ''}${c.points})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
