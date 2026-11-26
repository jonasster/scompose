import type { Hono } from 'hono';
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { migrateCourse, newId } from '@scomposer/schema';
import { canEdit, courseRole } from '../access';
import { randomToken } from '../crypto';
import { comments, courses, courseVersions, type Db, editLocks, media, reviewLinks, users } from '../db';
import type { AppEnv, SessionUser } from '../env';
import { param, readJson } from '../http';
import { serveMedia } from './media';

/** Locks expire unless renewed; the editor renews every 20 s. */
export const LOCK_TTL_MS = 60_000;
/** Saves make an automatic snapshot of the previous state at most this often. */
export const AUTO_SNAPSHOT_MS = 30 * 60_000;

/** Each editor tab sends a random id in this header, so the lock can tell two tabs of one author apart. */
export const TAB_HEADER = 'x-editor-tab';

/**
 * Whoever else holds the edit lock, if anyone: another person, or the same person in another editor tab.
 * Requests without a tab id (older editors, scripts) count as any tab of their user.
 */
export async function lockHolder(db: Db, courseId: string, me: SessionUser, tabId?: string | null) {
  const [lock] = await db.select().from(editLocks).where(and(eq(editLocks.courseId, courseId), gt(editLocks.expiresAt, Date.now())));
  if (!lock) return null;
  if (lock.userId !== me.id) return lock;
  return tabId && lock.tabId && lock.tabId !== tabId ? lock : null;
}

/** The 423 answer when someone else holds the lock; `sameUser` means it's the same person in another tab. */
export function lockedBody(holder: { userId: string; userName: string; expiresAt: number }, me: SessionUser) {
  const sameUser = holder.userId === me.id;
  return { error: sameUser ? 'You are editing this course in another tab' : `${holder.userName} is editing this course`, lockedBy: holder.userName, sameUser, expiresAt: holder.expiresAt };
}

/** Keeps the state before a save as a version, at most every AUTO_SNAPSHOT_MS. */
export async function autoSnapshot(db: Db, courseId: string, previous: { doc: string; revision: number }, userId: string) {
  const [last] = await db.select({ createdAt: courseVersions.createdAt }).from(courseVersions).where(eq(courseVersions.courseId, courseId)).orderBy(desc(courseVersions.createdAt)).limit(1);
  if (last && Date.now() - last.createdAt < AUTO_SNAPSHOT_MS) return;
  await db.insert(courseVersions).values({ courseId, revision: previous.revision, doc: previous.doc, label: 'auto', createdBy: userId, createdAt: Date.now() });
}

const Label = z.object({ label: z.string().trim().min(1).max(120) });
const Restore = z.object({ revision: z.number().int() });
const NewLink = z.object({ days: z.number().int().min(1).max(90).default(14) });
const NewComment = z.object({ lessonId: z.string().min(1), blockId: z.string().nullish(), parentId: z.string().nullish(), body: z.string().trim().min(1).max(2000) });
const ReviewerComment = NewComment.extend({ name: z.string().trim().min(1).max(80) });
const LockBody = z.object({ force: z.boolean().optional() });

const INVALID_LINK = 'This review link is not valid or has expired.';

