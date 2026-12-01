import type { Course } from './course';

/**
 * Translation with XLIFF 1.2, the version translation tools (memoQ, Trados, Phrase, Crowdin, Weblate …) read best.
 *
 * Export: every piece of text in the course becomes a trans-unit. Its id is the path to the field, through
 * object ids where there are any (`outline/<lessonId>/blocks/<blockId>/html`), so it survives reordering.
 * Rich text keeps its tags out of the translator's way: each tag becomes an XLIFF placeholder (`<g id="1">`
 * for a pair, `<x id="2"/>` for a single tag), and on import the placeholders are turned back into the
 * course's own tags. A translator can move or drop them but never add markup or change a link.
 *
 * Import: the translations are applied to a copy of the course (see the editor's Translate dialog).
 */

// ---------- Which strings are text ----------

/** Keys whose string values (or string arrays) are text for learners. */
export const TEXT_KEYS = new Set([
  'title', 'text', 'html', 'label', 'caption', 'alt', 'frontAlt', 'backAlt', 'front', 'back', 'left', 'right',
  'prompt', 'feedback', 'feedbackCorrect', 'feedbackIncorrect', 'description', 'transcript', 'attribution',
  'heading', 'subject', 'senderName', 'linkLabel', 'attachment', 'objective', 'duration', 'needs', 'value',
  'date', 'name', 'unit', 'fileInfo', 'distractors', 'labels', 'rows',
]);

/** Keys whose strings are never translated (ids, choices from a list, addresses, media, code). */
export const NON_TEXT_KEYS = new Set([
  'id', 'type', 'kind', 'variant', 'layout', 'mode', 'style', 'shape', 'align', 'width', 'markerStyle', 'outcome',
  'risk', 'channel', 'part', 'source', 'lessonType', 'navigation', 'scormVersion', 'language', 'lang', 'accent',
  'src', 'url', 'embedUrl', 'image', 'poster', 'background', 'frontImage', 'backImage', 'coverImage',
  'code', 'senderAddress', 'linkUrl', 'author', 'characterId', 'zoneId', 'next', 'startSceneId',
]);

/** Parts of the course that hold design and LMS settings, not text. */
const SKIP_AT_ROOT = new Set(['theme', 'settings', 'schemaVersion', 'id', 'language', 'author']);

export interface TextUnit {
  /** path to the field, e.g. `outline/abc/blocks/def/html` */
  id: string;
  /** the field's key, as `resname` */
  key: string;
  source: string;
  html: boolean;
  /** what the text belongs to: a block type, `lesson`, `section` or `course` */
  context: string;
}

const isHtml = (s: string) => /^\s*<[a-zA-Z!/]/.test(s);
const segOf = (v: unknown, i: number) => (v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string' ? (v as { id: string }).id : String(i));

/** Every piece of text in the course, in reading order. Empty fields are left out. */
export function extractUnits(course: Course): TextUnit[] {
  const out: TextUnit[] = [];
  const add = (path: string[], key: string, value: string, context: string) => {
    if (value.trim()) out.push({ id: path.join('/'), key, source: value, html: isHtml(value), context });
  };
  const strings = (v: unknown, path: string[], key: string, context: string) => {
    if (typeof v === 'string') add(path, key, v, context);
    else if (Array.isArray(v)) v.forEach((x, i) => strings(x, [...path, String(i)], key, context));
  };
  const walk = (v: unknown, path: string[], context: string) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, [...path, segOf(x, i)], context));
    if (!v || typeof v !== 'object') return;
    const obj = v as Record<string, unknown>;
    // blocks have a type; lessons, sections and quiz questions a kind
    const ctx = typeof obj.type === 'string' ? obj.type : typeof obj.kind === 'string' ? obj.kind : context;
    for (const [key, x] of Object.entries(obj)) {
      if (path.length === 0 && SKIP_AT_ROOT.has(key)) continue;
      if (TEXT_KEYS.has(key) && (typeof x === 'string' || Array.isArray(x) && x.every((y) => typeof y === 'string' || Array.isArray(y)))) {
        strings(x, [...path, key], key, ctx);
      } else if (x && typeof x === 'object') walk(x, [...path, key], ctx);
    }
  };
  walk(course, [], 'course');
  return out;
}

