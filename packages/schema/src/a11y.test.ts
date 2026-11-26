import { describe, expect, it } from 'vitest';
import { blockCatalog, checkCourseA11y, newCourse } from './index';

const lessonWith = (...keys: string[]) => {
  const course = newCourse('K', 'en');
  const lesson = course.outline[0];
  if (lesson.kind !== 'lesson' || lesson.lessonType !== 'blocks') throw new Error('lesson');
  lesson.blocks = keys.map((k) => blockCatalog.find((e) => e.key === k)!.create('en'));
  return { course, lesson };
};

describe('accessibility check', () => {
  it('a new course has no issues', () => {
    expect(checkCourseA11y(newCourse('K', 'en'))).toEqual([]);
  });

  it('flags images without alt text unless decorative', () => {
    const { course, lesson } = lessonWith('image');
    const img = lesson.blocks[0];
    if (img.type !== 'image') throw new Error('image');
    img.src = 'media:x';
    expect(checkCourseA11y(course).map((i) => i.rule)).toEqual(['image-alt']);
    img.decorative = true;
    expect(checkCourseA11y(course)).toEqual([]);
  });

  it('flags media without captions or transcripts, empty embed titles and bad links', () => {
    const { course, lesson } = lessonWith('video', 'audio', 'embed', 'buttons', 'table');
    const [video, audio, embed, buttons] = lesson.blocks;
    if (video.type !== 'video' || audio.type !== 'audio' || embed.type !== 'embed' || buttons.type !== 'buttons') throw new Error('types');
    video.src = 'media:v';
    audio.src = 'media:a';
    embed.url = 'https://forms.office.com/r/abc';
    buttons.items[0].url = 'javascript:alert(1)';
    const rules = checkCourseA11y(course).map((i) => i.rule);
    expect(new Set(rules)).toEqual(new Set(['video-captions', 'audio-transcript', 'link-url', 'embed-title', 'table-caption']));
  });

  it('requires a chart title, and the starter charts are valid blocks', () => {
    const { course, lesson } = lessonWith('bar-chart', 'line-chart', 'pie-chart');
    expect(checkCourseA11y(course)).toEqual([]);
    const chart = lesson.blocks[2];
    if (chart.type !== 'chart') throw new Error('chart');
    expect(chart.series[0].values).toHaveLength(chart.labels.length);
    chart.title = ' ';
    expect(checkCourseA11y(course).map((i) => i.rule)).toEqual(['chart-title']);
  });

  it('flags a subheading before the first heading, and low accent contrast', () => {
    const { course } = lessonWith('subheading', 'heading');
    course.theme.accent = '#df8e2e';
    const rules = checkCourseA11y(course).map((i) => i.rule);
    expect(rules).toContain('heading-order');
    expect(rules).toContain('accent-contrast');
  });
});
