import { useState } from 'react';
import { safeLinkUrl, type BlockOf } from '@scomposer/schema';
import { usePlayerEnv } from '../context';
import { IconArrowLeft, IconArrowRight, IconZoom } from '../Icons';
import { fmt } from '../labels';
import { Lightbox } from './MediaBlocks';

/** Grid of thumbnails that open larger, or a carousel showing one image at a time. */
export function GalleryView({ block }: { block: BlockOf<'gallery'> }) {
  const { labels, resolveMedia, editing } = usePlayerEnv();
  const [zoom, setZoom] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const items = block.items.filter((it) => it.src);
  if (!items.length) return <div className="sb-img-placeholder" aria-hidden="true" />;
  const open = zoom !== null ? items[zoom] : null;

  if (block.variant === 'carousel') {
    const i = Math.min(index, items.length - 1);
    const it = items[i];
    const go = (to: number) => setIndex((to + items.length) % items.length);
    return (
      <figure className="sb-carousel" role="group" aria-roledescription={labels.carousel} aria-label={fmt(labels.imageOf, { n: i + 1, total: items.length })}>
        <div className="sb-carousel-stage">
          <img key={it.id} className="sb-carousel-img" src={resolveMedia(it.src)} alt={it.alt} loading="lazy" />
          {items.length > 1 && (
            <>
              <button type="button" className="sb-icon-btn sb-carousel-btn is-prev" onClick={() => go(i - 1)} aria-label={labels.prevImage}>
                <IconArrowLeft />
              </button>
              <button type="button" className="sb-icon-btn sb-carousel-btn is-next" onClick={() => go(i + 1)} aria-label={labels.nextImage}>
                <IconArrowRight />
              </button>
            </>
          )}
        </div>
        <figcaption className="sb-carousel-caption">
          <span className="sb-carousel-count">{fmt(labels.imageOf, { n: i + 1, total: items.length })}</span>
          {it.caption && <span>{it.caption}</span>}
        </figcaption>
      </figure>
    );
  }

  return (
    <>
      <ul className="sb-gallery" role="list">
        {items.map((it, i) => (
          <li key={it.id} style={{ ['--i' as string]: i }}>
            <figure className="sb-gallery-item">
              <div className="sb-gallery-thumb">
                <img src={resolveMedia(it.src)} alt={it.alt} loading="lazy" />
                {!editing && (
                  <button type="button" className="sb-img-zoom" onClick={() => setZoom(i)} aria-label={`${labels.enlarge}${it.alt ? `: ${it.alt}` : ''}`}>
                    <IconZoom width={18} height={18} />
                  </button>
                )}
              </div>
              {it.caption && <figcaption>{it.caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>
      {open && <Lightbox src={resolveMedia(open.src)} alt={open.alt} onClose={() => setZoom(null)} />}
    </>
  );
}

const EXT_LABEL: Record<string, string> = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint' };

/** A card that downloads a file packaged with the course. */
export function AttachmentView({ block }: { block: BlockOf<'attachment'> }) {
  const { labels, resolveMedia, editing } = usePlayerEnv();
  if (!block.src) return <div className="sb-attachment is-empty">{labels.noFile}</div>;
  const href = resolveMedia(block.src);
  const ext = (block.fileInfo.split(' ')[0] || href.split('?')[0].split('.').pop() || '').toLowerCase();
  return (
    <a
      className="sb-attachment"
      href={href}
      download={block.title || true}
      target="_blank"
      rel="noopener"
      onClick={(e) => editing && e.preventDefault()}
    >
      <span className="sb-attachment-icon" aria-hidden="true">
        {(EXT_LABEL[ext] ?? ext.toUpperCase()).slice(0, 4) || 'FIL'}
      </span>
      <span className="sb-attachment-text">
        <strong>{block.title || labels.download}</strong>
        {block.description && <span>{block.description}</span>}
        {block.fileInfo && <span className="sb-attachment-info">{block.fileInfo}</span>}
      </span>
      <span className="sb-attachment-action">{labels.download}</span>
    </a>
  );
}

/** Links to resources. Unsafe addresses render as plain text so a mistake never becomes a javascript: link. */
export function ButtonsView({ block }: { block: BlockOf<'buttons'> }) {
  const { labels, editing } = usePlayerEnv();
  return (
    <ul className={`sb-buttons is-${block.variant}`} role="list">
      {block.items.map((b) => {
        const href = safeLinkUrl(b.url);
        const content = (
          <>
            <span className="sb-link-label">{b.label || b.url}</span>
            {block.variant === 'stack' && b.description && <span className="sb-link-desc">{b.description}</span>}
            <IconArrowRight className="sb-btn-arrow" width={18} height={18} />
          </>
        );
        return (
          <li key={b.id}>
            {href ? (
              <a
                className={block.variant === 'row' ? 'sb-btn' : 'sb-link-card'}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => editing && e.preventDefault()}
              >
                {content}
                <span className="sb-sr-only"> ({labels.opensNewWindow})</span>
              </a>
            ) : (
              <span className={`${block.variant === 'row' ? 'sb-btn' : 'sb-link-card'} is-broken`} aria-disabled="true">
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
