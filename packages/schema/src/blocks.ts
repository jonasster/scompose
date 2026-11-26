import { z } from 'zod';
import { COLUMN_LAYOUT_IDS } from './layouts';
export * from './layouts';

/**
 * A media reference is either `media:<id>` (an asset uploaded to the authoring
 * server), a relative path inside an exported package (`media/<file>`), or an
 * absolute https URL.
 */
export const MediaRef = z.string();
export type MediaRef = z.infer<typeof MediaRef>;

/** Rich text is stored as HTML and sanitized at render time. */
export const RichText = z.string();

export const BlockStyle = z
  .object({
    background: z.enum(['none', 'light', 'accent', 'dark']).default('none'),
    padding: z.enum(['sm', 'md', 'lg']).default('md'),
  })
  .partial();
export type BlockStyle = z.infer<typeof BlockStyle>;

const base = { id: z.string(), style: BlockStyle.optional() };

export const Choice = z.object({
  id: z.string(),
  text: z.string(),
  correct: z.boolean().default(false),
  /** shown after submit when the learner picked this option */
  feedback: z.string().default(''),
});
export type Choice = z.infer<typeof Choice>;

/** A drop zone, positioned in percent of the background image (0–100). */
export const DropZone = z.object({
  id: z.string(),
  label: z.string().default(''),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  w: z.number().min(1).max(100),
  h: z.number().min(1).max(100),
});
export type DropZone = z.infer<typeof DropZone>;

export const DragItem = z.object({
  id: z.string(),
  text: z.string().default(''),
  image: MediaRef.default(''),
  alt: z.string().default(''),
  /** the zone this item belongs in; null = distractor that should stay out */
  zoneId: z.string().nullable().default(null),
});
export type DragItem = z.infer<typeof DragItem>;

const questionBase = {
  id: z.string(),
  prompt: RichText,
  feedbackCorrect: z.string().default(''),
  feedbackIncorrect: z.string().default(''),
};

export const ChoiceQuestion = z.object({
  ...questionBase,
  kind: z.enum(['single', 'multiple', 'truefalse']),
  choices: z.array(Choice).min(2),
});
export type ChoiceQuestion = z.infer<typeof ChoiceQuestion>;

/**
 * Fill in the blanks. Blanks are marked in `text` with asterisks: `The capital is *Copenhagen*.`
 * Accepted alternatives are separated by a slash: `*colour/color*`. The first one is shown as the answer.
 */
export const BlanksQuestion = z.object({
  ...questionBase,
  kind: z.literal('blanks'),
  text: z.string(),
  /** type = learners type the word; select = learners pick it from a list (no typing) */
  mode: z.enum(['type', 'select']).default('type'),
  caseSensitive: z.boolean().default(false),
  /** extra wrong words offered in select mode */
  distractors: z.array(z.string()).default([]),
});
export type BlanksQuestion = z.infer<typeof BlanksQuestion>;

export const MatchingQuestion = z.object({
  ...questionBase,
  kind: z.literal('matching'),
  pairs: z.array(z.object({ id: z.string(), left: z.string(), right: z.string() })).min(2),
});
export type MatchingQuestion = z.infer<typeof MatchingQuestion>;

/** Items are stored in the correct order; learners see them shuffled. */
export const OrderingQuestion = z.object({
  ...questionBase,
  kind: z.literal('ordering'),
  items: z.array(z.object({ id: z.string(), text: z.string() })).min(2),
});
export type OrderingQuestion = z.infer<typeof OrderingQuestion>;

/** Learners place one target on the image; it is right when it lands in a correct area. */
export const HotspotQuestion = z.object({
  ...questionBase,
  kind: z.literal('hotspot'),
  image: MediaRef.default(''),
  alt: z.string().default(''),
  /** rectangles in percent of the image; wrong areas are only used to name a wrong answer in reports */
  areas: z
    .array(
      z.object({
        id: z.string(),
        label: z.string().default(''),
        correct: z.boolean().default(true),
        x: z.number().min(0).max(100),
        y: z.number().min(0).max(100),
        w: z.number().min(1).max(100),
        h: z.number().min(1).max(100),
      }),
    )
    .min(1),
});
export type HotspotQuestion = z.infer<typeof HotspotQuestion>;

