import { applyLayout, blockCatalog, newId, toEmbedUrl, type Block, type BlockOf, type BlockStyle } from '@scomposer/schema';
import { blockLabel } from './LessonCanvas';
import { LayoutPicker } from './LayoutPicker';
import { useI18n } from '../i18n';
import { A11ySection, hasText, ItemCard, ItemTools, move, RadioGroup, Section, Segmented, Stepper, Swatches, TextInput, Toggle, VariantTiles } from './fields';
import { imageArt, quoteArt, statementArt, textArt } from './variantArt';
import { useDragReorder } from './useDragReorder';
import { MediaField } from './MediaField';
import { QuestionEditor } from './QuestionEditor';
import { DragDropForm } from './DragDropForm';
import { ChartForm, CodeForm, EmbedForm, TableForm } from './DataForms';
import { InteractiveVideoForm } from './InteractiveVideoForm';
import { AttachmentForm, ButtonsForm, FlashcardsForm, GalleryForm, LabeledGraphicForm, StepsForm } from './CardsAndGraphicForms';
import { ScenarioForm } from './ScenarioForm';
import { GlanceForm, MessageForm, SidenoteForm } from './StyleBlockForms';
import { RichText } from './RichText';

interface Props {
  courseId: string;
  block: Block;
  /** mutate a draft of this block */
  change: (fn: (b: Block) => void, key?: string) => void;
  /** the block sits inside a column (its background becomes a card) */
  inColumn?: boolean;
  /** columns block: replace it with its contents */
  onUnwrap?: (columnsId: string) => void;
  /** the course's accent colour as rendered, for the background swatch */
  accent?: string;
}

/** Types whose catalog entries are named after a variant ("Heading", "Hero image"): the panel names the type instead, so the title stays put while the variant changes. */
const TYPE_NAMES: Partial<Record<Block['type'], { da: string; en: string }>> = {
  text: { da: 'Tekst', en: 'Text' },
  statement: { da: 'Udsagn', en: 'Statement' },
  quote: { da: 'Citat', en: 'Quote' },
  list: { da: 'Liste', en: 'List' },
  image: { da: 'Billede', en: 'Image' },
  divider: { da: 'Skillelinje', en: 'Divider' },
  flashcards: { da: 'Kort', en: 'Flashcards' },
  gallery: { da: 'Galleri', en: 'Gallery' },
  chart: { da: 'Diagram', en: 'Chart' },
  columns: { da: 'Kolonner', en: 'Columns' },
  'knowledge-check': { da: 'Videnstjek', en: 'Knowledge check' },
};

/** The block's name and family (for its colour) for the settings panel's head. */
export function blockHead(block: Block, lang: 'da' | 'en') {
  const family = blockCatalog.find((e) => e.type === block.type)?.family ?? 'text';
  return { name: TYPE_NAMES[block.type]?.[lang] ?? blockLabel(block, lang), family };
}

/** Typed helper: narrows the draft to the block's own type. */
function typed<T extends Block['type']>(change: Props['change']) {
  return (fn: (b: BlockOf<T>) => void, key?: string) => change((b) => fn(b as BlockOf<T>), key);
}

export function BlockForm({ courseId, block, change, inColumn, onUnwrap, accent = 'var(--brand)' }: Props) {
  const { t } = useI18n();
  const style: BlockStyle = block.style ?? {};
  return (
    <div className="block-form">
      <Specific courseId={courseId} block={block} change={change} onUnwrap={onUnwrap} />
      {block.type !== 'continue' && (
        <Section
          title={t.style}
          summary={`${{ none: t.bgNone, light: t.bgLight, accent: t.bgAccent, dark: t.bgDark }[style.background ?? 'none']} · ${{ sm: t.padSm, md: t.padMd, lg: t.padLg }[style.padding ?? 'md']}`}
        >
          {inColumn && <p className="field-help">{t.cardHelp}</p>}
          <Swatches
            label={t.background}
            value={style.background ?? 'none'}
            onChange={(v) => change((b) => void (b.style = { ...b.style, background: v }))}
            options={[
              { value: 'none', label: t.bgNone, color: 'none' },
              { value: 'light', label: t.bgLight, color: '#ecebe4' },
              { value: 'accent', label: t.bgAccent, color: accent },
              { value: 'dark', label: t.bgDark, color: 'var(--ink)' },
            ]}
          />
          <Segmented
            label={t.padding}
            value={style.padding ?? 'md'}
            onChange={(v) => change((b) => void (b.style = { ...b.style, padding: v }))}
            options={[
              ['sm', t.padSm],
              ['md', t.padMd],
              ['lg', t.padLg],
            ]}
          />
        </Section>
      )}
    </div>
  );
}

