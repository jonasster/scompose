import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { newId, safeLinkUrl, type BlockOf } from '@scomposer/schema';
import { resolveMedia } from '../api';
import { useI18n } from '../i18n';
import { ItemTools, move, RadioGroup, TextInput } from './fields';
import { MediaField } from './MediaField';
import { RichText } from './RichText';

type Change<T> = (fn: (b: T) => void, key?: string) => void;

export function FlashcardsForm({ courseId, block, change }: { courseId: string; block: BlockOf<'flashcards'>; change: Change<BlockOf<'flashcards'>> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <RadioGroup
        label={t.layout}
        value={block.variant}
        onChange={(v) => change((b) => void (b.variant = v))}
        options={[
          ['grid', t.layoutGrid],
          ['stack', t.layoutStack],
        ]}
      />
      <fieldset className="field">
        <legend className="field-label">{t.cards}</legend>
        {block.items.map((card, i) => (
          <div className="panel-item" key={card.id}>
            <div className="choice-row">
              <input className="input" value={card.front} placeholder={t.cardFront} aria-label={`${t.cardFront} ${i + 1}`} onChange={(e) => change((b) => void (b.items[i].front = e.target.value), k(`f-${card.id}`))} />
              <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items, i, to))} onRemove={block.items.length > 1 ? () => change((b) => void b.items.splice(i, 1)) : undefined} />
            </div>
            <span className="field-label">{t.cardBack}</span>
            <RichText label={`${t.cardBack} ${i + 1}`} value={card.back} minimal onChange={(v) => change((b) => void (b.items[i].back = v), k(`b-${card.id}`))} />
            <details className="item-more">
              <summary>{t.frontImage} / {t.backImage}</summary>
              <MediaField courseId={courseId} kind="image" accept="image/*" label={t.frontImage} value={card.frontImage} onChange={(v) => change((b) => void (b.items[i].frontImage = v))} />
              {card.frontImage && <TextInput label={t.altText} value={card.frontAlt} onChange={(v) => change((b) => void (b.items[i].frontAlt = v), k(`fa-${card.id}`))} />}
              <MediaField courseId={courseId} kind="image" accept="image/*" label={t.backImage} value={card.backImage} onChange={(v) => change((b) => void (b.items[i].backImage = v))} />
              {card.backImage && <TextInput label={t.altText} value={card.backAlt} onChange={(v) => change((b) => void (b.items[i].backAlt = v), k(`ba-${card.id}`))} />}
            </details>
          </div>
        ))}
        <button
          type="button"
          className="btn btn-small btn-ghost"
          onClick={() => change((b) => void b.items.push({ id: newId(), front: '', frontImage: '', frontAlt: '', back: '', backImage: '', backAlt: '' }))}
        >
          + {t.addCard}
        </button>
      </fieldset>
    </>
  );
}

const clamp = (v: number) => Math.round(Math.min(98, Math.max(2, v)) * 10) / 10;