/** Sets the field at a unit's path. Returns false when the path no longer exists in the course. */
function setAtPath(root: unknown, id: string, value: string): boolean {
  const segs = id.split('/');
  let cur: unknown = root;
  for (let i = 0; i < segs.length - 1; i++) {
    cur = step(cur, segs[i]);
    if (cur == null || typeof cur !== 'object') return false;
  }
  const last = segs[segs.length - 1];
  if (Array.isArray(cur)) {
    const n = Number(last);
    if (!Number.isInteger(n) || typeof cur[n] !== 'string') return false;
    cur[n] = value;
    return true;
  }
  const obj = cur as Record<string, unknown>;
  if (typeof obj[last] !== 'string') return false;
  obj[last] = value;
  return true;
}

function step(cur: unknown, seg: string): unknown {
  if (Array.isArray(cur)) {
    const byId = cur.find((x) => x && typeof x === 'object' && (x as { id?: unknown }).id === seg);
    if (byId) return byId;
    return /^\d+$/.test(seg) ? cur[Number(seg)] : undefined;
  }
  return cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[seg] : undefined;
}

// ---------- Rich text ⇄ XLIFF inline placeholders ----------

const VOID = new Set(['br', 'img', 'hr', 'wbr', 'input', 'col', 'source', 'track']);
type Tok = { t: 'text'; s: string } | { t: 'open'; name: string; raw: string } | { t: 'close'; name: string; raw: string } | { t: 'void'; name: string; raw: string };

