import type { Hono } from 'hono';
import { and, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { CourseValidationError, DEFAULT_BRAND, effectiveAccent, migrateCourse, modeOf, newCourse, newId, themeProblems, type Course, type StyleId } from '@scomposer/schema';
import { readBrandLock } from './settings';
import { autoSnapshot, lockedBody, lockHolder, TAB_HEADER } from './collab';
import { canEdit, courseRole } from '../access';
import { requireUser } from '../auth';
import { courseMembers, courses, users } from '../db';
import type { AppEnv } from '../env';
import { param, readJson } from '../http';
import { copyMediaInto } from './library';

const Create = z.object({ title: z.string().min(1).max(200), language: z.enum(['da', 'en']).default('da') });
const Save = z.object({ revision: z.number().int(), doc: z.unknown() });
const Share = z.object({ userId: z.string(), role: z.enum(['editor', 'viewer']) });

export function courseRoutes(app: Hono<AppEnv>) {
  app.use('/api/courses', requireUser);
  app.use('/api/courses/*', requireUser);

  app.get('/api/courses', async (c) => {
    const { db } = c.var;
    const me = c.var.user!;
    const memberOf = await db.select({ courseId: courseMembers.courseId }).from(courseMembers).where(eq(courseMembers.userId, me.id));
    const ids = memberOf.map((m) => m.courseId);
    const where =
      me.role === 'admin'
        ? isNull(courses.deletedAt)
        : and(isNull(courses.deletedAt), ids.length ? or(eq(courses.ownerId, me.id), inArray(courses.id, ids)) : eq(courses.ownerId, me.id));
    const rows = await db
      .select({ id: courses.id, title: courses.title, ownerId: courses.ownerId, ownerName: users.name, updatedAt: courses.updatedAt, revision: courses.revision, doc: courses.doc })
      .from(courses)
      .leftJoin(users, eq(users.id, courses.ownerId))
      .where(where)
      .orderBy(desc(courses.updatedAt));
    // Each course's look (style, accent as rendered, dark or light), so the course list can show it.
    const look = (doc: string) => {
      try {
        const theme = JSON.parse(doc).theme ?? {};
        const style = (theme.style ?? 'campus') as StyleId;
        return { style, accent: effectiveAccent({ ...theme, style }), mode: modeOf({ ...theme, style }) };
      } catch {
        return null;
      }
    };
    return c.json({ courses: rows.map(({ doc, ...r }) => ({ ...r, look: look(doc) })) });
  });

  app.post('/api/courses', async (c) => {
    const body = Create.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'A title is required' }, 400);
    const course = newCourse(body.data.title, body.data.language, (c.var.config.brand ?? DEFAULT_BRAND).defaultAccent);
    course.author = c.var.user!.name;
    const now = Date.now();
    await c.var.db.insert(courses).values({ id: course.id, title: course.title, ownerId: c.var.user!.id, doc: JSON.stringify(course), revision: 1, createdAt: now, updatedAt: now });
    return c.json({ id: course.id });
  });

  app.get('/api/courses/:id', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    const role = await courseRole(db, c.var.user!, id);
    if (!role) return c.json({ error: 'Course not found' }, 404);
    const [row] = await db.select().from(courses).where(eq(courses.id, id));
    return c.json({ id: row.id, revision: row.revision, role, doc: migrateCourse(JSON.parse(row.doc)) });
  });

  app.put('/api/courses/:id', async (c) => {
    const { db } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    const role = await courseRole(db, me, id);
    if (!role) return c.json({ error: 'Course not found' }, 404);
    if (!canEdit(role)) return c.json({ error: 'You can only view this course' }, 403);
    const body = Save.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);

    let doc: Course;
    try {
      doc = migrateCourse(body.data.doc);
    } catch (e) {
      if (e instanceof CourseValidationError) return c.json({ error: 'Course document is invalid', issues: e.issues }, 422);
      throw e;
    }
    if (doc.id !== id) return c.json({ error: 'Course id mismatch' }, 400);

    const [prevRow] = await db.select({ doc: courses.doc, revision: courses.revision }).from(courses).where(eq(courses.id, id));

    // Brand lock: a theme change must stay within the approved colours and fonts. Unchanged themes are
    // let through, so courses made before the lock can still be edited.
    const lock = await readBrandLock(db);
    if (lock.locked) {
      const before = prevRow ? JSON.parse(prevRow.doc).theme : null;
      const changed = !before || before.accent !== doc.theme.accent || JSON.stringify(before.fonts) !== JSON.stringify(doc.theme.fonts) || (before.style ?? 'campus') !== doc.theme.style;
      const problems = changed ? themeProblems(doc.theme, lock, c.var.config.brand) : [];
      if (problems.length) return c.json({ error: 'The course theme is outside the locked brand (colour, fonts or style).', brand: problems }, 422);
    }

    // Someone else holds the edit lock: their editor is the one that may save.
    const holder = await lockHolder(db, id, me, c.req.header(TAB_HEADER));
    if (holder) return c.json(lockedBody(holder, me), 423);

    // Keep the previous state as a version now and then, so mistakes can be undone later.
    if (prevRow && prevRow.revision === body.data.revision) await autoSnapshot(db, id, prevRow, me.id);

    // Optimistic concurrency: refuse to overwrite a newer save from someone else.
    const result = await db
      .update(courses)
      .set({ doc: JSON.stringify(doc), title: doc.title, revision: body.data.revision + 1, updatedAt: Date.now() })
      .where(and(eq(courses.id, id), eq(courses.revision, body.data.revision)))
      .returning({ id: courses.id });
    if (!result.length) {
      const [row] = await db.select({ revision: courses.revision }).from(courses).where(eq(courses.id, id));
      return c.json({ error: 'The course was changed elsewhere. Reload to get the latest version.', revision: row?.revision }, 409);
    }
    return c.json({ revision: body.data.revision + 1 });
  });

  app.post('/api/courses/:id/duplicate', async (c) => {
    const { db, storage } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    if (!(await courseRole(db, me, id))) return c.json({ error: 'Course not found' }, 404);
    const [row] = await db.select().from(courses).where(eq(courses.id, id));
    const doc = migrateCourse(JSON.parse(row.doc));
    const copyId = newId();
    // The copy gets its own files, so it keeps working when the original's files are deleted or its sharing changes.
    const withMedia = await copyMediaInto(db, storage, doc, copyId, me.id, async (cid) => !!(await courseRole(db, me, cid)));
    const copy: Course = { ...withMedia, id: copyId, title: `${doc.title} (${doc.language === 'en' ? 'copy' : 'kopi'})` };
    const now = Date.now();
    await db.insert(courses).values({ id: copy.id, title: copy.title, ownerId: c.var.user!.id, doc: JSON.stringify(copy), revision: 1, createdAt: now, updatedAt: now });
    return c.json({ id: copy.id });
  });

  app.delete('/api/courses/:id', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    const role = await courseRole(db, c.var.user!, id);
    if (role !== 'owner' && c.var.user!.role !== 'admin') return c.json({ error: 'Only the owner can delete a course' }, 403);
    await db.update(courses).set({ deletedAt: Date.now() }).where(eq(courses.id, id));
    return c.json({ ok: true });
  });

  app.get('/api/courses/:id/members', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    if (!(await courseRole(db, c.var.user!, id))) return c.json({ error: 'Course not found' }, 404);
    const rows = await db
      .select({ userId: courseMembers.userId, role: courseMembers.role, name: users.name, email: users.email })
      .from(courseMembers)
      .innerJoin(users, eq(users.id, courseMembers.userId))
      .where(eq(courseMembers.courseId, id));
    return c.json({ members: rows });
  });

  app.post('/api/courses/:id/members', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    const role = await courseRole(db, c.var.user!, id);
    if (role !== 'owner' && c.var.user!.role !== 'admin') return c.json({ error: 'Only the owner can share' }, 403);
    const body = Share.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'Invalid request' }, 400);
    await db
      .insert(courseMembers)
      .values({ courseId: id, userId: body.data.userId, role: body.data.role })
      .onConflictDoUpdate({ target: [courseMembers.courseId, courseMembers.userId], set: { role: body.data.role } });
    return c.json({ ok: true });
  });

  app.delete('/api/courses/:id/members/:userId', async (c) => {
    const { db } = c.var;
    const id = param(c, 'id');
    const role = await courseRole(db, c.var.user!, id);
    if (role !== 'owner' && c.var.user!.role !== 'admin') return c.json({ error: 'Only the owner can share' }, 403);
    await db.delete(courseMembers).where(and(eq(courseMembers.courseId, id), eq(courseMembers.userId, param(c, 'userId'))));
    return c.json({ ok: true });
  });
}
