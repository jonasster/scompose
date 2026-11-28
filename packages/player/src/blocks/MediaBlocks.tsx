import { useEffect, useRef, useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { toEmbedUrl } from '@scomposer/schema/embed';
import { fmt } from '../labels';
import { lineField, richField, safeHtml, showField, usePlayerEnv } from '../context';
import { IconCheck, IconX, IconZoom } from '../Icons';

export function Lightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { labels } = usePlayerEnv();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal?.();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sb-lightbox"
      aria-label={alt || labels.close}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <img src={src} alt={alt} />
      <button type="button" className="sb-lightbox-close" onClick={onClose} aria-label={labels.close} autoFocus>
        <IconX />
      </button>
    </dialog>
  );
}

export function ImageView({ block }: { block: BlockOf<'image'> }) {
  const env = usePlayerEnv();
  const { resolveMedia, editing, labels } = env;
  const text = richField(env, { blockId: block.id, path: ['html'], value: block.html, role: 'text' });
  const [zoom, setZoom] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = block.src ? resolveMedia(block.src) : '';
  const alt = block.decorative ? '' : block.alt;

  if (block.variant === 'hero') {
    return (
      <div className={`sb-hero${src ? '' : ' is-empty'}`}>
        {src && <img className="sb-hero-img" src={src} alt={alt} role={block.decorative ? 'presentation' : undefined} />}
        <div className="sb-hero-text">
          <div className="sb-container sb-rich sb-prose" {...text} />
        </div>
      </div>
    );
  }

  const img = src ? (
    <div className={`sb-img-frame${loaded ? ' is-loaded' : ''}`}>
      <img src={src} alt={alt} role={block.decorative ? 'presentation' : undefined} loading="lazy" onLoad={() => setLoaded(true)} />
      {!editing && !block.decorative && block.variant !== 'full' && (
        <button type="button" className="sb-img-zoom" onClick={() => setZoom(true)} aria-label={`${labels.enlarge}${alt ? `: ${alt}` : ''}`}>
          <IconZoom width={18} height={18} />
        </button>
      )}
    </div>
  ) : (
    <div className="sb-img-placeholder" aria-hidden="true" />
  );
  const figure = (
    <figure className="sb-figure">
      {img}
      {showField(env, block.caption) && <figcaption>{lineField(env, { blockId: block.id, path: ['caption'], value: block.caption, role: 'caption' })}</figcaption>}
      {zoom && <Lightbox src={src} alt={alt} onClose={() => setZoom(false)} />}
    </figure>
  );
  if (block.variant === 'text-left' || block.variant === 'text-right') {
    return (
      <div className={`sb-image-text sb-image-${block.variant}`}>
        {figure}
        <div className="sb-rich sb-prose" {...text} />
      </div>
    );
  }
  return <div className={`sb-image sb-image-${block.variant}`}>{figure}</div>;
}

function playedFraction(video: HTMLVideoElement): number {
  if (!video.duration || !isFinite(video.duration)) return 0;
  let total = 0;
  for (let i = 0; i < video.played.length; i++) total += video.played.end(i) - video.played.start(i);
  return total / video.duration;
}

export function VideoView({
  block,
  completed,
  onComplete,
}: {
  block: BlockOf<'video'>;
  completed: boolean;
  onComplete: () => void;
}) {
  const { resolveMedia, labels } = usePlayerEnv();
  const ref = useRef<HTMLVideoElement>(null);
  const required = block.source === 'upload' ? block.requiredPercent : 0;
  const [watched, setWatched] = useState(0);

  useEffect(() => {
    const v = ref.current;
    if (!v || !required || completed) return;
    const check = () => {
      const pct = playedFraction(v) * 100;
      setWatched(pct);
      if (pct >= required - 0.5) onComplete();
    };
    v.addEventListener('timeupdate', check);
    v.addEventListener('ended', check);
    return () => {
      v.removeEventListener('timeupdate', check);
      v.removeEventListener('ended', check);
    };
  }, [required, completed, onComplete]);

  let media: JSX.Element;
  if (block.source === 'embed') {
    const url = toEmbedUrl(block.embedUrl);
    media = url ? (
      <div className="sb-embed">
        <iframe
          src={url}
          title={block.title || 'Video'}
          allow="fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          loading="lazy"
        />
      </div>
    ) : (
      <p className="sb-warning">{labels.embedBlocked}</p>
    );
  } else if (block.src) {
    media = (
      <div className="sb-video-frame">
        <video
          ref={ref}
          className="sb-video"
          controls
          playsInline
          preload="metadata"
          src={resolveMedia(block.src)}
          poster={block.poster ? resolveMedia(block.poster) : undefined}
          aria-label={block.title || undefined}
        >
          {block.captions.map((t, i) => (
            <track key={t.src + i} kind="captions" src={resolveMedia(t.src)} srcLang={t.lang} label={t.label} default={i === 0} />
          ))}
        </video>
      </div>
    );
  } else {
    media = <div className="sb-img-placeholder sb-video-placeholder" aria-hidden="true" />;
  }

  return (
    <figure className="sb-media">
      {block.title && <p className="sb-eyebrow">{block.title}</p>}
      {media}
      {block.caption && <figcaption>{block.caption}</figcaption>}
      {required > 0 && (
        <div className={`sb-watch${completed ? ' is-done' : ''}`}>
          <span className="sb-watch-track" aria-hidden="true">
            <span style={{ transform: `scaleX(${completed ? 1 : Math.min(1, watched / required)})` }} />
          </span>
          <span className="sb-watch-text">
            {completed ? (
              <>
                <IconCheck width={16} height={16} /> {labels.watched}
              </>
            ) : (
              fmt(labels.watchRequired, { n: required })
            )}
          </span>
        </div>
      )}
      {block.transcript && (
        <details className="sb-transcript">
          <summary>{labels.transcript}</summary>
          <div className="sb-rich" dangerouslySetInnerHTML={safeHtml(block.transcript)} />
        </details>
      )}
    </figure>
  );
}

export function AudioView({ block }: { block: BlockOf<'audio'> }) {
  const { resolveMedia, labels } = usePlayerEnv();
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="sb-media sb-audio">
      <div className={`sb-audio-card${playing ? ' is-playing' : ''}`}>
        <span className="sb-audio-wave" aria-hidden="true">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} />
          ))}
        </span>
        <div className="sb-audio-body">
          {block.caption && <figcaption>{block.caption}</figcaption>}
          {block.src ? (
            <audio
              controls
              preload="metadata"
              src={resolveMedia(block.src)}
              aria-label={block.caption || undefined}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => setPlaying(false)}
            />
          ) : (
            <div className="sb-img-placeholder sb-audio-placeholder" aria-hidden="true" />
          )}
        </div>
      </div>
      {block.transcript && (
        <details className="sb-transcript">
          <summary>{labels.transcript}</summary>
          <div className="sb-rich" dangerouslySetInnerHTML={safeHtml(block.transcript)} />
        </details>
      )}
    </figure>
  );
}