/** Drag and drop as a question (same board as the drag-and-drop block), so it can be graded in quizzes. */
export const DragDropQuestion = z.object({
  ...questionBase,
  kind: z.literal('dragdrop'),
  image: MediaRef.default(''),
  alt: z.string().default(''),
  showZoneLabels: z.boolean().default(true),
  zones: z.array(DropZone).min(1),
  items: z.array(DragItem).min(1),
});
export type DragDropQuestion = z.infer<typeof DragDropQuestion>;

export const Question = z.discriminatedUnion('kind', [ChoiceQuestion, BlanksQuestion, MatchingQuestion, OrderingQuestion, HotspotQuestion, DragDropQuestion]);
export type Question = z.infer<typeof Question>;
export type QuestionKind = Question['kind'];

export const TextBlock = z.object({
  ...base,
  type: z.literal('text'),
  variant: z.enum(['paragraph', 'heading', 'subheading', 'heading-paragraph']),
  heading: z.string().default(''),
  html: RichText.default(''),
});

export const StatementBlock = z.object({
  ...base,
  type: z.literal('statement'),
  variant: z.enum(['bordered', 'bar', 'large', 'note']),
  html: RichText,
});

export const QuoteBlock = z.object({
  ...base,
  type: z.literal('quote'),
  variant: z.enum(['centered', 'large']),
  html: RichText,
  attribution: z.string().default(''),
});

export const ListBlock = z.object({
  ...base,
  type: z.literal('list'),
  variant: z.enum(['bulleted', 'numbered', 'checkbox']),
  items: z.array(z.object({ id: z.string(), html: RichText })),
});

export const ImageBlock = z.object({
  ...base,
  type: z.literal('image'),
  /** hero = full-width image with the text (html) laid over it */
  variant: z.enum(['centered', 'full', 'text-left', 'text-right', 'hero']),
  src: MediaRef.default(''),
  alt: z.string().default(''),
  decorative: z.boolean().default(false),
  caption: z.string().default(''),
  html: RichText.default(''),
});

export const DividerBlock = z.object({
  ...base,
  type: z.literal('divider'),
  variant: z.enum(['line', 'numbered', 'spacer']),
  label: z.string().default(''),
});

export const ContinueBlock = z.object({
  ...base,
  type: z.literal('continue'),
  /** `button`: learner just clicks. `complete-above`: everything trackable above must be done first. */
  mode: z.enum(['button', 'complete-above']),
  label: z.string().default(''),
});

export const CaptionTrack = z.object({
  src: MediaRef,
  lang: z.string(),
  label: z.string(),
});

export const VideoBlock = z.object({
  ...base,
  type: z.literal('video'),
  source: z.enum(['upload', 'embed']),
  src: MediaRef.default(''),
  embedUrl: z.string().default(''),
  title: z.string().default(''),
  poster: MediaRef.default(''),
  captions: z.array(CaptionTrack).default([]),
  caption: z.string().default(''),
  transcript: RichText.default(''),
  /** 0 = no requirement. Only enforceable for uploaded videos. */
  requiredPercent: z.number().min(0).max(100).default(0),
});

/**
 * A video that pauses at set times to show a note or ask a question.
 * Uploaded video only: embedded players cannot be paused reliably without their own scripts.
 */
export const InteractiveVideoBlock = z.object({
  ...base,
  type: z.literal('interactive-video'),
  src: MediaRef.default(''),
  poster: MediaRef.default(''),
  title: z.string().default(''),
  captions: z.array(CaptionTrack).default([]),
  transcript: RichText.default(''),
  /** called items so cloning gives them fresh ids */
  items: z.array(
    z.object({
      id: z.string(),
      /** seconds from the start */
      time: z.number().min(0),
      kind: z.enum(['note', 'question']),
      title: z.string().default(''),
      html: RichText.default(''),
      question: Question.optional(),
    }),
  ),
});

