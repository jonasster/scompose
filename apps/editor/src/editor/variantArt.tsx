import type { ReactNode } from 'react';

/*
 * Small drawings of block variants for VariantTiles: grey lines are body text, dark bars are
 * headings, the blue box is a picture. 64 × 40, coloured by CSS (.tile-art) so the chosen tile can recolour.
 */

const W = 64;
const H = 40;

const Art = ({ children }: { children: ReactNode }) => (
  <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} focusable="false">
    {children}
  </svg>
);

/** lines of body text, `n` lines from y, the last one shorter */
const lines = (x: number, y: number, w: number, n: number, align: 'left' | 'center' = 'left') =>
  Array.from({ length: n }, (_, i) => {
    const lw = i === n - 1 && n > 1 ? w * 0.6 : w;
    const lx = align === 'center' ? x + (w - lw) / 2 : x;
    return <rect key={i} className="a-text" x={lx} y={y + i * 6} width={lw} height={3} rx={1.5} />;
  });

const heading = (x: number, y: number, w: number, h = 6, align: 'left' | 'center' = 'left') => (
  <rect className="a-head" x={align === 'center' ? x + (W - 2 * x - w) / 2 : x} y={y} width={w} height={h} rx={2} />
);

const picture = (x: number, y: number, w: number, h: number) => (
  <g>
    <rect className="a-pic" x={x} y={y} width={w} height={h} rx={3} />
    <path className="a-pic-line" d={`M${x + 3} ${y + h - 3} l${w * 0.3} ${-h * 0.4} l${w * 0.2} ${h * 0.2} l${w * 0.2} ${-h * 0.25} L${x + w - 3} ${y + h - 3} Z`} />
  </g>
);

export const textArt = {
  paragraph: <Art>{lines(8, 10, 48, 4)}</Art>,
  heading: <Art>{heading(8, 15, 40, 10)}</Art>,
  subheading: <Art>{heading(8, 17, 32, 6)}</Art>,
  'heading-paragraph': (
    <Art>
      {heading(8, 6, 32, 7)}
      {lines(8, 19, 48, 3)}
    </Art>
  ),
};

export const statementArt = {
  bordered: (
    <Art>
      <rect className="a-rule" x={8} y={6} width={48} height={1.5} />
      {lines(12, 15, 40, 2, 'center')}
      <rect className="a-rule" x={8} y={32} width={48} height={1.5} />
    </Art>
  ),
  bar: (
    <Art>
      <rect className="a-accent" x={8} y={9} width={3} height={22} rx={1.5} />
      {lines(16, 13, 40, 3)}
    </Art>
  ),
  large: (
    <Art>
      {heading(8, 11, 48, 6, 'center')}
      {heading(8, 21, 34, 6, 'center')}
    </Art>
  ),
  note: (
    <Art>
      <rect className="a-box" x={6} y={8} width={52} height={24} rx={4} />
      <circle className="a-accent" cx={14} cy={20} r={3.5} />
      {lines(22, 15, 30, 2)}
    </Art>
  ),
};

export const quoteArt = {
  centered: (
    <Art>
      <text className="a-quote" x={32} y={17} textAnchor="middle">
        “
      </text>
      {lines(12, 20, 40, 2, 'center')}
    </Art>
  ),
  large: (
    <Art>
      <text className="a-quote" x={8} y={19}>
        “
      </text>
      {heading(8, 20, 48, 5)}
      {heading(8, 28, 34, 5)}
    </Art>
  ),
};

const card = (x: number, y: number, w: number, h: number, key?: string) => <rect key={key} className="a-card" x={x} y={y} width={w} height={h} rx={3} />;

/** Flashcards, gallery and buttons: all items at once, or one at a time. */
export const layoutArt = {
  cardsGrid: <Art>{[4, 24, 44].map((x) => card(x, 10, 16, 20, String(x)))}</Art>,
  cardsStack: (
    <Art>
      <rect className="a-card-back" x={22} y={6} width={24} height={26} rx={3} />
      {card(18, 9, 24, 26)}
    </Art>
  ),
  galleryGrid: (
    <Art>
      {[
        [6, 6],
        [24, 6],
        [42, 6],
        [6, 22],
        [24, 22],
        [42, 22],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} className="a-pic" x={x} y={y} width={16} height={12} rx={2} />
      ))}
    </Art>
  ),
  galleryCarousel: (
    <Art>
      {picture(14, 6, 36, 24)}
      <circle className="a-text" cx={6} cy={18} r={3} />
      <circle className="a-text" cx={58} cy={18} r={3} />
      {[26, 32, 38].map((x, i) => (
        <circle key={x} className={i === 0 ? 'a-accent' : 'a-text'} cx={x} cy={35} r={1.6} />
      ))}
    </Art>
  ),
  buttonsRow: (
    <Art>
      {[4, 24, 44].map((x) => (
        <rect key={x} className="a-accent" x={x} y={15} width={16} height={9} rx={4.5} />
      ))}
    </Art>
  ),
  buttonsStack: (
    <Art>
      {[5, 21].map((y) => (
        <g key={y}>
          <rect className="a-box" x={8} y={y} width={48} height={14} rx={3} />
          <rect className="a-head" x={12} y={y + 3.5} width={20} height={3} rx={1.5} />
          <rect className="a-text" x={12} y={y + 8.5} width={30} height={2} rx={1} />
        </g>
      ))}
    </Art>
  ),
};