export function LabeledGraphicForm({ courseId, block, change }: { courseId: string; block: BlockOf<'labeled-graphic'>; change: Change<BlockOf<'labeled-graphic'>> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  const boardRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(block.items[0]?.id ?? null);
  const dragged = useRef(false);

  const pointToPercent = (clientX: number, clientY: number) => {
    const r = boardRef.current!.getBoundingClientRect();
    return { x: clamp(((clientX - r.left) / r.width) * 100), y: clamp(((clientY - r.top) / r.height) * 100) };
  };

  const startDrag = (id: string) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    setActive(id);
    dragged.current = false;
    const key = k(`drag-${id}-${Date.now()}`);
    const onMove = (ev: PointerEvent) => {
      dragged.current = true;
      const p = pointToPercent(ev.clientX, ev.clientY);
      change((b) => {
        const m = b.items.find((x) => x.id === id);
        if (m) Object.assign(m, p);
      }, key);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const addAt = (x: number, y: number) => {
    const id = newId();
    change((b) => void b.items.push({ id, x, y, title: '', html: '' }));
    setActive(id);
  };

  return (
    <>
      <MediaField courseId={courseId} kind="image" accept="image/*" label={t.image} value={block.image} onChange={(v) => change((b) => void (b.image = v))} />
      {block.image && <TextInput label={t.altText} help={t.altHelp} value={block.alt} onChange={(v) => change((b) => void (b.alt = v), k('alt'))} />}
      <RadioGroup
        label={t.markerStyle}
        value={block.markerStyle}
        onChange={(v) => change((b) => void (b.markerStyle = v))}
        options={[
          ['number', t.markerNumber],
          ['plus', t.markerPlus],
        ]}
      />
      <fieldset className="field">
        <legend className="field-label">{t.markers}</legend>
        {block.image ? (
          <>
            <div
              className="zone-canvas marker-canvas"
              ref={boardRef}
              onClick={(e) => {
                if (e.target !== e.currentTarget && !(e.target as HTMLElement).matches('img')) return;
                const p = pointToPercent(e.clientX, e.clientY);
                addAt(p.x, p.y);
              }}
            >
              <img src={resolveMedia(block.image)} alt="" draggable={false} />
              {block.items.map((m, i) => (
                <span
                  key={m.id}
                  className={`marker-dot${active === m.id ? ' is-active' : ''}`}
                  style={{ left: `${m.x}%`, top: `${m.y}%` }}
                  onPointerDown={startDrag(m.id)}
                  onClick={(e) => e.stopPropagation()}
                  title={m.title}
                >
                  {block.markerStyle === 'number' ? i + 1 : '+'}
                </span>
              ))}
            </div>
            <p className="field-help">{t.markerHelp}</p>
          </>
        ) : (
          <p className="field-help">{t.markerNoImage}</p>
        )}
        {block.items.map((m, i) => (
          <div className={`panel-item${active === m.id ? ' is-active' : ''}`} key={m.id} onFocusCapture={() => setActive(m.id)}>
            <div className="choice-row">
              <span className="zone-swatch" aria-hidden="true">
                {i + 1}
              </span>
              <input className="input" value={m.title} placeholder={t.markerTitle} aria-label={`${t.markerTitle} ${i + 1}`} onChange={(e) => change((b) => void (b.items[i].title = e.target.value), k(`mt-${m.id}`))} />
              <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items, i, to))} onRemove={() => change((b) => void b.items.splice(i, 1))} />
            </div>
            <RichText label={`${t.text} ${i + 1}`} value={m.html} minimal onChange={(v) => change((b) => void (b.items[i].html = v), k(`mh-${m.id}`))} />
          </div>
        ))}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => addAt(50, 50)}>
          + {t.addMarker}
        </button>
      </fieldset>
    </>
  );
}

type StepsBlock = BlockOf<'process'> | BlockOf<'timeline'>;

/** Shared by process (steps) and timeline (events with a date). */
export function StepsForm({ courseId, block, change }: { courseId: string; block: StepsBlock; change: Change<StepsBlock> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  const timeline = block.type === 'timeline';
  return (
    <fieldset className="field">
      <legend className="field-label">{timeline ? t.events : t.steps}</legend>
      {block.items.map((it, i) => (
        <div className="panel-item" key={it.id}>
          <div className="choice-row">
            <span className="zone-swatch" aria-hidden="true">
              {i + 1}
            </span>
            <input className="input" value={it.title} placeholder={t.title} aria-label={`${t.title} ${i + 1}`} onChange={(e) => change((b) => void (b.items[i].title = e.target.value), k(`st-${it.id}`))} />
            <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items as unknown[], i, to))} onRemove={block.items.length > 1 ? () => change((b) => void b.items.splice(i, 1)) : undefined} />
          </div>
          {timeline && 'date' in it && (
            <TextInput label={t.eventDate} value={it.date} onChange={(v) => change((b) => void ((b as BlockOf<'timeline'>).items[i].date = v), k(`sd-${it.id}`))} />
          )}
          <RichText label={`${t.text} ${i + 1}`} value={it.html} minimal onChange={(v) => change((b) => void (b.items[i].html = v), k(`sh-${it.id}`))} />
          <details className="item-more">
            <summary>{t.image}</summary>
            <MediaField courseId={courseId} kind="image" accept="image/*" label={t.image} value={it.image} onChange={(v) => change((b) => void (b.items[i].image = v))} />
            {it.image && <TextInput label={t.altText} help={t.altHelp} value={it.alt} onChange={(v) => change((b) => void (b.items[i].alt = v), k(`sa-${it.id}`))} />}
          </details>
        </div>
      ))}
      <button
        type="button"
        className="btn btn-small btn-ghost"
        onClick={() => change((b) => void (b.items as { id: string }[]).push({ id: newId(), title: '', html: '', image: '', alt: '', ...(timeline ? { date: '' } : {}) } as never))}
      >
        + {timeline ? t.addEvent : t.addStep}
      </button>
    </fieldset>
  );
}

