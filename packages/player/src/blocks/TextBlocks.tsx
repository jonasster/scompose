import { useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { lineField, richField, showField, usePlayerEnv } from '../context';
import { IconCheck, IconInfo, IconQuote } from '../Icons';

/*
 * Author text goes through richField / lineField: in the player they render the text as before; on
 * the editor canvas they render an in-place editor for it (see PlayerEnv.editField).
 */

export function TextView({ block }: { block: BlockOf<'text'> }) {
  const env = usePlayerEnv();
  const heading = lineField(env, { blockId: block.id, path: ['heading'], value: block.heading, role: 'heading' });
  return (
    <div className={`sb-text sb-text-${block.variant}`}>
      {(block.variant === 'heading' || block.variant === 'heading-paragraph') && <h2 className="sb-h2">{heading}</h2>}
      {block.variant === 'subheading' && <h3 className="sb-h3">{heading}</h3>}
      {block.variant !== 'heading' && block.variant !== 'subheading' && (
        <div className="sb-rich sb-prose" {...richField(env, { blockId: block.id, path: ['html'], value: block.html, role: 'text' })} />
      )}
    </div>
  );
}

export function StatementView({ block }: { block: BlockOf<'statement'> }) {
  const env = usePlayerEnv();
  const text = richField(env, { blockId: block.id, path: ['html'], value: block.html, role: 'text', minimal: true });
  if (block.variant === 'note') {
    return (
      <div className="sb-statement sb-statement-note" role="note">
        <span className="sb-note-icon">
          <IconInfo />
        </span>
        <div className="sb-rich" {...text} />
      </div>
    );
  }
  return (
    <div className={`sb-statement sb-statement-${block.variant}`}>
      <div className="sb-rich" {...text} />
    </div>
  );
}

export function QuoteView({ block }: { block: BlockOf<'quote'> }) {
  const env = usePlayerEnv();
  return (
    <figure className={`sb-quote sb-quote-${block.variant}`}>
      <IconQuote className="sb-quote-mark" width={44} height={44} />
      <blockquote className="sb-rich" {...richField(env, { blockId: block.id, path: ['html'], value: block.html, role: 'text', minimal: true })} />
      {showField(env, block.attribution) && (
        <figcaption>
          <span className="sb-quote-line" aria-hidden="true" />
          {lineField(env, { blockId: block.id, path: ['attribution'], value: block.attribution, role: 'attribution' })}
        </figcaption>
      )}
    </figure>
  );
}

export function ListView({ block }: { block: BlockOf<'list'> }) {
  const env = usePlayerEnv();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  // list items are one line each (the panel edits them as plain text too)
  const item = (it: { id: string; html: string }) => {
    const spec = { blockId: block.id, path: ['items', it.id, 'html'], value: it.html, role: 'item' as const };
    return env.editField ? lineField(env, spec) : undefined;
  };
  if (block.variant === 'checkbox') {
    // on the canvas the row is not a label, so clicking the text edits it instead of ticking the box
    const Row = env.editField ? 'span' : 'label';
    return (
      <ul className="sb-list sb-list-checkbox">
        {block.items.map((it) => (
          <li key={it.id} className={checked[it.id] ? 'is-checked' : ''}>
            <Row className="sb-check-row">
              {!env.editField && (
                <input
                  type="checkbox"
                  className="sb-sr-only"
                  checked={!!checked[it.id]}
                  onChange={(e) => setChecked((c) => ({ ...c, [it.id]: e.target.checked }))}
                />
              )}
              <span className="sb-check" aria-hidden="true">
                <IconCheck width={14} height={14} strokeWidth={3} />
              </span>
              {env.editField ? <span className="sb-check-text">{item(it)}</span> : <span className="sb-check-text" {...richField(env, { blockId: block.id, path: ['items', it.id, 'html'], value: it.html, role: 'item' })} />}
            </Row>
          </li>
        ))}
      </ul>
    );
  }
  const Tag = block.variant === 'numbered' ? 'ol' : 'ul';
  return (
    <Tag className={`sb-list sb-list-${block.variant}`}>
      {block.items.map((it) => (
        <li key={it.id}>
          {env.editField ? <span>{item(it)}</span> : <span {...richField(env, { blockId: block.id, path: ['items', it.id, 'html'], value: it.html, role: 'item' })} />}
        </li>
      ))}
    </Tag>
  );
}

export function DividerView({ block, number }: { block: BlockOf<'divider'>; number: number }) {
  const env = usePlayerEnv();
  if (block.variant === 'spacer') return <div className="sb-spacer" aria-hidden="true" />;
  if (block.variant === 'numbered') {
    return (
      <div className="sb-divider-numbered">
        <span className="sb-divider-num" aria-hidden={!block.label}>
          {String(number).padStart(2, '0')}
        </span>
        {showField(env, block.label) && <span className="sb-divider-label">{lineField(env, { blockId: block.id, path: ['label'], value: block.label, role: 'label' })}</span>}
      </div>
    );
  }
  return <hr className="sb-divider" />;
}
