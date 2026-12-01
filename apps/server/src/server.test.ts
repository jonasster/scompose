import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import type { Hono } from 'hono';
import { DEFAULT_BRAND, parseBrand, type OrgBrand } from '@scompose/schema';
import { buildApp } from './app';
import { hashPassword } from './auth';
import { users } from './db';
import { openDb } from './db-node';
import type { AppEnv, RuntimeConfig } from './env';
import { nodeDeps } from './node-deps';
import { localStorage } from './storage-node';

let app: Hono<AppEnv>;
let tmp: string;
let cookie = '';
const TEST_PASSWORD = 'test-password-123';

beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-test-'));
  const db = await openDb(':memory:');
  await db.insert(users).values({
    id: 'u1',
    email: 'author@example.test',
    name: 'Test Author',
    role: 'author',
    passwordHash: await hashPassword(TEST_PASSWORD),
    createdAt: Date.now(),
  });
  await db.insert(users).values({
    id: 'u2',
    email: 'admin@example.test',
    name: 'Test Admin',
    role: 'admin',
    passwordHash: await hashPassword(TEST_PASSWORD),
    createdAt: Date.now(),
  });
  // Small part size limits so the multipart path is exercised with tiny files.
  const deps = nodeDeps(db, localStorage(tmp), { singleUploadBytes: 64 });
  app = buildApp(async (c, next) => {
    c.set('db', deps.db);
    c.set('storage', deps.storage);
    c.set('assets', deps.assets);
    c.set('config', deps.config);
    await next();
  });
});

afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

interface InjectOptions {
  method: string;
  url: string;
  headers?: Record<string, string>;
  payload?: unknown;
}

/** A small stand-in for Fastify's inject() on top of Hono's app.request(). */
async function inject({ method, url, headers = {}, payload }: InjectOptions) {
  const h = new Headers(headers);
  let body: BodyInit | undefined;
  if (payload instanceof Uint8Array) {
    body = payload as Uint8Array<ArrayBuffer>;
    h.set('content-length', String(payload.byteLength));
  } else if (payload !== undefined) {
    body = JSON.stringify(payload);
    h.set('content-type', 'application/json');
  }
  const res = await app.request(url, { method, headers: h, body });
  const raw = new Uint8Array(await res.arrayBuffer());
  const text = new TextDecoder().decode(raw);
  return {
    statusCode: res.status,
    headers: Object.fromEntries(res.headers.entries()) as Record<string, string>,
    rawPayload: raw,
    json: () => JSON.parse(text),
    cookies: res.headers.getSetCookie().map((c) => {
      const [pair, ...attrs] = c.split(';').map((s) => s.trim());
      const [name, value] = pair.split('=');
      return { name, value, httpOnly: attrs.some((a) => a.toLowerCase() === 'httponly') };
    }),
  };
}

/** Uploads a small file in one request, as the editor does. */
const upload = (courseId: string, filename: string, mime: string, data: Uint8Array, c = cookie) =>
  inject({ method: 'POST', url: `/api/courses/${courseId}/media?name=${encodeURIComponent(filename)}`, headers: { cookie: c, 'content-type': mime }, payload: data });

