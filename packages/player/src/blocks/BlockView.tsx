import { GlanceView, MessageView, SidenoteView } from './StyleBlocks';
import type { ReactNode } from 'react';
import type { Block, ColumnsBlock, ContentBlock } from '@scomposer/schema';
import { DragDropView } from './DragDropView';
import { ScenarioView } from './ScenarioView';
import { FlashcardsView } from './FlashcardsView';
import { ProcessView, TimelineView } from './StepBlocks';
import { InteractiveVideoView } from './InteractiveVideoView';
import { AttachmentView, ButtonsView, GalleryView } from './ResourceBlocks';
import { CodeView, EmbedView, TableView } from './DataBlocks';
import { ChartView } from './ChartView';
import { LabeledGraphicView } from './LabeledGraphicView';
import { columnTracks } from '@scomposer/schema/tree';
import { usePlayerEnv } from '../context';
import { useReveal } from '../motion';
import { AudioView, ImageView, VideoView } from './MediaBlocks';
import { AccordionView, TabsView } from './InteractiveBlocks';
import { KnowledgeCheckView } from './KnowledgeCheckView';
import { DividerView, ListView, QuoteView, StatementView, TextView } from './TextBlocks';

export interface BlockViewProps {
  block: Block;
  /** number shown on a numbered divider */
  numberOf?: (blockId: string) => number;
  isCompleted?: (blockId: string) => boolean;
  /** saved per-block state (scenario position), kept in the LMS resume data */
  getBlockState?: (blockId: string) => string | undefined;
  setBlockState?: (blockId: string, value: string) => void;
  onComplete?: (blockId: string) => void;
  /** editor hook: wrap each block inside a column (selection, toolbar) */
  renderCell?: (child: ContentBlock, columnIndex: number, index: number, content: ReactNode) => ReactNode;
  /** editor hook: extra content at the bottom of each column (an add button) */
  renderColumnEnd?: (columnIndex: number) => ReactNode;
}

/** Blocks with their own content: everything except column layouts and continue gates (the lesson renders those). */
type LeafBlock = Exclude<Block, { type: 'columns' } | { type: 'continue' }>;
type InnerProps = Omit<BlockViewProps, 'block' | 'renderCell' | 'renderColumnEnd'> & { block: LeafBlock };

/** The block's own content, without its band. */
export function BlockContent({ block, numberOf, isCompleted, onComplete, getBlockState, setBlockState }: InnerProps) {
  const done = () => onComplete?.(block.id);
  const completed = isCompleted?.(block.id) ?? false;
  switch (block.type) {
    case 'text':
      return <TextView block={block} />;
    case 'statement':
      return <StatementView block={block} />;
    case 'quote':
      return <QuoteView block={block} />;
    case 'list':
      return <ListView block={block} />;
    case 'image':
      return <ImageView block={block} />;
    case 'divider':
      return <DividerView block={block} number={numberOf?.(block.id) ?? 1} />;
    case 'video':
      return <VideoView block={block} completed={completed} onComplete={done} />;
    case 'audio':
      return <AudioView block={block} />;
    case 'accordion':
      return <AccordionView block={block} />;
    case 'tabs':
      return <TabsView block={block} />;
    case 'knowledge-check':
      return <KnowledgeCheckView block={block} onComplete={done} />;
    case 'drag-drop':
      return <DragDropView block={block} onComplete={done} />;
    case 'table':
      return <TableView block={block} />;
    case 'chart':
      return <ChartView block={block} />;
    case 'code':
      return <CodeView block={block} />;
    case 'embed':
      return <EmbedView block={block} />;
    case 'sidenote':
      return <SidenoteView block={block} />;
    case 'glance':
      return <GlanceView block={block} />;
    case 'message':
      return <MessageView block={block} />;
    case 'gallery':
      return <GalleryView block={block} />;
    case 'attachment':
      return <AttachmentView block={block} />;
    case 'buttons':
      return <ButtonsView block={block} />;
    case 'interactive-video':
      return <InteractiveVideoView block={block} completed={completed} onComplete={done} />;
    case 'process':
      return <ProcessView block={block} />;
    case 'timeline':
      return <TimelineView block={block} />;
    case 'flashcards':
      return <FlashcardsView block={block} />;
    case 'labeled-graphic':
      return <LabeledGraphicView block={block} />;
    case 'scenario':
      return <ScenarioView block={block} onComplete={done} saved={getBlockState?.(block.id)} onSave={(v) => setBlockState?.(block.id, v)} />;
  }
}

/** A block inside a column. A background on the child turns it into a card. */
export function CellView(props: InnerProps & { block: ContentBlock }) {
  const { block } = props;
  const bg = block.style?.background ?? 'none';
  const pad = block.style?.padding ?? 'md';
  return (
    <div className={`sb-cell sb-cell-${block.type}${bg !== 'none' ? ` sb-cell-card sb-bg-${bg} sb-cellpad-${pad}` : ''}`} data-block-id={block.id}>
      <BlockContent {...props} />
    </div>
  );
}

function ColumnsView({ block, renderCell, renderColumnEnd, ...rest }: BlockViewProps & { block: ColumnsBlock }) {
  return (
    <div className="sb-columns-wrap">
      <div
        className={`sb-columns sb-columns-n${block.columns.length} sb-align-${block.align}`}
        style={{ gridTemplateColumns: columnTracks(block) }}
      >
        {block.columns.map((col, c) => (
          <div key={col.id} className="sb-col" style={{ ['--c' as string]: c }}>
            {col.blocks.map((child, i) => {
              const content = <CellView key={child.id} {...rest} block={child} />;
              return renderCell ? <div key={child.id}>{renderCell(child, c, i, content)}</div> : content;
            })}
            {renderColumnEnd?.(c)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Renders one top-level block inside its styled band. Used by the player and the editor canvas. */
export function BlockView(props: BlockViewProps) {
  const { block } = props;
  const { editing } = usePlayerEnv();
  const ref = useReveal<HTMLElement>(!editing);
  if (block.type === 'continue') return null; // rendered by the lesson, which owns gate state
  const bg = block.style?.background ?? 'none';
  const pad = block.style?.padding ?? 'md';
  const container =
    block.type === 'image' && (block.variant === 'full' || block.variant === 'hero')
      ? 'sb-wide'
      : block.type === 'columns' && block.width === 'wide'
        ? 'sb-container sb-container-wide'
        : 'sb-container';
  return (
    <section ref={ref} className={`sb-block sb-block-${block.type} sb-bg-${bg} sb-pad-${pad} sb-reveal`} data-block-id={block.id}>
      <div className={container}>
        {block.type === 'columns' ? <ColumnsView {...props} block={block} /> : <BlockContent {...props} block={block} />}
      </div>
    </section>
  );
}
