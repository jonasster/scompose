import type { Block, Question } from './blocks';
import { accentReadableIn } from './styles';
import type { Course } from './course';
import { safeLinkUrl, toEmbedUrl } from './embed';
import { flattenBlocks } from './tree';

/**
 * Accessibility checks for authors. Rules follow WCAG 2.1 AA where the builder can know the answer
 * from the course data (text alternatives, captions, headings, labels, contrast). Rule codes are
 * translated in the editor.
 */
export type A11yRule =
  | 'image-alt'
  | 'media-alt'
  | 'video-captions'
  | 'embed-video-captions'
  | 'audio-transcript'
  | 'heading-order'
  | 'empty-marker'
  | 'link-label'
  | 'link-url'
  | 'embed-title'
  | 'table-caption'
  | 'chart-title'
  | 'question-prompt'
  | 'accent-contrast';

export interface A11yIssue {
  rule: A11yRule;
  /** errors block understanding for some learners; warnings need a human check */
  severity: 'error' | 'warning';
  lessonId?: string;
  blockId?: string;
  /** extra detail for the message, e.g. which item */
  detail?: string;
}

const hasText = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim().length > 0;

function checkQuestion(q: Question, push: (rule: A11yRule, severity: A11yIssue['severity'], detail?: string) => void) {
  if (!hasText(q.prompt) && !(q.kind === 'blanks' && q.text.trim())) push('question-prompt', 'warning');
  if ((q.kind === 'hotspot' || q.kind === 'dragdrop') && q.image && !q.alt.trim()) push('media-alt', 'error');
  if (q.kind === 'dragdrop') q.items.forEach((it, i) => it.image && !it.alt.trim() && !it.text.trim() && push('media-alt', 'error', String(i + 1)));
}

function checkBlock(b: Block, push: (rule: A11yRule, severity: A11yIssue['severity'], detail?: string) => void) {
  switch (b.type) {
    case 'image':
      if (b.src && !b.decorative && !b.alt.trim()) push('image-alt', 'error');
      break;
    case 'gallery':
      b.items.forEach((it, i) => it.src && !it.alt.trim() && push('image-alt', 'error', String(i + 1)));
      break;
    case 'flashcards':
      b.items.forEach((c, i) => {
        if (c.frontImage && !c.frontAlt.trim() && !c.front.trim()) push('media-alt', 'error', String(i + 1));
        if (c.backImage && !c.backAlt.trim()) push('media-alt', 'warning', String(i + 1));
      });
      break;
    case 'labeled-graphic':
      if (b.image && !b.alt.trim()) push('media-alt', 'error');
      b.items.forEach((m, i) => !m.title.trim() && !hasText(m.html) && push('empty-marker', 'warning', String(i + 1)));
      break;
    case 'process':
    case 'timeline':
      b.items.forEach((it, i) => it.image && !it.alt.trim() && push('media-alt', 'error', String(i + 1)));
      break;
    case 'drag-drop':
      if (b.image && !b.alt.trim()) push('media-alt', 'error');
      b.items.forEach((it, i) => it.image && !it.alt.trim() && !it.text.trim() && push('media-alt', 'error', String(i + 1)));
      break;
    case 'video':
      if (b.source === 'upload' && b.src && !b.captions.length && !hasText(b.transcript)) push('video-captions', 'error');
      if (b.source === 'embed' && toEmbedUrl(b.embedUrl) && !hasText(b.transcript)) push('embed-video-captions', 'warning');
      break;
    case 'interactive-video':
      if (b.src && !b.captions.length && !hasText(b.transcript)) push('video-captions', 'error');
      b.items.forEach((c) => c.question && checkQuestion(c.question, push));
      break;
    case 'audio':
      if (b.src && !hasText(b.transcript)) push('audio-transcript', 'error');
      break;
    case 'buttons':
      b.items.forEach((it, i) => {
        if (!it.label.trim()) push('link-label', 'error', String(i + 1));
        if (!safeLinkUrl(it.url)) push('link-url', 'error', String(i + 1));
      });
      break;
    case 'embed':
      if (b.url && !b.title.trim()) push('embed-title', 'error');
      break;
    case 'table':
      if (!b.caption.trim()) push('table-caption', 'warning');
      break;
    case 'chart':
      if (!b.title.trim()) push('chart-title', 'error');
      break;
    case 'knowledge-check':
      checkQuestion(b.question, push);
      break;
    default:
      break;
  }
}

export function checkCourseA11y(course: Course): A11yIssue[] {
  const issues: A11yIssue[] = [];
  if (!accentReadableIn(course.theme)) issues.push({ rule: 'accent-contrast', severity: 'warning' });

  for (const item of course.outline) {
    if (item.kind !== 'lesson') continue;
    if (item.lessonType === 'quiz') {
      item.quiz.questions.forEach((q, i) => checkQuestion(q, (rule, severity, detail) => issues.push({ rule, severity, lessonId: item.id, detail: detail ?? String(i + 1) })));
      continue;
    }
    // A subheading (h3) before any heading (h2) in the lesson skips a level.
    let seenHeading = false;
    for (const b of flattenBlocks(item.blocks)) {
      const push = (rule: A11yRule, severity: A11yIssue['severity'], detail?: string) => issues.push({ rule, severity, lessonId: item.id, blockId: b.id, detail });
      if (b.type === 'text' && (b.variant === 'heading' || b.variant === 'heading-paragraph')) seenHeading = true;
      if (b.type === 'text' && b.variant === 'subheading' && !seenHeading) push('heading-order', 'warning');
      checkBlock(b, push);
    }
  }
  return issues;
}