export const AudioBlock = z.object({
  ...base,
  type: z.literal('audio'),
  src: MediaRef.default(''),
  caption: z.string().default(''),
  transcript: RichText.default(''),
});

const Panel = z.object({ id: z.string(), title: z.string(), html: RichText });

export const AccordionBlock = z.object({
  ...base,
  type: z.literal('accordion'),
  items: z.array(Panel),
});

export const TabsBlock = z.object({
  ...base,
  type: z.literal('tabs'),
  items: z.array(Panel),
});

export const KnowledgeCheckBlock = z.object({
  ...base,
  type: z.literal('knowledge-check'),
  question: Question,
});

export const FlashcardsBlock = z.object({
  ...base,
  type: z.literal('flashcards'),
  /** grid = all cards visible; stack = one card at a time */
  variant: z.enum(['grid', 'stack']),
  items: z
    .array(
      z.object({
        id: z.string(),
        front: z.string().default(''),
        frontImage: MediaRef.default(''),
        frontAlt: z.string().default(''),
        back: RichText.default(''),
        backImage: MediaRef.default(''),
        backAlt: z.string().default(''),
      }),
    )
    .min(1),
});

const StepItem = z.object({
  id: z.string(),
  title: z.string().default(''),
  html: RichText.default(''),
  image: MediaRef.default(''),
  alt: z.string().default(''),
});

/** A simple data table. Cells are plain text (line breaks kept). */
export const TableBlock = z.object({
  ...base,
  type: z.literal('table'),
  caption: z.string().default(''),
  headerRow: z.boolean().default(true),
  headerColumn: z.boolean().default(false),
  rows: z.array(z.array(z.string())).min(1),
});

/**
 * A bar, line or pie chart drawn from a small data table: one label per category and
 * one or more series of numbers (pie charts use the first series).
 */
export const ChartBlock = z.object({
  ...base,
  type: z.literal('chart'),
  variant: z.enum(['bar-chart', 'line-chart', 'pie-chart']),
  title: z.string().default(''),
  /** what the chart shows, for screen readers and as a caption */
  description: z.string().default(''),
  /** shown after values, e.g. "%" or " kr." */
  unit: z.string().default(''),
  labels: z.array(z.string()).min(1),
  series: z.array(z.object({ id: z.string(), name: z.string().default(''), values: z.array(z.number().nullable()) })).min(1),
  showValues: z.boolean().default(true),
});

export const CodeBlock = z.object({
  ...base,
  type: z.literal('code'),
  /** shown as a label only (no syntax highlighting) */
  language: z.string().default(''),
  code: z.string().default(''),
  caption: z.string().default(''),
});

/**
 * A margin note: a remark, a source or a key term. Shown in the margin beside the text where the style
 * and the screen allow it (Folio on wide screens), otherwise as a small aside in the text column.
 */
export const SidenoteBlock = z.object({
  ...base,
  type: z.literal('sidenote'),
  kind: z.enum(['note', 'reference', 'term']).default('note'),
  /** the term itself (key term), or an optional short label */
  title: z.string().default(''),
  html: z.string().default(''),
});

/** Lesson at a glance: the objective, time, risk and what learners need, as one panel. Empty fields are left out. */
export const GlanceBlock = z.object({
  ...base,
  type: z.literal('glance'),
  /** completes "You will be able to …" */
  objective: z.string().default(''),
  /** free text, e.g. "8 min" */
  duration: z.string().default(''),
  risk: z.enum(['none', 'low', 'medium', 'high']).default('none'),
  /** equipment, materials or prerequisites */
  needs: z.string().default(''),
  /** further facts, each with a short label */
  items: z.array(z.object({ id: z.string(), label: z.string().default(''), value: z.string().default('') })).default([]),
});

/** One red flag in a message, pinned to the part of the message it is about. */
export const MessageFlag = z.object({
  id: z.string(),
  part: z.enum(['sender', 'subject', 'body', 'link', 'attachment']),
  text: z.string().default(''),
});
export type MessageFlag = z.infer<typeof MessageFlag>;

