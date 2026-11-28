import { z } from 'zod';
import { DEFAULT_FONTS, FONT_IDS } from '@scomposer/fonts';
import { Block, Question } from './blocks';
import { DEFAULT_ACCENT } from './brand';
import { STYLE_IDS } from './styles';

export const CURRENT_SCHEMA_VERSION = 2;

export const Language = z.enum(['da', 'en']);
export type Language = z.infer<typeof Language>;

export const ScormVersion = z.enum(['1.2', '2004']);
export type ScormVersion = z.infer<typeof ScormVersion>;

export const Section = z.object({
  id: z.string(),
  kind: z.literal('section'),
  title: z.string(),
});
export type Section = z.infer<typeof Section>;

export const QuizSettings = z.object({
  questions: z.array(Question),
  passPercent: z.number().min(0).max(100).default(80),
  /** 0 = unlimited attempts */
  attempts: z.number().int().min(0).default(0),
  shuffle: z.boolean().default(false),
  revealAnswers: z.boolean().default(true),
  /** question bank: draw this many random questions per attempt (0 = use all, in order unless shuffled) */
  drawCount: z.number().int().min(0).default(0),
  /** questions with several parts earn a share of their point (see `gradeQuestion`); off = right or wrong */
  partialCredit: z.boolean().default(false),
});
export type QuizSettings = z.infer<typeof QuizSettings>;

export const BlocksLesson = z.object({
  id: z.string(),
  kind: z.literal('lesson'),
  lessonType: z.literal('blocks'),
  title: z.string(),
  blocks: z.array(Block),
});

export const QuizLesson = z.object({
  id: z.string(),
  kind: z.literal('lesson'),
  lessonType: z.literal('quiz'),
  title: z.string(),
  quiz: QuizSettings,
});

export const Lesson = z.discriminatedUnion('lessonType', [BlocksLesson, QuizLesson]);
export type Lesson = z.infer<typeof Lesson>;
export type BlocksLesson = z.infer<typeof BlocksLesson>;
export type QuizLesson = z.infer<typeof QuizLesson>;

export const OutlineItem = z.union([Section, Lesson]);
export type OutlineItem = z.infer<typeof OutlineItem>;

export const FontId = z.enum(FONT_IDS);

export const ThemeFonts = z.object({
  heading: FontId,
  body: FontId,
  /** eyebrows, counters, captions, code */
  detail: FontId,
});
export type ThemeFonts = z.infer<typeof ThemeFonts>;

export const Theme = z.object({
  accent: z.string().default(DEFAULT_ACCENT),
  fonts: ThemeFonts.default(DEFAULT_FONTS),
  /** corner style for cards, images and buttons */
  shape: z.enum(['soft', 'round', 'sharp']).default('soft'),
  coverImage: z.string().default(''),
  /** course style (layout, typography and motion of the player); Campus carries the organisation's brand */
  style: z.enum(STYLE_IDS).default('campus'),
  /** dark or light, for styles that come in both (Signal) */
  mode: z.enum(['dark', 'light']).optional(),
});
export type Theme = z.infer<typeof Theme>;

export const CompletionSettings = z.object({
  /**
   * lessons: complete when lessonPercent of lessons are finished.
   * quiz: complete (passed) when all quiz lessons are passed.
   * both: both conditions.
   */
  mode: z.enum(['lessons', 'quiz', 'both']).default('lessons'),
  lessonPercent: z.number().min(0).max(100).default(100),
});
export type CompletionSettings = z.infer<typeof CompletionSettings>;

export const CourseSettings = z.object({
  navigation: z.enum(['free', 'restricted']).default('free'),
  completion: CompletionSettings.default({}),
  scormVersion: ScormVersion.default('1.2'),
});
export type CourseSettings = z.infer<typeof CourseSettings>;

export const Course = z.object({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  id: z.string(),
  title: z.string(),
  description: z.string().default(''),
  author: z.string().default(''),
  language: Language.default('da'),
  theme: Theme.default({}),
  settings: CourseSettings.default({}),
  outline: z.array(OutlineItem),
});
export type Course = z.infer<typeof Course>;

export function isLesson(item: OutlineItem): item is Lesson {
  return item.kind === 'lesson';
}

export function lessonsOf(course: Course): Lesson[] {
  return course.outline.filter(isLesson);
}