/** Accordion and tabs: one card per panel, with its title in the head; drag or use the arrows to reorder. */
function PanelsForm({ block, change }: { block: BlockOf<'accordion'> | BlockOf<'tabs'>; change: (fn: (b: BlockOf<'accordion'>) => void, key?: string) => void }) {
  const { t } = useI18n();
  const drag = useDragReorder((from, to) => change((b) => move(b.items, from, to)), `panels-${block.id}`);
  const labels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  return (
    <fieldset className="field">
      <legend className="field-label">{t.items}</legend>
      {block.items.map((item, i) => (
        <ItemCard
          key={item.id}
          index={i}
          count={block.items.length}
          labels={labels}
          onMove={(to) => change((b) => move(b.items, i, to))}
          onRemove={block.items.length > 1 ? () => change((b) => void b.items.splice(i, 1)) : undefined}
          drag={{ source: drag.source(i), target: drag.target(i), markClass: drag.markClass(i) }}
          title={
            <input
              className="input"
              value={item.title}
              aria-label={`${t.title} ${i + 1}`}
              onChange={(e) => change((b) => void (b.items[i].title = e.target.value), `${block.id}-t-${item.id}`)}
            />
          }
        >
          <RichText label={item.title} value={item.html} onChange={(v) => change((b) => void (b.items[i].html = v), `${block.id}-h-${item.id}`)} />
        </ItemCard>
      ))}
      <button
        type="button"
        className="btn btn-small btn-ghost"
        onClick={() => change((b) => void b.items.push({ id: newId(), title: `${t.heading} ${b.items.length + 1}`, html: '' }))}
      >
        + {t.addItem}
      </button>
    </fieldset>
  );
}

