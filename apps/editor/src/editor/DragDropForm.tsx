import { newId, type BlockOf, type DropZone } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { A11ySection, ItemTools, move, TextArea, TextInput, Toggle } from './fields';
import { MediaField } from './MediaField';
import { RectCanvas } from './RectCanvas';
import { RichText } from './RichText';

/** What the form edits: the drag-and-drop block, or the drag-and-drop quiz question. */
type DD = Pick<BlockOf<'drag-drop'>, 'image' | 'alt' | 'showZoneLabels' | 'zones' | 'items' | 'prompt' | 'feedbackCorrect' | 'feedbackIncorrect'> & { id: string };

interface Props {
  courseId: string;
  block: DD;
  change: (fn: (b: DD) => void, key?: string) => void;
  /** the question editor shows prompt and feedback itself */
  boardOnly?: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function DragDropForm({ courseId, block, change, boardOnly }: Props) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  const zoneName = (z: DropZone, i: number) => z.label || `${t.ddZones} ${i + 1}`;

  const removeZone = (i: number) =>
    change((b) => {
      const [gone] = b.zones.splice(i, 1);
      b.items.forEach((it) => it.zoneId === gone.id && (it.zoneId = null));
    });

  const empty = block.zones.filter((z) => !block.items.some((i) => i.zoneId === z.id));
  const noCorrect = !block.items.some((i) => i.zoneId);

  return (
    <>
      {!boardOnly && (
        <div className="field">
          <span className="field-label">{t.ddPrompt}</span>
          <RichText label={t.ddPrompt} value={block.prompt} minimal onChange={(v) => change((b) => void (b.prompt = v), k('prompt'))} />
        </div>
      )}

      <MediaField courseId={courseId} kind="image" accept="image/*" label={t.ddBackground} value={block.image} onChange={(v) => change((b) => void (b.image = v))} />
      {!block.image && <p className="field-help">{t.ddBackgroundHelp}</p>}
      {block.image && (
        <>
          <Toggle label={t.ddShowLabels} checked={block.showZoneLabels} onChange={(v) => change((b) => void (b.showZoneLabels = v))} />
          <A11ySection done={block.alt.trim() !== ''}>
            <TextInput label={t.ddImageAlt} help={t.altHelp} value={block.alt} onChange={(v) => change((b) => void (b.alt = v), k('alt'))} />
          </A11ySection>
        </>
      )}

      <fieldset className="field">
        <legend className="field-label">{t.ddZones}</legend>
        {block.image && (
          <RectCanvas
            image={block.image}
            rects={block.zones}
            label={zoneName}
            help={t.ddZoneHelp}
            onRect={(id, patch, key) =>
              change((b) => {
                const z = b.zones.find((x) => x.id === id);
                if (z) Object.assign(z, patch);
              }, key)
            }
          />
        )}
        {block.zones.map((z, i) => (
          <div className="choice-row" key={z.id}>
            <span className="zone-swatch" aria-hidden="true">
              {i + 1}
            </span>
            <input className="input" value={z.label} aria-label={`${t.ddZoneName} ${i + 1}`} placeholder={zoneName(z, i)} onChange={(e) => change((b) => void (b.zones[i].label = e.target.value), k(`zl-${z.id}`))} />
            <ItemTools index={i} count={block.zones.length} labels={toolLabels} onMove={(to) => change((b) => move(b.zones, i, to))} onRemove={block.zones.length > 1 ? () => removeZone(i) : undefined} />
          </div>
        ))}
        <button
          type="button"
          className="btn btn-small btn-ghost"
          onClick={() =>
            change((b) => {
              const n = b.zones.length;
              b.zones.push({ id: newId(), label: '', x: clamp(30 + n * 4, 0, 70), y: clamp(30 + n * 4, 0, 70), w: 30, h: 30 });
            })
          }
        >
          + {t.addZone}
        </button>
      </fieldset>

      <fieldset className="field">
        <legend className="field-label">{t.ddItems}</legend>
        {block.items.map((item, i) => (
          <div className="panel-item" key={item.id}>
            <div className="choice-row">
              <input className="input" value={item.text} aria-label={`${t.ddItemText} ${i + 1}`} placeholder={t.ddItemText} onChange={(e) => change((b) => void (b.items[i].text = e.target.value), k(`it-${item.id}`))} />
              <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items, i, to))} onRemove={block.items.length > 1 ? () => change((b) => void b.items.splice(i, 1)) : undefined} />
            </div>
            <label className="inline-field">
              <span>{t.ddBelongsIn}</span>
              <select className="input" value={item.zoneId ?? ''} onChange={(e) => change((b) => void (b.items[i].zoneId = e.target.value || null))}>
                {block.zones.map((z, zi) => (
                  <option key={z.id} value={z.id}>
                    {zi + 1}. {zoneName(z, zi)}
                  </option>
                ))}
                <option value="">{t.ddDistractor}</option>
              </select>
            </label>
            <details className="item-more">
              <summary>{t.ddItemImage}</summary>
              <MediaField courseId={courseId} kind="image" accept="image/*" label={t.ddItemImage} value={item.image} onChange={(v) => change((b) => void (b.items[i].image = v))} />
              {item.image && <TextInput label={t.altText} help={t.altHelp} value={item.alt} onChange={(v) => change((b) => void (b.items[i].alt = v), k(`ia-${item.id}`))} />}
            </details>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-small btn-ghost"
          onClick={() => change((b) => void b.items.push({ id: newId(), text: '', image: '', alt: '', zoneId: b.zones[0]?.id ?? null }))}
        >
          + {t.addItem}
        </button>
        {noCorrect && <p className="error">{t.ddNoCorrect}</p>}
        {!noCorrect && empty.length > 0 && (
          <p className="field-help">{empty.map((z) => fmt(t.ddEmptyZone, { zone: zoneName(z, block.zones.indexOf(z)) })).join(' ')}</p>
        )}
      </fieldset>

      {!boardOnly && (
        <>
          <TextArea label={t.feedbackCorrect} value={block.feedbackCorrect} onChange={(v) => change((b) => void (b.feedbackCorrect = v), k('fc'))} />
          <TextArea label={t.feedbackIncorrect} value={block.feedbackIncorrect} onChange={(v) => change((b) => void (b.feedbackIncorrect = v), k('fi'))} />
        </>
      )}
    </>
  );
}