function tokenize(html: string): Tok[] {
  const out: Tok[] = [];
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|<!--[\s\S]*?-->/g;
  let last = 0;
  for (let m: RegExpExecArray | null; (m = re.exec(html)); ) {
    if (m.index > last) out.push({ t: 'text', s: html.slice(last, m.index) });
    last = re.lastIndex;
    if (!m[2]) continue; // comment
    const name = m[2].toLowerCase();
    if (m[1]) out.push({ t: 'close', name, raw: m[0] });
    else if (m[4] || VOID.has(name)) out.push({ t: 'void', name, raw: m[0] });
    else out.push({ t: 'open', name, raw: m[0] });
  }
  if (last < html.length) out.push({ t: 'text', s: html.slice(last) });
  return out;
}

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '­', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    }
    return NAMED[e.toLowerCase()] ?? all;
  });
}
const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escXml(s).replace(/"/g, '&quot;');
const escHtml = escXml;

const CTYPE: Record<string, string> = { strong: 'bold', b: 'bold', em: 'italic', i: 'italic', u: 'underlined', a: 'link', br: 'lb', img: 'image' };
const ctype = (name: string) => CTYPE[name] ?? `x-html-${name}`;

/** Tags of a rich-text field by placeholder id: a pair for `<g>`, one tag for `<x>`. */
type TagMap = Map<string, { open: string; close?: string }>;

/** Rich text as XLIFF inline content, and the tags behind each placeholder. */
export function htmlToInline(html: string): { xml: string; tags: TagMap } {
  const toks = tokenize(html);
  // Pair opening and closing tags; anything unpaired becomes a single placeholder.
  const partner = new Map<number, number>();
  const stack: number[] = [];
  toks.forEach((tk, i) => {
    if (tk.t === 'open') stack.push(i);
    else if (tk.t === 'close') {
      const at = stack.map((j) => (toks[j] as { name: string }).name).lastIndexOf(tk.name);
      if (at >= 0) {
        const j = stack[at];
        stack.length = at;
        partner.set(j, i);
        partner.set(i, j);
      }
    }
  });
  const tags: TagMap = new Map();
  const idOf = new Map<number, string>();
  let next = 1;
  let xml = '';
  toks.forEach((tk, i) => {
    if (tk.t === 'text') xml += escXml(decodeEntities(tk.s));
    else if (tk.t === 'open' && partner.has(i)) {
      const id = String(next++);
      idOf.set(i, id);
      tags.set(id, { open: tk.raw, close: (toks[partner.get(i)!] as { raw: string }).raw });
      xml += `<g id="${id}" ctype="${ctype(tk.name)}">`;
    } else if (tk.t === 'close' && partner.has(i)) xml += '</g>';
    else {
      const id = String(next++);
      tags.set(id, { open: tk.raw });
      xml += `<x id="${id}" ctype="${ctype(tk.name)}"/>`;
    }
  });
  return { xml, tags };
}

/** Plain text of rich text (to compare a unit's source with the course now). */
export const htmlText = (html: string) =>
  decodeEntities(tokenize(html).map((t) => (t.t === 'text' ? t.s : '')).join(''))
    .replace(/\s+/g, ' ')
    .trim();

// ---------- Writing ----------

export interface XliffOptions {
  targetLanguage: string;
}

export const xliffOriginal = (courseId: string) => `scompose:course:${courseId}`;
/** Originals written under earlier names (Scoob, SCOmposer); files sent out for translation then still apply. */
const oldXliffOriginals = (courseId: string) => [`scoob:course:${courseId}`, `scomposer:course:${courseId}`];

/** The course's text as an XLIFF 1.2 document, ready for a translation tool. */
export function buildXliff(course: Course, { targetLanguage }: XliffOptions): string {
  const units = extractUnits(course);
  const body = units
    .map((u) => {
      const source = u.html ? htmlToInline(u.source).xml : escXml(u.source);
      const note = u.context === 'course' ? 'Course title' : u.context === 'lesson' || u.context === 'section' ? u.context[0].toUpperCase() + u.context.slice(1) : `Block or question type: ${u.context}`;
      const extra = u.key === 'text' && u.context === 'blanks' ? ' Words between *asterisks* are the answers: keep the asterisks around the translated answers.' : '';
      return `   <trans-unit id="${escAttr(u.id)}" resname="${escAttr(u.key)}" xml:space="preserve"${u.html ? ' datatype="html"' : ''}>\n    <source>${source}</source>\n    <note>${escXml(note + '.' + extra)}</note>\n   </trans-unit>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<xliff version="1.2" xmlns="urn:oasis:names:tc:xliff:document:1.2">
 <file original="${escAttr(xliffOriginal(course.id))}" source-language="${escAttr(course.language)}" target-language="${escAttr(targetLanguage)}" datatype="plaintext" product-name="Scompose">
  <header>
   <tool tool-id="scompose" tool-name="Scompose"/>
   <note>${escXml(`Course: ${course.title}. Keep the placeholder tags (g and x) around the words they belong to.`)}</note>
  </header>
  <body>
${body}
  </body>
 </file>
</xliff>
`;
}

// ---------- Reading ----------

export class XliffError extends Error {}

type XElement = { name: string; attrs: Record<string, string>; children: XNode[] };
type XNode = XElement | string;

const XML_ENT: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const unescXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (all, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    }
    return XML_ENT[e.toLowerCase()] ?? all;
  });

/** A small XML parser: elements (namespace prefixes dropped), attributes, text and CDATA. Enough for XLIFF. */
export function parseXml(xml: string): XNode {
  const src = xml.replace(/^﻿/, '');
  const root: { name: string; attrs: Record<string, string>; children: XNode[] } = { name: '#document', attrs: {}, children: [] };
  const stack = [root];
  const re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>|<\/\s*([^\s>]+)\s*>|<([^\s/>]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|(<)/g;
  for (let m: RegExpExecArray | null; (m = re.exec(src)); ) {
    const top = stack[stack.length - 1];
    if (m[1] != null) top.children.push(m[1]);
    else if (m[2]) {
      const name = m[2].split(':').pop()!;
      if (stack.length < 2 || top.name !== name) throw new XliffError('not-xml');
      stack.pop();
    } else if (m[3]) {
      const attrs: Record<string, string> = {};
      for (const a of m[4].matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unescXml(a[2] ?? a[3] ?? '');
      const el = { name: m[3].split(':').pop()!, attrs, children: [] as XNode[] };
      top.children.push(el);
      if (!m[5]) stack.push(el);
    } else if (m[6] != null) top.children.push(unescXml(m[6]));
    else if (m[7]) throw new XliffError('not-xml');
  }
  if (stack.length !== 1) throw new XliffError('not-xml');
  return root;
}

const elems = (n: XNode, name?: string) => (typeof n === 'string' ? [] : n.children.filter((c): c is Exclude<XNode, string> => typeof c !== 'string' && (!name || c.name === name)));
const textOf = (n: XNode): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));

export interface ParsedXliff {
  original: string;
  sourceLanguage: string;
  targetLanguage: string;
  units: { id: string; source: XElement | null; target: XElement | null }[];
}

export function parseXliff(xml: string): ParsedXliff {
  let doc: XNode;
  try {
    doc = parseXml(xml);
  } catch {
    throw new XliffError('not-xliff');
  }
  const root = elems(doc).find((e) => e.name === 'xliff');
  if (!root) throw new XliffError('not-xliff');
  if (!String(root.attrs.version ?? '').startsWith('1.')) throw new XliffError('unsupported-version');
  const file = elems(root, 'file')[0];
  if (!file) throw new XliffError('not-xliff');
  const units: ParsedXliff['units'] = [];
  const collect = (n: XNode) => {
    for (const e of elems(n)) {
      if (e.name === 'trans-unit') units.push({ id: e.attrs.id ?? '', source: elems(e, 'source')[0] ?? null, target: elems(e, 'target')[0] ?? null });
      else if (e.name === 'body' || e.name === 'group') collect(e);
    }
  };
  for (const f of elems(root, 'file')) collect(f);
  return { original: file.attrs.original ?? '', sourceLanguage: file.attrs['source-language'] ?? '', targetLanguage: file.attrs['target-language'] ?? '', units };
}

/** Turns a target's inline content back into the course's rich text, with the course's own tags. */
function inlineToHtml(n: XNode, tags: TagMap): string {
  if (typeof n === 'string') return escHtml(n);
  const inner = () => n.children.map((c) => inlineToHtml(c, tags)).join('');
  const tag = n.attrs.id != null ? tags.get(n.attrs.id) : undefined;
  if (n.name === 'g') return tag?.close ? tag.open + inner() + tag.close : inner();
  if (n.name === 'x') return tag && !tag.close ? tag.open : '';
  // bx/ex/bpt/ept/ph/it hold native code from other tools; never trust it as markup.
  if (['bx', 'ex', 'bpt', 'ept', 'ph', 'it'].includes(n.name)) return '';
  return inner(); // mrk (segments) and anything unknown: keep the text
}

export interface ApplyResult {
  course: Course;
  /** units with a translation that was applied */
  translated: number;
  /** text in the course with no translation in the file (kept as it was) */
  untranslated: number;
  /** translations for text that is no longer in the course */
  skipped: number;
  /** applied, but the course's text changed after the file was exported */
  changed: number;
  /** the target language, if the course can use it (da or en) */
  language: 'da' | 'en' | null;
}

/**
 * Applies a translated XLIFF to a course document (a copy: the input is not changed).
 * `sourceCourseId` is the course the file was exported from; it may differ from `course.id` when the
 * translation is applied to a duplicate.
 */
export function applyXliff(course: Course, parsed: ParsedXliff, sourceCourseId: string = course.id): ApplyResult {
  if (parsed.original !== xliffOriginal(sourceCourseId) && !oldXliffOriginals(sourceCourseId).includes(parsed.original)) throw new XliffError('other-course');
  const next = structuredClone(course) as Course;
  const current = new Map(extractUnits(course).map((u) => [u.id, u]));
  const done = new Set<string>();
  let translated = 0;
  let skipped = 0;
  let changed = 0;
  for (const u of parsed.units) {
    if (!u.target || !textOf(u.target).trim()) continue;
    const cur = current.get(u.id);
    if (!cur) {
      skipped++;
      continue;
    }
    const value = cur.html ? inlineToHtml({ ...(u.target as Exclude<XNode, string>), name: '#target' }, htmlToInline(cur.source).tags) : textOf(u.target);
    if (!setAtPath(next, u.id, value)) {
      skipped++;
      continue;
    }
    if (u.source && textOf(u.source).replace(/\s+/g, ' ').trim() !== (cur.html ? htmlText(cur.source) : cur.source.replace(/\s+/g, ' ').trim())) changed++;
    done.add(u.id);
    translated++;
  }
  const lang = parsed.targetLanguage.toLowerCase().split(/[-_]/)[0];
  const language = lang === 'da' || lang === 'en' ? lang : null;
  if (language) next.language = language;
  return { course: next, translated, untranslated: [...current.keys()].filter((id) => !done.has(id)).length, skipped, changed, language };
}