function Specific({ courseId, block, change, onUnwrap }: Props) {
  const { t, lang } = useI18n();
  const L = (da: string, en: string) => (lang === 'da' ? da : en);
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (field: string) => `${block.id}-${field}`;

  switch (block.type) {
    case 'text': {
      const c = typed<'text'>(change);
      const hasHeading = block.variant !== 'paragraph';
      const hasBody = block.variant === 'paragraph' || block.variant === 'heading-paragraph';
      return (
        <>
          <VariantTiles
            label={t.variant}
            value={block.variant}
            onChange={(v) => c((b) => void (b.variant = v))}
            options={[
              { value: 'paragraph', label: L('Afsnit', 'Paragraph'), art: textArt.paragraph },
              { value: 'heading', label: L('Overskrift', 'Heading'), art: textArt.heading },
              { value: 'subheading', label: L('Underoverskrift', 'Subheading'), art: textArt.subheading },
              { value: 'heading-paragraph', label: L('Overskrift + afsnit', 'Heading + paragraph'), art: textArt['heading-paragraph'] },
            ]}
          />
          {hasHeading && <TextInput label={t.heading} value={block.heading} onChange={(v) => c((b) => void (b.heading = v), k('heading'))} />}
          {hasBody && (
            <div className="field">
              <span className="field-label">{t.text}</span>
              <RichText label={t.text} value={block.html} onChange={(v) => c((b) => void (b.html = v), k('html'))} />
            </div>
          )}
        </>
      );
    }
    case 'statement': {
      const c = typed<'statement'>(change);
      return (
        <>
          <VariantTiles
            label={t.variant}
            value={block.variant}
            onChange={(v) => c((b) => void (b.variant = v))}
            options={[
              { value: 'bordered', label: L('Kant', 'Bordered'), art: statementArt.bordered },
              { value: 'bar', label: L('Bjælke', 'Bar'), art: statementArt.bar },
              { value: 'large', label: L('Stor', 'Large'), art: statementArt.large },
              { value: 'note', label: 'Note', art: statementArt.note },
            ]}
          />
          <div className="field">
            <span className="field-label">{t.text}</span>
            <RichText label={t.text} value={block.html} minimal onChange={(v) => c((b) => void (b.html = v), k('html'))} />
          </div>
        </>
      );
    }
    case 'quote': {
      const c = typed<'quote'>(change);
      return (
        <>
          <VariantTiles
            label={t.variant}
            value={block.variant}
            onChange={(v) => c((b) => void (b.variant = v))}
            options={[
              { value: 'centered', label: L('Centreret', 'Centered'), art: quoteArt.centered },
              { value: 'large', label: L('Stor', 'Large'), art: quoteArt.large },
            ]}
          />
          <div className="field">
            <span className="field-label">{t.text}</span>
            <RichText label={t.text} value={block.html} minimal onChange={(v) => c((b) => void (b.html = v), k('html'))} />
          </div>
          <TextInput label={t.attribution} value={block.attribution} onChange={(v) => c((b) => void (b.attribution = v), k('attr'))} />
        </>
      );
    }
    case 'list': {
      const c = typed<'list'>(change);
      return (
        <>
          <Segmented
            label={t.variant}
            value={block.variant}
            onChange={(v) => c((b) => void (b.variant = v))}
            options={[
              ['bulleted', L('Punkter', 'Bullets')],
              ['numbered', L('Nummereret', 'Numbered')],
              ['checkbox', L('Tjekliste', 'Checklist')],
            ]}
          />
          <fieldset className="field">
            <legend className="field-label">{t.items}</legend>
            {block.items.map((item, i) => (
              <div className="choice-row" key={item.id}>
                <input
                  className="input"
                  value={item.html}
                  aria-label={`${t.items} ${i + 1}`}
                  onChange={(e) => c((b) => void (b.items[i].html = e.target.value), k(`item-${item.id}`))}
                />
                <ItemTools
                  index={i}
                  count={block.items.length}
                  labels={toolLabels}
                  onMove={(to) => c((b) => move(b.items, i, to))}
                  onRemove={block.items.length > 1 ? () => c((b) => void b.items.splice(i, 1)) : undefined}
                />
              </div>
            ))}
            <button type="button" className="btn btn-small btn-ghost" onClick={() => c((b) => void b.items.push({ id: newId(), html: '' }))}>
              + {t.addItem}
            </button>
          </fieldset>
        </>
      );
    }
    case 'image': {
      const c = typed<'image'>(change);
      return (
        <>
          <VariantTiles
            label={t.variant}
            value={block.variant}
            onChange={(v) => c((b) => void (b.variant = v))}
            options={[
              { value: 'centered', label: L('Centreret', 'Centered'), art: imageArt.centered },
              { value: 'full', label: L('Fuld bredde', 'Full width'), art: imageArt.full },
              { value: 'hero', label: L('Tekst på billedet', 'Text on image'), art: imageArt.hero },
              { value: 'text-left', label: L('Billede + tekst', 'Image + text'), art: imageArt['text-left'] },
              { value: 'text-right', label: L('Tekst + billede', 'Text + image'), art: imageArt['text-right'] },
            ]}
          />
          <MediaField courseId={courseId} kind="image" accept="image/*" label={t.image} value={block.src} onChange={(v, m) => c((b) => { b.src = v; if (!b.alt && m?.alt) b.alt = m.alt; })} />
          <TextInput label={t.caption} value={block.caption} onChange={(v) => c((b) => void (b.caption = v), k('caption'))} />
          {(block.variant === 'text-left' || block.variant === 'text-right' || block.variant === 'hero') && (
            <div className="field">
              <span className="field-label">{t.text}</span>
              <RichText label={t.text} value={block.html} onChange={(v) => c((b) => void (b.html = v), k('html'))} />
            </div>
          )}
          <A11ySection done={block.decorative || block.alt.trim() !== ''}>
            <Toggle label={t.decorative} checked={block.decorative} onChange={(v) => c((b) => void (b.decorative = v))} />
            {!block.decorative && <TextInput label={t.altText} help={t.altHelp} value={block.alt} onChange={(v) => c((b) => void (b.alt = v), k('alt'))} />}
          </A11ySection>
        </>
      );
    }
    case 'divider': {
      const c = typed<'divider'>(change);
      return (
        <>
          <Segmented
            label={t.variant}
            value={block.variant}
            onChange={(v) => c((b) => void (b.variant = v))}
            options={[
              ['line', L('Linje', 'Line')],
              ['numbered', L('Nummereret', 'Numbered')],
              ['spacer', L('Afstand', 'Spacer')],
            ]}
          />
          {block.variant === 'numbered' && <TextInput label={t.label} value={block.label} onChange={(v) => c((b) => void (b.label = v), k('label'))} />}
        </>
      );
    }
    case 'continue': {
      const c = typed<'continue'>(change);
      return (
        <>
          <RadioGroup
            label={t.gateMode}
            value={block.mode}
            onChange={(v) => c((b) => void (b.mode = v))}
            options={[
              ['button', t.gateButton],
              ['complete-above', t.gateCompleteAbove],
            ]}
          />
          <TextInput label={t.buttonLabel} value={block.label} onChange={(v) => c((b) => void (b.label = v), k('label'))} />
        </>
      );
    }
    case 'video': {
      const c = typed<'video'>(change);
      const embedOk = block.embedUrl ? toEmbedUrl(block.embedUrl) !== null : null;
      return (
        <>
          <Segmented
            label={t.source}
            value={block.source}
            onChange={(v) => c((b) => void (b.source = v))}
            options={[
              ['upload', t.sourceUpload],
              ['embed', t.sourceEmbed],
            ]}
          />
          {block.source === 'upload' ? (
            <>
              <MediaField courseId={courseId} kind="video" accept="video/mp4,video/webm" label={t.videoFile} value={block.src} onChange={(v) => c((b) => void (b.src = v))} />
              <MediaField courseId={courseId} kind="image" accept="image/*" label={t.poster} value={block.poster} onChange={(v) => c((b) => void (b.poster = v))} />
              <Stepper label={t.requiredPercent} help={t.requiredHelp} unit="%" step={5} value={block.requiredPercent} onChange={(v) => c((b) => void (b.requiredPercent = v), k('req'))} />
            </>
          ) : (
            <>
              <TextInput label={t.embedUrl} placeholder="https://www.youtube.com/watch?v=…" value={block.embedUrl} onChange={(v) => c((b) => void (b.embedUrl = v), k('embed'))} />
              {embedOk === false && <p className="error">{t.embedInvalid}</p>}
              {embedOk === true && <p className="ok">{t.embedOk}</p>}
            </>
          )}
          <TextInput label={t.title} value={block.title} onChange={(v) => c((b) => void (b.title = v), k('title'))} />
          <TextInput label={t.caption} value={block.caption} onChange={(v) => c((b) => void (b.caption = v), k('caption'))} />
          <A11ySection done={(block.source === 'upload' && block.captions.some((x) => x.src)) || hasText(block.transcript)}>
            {block.source === 'upload' && (
              <fieldset className="field">
                <legend className="field-label">{t.captions}</legend>
                {block.captions.map((track, i) => (
                  <div key={i} className="caption-row">
                    <MediaField courseId={courseId} kind="file" accept=".vtt,text/vtt" label={`${t.captions} ${i + 1}`} value={track.src} onChange={(v) => c((b) => void (b.captions[i].src = v))} />
                    <div className="row">
                      <TextInput label={t.language} value={track.lang} onChange={(v) => c((b) => void (b.captions[i].lang = v), k(`cl${i}`))} />
                      <TextInput label={t.label} value={track.label} onChange={(v) => c((b) => void (b.captions[i].label = v), k(`cn${i}`))} />
                    </div>
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => c((b) => void b.captions.splice(i, 1))}>
                      {t.remove}
                    </button>
                  </div>
                ))}
                <button type="button" className="btn btn-small btn-ghost" onClick={() => c((b) => void b.captions.push({ src: '', lang: 'da', label: 'Dansk' }))}>
                  + {t.addCaptions}
                </button>
              </fieldset>
            )}
            <div className="field">
              <span className="field-label">{t.transcript}</span>
              <RichText label={t.transcript} value={block.transcript} onChange={(v) => c((b) => void (b.transcript = v), k('tr'))} />
            </div>
          </A11ySection>
        </>
      );
    }
    case 'audio': {
      const c = typed<'audio'>(change);
      return (
        <>
          <MediaField courseId={courseId} kind="audio" accept="audio/*" label={t.audioFile} value={block.src} onChange={(v) => c((b) => void (b.src = v))} />
          <TextInput label={t.caption} value={block.caption} onChange={(v) => c((b) => void (b.caption = v), k('caption'))} />
          <A11ySection done={hasText(block.transcript)}>
            <div className="field">
              <span className="field-label">{t.transcript}</span>
              <RichText label={t.transcript} value={block.transcript} onChange={(v) => c((b) => void (b.transcript = v), k('tr'))} />
            </div>
          </A11ySection>
        </>
      );
    }
    case 'accordion':
    case 'tabs':
      return <PanelsForm block={block} change={typed<'accordion'>(change)} />;
    case 'columns': {
      const c = typed<'columns'>(change);
      return (
        <>
          <LayoutPicker label={t.layout} value={block.layout} onChange={(v) => c((b) => applyLayout(b, v))} />
          <Segmented
            label={t.align}
            value={block.align}
            onChange={(v) => c((b) => void (b.align = v))}
            options={[
              ['start', t.alignTop],
              ['center', t.alignCenter],
              ['stretch', t.alignStretch],
            ]}
          />
          <Segmented
            label={t.width}
            value={block.width}
            onChange={(v) => c((b) => void (b.width = v))}
            options={[
              ['wide', t.widthWide],
              ['normal', t.widthNormal],
            ]}
          />
          <p className="field-help">{t.columnsHelp}</p>
          {onUnwrap && (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => onUnwrap(block.id)}>
              {t.unwrapColumns}
            </button>
          )}
        </>
      );
    }
    case 'continue':
      // handled above the switch in practice; kept for exhaustiveness
      break;
    case 'knowledge-check': {
      const c = typed<'knowledge-check'>(change);
      return <QuestionEditor courseId={courseId} question={block.question} change={(fn, key) => c((b) => fn(b.question), key)} />;
    }
    case 'drag-drop':
      return <DragDropForm courseId={courseId} block={block} change={typed<'drag-drop'>(change)} />;
    case 'table':
      return <TableForm block={block} change={typed<'table'>(change)} />;
    case 'chart':
      return <ChartForm block={block} change={typed<'chart'>(change)} />;
    case 'code':
      return <CodeForm block={block} change={typed<'code'>(change)} />;
    case 'embed':
      return <EmbedForm block={block} change={typed<'embed'>(change)} />;
    case 'sidenote':
      return <SidenoteForm block={block} change={typed<'sidenote'>(change)} />;
    case 'glance':
      return <GlanceForm block={block} change={typed<'glance'>(change)} />;
    case 'message':
      return <MessageForm block={block} change={typed<'message'>(change)} />;
    case 'gallery':
      return <GalleryForm courseId={courseId} block={block} change={typed<'gallery'>(change)} />;
    case 'attachment':
      return <AttachmentForm courseId={courseId} block={block} change={typed<'attachment'>(change)} />;
    case 'buttons':
      return <ButtonsForm block={block} change={typed<'buttons'>(change)} />;
    case 'interactive-video':
      return <InteractiveVideoForm courseId={courseId} block={block} change={typed<'interactive-video'>(change)} />;
    case 'process':
    case 'timeline':
      return <StepsForm courseId={courseId} block={block} change={change as never} />;
    case 'flashcards':
      return <FlashcardsForm courseId={courseId} block={block} change={typed<'flashcards'>(change)} />;
    case 'labeled-graphic':
      return <LabeledGraphicForm courseId={courseId} block={block} change={typed<'labeled-graphic'>(change)} />;
    case 'scenario':
      return <ScenarioForm courseId={courseId} block={block} change={typed<'scenario'>(change)} />;
  }
}
