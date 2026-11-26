import { useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { safeHtml } from '../context';
import { IconCheck, IconInfo, IconQuote } from '../Icons';

export function TextView({ block }: { block: BlockOf<'text'> }) {
  return (
    <div className={`sb-text sb-text-${block.variant}`}>
      {(block.variant === 'heading' || block.variant === 'heading-paragraph') && <h2 className="sb-h2">{block.heading}</h2>}
      {block.variant === 'subheading' && <h3 className="sb-h3">{block.heading}</h3>}
      {block.variant !== 'heading' && block.variant !== 'subheading' && (
        <div className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(block.html)} />
      )}
    </div>
  );
}

export function StatementView({ block }: { block: BlockOf<'statement'> }) {
  if (block.variant === 'note') {
    return (
      <div className="sb-statement sb-statement-note" role="note">
        <span className="sb-note-icon">
          <IconInfo />
        </span>
        <div className="sb-rich" dangerouslySetInnerHTML={safeHtml(block.html)} />
      </div>
    );
  }
  return (
    <div className={`sb-statement sb-statement-${block.variant}`}>
      <div className="sb-rich" dangerouslySetInnerHTML={safeHtml(block.html)} />
    </div>
  );
}

export function QuoteView({ block }: { block: BlockOf<'quote'> }) {
  return (
    <figure className={`sb-quote sb-quote-${block.variant}`}>
      <IconQuote className="sb-quote-mark" width={44} height={44} />
      <blockquote className="sb-rich" dangerouslySetInnerHTML={safeHtml(block.html)} />
      {block.attribution && (
        <figcaption>
          <span className="sb-quote-line" aria-hidden="true" />
          {block.attribution}
        </figcaption>
      )}
    </figure>
  );
}

export function ListView({ block }: { block: BlockOf<'list'> }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  if (block.variant === 'checkbox') {
    return (
      <ul className="sb-list sb-list-checkbox">
        {block.items.map((item) => (
          <li key={item.id} className={checked[item.id] ? 'is-checked' : ''}>
            <label>
              <input
                type="checkbox"
                className="sb-sr-only"
                checked={!!checked[item.id]}
                onChange={(e) => setChecked((c) => ({ ...c, [item.id]: e.target.checked }))}
              />
              <span className="sb-check" aria-hidden="true">
                <IconCheck width={14} height={14} strokeWidth={3} />
              </span>
              <span className="sb-check-text" dangerouslySetInnerHTML={safeHtml(item.html)} />
            </label>
          </li>
        ))}
      </ul>
    );
  }
  const Tag = block.variant === 'numbered' ? 'ol' : 'ul';
  return (
    <Tag className={`sb-list sb-list-${block.variant}`}>
      {block.items.map((item) => (
        <li key={item.id}>
          <span dangerouslySetInnerHTML={safeHtml(item.html)} />
        </li>
      ))}
    </Tag>
  );
}

export function DividerView({ block, number }: { block: BlockOf<'divider'>; number: number }) {
  if (block.variant === 'spacer') return <div className="sb-spacer" aria-hidden="true" />;
  if (block.variant === 'numbered') {
    return (
      <div className="sb-divider-numbered">
        <span className="sb-divider-num" aria-hidden={!block.label}>
          {String(number).padStart(2, '0')}
        </span>
        {block.label && <span className="sb-divider-label">{block.label}</span>}
      </div>
    );
  }
  return <hr className="sb-divider" />;
}
