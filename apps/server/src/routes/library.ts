import type { Hono } from 'hono';
import { and, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { Block, BlocksLesson, cloneBlock, isServerMedia, mediaIdOf, MEDIA_PREFIX, migrateCourse, newBlocksLesson, newId } from '@scomposer/schema';
import { canEdit, courseRole } from '../access';
import { requireUser } from '../auth';
import { courses, type Db, libraryItems, media, users } from '../db';
import type { AppEnv, SessionUser } from '../env';
import { param, readJson } from '../http';
import type { StorageAdapter } from '../storage';
import { mediaByIds } from './media';

/** Media owned by a library item lives under this pseudo course id, so it survives when the source course changes. */
const libraryOwner = (itemId: string) => `lib:${itemId}`;

/** Every media id referenced anywhere in a JSON value. */
function mediaIdsIn(value: unknown, out = new Set<string>()): Set<string> {
  if (typeof value === 'string') {
    const id = mediaIdOf(value);
    if (id) out.add(id);
  } else if (Array.isArray(value)) value.forEach((v) => mediaIdsIn(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => mediaIdsIn(v, out));
  return out;
}

function replaceMediaRefs<T>(value: T, map: Map<string, string>): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return isServerMedia(v) && map.has(mediaIdOf(v)!) ? MEDIA_PREFIX + map.get(mediaIdOf(v)!) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

/**
 * Copies the media files a fragment refers to into `ownerCourseId` and rewrites the refs.
 * Only files whose current owner passes `mayRead` are copied; others are left as they are.
 */
export async function copyMediaInto<T>(db: Db, storage: StorageAdapter, fragment: T, ownerCourseId: string, uploaderId: string, mayRead: (courseId: string) => Promise<boolean>): Promise<T> {
  const ids = [...mediaIdsIn(fragment)];
  if (!ids.length) return fragment;
  const rows = await mediaByIds(db, ids);
  const map = new Map<string, string>();
  for (const m of rows) {
    if (m.courseId === ownerCourseId || !(await mayRead(m.courseId))) continue;
    const id = newId(12);
    const storageKey = `${ownerCourseId.replace(':', '_')}/${id}.${m.ext}`;
    const size = await storage.copy(m.storageKey, storageKey, m.mime);
    await db.insert(media).values({ ...m, id, courseId: ownerCourseId, ownerId: uploaderId, storageKey, size, createdAt: Date.now() });
    map.set(m.id, id);
  }
  return replaceMediaRefs(fragment, map);
}

const SaveItem = z.object({
  title: z.string().trim().min(1).max(200),
  scope: z.enum(['personal', 'org']),
  sourceCourseId: z.string(),
  payload: z.discriminatedUnion('kind', [z.object({ kind: z.literal('blocks'), blocks: z.array(Block).min(1) }), z.object({ kind: z.literal('lesson'), lesson: BlocksLesson })]),
});

const ImportBlocks = z.object({
  sourceCourseId: z.string(),
  blocks: z.array(Block).min(1),
  /** lesson to append to; omitted = a new lesson at the end */
  lessonId: z.string().optional(),
  newLessonTitle: z.string().max(200).optional(),
});

/** Fresh ids for everything in a lesson, so the same template can be inserted many times. */
const cloneLesson = (lesson: BlocksLesson) => ({ ...lesson, id: newId(), blocks: lesson.blocks.map((b) => cloneBlock(b)) });

export function libraryRoutes(app: Hono<AppEnv>) {
  app.use('/api/library', requireUser);
  app.use('/api/library/*', requireUser);

  const canReadCourse = (db: Db, user: SessionUser) => async (courseId: string) => courseId.startsWith('lib:') || !!(await courseRole(db, user, courseId));

  app.get('/api/library', async (c) => {
    const { db } = c.var;
    const me = c.var.user!;
    const rows = await db
      .select({ id: libraryItems.id, title: libraryItems.title, scope: libraryItems.scope, kind: libraryItems.kind, doc: libraryItems.doc, ownerId: libraryItems.ownerId, ownerName: users.name, createdAt: libraryItems.createdAt })
      .from(libraryItems)
      .leftJoin(users, eq(users.id, libraryItems.ownerId))
      .where(or(eq(libraryItems.scope, 'org'), eq(libraryItems.ownerId, me.id)))
      .orderBy(desc(libraryItems.createdAt));
    return c.json({
      items: rows.map(({ doc, ...r }) => {
        const parsed = JSON.parse(doc);
        return { ...r, mine: r.ownerId === me.id, count: r.kind === 'lesson' ? parsed.blocks.length : parsed.length, types: (r.kind === 'lesson' ? parsed.blocks : parsed).map((b: Block) => b.type) };
      }),
    });
  });

  app.post('/api/library', async (c) => {
    const { db, storage } = c.var;
    const me = c.var.user!;
    const body = SaveItem.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid library item', issues: body.error.issues }, 400);
    if (!canEdit(await courseRole(db, me, body.data.sourceCourseId))) return c.json({ error: 'Not allowed' }, 403);
    const id = newId();
    const raw = body.data.payload.kind === 'blocks' ? body.data.payload.blocks : body.data.payload.lesson;
    const doc = await copyMediaInto(db, storage, raw, libraryOwner(id), me.id, canReadCourse(db, me));
    await db.insert(libraryItems).values({ id, ownerId: me.id, scope: body.data.scope, kind: body.data.payload.kind, title: body.data.title, doc: JSON.stringify(doc), createdAt: Date.now() });
    return c.json({ id });
  });

  app.delete('/api/library/:id', async (c) => {
    const { db, storage } = c.var;
    const me = c.var.user!;
    const [item] = await db.select().from(libraryItems).where(eq(libraryItems.id, param(c, 'id')));
    if (!item) return c.json({ error: 'Not found' }, 404);
    if (item.ownerId !== me.id && me.role !== 'admin') return c.json({ error: 'Only the owner or an admin can delete this' }, 403);
    const owned = await db.select().from(media).where(eq(media.courseId, libraryOwner(item.id)));
    for (const m of owned) await storage.remove(m.storageKey);
    await db.delete(media).where(eq(media.courseId, libraryOwner(item.id)));
    await db.delete(libraryItems).where(eq(libraryItems.id, item.id));
    return c.json({ ok: true });
  });

  /** A library item ready to insert into a course: media copied into the course and fresh ids. */
  app.post('/api/courses/:id/library/:itemId', async (c) => {
    const { db, storage } = c.var;
    const me = c.var.user!;
    const courseId = param(c, 'id');
    if (!canEdit(await courseRole(db, me, courseId))) return c.json({ error: 'Not allowed' }, 403);
    const [item] = await db
      .select()
      .from(libraryItems)
      .where(and(eq(libraryItems.id, param(c, 'itemId')), or(eq(libraryItems.scope, 'org'), eq(libraryItems.ownerId, me.id))));
    if (!item) return c.json({ error: 'Not found' }, 404);
    const doc = await copyMediaInto(db, storage, JSON.parse(item.doc), courseId, me.id, async (cid) => cid === libraryOwner(item.id));
    if (item.kind === 'lesson') return c.json({ kind: 'lesson', lesson: cloneLesson(BlocksLesson.parse(doc)) });
    return c.json({ kind: 'blocks', blocks: z.array(Block).parse(doc).map((b) => cloneBlock(b)) });
  });

  /** Copy blocks into another course (append to a lesson, or a new lesson), copying their media. */
  app.post('/api/courses/:id/import-blocks', async (c) => {
    const { db, storage } = c.var;
    const me = c.var.user!;
    const courseId = param(c, 'id');
    if (!canEdit(await courseRole(db, me, courseId))) return c.json({ error: 'Not allowed' }, 403);
    const body = ImportBlocks.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);
    if (!(await courseRole(db, me, body.data.sourceCourseId))) return c.json({ error: 'Not allowed' }, 403);

    const blocks = (await copyMediaInto(db, storage, body.data.blocks, courseId, me.id, canReadCourse(db, me))).map((b) => cloneBlock(b));
    const [row] = await db.select().from(courses).where(eq(courses.id, courseId));
    const doc = migrateCourse(JSON.parse(row.doc));
    let target = doc.outline.find((l): l is BlocksLesson => l.kind === 'lesson' && l.lessonType === 'blocks' && l.id === body.data.lessonId);
    if (!target) {
      target = newBlocksLesson(body.data.newLessonTitle || 'Kopierede blokke') as BlocksLesson;
      doc.outline.push(target);
    }
    target.blocks.push(...blocks);
    const res = await db
      .update(courses)
      .set({ doc: JSON.stringify(doc), revision: row.revision + 1, updatedAt: Date.now() })
      .where(and(eq(courses.id, row.id), eq(courses.revision, row.revision)))
      .returning({ id: courses.id });
    if (!res.length) return c.json({ error: 'The course was changed at the same moment. Try again.' }, 409);
    return c.json({ lessonId: target.id, lessonTitle: target.title, revision: row.revision + 1 });
  });
}
