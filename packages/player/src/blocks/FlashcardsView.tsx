import { useState } from 'react';
import type { BlockOf } from '@scomposer/schema';
import { safeHtml, usePlayerEnv } from '../context';
import { IconArrowLeft, IconArrowRight } from '../Icons';
import { fmt } from '../labels';

type Card = BlockOf<'flashcards'>['items'][number];

/** One card: the whole card is a button that turns it over. The hidden side is kept out of the accessibility tree. */
function FlashCard({ card, flipped, onFlip, big }: { card: Card; flipped: boolean; onFlip: () => void; big?: boolean }) {
  const { labels, resolveMedia } = usePlayerEnv();
  return (
    <button type="button" className={`sb-card${flipped ? ' is-flipped' : ''}${big ? ' is-big' : ''}`} aria-pressed={flipped} onClick={onFlip}>
      <span className="sb-card-inner">
        <span className="sb-card-face sb-card-front" aria-hidden={flipped}>
          {card.frontImage && <img src={resolveMedia(card.frontImage)} alt={card.frontAlt} draggable={false} />}
          {card.front && <span className="sb-card-title">{card.front}</span>}
          <span className="sb-card-hint" aria-hidden="true">
            {labels.flip}
          </span>
        </span>
        <span className="sb-card-face sb-card-back" aria-hidden={!flipped}>
          {card.backImage && <img src={resolveMedia(card.backImage)} alt={card.backAlt} draggable={false} />}
          <span className="sb-rich sb-prose" dangerouslySetInnerHTML={safeHtml(card.back)} />
          <span className="sb-card-hint" aria-hidden="true">
            {labels.flipBack}
          </span>
        </span>
      </span>
    </button>
  );
}

export function FlashcardsView({ block }: { block: BlockOf<'flashcards'> }) {
  const { labels } = usePlayerEnv();
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const toggle = (id: string) => setFlipped((f) => ({ ...f, [id]: !f[id] }));
  const count = block.items.length;

  if (block.variant === 'stack') {
    const i = Math.min(index, count - 1);
    const card = block.items[i];
    const go = (to: number) => {
      setDir(to > i ? 1 : -1);
      setIndex((to + count) % count);
    };
    return (
      <div className="sb-cards-stack" role="group" aria-roledescription={labels.flashcards} aria-label={fmt(labels.cardOf, { n: i + 1, total: count })}>
        <div className={`sb-stack-deck ${dir > 0 ? 'from-right' : 'from-left'}`} style={{ ['--depth' as string]: Math.min(count - 1, 2) }}>
          <FlashCard key={card.id} card={card} big flipped={!!flipped[card.id]} onFlip={() => toggle(card.id)} />
        </div>
        <div className="sb-stack-nav">
          <button type="button" className="sb-icon-btn sb-stack-btn" onClick={() => go(i - 1)} aria-label={labels.prevCard} disabled={count < 2}>
            <IconArrowLeft />
          </button>
          <span className="sb-stack-count" aria-live="polite">
            {fmt(labels.cardOf, { n: i + 1, total: count })}
          </span>
          <button type="button" className="sb-icon-btn sb-stack-btn" onClick={() => go(i + 1)} aria-label={labels.nextCard} disabled={count < 2}>
            <IconArrowRight />
          </button>
        </div>
      </div>
    );
  }

  return (
    <ul className="sb-cards-grid" role="list">
      {block.items.map((card, i) => (
        <li key={card.id} style={{ ['--i' as string]: i }}>
          <FlashCard card={card} flipped={!!flipped[card.id]} onFlip={() => toggle(card.id)} />
        </li>
      ))}
    </ul>
  );
}