const option = (y: number, mark: 'radio' | 'check', on: boolean) => (
  <g key={y}>
    {mark === 'radio' ? (
      <circle className={on ? 'a-accent' : 'a-mark'} cx={12} cy={y} r={3.2} />
    ) : (
      <rect className={on ? 'a-accent' : 'a-mark'} x={8.8} y={y - 3.2} width={6.4} height={6.4} rx={1.5} />
    )}
    <rect className="a-text" x={20} y={y - 1.5} width={34} height={3} rx={1.5} />
  </g>
);

/** The question types. */
export const questionArt = {
  single: <Art>{[10, 20, 30].map((y, i) => option(y, 'radio', i === 1))}</Art>,
  multiple: <Art>{[10, 20, 30].map((y, i) => option(y, 'check', i !== 1))}</Art>,
  truefalse: (
    <Art>
      <rect className="a-accent" x={6} y={13} width={24} height={14} rx={7} />
      <rect className="a-mark" x={34} y={13} width={24} height={14} rx={7} />
    </Art>
  ),
  blanks: (
    <Art>
      <rect className="a-text" x={6} y={13} width={16} height={3} rx={1.5} />
      <rect className="a-accent" x={25} y={17} width={14} height={1.8} />
      <rect className="a-text" x={42} y={13} width={16} height={3} rx={1.5} />
      <rect className="a-text" x={6} y={24} width={30} height={3} rx={1.5} />
    </Art>
  ),
  matching: (
    <Art>
      {[9, 20, 31].map((y) => (
        <g key={y}>
          <rect className="a-box" x={4} y={y - 4} width={18} height={8} rx={2} />
          <rect className="a-box" x={42} y={y - 4} width={18} height={8} rx={2} />
        </g>
      ))}
      <path className="a-line" d="M22 9 L42 20 M22 20 L42 31 M22 31 L42 9" />
    </Art>
  ),
  ordering: (
    <Art>
      {[9, 20, 31].map((y, i) => (
        <g key={y}>
          <circle className="a-accent" cx={10} cy={y} r={3.6} />
          <text className="a-num" x={10} y={y + 2.3} textAnchor="middle">
            {i + 1}
          </text>
          <rect className="a-box" x={18} y={y - 4} width={40} height={8} rx={2} />
        </g>
      ))}
    </Art>
  ),
  hotspot: (
    <Art>
      {picture(6, 4, 52, 32)}
      <circle className="a-ring" cx={40} cy={15} r={6} />
      <circle className="a-accent" cx={40} cy={15} r={2} />
    </Art>
  ),
  dragdrop: (
    <Art>
      <rect className="a-zone" x={30} y={6} width={28} height={28} rx={3} />
      <rect className="a-accent" x={6} y={14} width={18} height={10} rx={2} />
      <path className="a-line" d="M24 19 L32 19" />
    </Art>
  ),
};

/** The course's corner shape: a card and a button with soft, round or sharp corners. */
const shape = (r: number) => (
  <Art>
    <rect className="a-box" x={8} y={5} width={48} height={22} rx={r} />
    <rect className="a-text" x={13} y={11} width={26} height={3} rx={1.5} />
    <rect className="a-accent" x={8} y={30} width={22} height={7} rx={Math.min(r, 3.5)} />
  </Art>
);
export const shapeArt = { soft: shape(4), round: shape(11), sharp: shape(0) };

export const imageArt = {
  centered: <Art>{picture(14, 6, 36, 28)}</Art>,
  full: <Art>{picture(2, 6, 60, 28)}</Art>,
  hero: (
    <Art>
      {picture(2, 4, 60, 32)}
      <rect className="a-on-pic" x={10} y={15} width={30} height={5} rx={2} />
      <rect className="a-on-pic" x={10} y={23} width={22} height={3} rx={1.5} />
    </Art>
  ),
  'text-left': (
    <Art>
      {picture(4, 8, 26, 24)}
      {lines(34, 12, 26, 3)}
    </Art>
  ),
  'text-right': (
    <Art>
      {lines(4, 12, 26, 3)}
      {picture(34, 8, 26, 24)}
    </Art>
  ),
};