export function GalleryForm({ courseId, block, change }: { courseId: string; block: BlockOf<'gallery'>; change: Change<BlockOf<'gallery'>> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <RadioGroup
        label={t.layout}
        value={block.variant}
        onChange={(v) => change((b) => void (b.variant = v))}
        options={[
          ['grid', t.galleryGrid],
          ['carousel', t.galleryCarousel],
        ]}
      />
      <fieldset className="field">
        <legend className="field-label">{t.images}</legend>
        {block.items.map((it, i) => (
          <div className="panel-item" key={it.id}>
            <div className="choice-row">
              <span className="zone-swatch" aria-hidden="true">
                {i + 1}
              </span>
              <span className="muted grow">{it.caption || it.alt || t.image}</span>
              <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items, i, to))} onRemove={block.items.length > 1 ? () => change((b) => void b.items.splice(i, 1)) : undefined} />
            </div>
            <MediaField
              courseId={courseId}
              kind="image"
              accept="image/*"
              label={t.image}
              value={it.src}
              onChange={(v, m) =>
                change((b) => {
                  b.items[i].src = v;
                  if (!b.items[i].alt && m?.alt) b.items[i].alt = m.alt;
                })
              }
            />
            <TextInput label={t.altText} help={t.altHelp} value={it.alt} onChange={(v) => change((b) => void (b.items[i].alt = v), k(`ga-${it.id}`))} />
            <TextInput label={t.caption} value={it.caption} onChange={(v) => change((b) => void (b.items[i].caption = v), k(`gc-${it.id}`))} />
          </div>
        ))}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => void b.items.push({ id: newId(), src: '', alt: '', caption: '' }))}>
          + {t.addImage}
        </button>
      </fieldset>
    </>
  );
}

const fileLabel = (filename: string, size: number) => {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const kb = size / 1024;
  return `${ext} · ${kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`}`;
};

export function AttachmentForm({ courseId, block, change }: { courseId: string; block: BlockOf<'attachment'>; change: Change<BlockOf<'attachment'>> }) {
  const { t } = useI18n();
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <MediaField
        courseId={courseId}
        kind="document"
        accept=".pdf,.docx,.xlsx,.pptx"
        label={t.attachmentFile}
        value={block.src}
        onChange={(v, m) =>
          change((b) => {
            b.src = v;
            b.fileInfo = m ? fileLabel(m.filename, m.size) : '';
            if (m && !b.title.trim()) b.title = m.filename.replace(/\.[^.]+$/, '');
          })
        }
      />
      <p className="field-help">{t.attachmentHelp}</p>
      <TextInput label={t.title} value={block.title} onChange={(v) => change((b) => void (b.title = v), k('title'))} />
      <TextInput label={t.description} value={block.description} onChange={(v) => change((b) => void (b.description = v), k('desc'))} />
    </>
  );
}

export function ButtonsForm({ block, change }: { block: BlockOf<'buttons'>; change: Change<BlockOf<'buttons'>> }) {
  const { t } = useI18n();
  const toolLabels = { up: t.moveUp, down: t.moveDown, remove: t.remove };
  const k = (f: string) => `${block.id}-${f}`;
  return (
    <>
      <RadioGroup
        label={t.layout}
        value={block.variant}
        onChange={(v) => change((b) => void (b.variant = v))}
        options={[
          ['row', t.buttonsRow],
          ['stack', t.buttonsStack],
        ]}
      />
      <fieldset className="field">
        <legend className="field-label">{t.links}</legend>
        {block.items.map((it, i) => {
          const bad = it.url.trim() !== '' && safeLinkUrl(it.url) === null;
          return (
            <div className="panel-item" key={it.id}>
              <div className="choice-row">
                <input className="input" value={it.label} placeholder={t.buttonLabel} aria-label={`${t.buttonLabel} ${i + 1}`} onChange={(e) => change((b) => void (b.items[i].label = e.target.value), k(`bl-${it.id}`))} />
                <ItemTools index={i} count={block.items.length} labels={toolLabels} onMove={(to) => change((b) => move(b.items, i, to))} onRemove={block.items.length > 1 ? () => change((b) => void b.items.splice(i, 1)) : undefined} />
              </div>
              <TextInput label={t.linkUrl} placeholder="https://" value={it.url} onChange={(v) => change((b) => void (b.items[i].url = v), k(`bu-${it.id}`))} />
              {bad && <p className="error">{t.linkInvalid}</p>}
              {block.variant === 'stack' && <TextInput label={t.description} value={it.description} onChange={(v) => change((b) => void (b.items[i].description = v), k(`bd-${it.id}`))} />}
            </div>
          );
        })}
        <button type="button" className="btn btn-small btn-ghost" onClick={() => change((b) => void b.items.push({ id: newId(), label: '', url: '', description: '' }))}>
          + {t.addLink}
        </button>
      </fieldset>
    </>
  );
}