/**
 * A realistic email or text message to inspect (security awareness). Learners reveal numbered red flags.
 * The link is shown as text only and is never clickable, so a training example can never send anyone anywhere.
 */
export const MessageBlock = z.object({
  ...base,
  type: z.literal('message'),
  channel: z.enum(['email', 'sms']).default('email'),
  /** an instruction above the message, e.g. "Find the red flags before you decide." */
  prompt: z.string().default(''),
  senderName: z.string().default(''),
  /** email address or phone number */
  senderAddress: z.string().default(''),
  /** email only */
  subject: z.string().default(''),
  html: z.string().default(''),
  /** the text of the link or button in the message */
  linkLabel: z.string().default(''),
  /** where the link really goes; shown when the flags are revealed */
  linkUrl: z.string().default(''),
  /** an attached file name, e.g. "Invoice_0425.pdf.exe" (email only) */
  attachment: z.string().default(''),
  flags: z.array(MessageFlag).default([]),
});

/** Another tool shown in an iframe. Only sites on the approved list (see embed.ts) are shown. */
export const EmbedBlock = z.object({
  ...base,
  type: z.literal('embed'),
  url: z.string().default(''),
  /** required for screen readers: describes the embedded content */
  title: z.string().default(''),
  height: z.number().int().min(200).max(1200).default(480),
});

export const GalleryBlock = z.object({
  ...base,
  type: z.literal('gallery'),
  variant: z.enum(['grid', 'carousel']),
  items: z.array(z.object({ id: z.string(), src: MediaRef.default(''), alt: z.string().default(''), caption: z.string().default('') })).min(1),
});

/** A downloadable file (PDF, Word, Excel, PowerPoint) packaged with the course. */
export const AttachmentBlock = z.object({
  ...base,
  type: z.literal('attachment'),
  src: MediaRef.default(''),
  title: z.string().default(''),
  description: z.string().default(''),
  /** shown to learners, e.g. "PDF · 1.2 MB"; filled in when the file is picked */
  fileInfo: z.string().default(''),
});

/** Links to resources, as a row of buttons or a stack of cards. Only https and mailto links are allowed. */
export const ButtonsBlock = z.object({
  ...base,
  type: z.literal('buttons'),
  variant: z.enum(['row', 'stack']),
  items: z.array(z.object({ id: z.string(), label: z.string().default(''), url: z.string().default(''), description: z.string().default('') })).min(1),
});

/** Steps shown one at a time, like a carousel. */
export const ProcessBlock = z.object({
  ...base,
  type: z.literal('process'),
  items: z.array(StepItem).min(1),
});

/** Events in a vertical line, each with a date or label. */
export const TimelineBlock = z.object({
  ...base,
  type: z.literal('timeline'),
  items: z.array(StepItem.extend({ date: z.string().default('') })).min(1),
});

/** An image with markers (positioned in percent) that open a short text. */
export const LabeledGraphicBlock = z.object({
  ...base,
  type: z.literal('labeled-graphic'),
  image: MediaRef.default(''),
  alt: z.string().default(''),
  markerStyle: z.enum(['number', 'plus']).default('number'),
  items: z.array(
    z.object({
      id: z.string(),
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
      title: z.string().default(''),
      html: RichText.default(''),
    }),
  ),
});


/**
 * Drag items onto zones. With a background image, zones sit on the image;
 * without one, zones are shown as category boxes side by side.
 */
export const DragDropBlock = z.object({
  ...base,
  type: z.literal('drag-drop'),
  prompt: RichText.default(''),
  image: MediaRef.default(''),
  alt: z.string().default(''),
  showZoneLabels: z.boolean().default(true),
  zones: z.array(DropZone).min(1),
  items: z.array(DragItem).min(1),
  feedbackCorrect: z.string().default(''),
  feedbackIncorrect: z.string().default(''),
});
export type DragDropBlock = z.infer<typeof DragDropBlock>;

