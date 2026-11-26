import type { Context, Hono } from 'hono';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { collectMediaIds, newId } from '@scomposer/schema';
import { canEdit, courseRole } from '../access';
import { randomToken } from '../crypto';
import { courses, type Db, media, uploads } from '../db';
import type { AppEnv } from '../env';
import { param, readJson } from '../http';
import { parseRange } from '../storage';

/** Uploads we accept, by mime type → file extension used in the package. */
const ALLOWED: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'text/vtt': 'vtt',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};

function extFor(mime: string, filename: string): string | null {
  if (ALLOWED[mime]) return ALLOWED[mime];
  // Browsers often send .vtt as application/octet-stream
  if (/\.vtt$/i.test(filename)) return 'vtt';
  return null;
}

/** Large uploads are sent in parts of this size (R2 needs at least 5 MiB per part, except the last). */
export const PART_SIZE = 50 * 1024 * 1024;

type MediaRow = typeof media.$inferSelect;

/** Media rows by id, in chunks (D1 allows at most 100 bound parameters per query). */
export async function mediaByIds(db: Db, ids: string[]): Promise<MediaRow[]> {
  const out: MediaRow[] = [];
  for (let i = 0; i < ids.length; i += 90) out.push(...(await db.select().from(media).where(inArray(media.id, ids.slice(i, i + 90)))));
  return out;
}

