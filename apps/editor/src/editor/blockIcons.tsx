import type { ReactNode } from 'react';
import type { CatalogEntry } from '@scomposer/schema';

/*
 * One small icon per block in the picker (and the outline later), drawn on a 20 × 20 grid with a
 * 1.6 stroke in currentColor. Keyed by catalog key; a key without its own icon uses its type's.
 */

const P = ({ d }: { d: string }) => <path d={d} />;
const lines = (y0: number, n: number, x = 4, w = 12) => Array.from({ length: n }, (_, i) => `M${x} ${y0 + i * 4}h${i === n - 1 && n > 1 ? w * 0.65 : w}`).join(' ');

const ICONS: Record<string, ReactNode> = {
  // text
  paragraph: <P d={lines(5, 3)} />,
  heading: <P d="M5 4v12M15 4v12M5 10h10" />,
  subheading: <P d="M6 7v8M12 7v8M6 11h6M15 13l1.5-1.5V15" />,
  'heading-paragraph': <P d={`M4 4h9 ${lines(10, 2)}`} />,
  statement: <P d={`M4 4v12 ${lines(6, 3, 8, 8)}`} />,
  note: (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <P d="M10 9v4M10 6.6v.2" />
    </>
  ),
  quote: <P d="M5 12c0-3 1-5 3.5-6M5 12h3v3H5zM11 12c0-3 1-5 3.5-6M11 12h3v3h-3z" />,
  list: <P d="M8 5h8M8 10h8M8 15h8M4.2 5h.1M4.2 10h.1M4.2 15h.1" />,
  table: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <P d="M3 8.5h14M3 12.5h14M8 4v12" />
    </>
  ),
  'bar-chart': <P d="M4 16h12M6 16v-5M10 16V6M14 16v-8" />,
  'line-chart': <P d="M4 16h12M4 13l4-4 3 2 5-6" />,
  'pie-chart': (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <P d="M10 3.5V10h6.5" />
    </>
  ),
  code: <P d="M7 6l-4 4 4 4M13 6l4 4-4 4M11 5l-2 10" />,
  embed: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <P d="M3 7.5h14M8 10.5l-2 1.75L8 14M12 10.5l2 1.75L12 14" />
    </>
  ),
  sidenote: <P d={`M3 4h9v12H3z M15 5v5 ${lines(7, 2, 5, 5)}`} />,
  'sidenote-reference': <P d="M5 4h8a2 2 0 0 1 2 2v10H7a2 2 0 0 1-2-2zM5 14a2 2 0 0 1 2-2h8" />,
  'sidenote-term': (
    <>
      <circle cx="7" cy="10" r="3" />
      <P d="M10 10h7M14.5 10v3M17 10v2" />
    </>
  ),
  glance: (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <P d="M10 6v4l3 2" />
    </>
  ),
  message: (
    <>
      <rect x="3" y="5" width="14" height="10" rx="1.5" />
      <P d="M3.5 6l6.5 5 6.5-5" />
    </>
  ),
  // media
  image: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <P d="M4 14l4-4 3 3 2-2 3 3" />
      <circle cx="13" cy="8" r="1.2" />
    </>
  ),
  'image-text': (
    <>
      <rect x="3" y="5" width="7" height="10" rx="1.2" />
      <P d={lines(6, 3, 12.5, 4.5)} />
    </>
  ),
  hero: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <P d="M6 9h8M6 12h5" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <P d="M8.5 7.5v5l4-2.5z" />
    </>
  ),
  'interactive-video': (
    <>
      <rect x="3" y="3" width="14" height="10" rx="1.5" />
      <P d="M8.5 5.5v5l4-2.5zM3 16.5h14" />
      <circle cx="12" cy="16.5" r="1.3" />
    </>
  ),
  audio: <P d="M4 9v2M7 6.5v7M10 4v12M13 7v6M16 9v2" />,
  gallery: <P d="M3.5 3.5h5.5v5.5H3.5zM11 3.5h5.5v5.5H11zM3.5 11h5.5v5.5H3.5zM11 11h5.5v5.5H11z" />,
  carousel: (
    <>
      <rect x="6" y="5" width="8" height="10" rx="1.2" />
      <P d="M3.5 8l-1 2 1 2M16.5 8l1 2-1 2" />
    </>
  ),
  attachment: <P d="M13.5 7.5l-5 5a1.8 1.8 0 0 1-2.5-2.5l5.5-5.5a3 3 0 0 1 4.2 4.2l-5.7 5.7a4 4 0 0 1-5.7-5.7l4.7-4.7" />,
  // interactive
  accordion: <P d="M3.5 4h13v3.5h-13zM3.5 9.5h13M3.5 13.5h13M13 5l1 1 1-1" />,
  tabs: <P d="M3 16V6h5V4h4v2h5v10z M8 6v2h9" />,
  flashcards: <P d="M3 6h9v10H3zM8 6V3.5h9v10h-5" />,
  'flashcards-stack': <P d="M4 7h10v9H4zM6 5h10v9M8 3h10v9" />,
  'labeled-graphic': (
    <>
      <rect x="3" y="4" width="14" height="12" rx="1.5" />
      <circle cx="8" cy="9" r="1.8" />
      <circle cx="13" cy="12" r="1.8" />
    </>
  ),
  buttons: <P d="M3 7.5h6v5H3zM11 7.5h6v5h-6z" />,
  process: (
    <>
      <circle cx="4.5" cy="10" r="2" />
      <circle cx="10" cy="10" r="2" />
      <circle cx="15.5" cy="10" r="2" />
      <P d="M6.5 10h1.5M12 10h1.5" />
    </>
  ),
  timeline: (
    <>
      <P d={`M6 3v14 ${lines(5.5, 1, 9.5, 6)} ${lines(10, 1, 9.5, 6)} ${lines(14.5, 1, 9.5, 6)}`} />
      <circle cx="6" cy="5.5" r="1.3" />
      <circle cx="6" cy="10" r="1.3" />
      <circle cx="6" cy="14.5" r="1.3" />
    </>
  ),
  scenario: (
    <>
      <circle cx="5" cy="10" r="2" />
      <circle cx="15" cy="5" r="2" />
      <circle cx="15" cy="15" r="2" />
      <P d="M7 9l6-3M7 11l6 3" />
    </>
  ),
  // knowledge
  'kc-single': (
    <>
      <circle cx="5.5" cy="6" r="2" />
      <circle cx="5.5" cy="14" r="2" />
      <P d="M10 6h6.5M10 14h6.5" />
      <circle cx="5.5" cy="6" r=".6" fill="currentColor" />
    </>
  ),
  'kc-multiple': <P d="M3.5 4h4v4h-4zM3.5 12h4v4h-4zM4.5 6l1 1 1.5-2M10 6h6.5M10 14h6.5" />,
  'kc-truefalse': <P d="M3.5 10l2 2 3-4M12 7.5l5 5M17 7.5l-5 5" />,
  'kc-blanks': <P d="M3 9h4M8.5 11.5h4M14 9h3M3 14h10" />,
  'kc-matching': <P d="M3 5h4M3 15h4M13 5h4M13 15h4M7 5l6 10M7 15l6-10" />,
  'kc-ordering': <P d="M8 5h9M8 10h9M8 15h9M4 3.5v3M3.2 9h1.6l-1.6 2h1.6M3.2 13.5h1.6l-.8 1 .8 1H3.2" />,
  'kc-hotspot': (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <circle cx="10" cy="10" r="3" />
      <circle cx="10" cy="10" r=".7" fill="currentColor" />
    </>
  ),
  'drag-drop': <P d="M3 3.5h6v5H3zM11 11.5h6v5h-6zM6 9.5v4.5h3.5M8 12l1.5 2-1.5 2" />,
  continue: <P d="M3 15.5h14M10 4v8M6.5 8.5L10 12l3.5-3.5" />,
  // divider
  divider: <P d="M3 10h14" />,
  'numbered-divider': <P d="M3 10h4.5M12.5 10H17M9.5 8l1-1v6" />,
  spacer: <P d="M3 3.5h14M3 16.5h14M10 6.5v7M8 8.5l2-2 2 2M8 11.5l2 2 2-2" />,
  columns: <P d="M3 4h6v12H3zM11 4h6v12h-6z" />,
};

/** The type's own icon for keys without one (kc-* are per question type; layouts share "columns"). */
const BY_TYPE: Record<string, string> = { text: 'paragraph', 'knowledge-check': 'kc-single' };

export function BlockIcon({ entry }: { entry: Pick<CatalogEntry, 'key' | 'type' | 'family'> }) {
  const own = ICONS[entry.key] ?? ICONS[entry.type] ?? ICONS[BY_TYPE[entry.type] ?? ''];
  return (
    // data-no-icon marks a block that fell back to the paragraph icon (the e2e test looks for none)
    <span className={`block-icon icon-${entry.family}`} aria-hidden="true" data-no-icon={own ? undefined : ''}>
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" focusable="false">
        {own ?? ICONS.paragraph}
      </svg>
    </span>
  );
}