export function collabRoutes(app: Hono<AppEnv>) {
  // ---------- Version history ----------
  app.get('/api/courses/:id/versions', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Course not found' }, 404);
    const rows = await db
      .select({ id: courseVersions.id, revision: courseVersions.revision, label: courseVersions.label, createdAt: courseVersions.createdAt, createdByName: users.name })
      .from(courseVersions)
      .leftJoin(users, eq(users.id, courseVersions.createdBy))
      .where(eq(courseVersions.courseId, id))
      .orderBy(desc(courseVersions.createdAt), desc(courseVersions.id))
      .limit(200);
    return c.json({ versions: rows });
  });

  app.post('/api/courses/:id/versions', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!canEdit(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Not allowed' }, 403);
    const body = Label.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'A name is required' }, 400);
    const [row] = await db.select().from(courses).where(eq(courses.id, id));
    await db.insert(courseVersions).values({ courseId: row.id, revision: row.revision, doc: row.doc, label: body.data.label, createdBy: c.var.user!.id, createdAt: Date.now() });
    return c.json({ ok: true });
  });

  /** Restores a version. The current state is kept as a version first, so a restore can be undone. */
  app.post('/api/courses/:id/versions/:vid/restore', async (c) => {
    const { db } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    if (!canEdit(await courseRole(db, me, id))) return c.json({ error: 'Not allowed' }, 403);
    const body = Restore.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);
    const holder = await lockHolder(db, id, me, c.req.header(TAB_HEADER));
    if (holder) return c.json(lockedBody(holder, me), 423);
    const [version] = await db.select().from(courseVersions).where(and(eq(courseVersions.id, Number(param(c, 'vid'))), eq(courseVersions.courseId, id)));
    if (!version) return c.json({ error: 'Version not found' }, 404);
    const [row] = await db.select().from(courses).where(eq(courses.id, id));
    if (row.revision !== body.data.revision) return c.json({ error: 'The course was changed elsewhere. Reload first.' }, 409);
    const doc = migrateCourse(JSON.parse(version.doc));
    await db.insert(courseVersions).values({ courseId: row.id, revision: row.revision, doc: row.doc, label: 'before-restore', createdBy: me.id, createdAt: Date.now() });
    const done = await db
      .update(courses)
      .set({ doc: JSON.stringify(doc), title: doc.title, revision: row.revision + 1, updatedAt: Date.now() })
      .where(and(eq(courses.id, row.id), eq(courses.revision, row.revision)))
      .returning({ id: courses.id });
    if (!done.length) return c.json({ error: 'The course was changed elsewhere. Reload first.' }, 409);
    return c.json({ revision: row.revision + 1, doc });
  });

  // ---------- Edit locks ----------
  /** Take or renew the lock. `force` takes it over from someone else (they become read-only at their next heartbeat). */
  app.post('/api/courses/:id/lock', async (c) => {
    const { db } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    if (!canEdit(await courseRole(db, me, id))) return c.json({ error: 'Not allowed' }, 403);
    const body = LockBody.safeParse((await readJson(c)) ?? {});
    const force = body.success && !!body.data.force;
    const tabId = c.req.header(TAB_HEADER)?.slice(0, 64) || null;
    const holder = await lockHolder(db, id, me, tabId);
    if (holder && !force) return c.json(lockedBody(holder, me), 423);
    const expiresAt = Date.now() + LOCK_TTL_MS;
    await db
      .insert(editLocks)
      .values({ courseId: id, userId: me.id, userName: me.name, expiresAt, tabId })
      .onConflictDoUpdate({ target: editLocks.courseId, set: { userId: me.id, userName: me.name, expiresAt, tabId } });
    return c.json({ ok: true, expiresAt });
  });

  /** Releases the lock when the editor closes; a tab only releases its own lock, not one held by another tab. */
  app.delete('/api/courses/:id/lock', async (c) => {
    const tabId = c.req.header(TAB_HEADER);
    const mine = and(eq(editLocks.courseId, param(c, 'id')), eq(editLocks.userId, c.var.user!.id));
    await c.var.db.delete(editLocks).where(tabId ? and(mine, or(isNull(editLocks.tabId), eq(editLocks.tabId, tabId))) : mine);
    return c.json({ ok: true });
  });

  // ---------- Review links ----------
  app.get('/api/courses/:id/review-links', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Course not found' }, 404);
    const rows = await db.select().from(reviewLinks).where(and(eq(reviewLinks.courseId, id), isNull(reviewLinks.revokedAt))).orderBy(desc(reviewLinks.createdAt));
    return c.json({ links: rows.map((l) => ({ token: l.token, createdAt: l.createdAt, expiresAt: l.expiresAt, expired: l.expiresAt < Date.now() })) });
  });

  app.post('/api/courses/:id/review-links', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!canEdit(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Not allowed' }, 403);
    const body = NewLink.safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);
    const token = randomToken(18);
    const now = Date.now();
    const expiresAt = now + body.data.days * 86_400_000;
    await db.insert(reviewLinks).values({ token, courseId: id, createdBy: c.var.user!.id, createdAt: now, expiresAt });
    return c.json({ token, expiresAt });
  });

  app.delete('/api/courses/:id/review-links/:token', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!canEdit(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Not allowed' }, 403);
    await db.update(reviewLinks).set({ revokedAt: Date.now() }).where(and(eq(reviewLinks.token, param(c, 'token')), eq(reviewLinks.courseId, id)));
    return c.json({ ok: true });
  });

  // ---------- Comments (authors) ----------
  const listComments = (db: Db, courseId: string) => db.select().from(comments).where(eq(comments.courseId, courseId)).orderBy(comments.createdAt);

  app.get('/api/courses/:id/comments', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Course not found' }, 404);
    return c.json({ comments: await listComments(db, id) });
  });

  app.post('/api/courses/:id/comments', async (c) => {
    const { db } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    if (!(await courseRole(db, me, id))) return c.json({ error: 'Course not found' }, 404);
    const body = NewComment.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid comment' }, 400);
    const cid = newId();
    await db.insert(comments).values({ id: cid, courseId: id, lessonId: body.data.lessonId, blockId: body.data.blockId ?? null, parentId: body.data.parentId ?? null, authorName: me.name, userId: me.id, body: body.data.body, createdAt: Date.now() });
    return c.json({ id: cid });
  });

  app.patch('/api/courses/:id/comments/:cid', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!canEdit(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Not allowed' }, 403);
    const body = z.object({ resolved: z.boolean() }).safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);
    await db.update(comments).set({ resolvedAt: body.data.resolved ? Date.now() : null }).where(and(eq(comments.id, param(c, 'cid')), eq(comments.courseId, id)));
    return c.json({ ok: true });
  });

  /** Deletes a comment; deleting a thread's first comment deletes its replies too. */
  app.delete('/api/courses/:id/comments/:cid', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    const cid = param(c, 'cid');
    if (!canEdit(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Not allowed' }, 403);
    const gone = await db.delete(comments).where(and(eq(comments.courseId, id), or(eq(comments.id, cid), eq(comments.parentId, cid)))).returning({ id: comments.id });
    if (!gone.length) return c.json({ error: 'Comment not found' }, 404);
    return c.json({ ok: true, deleted: gone.length });
  });

  // ---------- Review (no account; the token is the permission) ----------
  const validLink = async (db: Db, token: string) => {
    const [link] = await db.select().from(reviewLinks).where(eq(reviewLinks.token, token));
    return link && !link.revokedAt && link.expiresAt > Date.now() ? link : null;
  };

  app.get('/api/review/:token', async (c) => {
    const { db } = c.var;
    const link = await validLink(db, param(c, 'token'));
    if (!link) return c.json({ error: INVALID_LINK }, 404);
    const [row] = await db.select().from(courses).where(and(eq(courses.id, link.courseId), isNull(courses.deletedAt)));
    if (!row) return c.json({ error: INVALID_LINK }, 404);
    c.header('Cache-Control', 'no-store');
    return c.json({ doc: migrateCourse(JSON.parse(row.doc)), comments: await listComments(db, link.courseId), expiresAt: link.expiresAt });
  });

  app.post('/api/review/:token/comments', async (c) => {
    const { db } = c.var;
    const link = await validLink(db, param(c, 'token'));
    if (!link) return c.json({ error: INVALID_LINK }, 404);
    const body = ReviewerComment.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Name and comment are required' }, 400);
    const cid = newId();
    await db.insert(comments).values({ id: cid, courseId: link.courseId, lessonId: body.data.lessonId, blockId: body.data.blockId ?? null, parentId: body.data.parentId ?? null, authorName: body.data.name, userId: null, reviewToken: link.token, body: body.data.body, createdAt: Date.now() });
    return c.json({ id: cid });
  });

  /** Media for reviewers: only files that belong to the linked course. */
  app.get('/api/review/:token/media/:mediaId', async (c) => {
    const { db } = c.var;
    const link = await validLink(db, param(c, 'token'));
    if (!link) return c.json({ error: 'Not found' }, 404);
    const [m] = await db.select().from(media).where(and(eq(media.id, param(c, 'mediaId')), eq(media.courseId, link.courseId)));
    if (!m) return c.json({ error: 'Not found' }, 404);
    return serveMedia(c, m, 'private, max-age=600');
  });
}