/** Streams a stored file, honouring a single byte range (video seeking). */
export async function serveMedia(c: Context<AppEnv>, m: MediaRow, cacheControl: string) {
  const { storage } = c.var;
  const headers: Record<string, string> = {
    'Content-Type': m.mime,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
  };
  if (m.ext === 'svg') headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  const size = await storage.head(m.storageKey);
  if (size == null) return c.json({ error: 'File missing' }, 404);
  const range = parseRange(c.req.header('range'), size);
  if (range === 'invalid') return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${size}` } });
  const obj = await storage.get(m.storageKey, range ?? undefined);
  if (!obj) return c.json({ error: 'File missing' }, 404);
  if (!range) return new Response(obj.body, { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
  return new Response(obj.body, {
    status: 206,
    headers: { ...headers, 'Content-Length': String(range.length), 'Content-Range': `bytes ${range.offset}-${range.offset + range.length - 1}/${size}` },
  });
}

const StartUpload = z.object({ filename: z.string().min(1).max(255), mime: z.string().max(200), size: z.number().int().positive() });
const Complete = z.object({ parts: z.array(z.object({ partNumber: z.number().int().min(1).max(10000), etag: z.string().min(1) })).min(1) });

export function mediaRoutes(app: Hono<AppEnv>) {
  const mayEdit = async (c: Context<AppEnv>, courseId: string) => canEdit(await courseRole(c.var.db, c.var.user!, courseId));

  /** Upload a file in one request: the raw file is the body, its name in `?name=`. */
  app.post('/api/courses/:id/media', async (c) => {
    const { db, storage, config } = c.var;
    const courseId = param(c, 'id');
    if (!(await mayEdit(c, courseId))) return c.json({ error: 'Not allowed' }, 403);
    const filename = (c.req.query('name') ?? 'file').slice(0, 255);
    const mimeIn = (c.req.header('content-type') ?? '').split(';')[0].trim();
    const ext = extFor(mimeIn, filename);
    if (!ext) return c.json({ error: `File type not supported: ${mimeIn || 'unknown'}` }, 415);
    const size = Number(c.req.header('content-length'));
    if (!size) return c.json({ error: 'Content-Length is required' }, 411);
    if (size > config.singleUploadBytes) return c.json({ error: 'File is too large for one request; send it in parts', partSize: PART_SIZE }, 413);
    const body = c.req.raw.body;
    if (!body) return c.json({ error: 'No file' }, 400);

    const id = newId(12);
    const storageKey = `${courseId}/${id}.${ext}`;
    const mime = ext === 'vtt' ? 'text/vtt' : mimeIn;
    const stored = await storage.put(storageKey, body, { size, contentType: mime });
    await db.insert(media).values({ id, courseId, ownerId: c.var.user!.id, filename, mime, ext, size: stored, storageKey, createdAt: Date.now() });
    return c.json({ id, ref: `media:${id}`, mime, filename, size: stored });
  });

  // ---------- Large files, in parts ----------
  app.post('/api/courses/:id/uploads', async (c) => {
    const { db, storage, config } = c.var;
    const courseId = param(c, 'id');
    if (!(await mayEdit(c, courseId))) return c.json({ error: 'Not allowed' }, 403);
    const body = StartUpload.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid upload' }, 400);
    const ext = extFor(body.data.mime, body.data.filename);
    if (!ext) return c.json({ error: `File type not supported: ${body.data.mime || 'unknown'}` }, 415);
    if (body.data.size > config.maxUploadBytes) return c.json({ error: 'File is too large' }, 413);
    const mediaId = newId(12);
    const storageKey = `${courseId}/${mediaId}.${ext}`;
    const mime = ext === 'vtt' ? 'text/vtt' : body.data.mime;
    const storageUploadId = await storage.createMultipart(storageKey, mime);
    const id = randomToken(12);
    await db.insert(uploads).values({ id, courseId, ownerId: c.var.user!.id, storageKey, storageUploadId, mediaId, filename: body.data.filename, mime, ext, size: body.data.size, createdAt: Date.now() });
    return c.json({ uploadId: id, partSize: PART_SIZE });
  });

  const findUpload = async (c: Context<AppEnv>) => {
    const [u] = await c.var.db
      .select()
      .from(uploads)
      .where(and(eq(uploads.id, param(c, 'uid')), eq(uploads.courseId, param(c, 'id')), eq(uploads.ownerId, c.var.user!.id)));
    return u ?? null;
  };

  app.put('/api/courses/:id/uploads/:uid/:part', async (c) => {
    const u = await findUpload(c);
    if (!u) return c.json({ error: 'Upload not found' }, 404);
    const partNumber = Number(param(c, 'part'));
    const size = Number(c.req.header('content-length'));
    if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) return c.json({ error: 'Invalid part number' }, 400);
    if (!size || size > PART_SIZE) return c.json({ error: 'Invalid part size' }, 400);
    const body = c.req.raw.body;
    if (!body) return c.json({ error: 'No data' }, 400);
    const etag = await c.var.storage.uploadPart(u.storageKey, u.storageUploadId, partNumber, body, size);
    return c.json({ partNumber, etag });
  });

  app.post('/api/courses/:id/uploads/:uid/complete', async (c) => {
    const { db, storage } = c.var;
    const u = await findUpload(c);
    if (!u) return c.json({ error: 'Upload not found' }, 404);
    const body = Complete.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);
    const size = await storage.completeMultipart(u.storageKey, u.storageUploadId, body.data.parts);
    await db.insert(media).values({ id: u.mediaId, courseId: u.courseId, ownerId: u.ownerId, filename: u.filename, mime: u.mime, ext: u.ext, size, storageKey: u.storageKey, createdAt: Date.now() });
    await db.delete(uploads).where(eq(uploads.id, u.id));
    return c.json({ id: u.mediaId, ref: `media:${u.mediaId}`, mime: u.mime, filename: u.filename, size });
  });

  app.delete('/api/courses/:id/uploads/:uid', async (c) => {
    const u = await findUpload(c);
    if (!u) return c.json({ ok: true });
    await c.var.storage.abortMultipart(u.storageKey, u.storageUploadId).catch(() => undefined);
    await c.var.db.delete(uploads).where(eq(uploads.id, u.id));
    return c.json({ ok: true });
  });

  app.get('/api/courses/:id/media', async (c) => {
    const { db } = c.var;
    const courseId = param(c, 'id');
    if (!(await courseRole(db, c.var.user!, courseId))) return c.json({ error: 'Course not found' }, 404);
    const rows = await db
      .select({ id: media.id, filename: media.filename, mime: media.mime, size: media.size, createdAt: media.createdAt, alt: media.alt })
      .from(media)
      .where(eq(media.courseId, courseId));
    return c.json({ media: rows.map((m) => ({ ...m, ref: `media:${m.id}` })) });
  });

  /** Rename a file or set its alt text. */
  app.patch('/api/courses/:id/media/:mediaId', async (c) => {
    const { db } = c.var;
    const courseId = param(c, 'id');
    if (!(await mayEdit(c, courseId))) return c.json({ error: 'Not allowed' }, 403);
    const raw = ((await readJson(c)) ?? {}) as { alt?: unknown; filename?: unknown };
    const patch: { alt?: string; filename?: string } = {};
    if (typeof raw.alt === 'string') patch.alt = raw.alt.slice(0, 500);
    if (typeof raw.filename === 'string' && raw.filename.trim()) patch.filename = raw.filename.trim().slice(0, 255);
    if (!Object.keys(patch).length) return c.json({ error: 'Nothing to change' }, 400);
    const res = await db.update(media).set(patch).where(and(eq(media.id, param(c, 'mediaId')), eq(media.courseId, courseId))).returning({ id: media.id });
    if (!res.length) return c.json({ error: 'Not found' }, 404);
    return c.json({ ok: true });
  });

  /** Delete a file. Refused while the course still uses it, so a delete can never break a lesson. */
  app.delete('/api/courses/:id/media/:mediaId', async (c) => {
    const { db, storage } = c.var;
    const courseId = param(c, 'id');
    if (!(await mayEdit(c, courseId))) return c.json({ error: 'Not allowed' }, 403);
    const [m] = await db.select().from(media).where(and(eq(media.id, param(c, 'mediaId')), eq(media.courseId, courseId)));
    if (!m) return c.json({ error: 'Not found' }, 404);
    const [course] = await db.select({ doc: courses.doc }).from(courses).where(eq(courses.id, courseId));
    if (course) {
      try {
        if (collectMediaIds(JSON.parse(course.doc)).includes(m.id)) return c.json({ error: 'The file is still used in the course' }, 409);
      } catch {
        return c.json({ error: 'Could not check whether the file is in use' }, 409);
      }
    }
    await db.delete(media).where(eq(media.id, m.id));
    await storage.remove(m.storageKey);
    return c.json({ ok: true });
  });

  // Range-capable file serving (needed for video seeking).
  app.get('/api/media/:mediaId', async (c) => {
    const { db } = c.var;
    if (!c.var.user) return c.json({ error: 'Not signed in' }, 401);
    const [m] = await db.select().from(media).where(eq(media.id, param(c, 'mediaId')));
    if (!m || !(await courseRole(db, c.var.user, m.courseId))) return c.json({ error: 'Not found' }, 404);
    return serveMedia(c, m, 'private, max-age=3600');
  });
}
