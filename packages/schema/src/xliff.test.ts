import { describe, expect, it } from 'vitest';
import { blockCatalog, newCourse, newQuestion, newQuizLesson } from './catalog';
import type { Course } from './course';
import { migrateCourse } from './migrate';
import { applyXliff, buildXliff, extractUnits, htmlToInline, NON_TEXT_KEYS, parseXliff, TEXT_KEYS, XliffError } from './xliff';

/** A course with every block in the insert menu and every quiz question type. */
function everything(lang: 'da' | 'en' = 'en'): Course {
  const c = newCourse('Lab safety', lang);
  (c.outline[0] as any).blocks = blockCatalog.map((e) => e.create(lang));
  const quiz = newQuizLesson('Final quiz', lang) as any;
  for (const k of ['single', 'multiple', 'truefalse', 'blanks', 'matching', 'ordering', 'hotspot', 'dragdrop'] as const) quiz.quiz.questions.push(newQuestion(k as any, lang));
  c.outline.push(quiz);
  return migrateCourse(c);
}

/** Every string's key in the document, outside theme and settings. */
function stringKeys(v: unknown, key = '', out = new Set<string>()): Set<string> {
  if (typeof v === 'string') out.add(key);
  else if (Array.isArray(v)) v.forEach((x) => stringKeys(x, key, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!(key === '' && (k === 'theme' || k === 'settings'))) stringKeys(x, k, out);
  return out;
}

/** Pretend to be a translation tool: copy each source into a target, transformed. */
function translate(xliff: string, fn: (inner: string) => string): string {
  return xliff.replace(/<source>([\s\S]*?)<\/source>/g, (all, inner: string) => `${all}\n    <target state="translated">${fn(inner)}</target>`);
}

describe('XLIFF', () => {
  it('knows for every string in every block and question whether it is text', () => {
    const unknown = [...stringKeys(everything())].filter((k) => !TEXT_KEYS.has(k) && !NON_TEXT_KEYS.has(k));
    // A new block or field must be added to TEXT_KEYS or NON_TEXT_KEYS in xliff.ts.
    expect(unknown).toEqual([]);
  });

  it('extracts the text, not ids, links or design', () => {
    const course = everything();
    const units = extractUnits(course);
    const ids = units.map((u) => u.id);
    expect(ids[0]).toBe('title');
    expect(new Set(ids).size).toBe(ids.length);
    expect(units.some((u) => u.html && u.source.startsWith('<p>'))).toBe(true);
    for (const u of units) {
      expect(u.source).not.toMatch(/^(https?:|media:|#[0-9a-f]{6}$)/i);
      expect(u.id).not.toMatch(/^(theme|settings)\//);
    }
    // the message block's real address and link target are part of the lesson, not text to translate
    expect(units.find((u) => u.key === 'senderAddress' || u.key === 'linkUrl')).toBeUndefined();
  });

  it('round-trips: a translated file changes every text and nothing else', () => {
    const course = everything('da');
    const xliff = buildXliff(course, { targetLanguage: 'en' });
    expect(xliff).toContain('source-language="da" target-language="en"');
    const done = translate(xliff, (inner) => inner.replace(/>([^<]+)</g, (_, t) => `>[EN] ${t}<`).replace(/^([^<]+)/, '[EN] $1'));
    const res = applyXliff(course, parseXliff(done));
    expect(res.untranslated).toBe(0);
    expect(res.skipped).toBe(0);
    expect(res.changed).toBe(0);
    expect(res.translated).toBe(extractUnits(course).length);
    expect(res.course.language).toBe('en');
    expect(res.course.title).toBe('[EN] Lab safety');
    // the structure, ids, media and theme are untouched
    const strip = (c: Course) => JSON.stringify({ ...c, language: '', title: '' }, (k, v) => (TEXT_KEYS.has(k) ? undefined : v));
    expect(strip(res.course)).toBe(strip(course));
    // and the result is still a valid course
    expect(() => migrateCourse(res.course)).not.toThrow();
    // the original is not changed
    expect(course.title).toBe('Lab safety');
  });

  it('keeps rich-text tags behind placeholders and never lets the translator add markup', () => {
    const course = newCourse('T', 'en');
    (course.outline[0] as any).blocks = [
      { id: 'p1', type: 'text', variant: 'paragraph', html: '<p>Wear <strong>goggles</strong> &amp; read <a href="https://example.org/rules" target="_blank">the rules</a>.<br>Always.</p>' },
    ];
    const c = migrateCourse(course);
    const { xml } = htmlToInline((c.outline[0] as any).blocks[0].html);
    expect(xml).toBe('<g id="1" ctype="x-html-p">Wear <g id="2" ctype="bold">goggles</g> &amp; read <g id="3" ctype="link">the rules</g>.<x id="4" ctype="lb"/>Always.</g>');

    const xliff = buildXliff(c, { targetLanguage: 'da' });
    const unit = (target: string) => xliff.replace(/(<trans-unit id="outline\/[^/]+\/blocks\/p1\/html"[^>]*>\s*<source>[\s\S]*?<\/source>)/, `$1<target>${target}</target>`);
    // Reordered placeholders, an injected tag and an invented placeholder id.
    const res = applyXliff(c, parseXliff(unit('<g id="1">Læs <g id="3">reglerne</g> &lt;script&gt;x&lt;/script&gt; og brug <g id="2">briller</g>.<x id="4"/>Altid.<x id="9"/><g id="8">!</g></g>')));
    expect((res.course.outline[0] as any).blocks[0].html).toBe(
      '<p>Læs <a href="https://example.org/rules" target="_blank">reglerne</a> &lt;script&gt;x&lt;/script&gt; og brug <strong>briller</strong>.<br>Altid.!</p>',
    );
    expect(res.translated).toBe(1);
    expect(res.untranslated).toBe(2); // the course and lesson titles
  });

  it('reads files from translation tools: CDATA, segments, groups, prefixes and a BOM', () => {
    const course = newCourse('Velkommen', 'da');
    const xml = `﻿<?xml version="1.0" encoding="utf-8"?>
<!-- edited in a CAT tool -->
<x:xliff xmlns:x="urn:oasis:names:tc:xliff:document:1.2" version="1.2">
  <x:file original="scompose:course:${course.id}" source-language="da-DK" target-language="en-GB">
    <x:body><x:group id="g1">
      <x:trans-unit id="title"><x:source>Velkommen</x:source><x:seg-source><x:mrk mtype="seg" mid="1">Velkommen</x:mrk></x:seg-source>
        <x:target><x:mrk mtype="seg" mid="1"><![CDATA[Welcome & hello]]></x:mrk></x:target></x:trans-unit>
      <x:trans-unit id="outline/gone/title"><x:source>Old</x:source><x:target>Gone</x:target></x:trans-unit>
    </x:group></x:body>
  </x:file>
</x:xliff>`;
    const res = applyXliff(course, parseXliff(xml));
    expect(res.course.title).toBe('Welcome & hello');
    expect(res.language).toBe('en');
    expect(res.skipped).toBe(1);
  });

  it('still applies files exported under the earlier names (Scoob, SCOmposer)', () => {
    const course = newCourse('Velkommen', 'da');
    for (const prefix of ['scoob', 'scomposer']) {
      const xml = `<?xml version="1.0"?><xliff version="1.2"><file original="${prefix}:course:${course.id}" source-language="da" target-language="en" datatype="plaintext"><body><trans-unit id="title"><source>Velkommen</source><target>Welcome</target></trans-unit></body></file></xliff>`;
      expect(applyXliff(course, parseXliff(xml)).course.title).toBe('Welcome');
    }
  });

  it('counts text that changed after export and refuses other files', () => {
    const course = newCourse('Original title', 'da');
    const xliff = buildXliff(course, { targetLanguage: 'en' });
    course.title = 'Edited title';
    const res = applyXliff(course, parseXliff(translate(xliff, () => 'English title')));
    expect(res.changed).toBe(1);
    expect(res.course.title).toBe('English title');

    const problem = (fn: () => unknown) => {
      try {
        fn();
        return 'ok';
      } catch (e) {
        return e instanceof XliffError ? e.message : String(e);
      }
    };
    expect(problem(() => parseXliff('not xml <'))).toBe('not-xliff');
    expect(problem(() => parseXliff('<html><body/></html>'))).toBe('not-xliff');
    expect(problem(() => parseXliff('<xliff version="2.0"><file id="f"/></xliff>'))).toBe('unsupported-version');
    expect(problem(() => applyXliff(newCourse('Other', 'da'), parseXliff(xliff)))).toBe('other-course');
    // applying to a duplicate: the file names the original course
    expect(problem(() => applyXliff(newCourse('Copy', 'da'), parseXliff(xliff), course.id))).toBe('ok');
  });
});