describe('server', () => {
  it('rejects bad login and anonymous access', async () => {
    const bad = await inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'author@example.test', password: 'nope' } });
    expect(bad.statusCode).toBe(401);
    const anon = await inject({ method: 'GET', url: '/api/courses' });
    expect(anon.statusCode).toBe(401);
  });

  it('logs in', async () => {
    const res = await inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'author@example.test', password: TEST_PASSWORD } });
    expect(res.statusCode).toBe(200);
    const c = res.cookies.find((x) => x.name === 'sb_session');
    expect(c?.httpOnly).toBe(true);
    cookie = `sb_session=${c!.value}`;
  });

  it('creates, saves, uploads media and exports both SCORM versions', async () => {
    const created = await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Sikkerhed på laboratoriet' } });
    expect(created.statusCode).toBe(200);
    const { id } = created.json();

    const got = await inject({ method: 'GET', url: `/api/courses/${id}`, headers: { cookie } });
    const { doc, revision } = got.json();
    expect(doc.title).toBe('Sikkerhed på laboratoriet');

    const png = new Uint8Array(Buffer.from('89504e470d0a1a0a', 'hex'));
    const up = await upload(id, 'pic.png', 'image/png', png);
    expect(up.statusCode).toBe(200);
    const { ref, id: mediaId } = up.json();

    const served = await inject({ method: 'GET', url: `/api/media/${mediaId}`, headers: { cookie } });
    expect(served.statusCode).toBe(200);
    expect(served.headers['content-type']).toContain('image/png');

    doc.outline[0].blocks.push({ id: 'img1', type: 'image', variant: 'centered', src: ref, alt: 'Billede', decorative: false, caption: '', html: '' });
    const saved = await inject({ method: 'PUT', url: `/api/courses/${id}`, headers: { cookie }, payload: { revision, doc } });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().revision).toBe(revision + 1);

    const stale = await inject({ method: 'PUT', url: `/api/courses/${id}`, headers: { cookie }, payload: { revision, doc } });
    expect(stale.statusCode).toBe(409);

    const invalid = await inject({
      method: 'PUT',
      url: `/api/courses/${id}`,
      headers: { cookie },
      payload: { revision: revision + 1, doc: { ...doc, outline: [{ kind: 'bogus' }] } },
    });
    expect(invalid.statusCode).toBe(422);

    for (const version of ['1.2', '2004']) {
      const exp = await inject({ method: 'GET', url: `/api/courses/${id}/export?version=${version}`, headers: { cookie } });
      if (exp.statusCode === 500) {
        // player bundle not built in this environment
        expect(exp.json().error).toContain('build:player');
        continue;
      }
      expect(exp.statusCode).toBe(200);
      expect(exp.headers['content-disposition']).toContain('sikkerhed-paa-laboratoriet');
      const zip = await JSZip.loadAsync(exp.rawPayload);
      const manifest = await zip.file('imsmanifest.xml')!.async('string');
      expect(manifest).toContain(version === '1.2' ? '<schemaversion>1.2</schemaversion>' : '2004 4th Edition');
      expect(zip.file(`media/${mediaId}.png`)).toBeTruthy();
      // default fonts (Barlow Black headings, Geist body, Barlow labels) are embedded, nothing else
      const fontCss = await zip.file('assets/fonts.css')!.async('string');
      expect(fontCss).toContain("font-family: 'Geist Variable'");
      expect(fontCss).toContain('font-weight: 900');
      expect(fontCss).not.toContain('Inter');
      expect(fontCss).not.toContain('Barlow Condensed');
      expect(zip.file('assets/fonts/barlow-latin-900-normal.woff2')).toBeTruthy();
      expect(zip.file('assets/fonts/barlow-latin-400-normal.woff2')).toBeTruthy();
    }

    // Media library: alt text is stored with the file, and files in use cannot be deleted.
    const patched = await inject({ method: 'PATCH', url: `/api/courses/${id}/media/${mediaId}`, headers: { cookie }, payload: { alt: 'Sikkerhedsbriller' } });
    expect(patched.statusCode).toBe(200);
    const list = await inject({ method: 'GET', url: `/api/courses/${id}/media`, headers: { cookie } });
    expect(list.json().media[0].alt).toBe('Sikkerhedsbriller');
    const inUse = await inject({ method: 'DELETE', url: `/api/courses/${id}/media/${mediaId}`, headers: { cookie } });
    expect(inUse.statusCode).toBe(409);

    const up2 = await upload(id, 'unused.png', 'image/png', png);
    const unusedId = up2.json().id;
    const del = await inject({ method: 'DELETE', url: `/api/courses/${id}/media/${unusedId}`, headers: { cookie } });
    expect(del.statusCode).toBe(200);
    const gone = await inject({ method: 'GET', url: `/api/media/${unusedId}`, headers: { cookie } });
    expect(gone.statusCode).toBe(404);
  });

  it('saves blocks to the library and inserts them into another course with their media', async () => {
    const mk = async (title: string) => (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title } })).json().id as string;
    const source = await mk('Kilde');
    const target = await mk('Mål');
    const up = (await upload(source, 'pic.png', 'image/png', new Uint8Array(Buffer.from('89504e470d0a1a0a', 'hex')))).json();
    const block = { id: 'b1', type: 'image', variant: 'centered', src: up.ref, alt: 'Billede', decorative: false, caption: '', html: '' };

    const saved = await inject({ method: 'POST', url: '/api/library', headers: { cookie }, payload: { title: 'Mit billede', scope: 'personal', sourceCourseId: source, payload: { kind: 'blocks', blocks: [block] } } });
    expect(saved.statusCode).toBe(200);
    const list = (await inject({ method: 'GET', url: '/api/library', headers: { cookie } })).json().items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: 'Mit billede', kind: 'blocks', count: 1, types: ['image'], mine: true });

    const ins = await inject({ method: 'POST', url: `/api/courses/${target}/library/${saved.json().id}`, headers: { cookie } });
    expect(ins.statusCode).toBe(200);
    const [inserted] = ins.json().blocks;
    expect(inserted.id).not.toBe('b1');
    expect(inserted.src).not.toBe(up.ref);
    const targetMedia = (await inject({ method: 'GET', url: `/api/courses/${target}/media`, headers: { cookie } })).json().media;
    expect(targetMedia.map((m: { ref: string }) => m.ref)).toContain(inserted.src);

    // Copy a block straight into another course: appended to a new lesson, media copied.
    const copied = await inject({ method: 'POST', url: `/api/courses/${target}/import-blocks`, headers: { cookie }, payload: { sourceCourseId: source, blocks: [block], newLessonTitle: 'Fra kilde' } });
    expect(copied.statusCode).toBe(200);
    const doc = (await inject({ method: 'GET', url: `/api/courses/${target}`, headers: { cookie } })).json().doc;
    const lesson = doc.outline.find((l: { id: string }) => l.id === copied.json().lessonId);
    expect(lesson.title).toBe('Fra kilde');
    expect(lesson.blocks[0].src).not.toBe(up.ref);

    const del = await inject({ method: 'DELETE', url: `/api/library/${saved.json().id}`, headers: { cookie } });
    expect(del.statusCode).toBe(200);
    expect((await inject({ method: 'GET', url: '/api/library', headers: { cookie } })).json().items).toHaveLength(0);
  });

  it('duplicates a course with its own copies of the files', async () => {
    const created = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Original', language: 'en' } })).json();
    const { doc, revision } = (await inject({ method: 'GET', url: `/api/courses/${created.id}`, headers: { cookie } })).json();
    const up = (await upload(created.id, 'pic.png', 'image/png', new Uint8Array(Buffer.from('89504e470d0a1a0a', 'hex')))).json();
    doc.outline[0].blocks.push({ id: 'img1', type: 'image', variant: 'centered', src: up.ref, alt: 'Picture', decorative: false, caption: '', html: '' });
    await inject({ method: 'PUT', url: `/api/courses/${created.id}`, headers: { cookie }, payload: { revision, doc } });

    const dup = await inject({ method: 'POST', url: `/api/courses/${created.id}/duplicate`, headers: { cookie } });
    expect(dup.statusCode).toBe(200);
    const copy = (await inject({ method: 'GET', url: `/api/courses/${dup.json().id}`, headers: { cookie } })).json().doc;
    expect(copy.title).toBe('Original (copy)');
    const src = copy.outline[0].blocks.at(-1).src;
    expect(src).not.toBe(up.ref);
    const copyMedia = (await inject({ method: 'GET', url: `/api/courses/${dup.json().id}/media`, headers: { cookie } })).json().media;
    expect(copyMedia.map((m: { ref: string }) => m.ref)).toEqual([src]);

    // The course list carries each course's look, for its card.
    const listed = (await inject({ method: 'GET', url: '/api/courses', headers: { cookie } })).json().courses.find((x: { id: string }) => x.id === created.id);
    expect(listed.look).toMatchObject({ style: 'campus', mode: null });
    expect(listed.look.accent).toMatch(/^#[0-9a-f]{6}$/i);
    expect(listed.doc).toBeUndefined();
  });

  it('downloads a course file with the course and the files it uses', async () => {
    const created = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Til flytning' } })).json();
    const { doc, revision } = (await inject({ method: 'GET', url: `/api/courses/${created.id}`, headers: { cookie } })).json();
    const png = new Uint8Array(Buffer.from('89504e470d0a1a0a', 'hex'));
    const up = (await upload(created.id, 'pic.png', 'image/png', png)).json();
    await inject({ method: 'PATCH', url: `/api/courses/${created.id}/media/${up.id}`, headers: { cookie }, payload: { alt: 'Briller' } });
    await upload(created.id, 'unused.png', 'image/png', png);
    doc.outline[0].blocks.push({ id: 'img1', type: 'image', variant: 'centered', src: up.ref, alt: 'Briller', decorative: false, caption: '', html: '' });
    await inject({ method: 'PUT', url: `/api/courses/${created.id}`, headers: { cookie }, payload: { revision, doc } });

    const res = await inject({ method: 'GET', url: `/api/courses/${created.id}/course-file`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-disposition']).toContain('til-flytning.scompose.zip');
    const zip = await JSZip.loadAsync(res.rawPayload);
    const manifest = JSON.parse(await zip.file('course.json')!.async('string'));
    expect(manifest).toMatchObject({ format: 'scompose-course', version: 1, course: { id: created.id, title: 'Til flytning' } });
    expect(manifest.media).toEqual([{ id: up.id, filename: 'pic.png', mime: 'image/png', ext: 'png', size: png.byteLength, alt: 'Briller' }]);
    expect(new Uint8Array(await zip.file(`media/${up.id}.png`)!.async('uint8array'))).toEqual(png);
    expect(Object.keys(zip.files).filter((f) => f.startsWith('media/'))).toHaveLength(1);

    const anon = await inject({ method: 'GET', url: `/api/courses/${created.id}/course-file` });
    expect(anon.statusCode).toBe(401);
  });

  it('locks the theme to the brand when an admin turns the lock on', async () => {
    const login = await inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'admin@example.test', password: TEST_PASSWORD } });
    const adminCookie = String(login.headers['set-cookie']).split(';')[0];
    expect((await inject({ method: 'PUT', url: '/api/settings/brand', headers: { cookie }, payload: { locked: true, allowLight: false } })).statusCode).toBe(403);
    expect((await inject({ method: 'PUT', url: '/api/settings/brand', headers: { cookie: adminCookie }, payload: { locked: true, allowLight: false } })).statusCode).toBe(200);
    expect((await inject({ method: 'GET', url: '/api/settings/brand', headers: { cookie } })).json()).toEqual({ locked: true, allowLight: false });

    const id = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Brand' } })).json().id;
    const got = (await inject({ method: 'GET', url: `/api/courses/${id}`, headers: { cookie } })).json();
    const save = (doc: unknown, revision: number) => inject({ method: 'PUT', url: `/api/courses/${id}`, headers: { cookie }, payload: { revision, doc } });
    const offBrand = await save({ ...got.doc, theme: { ...got.doc.theme, accent: '#ff0000' } }, got.revision);
    expect(offBrand.statusCode).toBe(422);
    expect(offBrand.json().brand).toEqual(['accent']);
    const lightColour = await save({ ...got.doc, theme: { ...got.doc.theme, accent: '#f59e0b' } }, got.revision);
    expect(lightColour.statusCode).toBe(422);
    const onBrand = await save({ ...got.doc, theme: { ...got.doc.theme, accent: '#0f766e' } }, got.revision);
    expect(onBrand.statusCode).toBe(200);

    await inject({ method: 'PUT', url: '/api/settings/brand', headers: { cookie: adminCookie }, payload: { locked: false, allowLight: false } });
  });

  it('keeps versions, locks editing to one person and restores', async () => {
    const login = await inject({ method: 'POST', url: '/api/auth/login', payload: { email: 'admin@example.test', password: TEST_PASSWORD } });
    const adminCookie = String(login.headers['set-cookie']).split(';')[0];
    const id = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Versioner' } })).json().id;
    const get = async () => (await inject({ method: 'GET', url: `/api/courses/${id}`, headers: { cookie } })).json();
    const save = (c: string, doc: unknown, revision: number) => inject({ method: 'PUT', url: `/api/courses/${id}`, headers: { cookie: c }, payload: { revision, doc } });

    // First save keeps the starting state as an automatic version.
    let got = await get();
    expect((await save(cookie, { ...got.doc, title: 'Versioner 2' }, got.revision)).statusCode).toBe(200);
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/versions`, headers: { cookie }, payload: { label: 'Før review' } })).statusCode).toBe(200);
    const versions = (await inject({ method: 'GET', url: `/api/courses/${id}/versions`, headers: { cookie } })).json().versions;
    expect(versions.map((v: { label: string }) => v.label)).toEqual(['Før review', 'auto']);
    expect(versions[0].createdByName).toBe('Test Author');

    // The author holds the lock: the admin cannot save or take it without force.
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: { cookie } })).statusCode).toBe(200);
    got = await get();
    const blocked = await save(adminCookie, { ...got.doc, title: 'Admin' }, got.revision);
    expect(blocked.statusCode).toBe(423);
    expect(blocked.json().lockedBy).toBe('Test Author');
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: { cookie: adminCookie } })).statusCode).toBe(423);
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: { cookie: adminCookie }, payload: { force: true } })).statusCode).toBe(200);
    expect((await save(cookie, { ...got.doc, title: 'Author' }, got.revision)).statusCode).toBe(423);
    await inject({ method: 'DELETE', url: `/api/courses/${id}/lock`, headers: { cookie: adminCookie } });

    // Restore the automatic version: title goes back and the state before is kept.
    const auto = versions.find((v: { label: string }) => v.label === 'auto');
    const restored = await inject({ method: 'POST', url: `/api/courses/${id}/versions/${auto.id}/restore`, headers: { cookie }, payload: { revision: got.revision } });
    expect(restored.statusCode).toBe(200);
    expect(restored.json().doc.title).toBe('Versioner');
    expect((await get()).revision).toBe(got.revision + 1);
    const after = (await inject({ method: 'GET', url: `/api/courses/${id}/versions`, headers: { cookie } })).json().versions;
    expect(after[0].label).toBe('before-restore');
  });

  it('keeps the edit lock to one tab when the same author opens the course twice', async () => {
    const id = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'To faner' } })).json().id;
    const tab = (t: string) => ({ cookie, 'x-editor-tab': t });
    const doc = (await inject({ method: 'GET', url: `/api/courses/${id}`, headers: { cookie } })).json();
    const save = (t: string, title: string, revision: number) =>
      inject({ method: 'PUT', url: `/api/courses/${id}`, headers: tab(t), payload: { revision, doc: { ...doc.doc, title } } });

    // Tab A takes the lock; tab B of the same author is told it's open in another tab.
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: tab('tab-a') })).statusCode).toBe(200);
    const other = await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: tab('tab-b') });
    expect(other.statusCode).toBe(423);
    expect(other.json()).toMatchObject({ sameUser: true, lockedBy: 'Test Author' });
    expect((await save('tab-b', 'B', doc.revision)).statusCode).toBe(423);
    expect((await save('tab-a', 'A', doc.revision)).statusCode).toBe(200);

    // Closing tab B must not release tab A's lock.
    await inject({ method: 'DELETE', url: `/api/courses/${id}/lock`, headers: tab('tab-b') });
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: tab('tab-b') })).statusCode).toBe(423);

    // Tab B takes over; now tab A is the one locked out. Requests without a tab id still count as the author.
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: tab('tab-b'), payload: { force: true } })).statusCode).toBe(200);
    expect((await save('tab-a', 'A2', doc.revision + 1)).statusCode).toBe(423);
    expect((await inject({ method: 'PUT', url: `/api/courses/${id}`, headers: { cookie }, payload: { revision: doc.revision + 1, doc: { ...doc.doc, title: 'Script' } } })).statusCode).toBe(200);
    await inject({ method: 'DELETE', url: `/api/courses/${id}/lock`, headers: tab('tab-b') });
    expect((await inject({ method: 'POST', url: `/api/courses/${id}/lock`, headers: tab('tab-a') })).statusCode).toBe(200);
  });

  it('lets reviewers with a link read the course and comment', async () => {
    const id = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Review' } })).json().id;
    const doc = (await inject({ method: 'GET', url: `/api/courses/${id}`, headers: { cookie } })).json().doc;
    const lessonId = doc.outline[0].id;
    const link = (await inject({ method: 'POST', url: `/api/courses/${id}/review-links`, headers: { cookie }, payload: { days: 7 } })).json();
    expect(link.token).toMatch(/^[A-Za-z0-9_-]{20,}$/);

    const open = await inject({ method: 'GET', url: `/api/review/${link.token}` });
    expect(open.statusCode).toBe(200);
    expect(open.json().doc.title).toBe('Review');
    expect((await inject({ method: 'POST', url: `/api/review/${link.token}/comments`, payload: { lessonId, body: 'Uden navn' } })).statusCode).toBe(400);
    const posted = await inject({ method: 'POST', url: `/api/review/${link.token}/comments`, payload: { name: 'Anne Anmelder', lessonId, blockId: 'x1', body: 'Stavefejl i overskriften' } });
    expect(posted.statusCode).toBe(200);

    // The author sees it, replies and resolves it.
    const reply = await inject({ method: 'POST', url: `/api/courses/${id}/comments`, headers: { cookie }, payload: { lessonId, blockId: 'x1', parentId: posted.json().id, body: 'Rettet' } });
    expect(reply.statusCode).toBe(200);
    expect((await inject({ method: 'PATCH', url: `/api/courses/${id}/comments/${posted.json().id}`, headers: { cookie }, payload: { resolved: true } })).statusCode).toBe(200);
    const list = (await inject({ method: 'GET', url: `/api/courses/${id}/comments`, headers: { cookie } })).json().comments;
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ authorName: 'Anne Anmelder', blockId: 'x1' });
    expect(list[0].resolvedAt).toBeTruthy();
    expect(list[1]).toMatchObject({ authorName: 'Test Author', parentId: posted.json().id });

    // A revoked link stops working, and reviewers cannot reach the author API.
    expect((await inject({ method: 'GET', url: `/api/courses/${id}/comments` })).statusCode).toBe(401);
    await inject({ method: 'DELETE', url: `/api/courses/${id}/review-links/${link.token}`, headers: { cookie } });
    expect((await inject({ method: 'GET', url: `/api/review/${link.token}` })).statusCode).toBe(404);
    expect((await inject({ method: 'GET', url: '/api/review/not-a-token' })).statusCode).toBe(404);

    // Deleting the first comment of a thread deletes its replies; a deleted comment is gone for good.
    expect((await inject({ method: 'DELETE', url: `/api/courses/${id}/comments/${posted.json().id}` })).statusCode).toBe(401);
    const del = await inject({ method: 'DELETE', url: `/api/courses/${id}/comments/${posted.json().id}`, headers: { cookie } });
    expect(del.json()).toMatchObject({ ok: true, deleted: 2 });
    expect((await inject({ method: 'GET', url: `/api/courses/${id}/comments`, headers: { cookie } })).json().comments).toHaveLength(0);
    expect((await inject({ method: 'DELETE', url: `/api/courses/${id}/comments/${posted.json().id}`, headers: { cookie } })).statusCode).toBe(404);
  });

  it('uploads big files in parts and serves byte ranges', async () => {
    const id = (await inject({ method: 'POST', url: '/api/courses', headers: { cookie }, payload: { title: 'Video' } })).json().id;
    const data = new Uint8Array(200).map((_, i) => i);
    // Over the (test) single-request limit: refused, with a hint to send parts.
    const tooBig = await upload(id, 'clip.mp4', 'video/mp4', data);
    expect(tooBig.statusCode).toBe(413);

    const start = await inject({ method: 'POST', url: `/api/courses/${id}/uploads`, headers: { cookie }, payload: { filename: 'clip.mp4', mime: 'video/mp4', size: data.length } });
    expect(start.statusCode).toBe(200);
    const { uploadId } = start.json();
    const parts = [];
    for (const [n, chunk] of [data.slice(0, 120), data.slice(120)].entries()) {
      const res = await inject({ method: 'PUT', url: `/api/courses/${id}/uploads/${uploadId}/${n + 1}`, headers: { cookie }, payload: chunk });
      expect(res.statusCode).toBe(200);
      parts.push(res.json());
    }
    const done = await inject({ method: 'POST', url: `/api/courses/${id}/uploads/${uploadId}/complete`, headers: { cookie }, payload: { parts } });
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ mime: 'video/mp4', size: 200 });

    const mediaId = done.json().id;
    const whole = await inject({ method: 'GET', url: `/api/media/${mediaId}`, headers: { cookie } });
    expect(whole.rawPayload).toEqual(data);
    const range = await inject({ method: 'GET', url: `/api/media/${mediaId}`, headers: { cookie, range: 'bytes=10-19' } });
    expect(range.statusCode).toBe(206);
    expect(range.headers['content-range']).toBe('bytes 10-19/200');
    expect([...range.rawPayload]).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    const tail = await inject({ method: 'GET', url: `/api/media/${mediaId}`, headers: { cookie, range: 'bytes=-5' } });
    expect([...tail.rawPayload]).toEqual([195, 196, 197, 198, 199]);
    expect((await inject({ method: 'GET', url: `/api/media/${mediaId}`, headers: { cookie, range: 'bytes=500-' } })).statusCode).toBe(416);
    // Unsupported types are refused before anything is stored.
    expect((await upload(id, 'evil.html', 'text/html', new Uint8Array([60]))).statusCode).toBe(415);
  });

  it('changes passwords and slows down password guessing', async () => {
    const login = (email: string, password: string, ip = '203.0.113.9') =>
      inject({ method: 'POST', url: '/api/auth/login', headers: { 'cf-connecting-ip': ip }, payload: { email, password } });

    // Admin creates an author; there is no way to sign up without an admin.
    const admin = (await login('admin@example.test', TEST_PASSWORD)).cookies.find((c) => c.name === 'sb_session')!;
    const adminCookie = `sb_session=${admin.value}`;
    expect((await inject({ method: 'POST', url: '/api/users', headers: { cookie }, payload: { email: 'x@example.test', name: 'X', password: 'long-enough-1' } })).statusCode).toBe(403);
    const created = await inject({ method: 'POST', url: '/api/users', headers: { cookie: adminCookie }, payload: { email: 'new@example.test', name: 'Ny Forfatter', password: 'first-password-1' } });
    expect(created.statusCode).toBe(200);
    const newId = created.json().user.id;

    // The author changes their own password; the old one stops working.
    const s = (await login('new@example.test', 'first-password-1')).cookies.find((c) => c.name === 'sb_session')!;
    const own = `sb_session=${s.value}`;
    expect((await inject({ method: 'POST', url: '/api/auth/password', headers: { cookie: own }, payload: { current: 'wrong', next: 'second-password-2' } })).statusCode).toBe(403);
    expect((await inject({ method: 'POST', url: '/api/auth/password', headers: { cookie: own }, payload: { current: 'first-password-1', next: 'short' } })).statusCode).toBe(400);
    expect((await inject({ method: 'POST', url: '/api/auth/password', headers: { cookie: own }, payload: { current: 'first-password-1', next: 'second-password-2' } })).statusCode).toBe(200);
    expect((await login('new@example.test', 'first-password-1')).statusCode).toBe(401);
    expect((await login('new@example.test', 'second-password-2')).statusCode).toBe(200);

    // An admin resets it; the author's sessions end.
    expect((await inject({ method: 'PUT', url: `/api/users/${newId}/password`, headers: { cookie: adminCookie }, payload: { password: 'reset-by-admin-3' } })).statusCode).toBe(200);
    expect((await inject({ method: 'GET', url: '/api/auth/me', headers: { cookie: own } })).json().user).toBeNull();

    // Ten wrong passwords for one account lock it for a while, even with the right password.
    for (let i = 0; i < 10; i++) expect((await login('new@example.test', `guess-${i}`, '198.51.100.1')).statusCode).toBe(401);
    const blocked = await login('new@example.test', 'reset-by-admin-3', '198.51.100.2');
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    // Other accounts are not affected.
    expect((await login('admin@example.test', TEST_PASSWORD, '198.51.100.3')).statusCode).toBe(200);
  });

  it('blocks cross-origin writes', async () => {
    const res = await inject({
      method: 'POST',
      url: '/api/courses',
      headers: { cookie, origin: 'https://evil.example.com', host: 'localhost:3001' },
      payload: { title: 'x' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('site info for the landing page', () => {
  async function appWith(overrides: Partial<RuntimeConfig>) {
    const db = await openDb(':memory:');
    const deps = nodeDeps(db, localStorage(tmp), overrides);
    return buildApp(async (c, next) => {
      c.set('db', deps.db);
      c.set('storage', deps.storage);
      c.set('assets', deps.assets);
      c.set('config', deps.config);
      await next();
    });
  }

  async function siteWith(sourceUrl: string | undefined, brand?: OrgBrand) {
    const db = await openDb(':memory:');
    const deps = nodeDeps(db, localStorage(tmp), { sourceUrl, hubUrl: '', ...(brand ? { brand } : {}) });
    const site = buildApp(async (c, next) => {
      c.set('db', deps.db);
      c.set('storage', deps.storage);
      c.set('assets', deps.assets);
      c.set('config', deps.config);
      await next();
    });
    const res = await site.request('/api/site');
    return { status: res.status, body: (await res.json()) as { sourceUrl: string | null; brand: OrgBrand } };
  }

  it('is public and hides the source link when none is set', async () => {
    expect(await siteWith('')).toEqual({ status: 200, body: { sourceUrl: null, hubUrl: null, brand: DEFAULT_BRAND } });
  });

  it('passes on the server’s brand', async () => {
    const brand = parseBrand({ name: 'Example University', colors: [{ hex: '#123456', name: { da: 'Blå', en: 'Blue' } }] });
    expect((await siteWith('', brand)).body.brand).toEqual(brand);
  });

  it('passes on an https link to the source code', async () => {
    expect((await siteWith(' https://github.com/example/scompose ')).body.sourceUrl).toBe('https://github.com/example/scompose');
  });

  it('drops anything that is not an http(s) link', async () => {
    expect((await siteWith('javascript:alert(1)')).body.sourceUrl).toBeNull();
    expect((await siteWith('https://example.com/"><script>')).body.sourceUrl).toBeNull();
  });

  it('passes on the Toodls link, and drops one that is not http(s)', async () => {
    const site = async (hubUrl: string) => (await (await appWith({ hubUrl })).request('/api/site')).json() as Promise<{ hubUrl: string | null }>;
    expect((await site('https://toodls.dev/scompose/')).hubUrl).toBe('https://toodls.dev/scompose/');
    expect((await site('javascript:alert(1)')).hubUrl).toBeNull();
  });

  it('asks search engines to stay away only when NOINDEX is on', async () => {
    expect((await (await appWith({ noindex: true })).request('/api/site')).headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect((await (await appWith({ noindex: true })).request('/no-such-page')).headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect((await (await appWith({ noindex: false })).request('/api/site')).headers.get('X-Robots-Tag')).toBeNull();
  });
});