export const ScenarioCharacter = z.object({
  id: z.string(),
  name: z.string().default(''),
  image: MediaRef.default(''),
});
export type ScenarioCharacter = z.infer<typeof ScenarioCharacter>;

export const ScenarioChoice = z.object({
  id: z.string(),
  text: z.string().default(''),
  /** shown after the choice, before moving on */
  feedback: z.string().default(''),
  /** scene id to go to; null = not connected yet */
  next: z.string().nullable().default(null),
  /** added to the learner's score when chosen (can be negative) */
  points: z.number().int().default(0),
});
export type ScenarioChoice = z.infer<typeof ScenarioChoice>;

export const ScenarioScene = z.object({
  id: z.string(),
  kind: z.enum(['scene', 'ending']),
  /** author-facing name in the editor graph */
  title: z.string().default(''),
  /** empty = keep the previous scene's background */
  background: MediaRef.default(''),
  /** null = narration, no character shown */
  characterId: z.string().nullable().default(null),
  html: RichText.default(''),
  choices: z.array(ScenarioChoice).default([]),
  /** endings only */
  outcome: z.enum(['success', 'neutral', 'failure']).default('neutral'),
  /** graph editor position */
  pos: z.object({ x: z.number(), y: z.number() }).default({ x: 0, y: 0 }),
});
export type ScenarioScene = z.infer<typeof ScenarioScene>;

export const ScenarioBlock = z.object({
  ...base,
  type: z.literal('scenario'),
  title: z.string().default(''),
  characters: z.array(ScenarioCharacter).default([]),
  startSceneId: z.string(),
  scenes: z.array(ScenarioScene).min(1),
  /** complete only when an ending with outcome "success" is reached (otherwise any ending) */
  requireSuccess: z.boolean().default(false),
  /** show the points collected (and the best possible) on the ending screen */
  showScore: z.boolean().default(false),
});
export type ScenarioBlock = z.infer<typeof ScenarioBlock>;

const contentBlocks = [
  TextBlock,
  StatementBlock,
  QuoteBlock,
  ListBlock,
  ImageBlock,
  DividerBlock,
  VideoBlock,
  AudioBlock,
  AccordionBlock,
  TabsBlock,
  KnowledgeCheckBlock,
  DragDropBlock,
  FlashcardsBlock,
  LabeledGraphicBlock,
  ProcessBlock,
  TimelineBlock,
  InteractiveVideoBlock,
  GalleryBlock,
  AttachmentBlock,
  ButtonsBlock,
  TableBlock,
  ChartBlock,
  CodeBlock,
  EmbedBlock,
  SidenoteBlock,
  GlanceBlock,
  MessageBlock,
] as const;

/** Blocks that can sit inside a column: everything except layout containers and continue gates. */
export const ContentBlock = z.discriminatedUnion('type', [...contentBlocks]);
export type ContentBlock = z.infer<typeof ContentBlock>;


export const Column = z.object({ id: z.string(), blocks: z.array(ContentBlock) });
export type Column = z.infer<typeof Column>;

export const ColumnsBlock = z.object({
  ...base,
  type: z.literal('columns'),
  layout: z.enum(COLUMN_LAYOUT_IDS),
  /** vertical alignment of columns against each other */
  align: z.enum(['start', 'center', 'stretch']).default('start'),
  /** wide lets columns use more of the screen than a text column */
  width: z.enum(['normal', 'wide']).default('wide'),
  columns: z.array(Column).min(2).max(3),
});
export type ColumnsBlock = z.infer<typeof ColumnsBlock>;

/** Scenarios are top-level only: they need the full lesson width. */
export const Block = z.discriminatedUnion('type', [...contentBlocks, ContinueBlock, ColumnsBlock, ScenarioBlock]);
export type Block = z.infer<typeof Block>;
export type BlockType = Block['type'];
export type BlockOf<T extends BlockType> = Extract<Block, { type: T }>;
export type ContentBlockType = ContentBlock['type'];
