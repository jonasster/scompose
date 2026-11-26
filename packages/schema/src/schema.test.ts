import { describe, expect, it } from 'vitest';
import { blockCatalog, cloneBlock, collectMediaIds, migrateCourse, newCourse, newId, newQuizLesson, toEmbedUrl } from './index';

describe('course schema', () => {
  it('validates a new course with every catalogue block', () => {
    const course = newCourse('Kursus');
    const lesson = course.outline[0];
    if (lesson.kind !== 'lesson' || lesson.lessonType !== 'blocks') throw new Error('expected blocks lesson');
    for (const entry of blockCatalog) lesson.blocks.push(entry.create());
    course.outline.push(newQuizLesson());
    expect(() => migrateCourse(JSON.parse(JSON.stringify(course)))).not.toThrow();
  });

  it('margin notes, glance panels and messages fill in their defaults', () => {
    const course = newCourse('Kursus') as any;
    course.outline[0].blocks.push(
      { id: 'n1', type: 'sidenote', html: '<p>x</p>' },
      { id: 'g1', type: 'glance', objective: 'Do it' },
      { id: 'm1', type: 'message', flags: [{ id: 'f1', part: 'link', text: 'Odd link' }] },
    );
    // a new course already starts with a paragraph, so the three new blocks are the last ones
    const [note, glance, msg] = ((migrateCourse(course).outline[0] as any).blocks as any[]).slice(-3);
    expect(note).toMatchObject({ kind: 'note', title: '' });
    expect(glance).toMatchObject({ risk: 'none', duration: '', needs: '', items: [] });
    expect(msg).toMatchObject({ channel: 'email', linkUrl: '', attachment: '' });
    // a flag must point at a known part of the message
    course.outline[0].blocks.push({ id: 'm2', type: 'message', flags: [{ id: 'f2', part: 'footer', text: '' }] });
    expect(() => migrateCourse(course)).toThrow();
  });

  it('rejects unknown block types', () => {
    const course = newCourse('Kursus') as any;
    course.outline[0].blocks.push({ id: 'x', type: 'nope' });
    expect(() => migrateCourse(course)).toThrow();
  });

  it('ids start with a letter', () => {
    for (let i = 0; i < 200; i++) expect(newId()).toMatch(/^[a-z][a-z0-9]{9}$/);
  });

  it('clones blocks with fresh ids', () => {
    const b = blockCatalog.find((e) => e.key === 'accordion')!.create();
    const c = cloneBlock(b);
    expect(c.id).not.toBe(b.id);
    if (c.type === 'accordion' && b.type === 'accordion') expect(c.items[0].id).not.toBe(b.items[0].id);
  });

  it('collects media references', () => {
    const course = newCourse('K');
    course.theme.coverImage = 'media:abc';
    expect(collectMediaIds(course)).toEqual(['abc']);
  });
});

describe('migrations', () => {
  it('upgrades v1 theme.font to font roles', () => {
    const v2 = newCourse('K') as any;
    const v1 = { ...v2, schemaVersion: 1, theme: { accent: '#123456', font: 'rounded', coverImage: '' } };
    const migrated = migrateCourse(v1);
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.theme.fonts).toEqual({ heading: 'geist', body: 'geist', detail: 'geist-mono' });
    expect(migrated.theme.accent).toBe('#123456');
    expect((migrated.theme as any).font).toBeUndefined();
  });
});

describe('embed URLs', () => {
  it('converts YouTube and Vimeo links', () => {
    expect(toEmbedUrl('https://www.youtube.com/watch?v=abc123')).toBe('https://www.youtube-nocookie.com/embed/abc123');
    expect(toEmbedUrl('https://youtu.be/abc123')).toBe('https://www.youtube-nocookie.com/embed/abc123');
    expect(toEmbedUrl('https://vimeo.com/76979871')).toBe('https://player.vimeo.com/video/76979871');
  });
  it('converts Panopto viewer links', () => {
    expect(toEmbedUrl('https://aau.cloud.panopto.eu/Panopto/Pages/Viewer.aspx?id=1')).toBe(
      'https://aau.cloud.panopto.eu/Panopto/Pages/Embed.aspx?id=1',
    );
  });
  it('rejects other hosts and http', () => {
    expect(toEmbedUrl('https://evil.example.com/x')).toBeNull();
    expect(toEmbedUrl('http://youtube.com/watch?v=1')).toBeNull();
  });
});

