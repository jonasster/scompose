import { useState } from 'react';
import { toToolEmbedUrl, type BlockOf } from '@scomposer/schema';
import { usePlayerEnv } from '../context';

/** A data table with real header cells; wide tables scroll sideways instead of squeezing. */
export function TableView({ block }: { block: BlockOf<'table'> }) {
  const head = block.headerRow ? block.rows[0] : null;
  const body = block.headerRow ? block.rows.slice(1) : block.rows;
  const cell = (text: string, r: number, c: number, inHead: boolean) => {
    if (inHead) return <th key={c} scope="col">{text}</th>;
    if (block.headerColumn && c === 0) return <th key={c} scope="row">{text}</th>;
    return <td key={c}>{text}</td>;
  };
  return (
    <figure className="sb-table-wrap">
      <div className="sb-table-scroll" tabIndex={0} role="region" aria-label={block.caption || undefined}>
        <table className="sb-table">
          {block.caption && <caption>{block.caption}</caption>}
          {head && (
            <thead>
              <tr>{head.map((t, c) => cell(t, 0, c, true))}</tr>
            </thead>
          )}
          <tbody>
            {body.map((row, r) => (
              <tr key={r}>{row.map((t, c) => cell(t, r + 1, c, false))}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

export function CodeView({ block }: { block: BlockOf<'code'> }) {
  const { labels } = usePlayerEnv();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(block.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked (e.g. inside an LMS iframe without permission): learners can still select the text */
    }
  };
  return (
    <figure className="sb-code">
      <div className="sb-code-head">
        <span className="sb-code-lang">{block.language}</span>
        <button type="button" className="sb-code-copy" onClick={copy}>
          {copied ? labels.copied : labels.copyCode}
        </button>
        <span className="sb-sr-only" role="status">
          {copied ? labels.copied : ''}
        </span>
      </div>
      <pre tabIndex={0}>
        <code>{block.code}</code>
      </pre>
      {block.caption && <figcaption>{block.caption}</figcaption>}
    </figure>
  );
}

/** An approved third-party tool in a sandboxed iframe, with a link to open it on its own. */
export function EmbedView({ block }: { block: BlockOf<'embed'> }) {
  const { labels, editing } = usePlayerEnv();
  const embed = toToolEmbedUrl(block.url);
  if (!embed) return <p className="sb-warning">{block.url ? labels.embedBlocked : labels.embedEmpty}</p>;
  return (
    <figure className="sb-embed">
      <iframe
        src={embed.url}
        title={block.title || embed.site}
        style={{ height: block.height, pointerEvents: editing ? 'none' : undefined }}
        loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        allow="fullscreen; clipboard-write"
        referrerPolicy="strict-origin-when-cross-origin"
      />
      <figcaption>
        <a href={embed.url} target="_blank" rel="noopener noreferrer">
          {labels.openInNewWindow}: {block.title || embed.site}
        </a>
      </figcaption>
    </figure>
  );
}