describe('brand colours', () => {
  it('flags the light colours of the default palette as too low-contrast for text', async () => {
    const { DEFAULT_BRAND, accentReadable, contrastRatio } = await import('./brand');
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 0);
    expect(accentReadable(DEFAULT_BRAND.defaultAccent)).toBe(true);
    const light = DEFAULT_BRAND.colors.filter((c) => !accentReadable(c.hex)).map((c) => c.hex);
    expect(light).toEqual(['#f59e0b', '#38bdf8', '#34d399', '#fb7185']);
    // every primary colour works as text
    expect(DEFAULT_BRAND.colors.filter((c) => c.group === 'primary').every((c) => accentReadable(c.hex))).toBe(true);
  });

  it('reads a brand file and rejects broken ones', async () => {
    const { parseBrand } = await import('./brand');
    const name = { da: 'Blå', en: 'Blue' };
    expect(parseBrand({ name: 'Example', colors: [{ hex: '#1D4ED8', name }] })).toEqual({
      name: 'Example',
      defaultAccent: '#1d4ed8',
      colors: [{ hex: '#1d4ed8', group: 'primary', name }],
    });
    expect(() => parseBrand({ name: 'Example', colors: [{ hex: 'blue', name }] })).toThrow(/6-digit hex/);
    expect(() => parseBrand({ name: 'Example', colors: [{ hex: '#1d4ed8', name }], defaultAccent: '#000000' })).toThrow(/defaultAccent/);
    expect(() => parseBrand({ name: 'Example', colors: [] })).toThrow(/colors/);
  });
});

describe('link buttons', () => {
  it('only allow https and mailto addresses', async () => {
    const { safeLinkUrl } = await import('./embed');
    expect(safeLinkUrl('https://www.aau.dk/uddannelse')).toBe('https://www.aau.dk/uddannelse');
    expect(safeLinkUrl('mailto:it@aau.dk')).toBe('mailto:it@aau.dk');
    expect(safeLinkUrl('javascript:alert(1)')).toBeNull();
    expect(safeLinkUrl('http://example.com')).toBeNull();
    expect(safeLinkUrl('/relative')).toBeNull();
  });
});

describe('brand lock', () => {
  it('only allows the brand colours and the curated font pairs when locked', async () => {
    const { themeProblems, parseBrand } = await import('./index');
    const { DEFAULT_FONTS } = await import('@scomposer/fonts');
    const lock = { locked: true, allowLight: false };
    const fonts = { ...DEFAULT_FONTS };
    expect(themeProblems({ accent: '#1E3A5F', fonts }, lock)).toEqual([]);
    expect(themeProblems({ accent: '#ff0000', fonts }, lock)).toEqual(['accent']);
    expect(themeProblems({ accent: '#f59e0b', fonts }, lock)).toEqual(['accent']);
    expect(themeProblems({ accent: '#f59e0b', fonts }, { locked: true, allowLight: true })).toEqual([]);
    expect(themeProblems({ accent: '#1e3a5f', fonts: { ...fonts, body: 'barlow' } }, lock)).toEqual(['fonts']);
    expect(themeProblems({ accent: '#ff0000', fonts: { ...fonts, body: 'barlow' } }, { locked: false, allowLight: false })).toEqual([]);
    // a server's own brand replaces the default palette
    const own = parseBrand({ name: 'Own', colors: [{ hex: '#ff0000', name: { da: 'Rød', en: 'Red' } }] });
    expect(themeProblems({ accent: '#ff0000', fonts }, lock, own)).toEqual(['accent']); // too light for text
    expect(themeProblems({ accent: '#ff0000', fonts }, { locked: true, allowLight: true }, own)).toEqual([]);
    expect(themeProblems({ accent: '#1e3a5f', fonts }, lock, own)).toEqual(['accent']);
  });
});
