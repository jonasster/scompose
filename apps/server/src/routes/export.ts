import type { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { collectMediaIds, migrateCourse, ScormVersion } from '@scomposer/schema';
import { streamScormPackage } from '@scomposer/scorm/package';
import { streamCourseFile } from '@scomposer/scorm/course-file';
import { fontsUsed, packageFonts } from '@scomposer/fonts';
import { courseRole } from '../access';
import { courses, courseVersions, exportsLog } from '../db';
import type { AppEnv } from '../env';
import { param } from '../http';
import type { StorageAdapter } from '../storage';
import { mediaByIds } from './media';

export function slugify(title: string): string {
  return (
    title
      .normalize('NFC')
      .replace(/[æÆ]/g, 'ae')
      .replace(/[øØ]/g, 'oe')
      .replace(/[åÅ]/g, 'aa')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 60) || 'course'
  );
}

/** A stream that opens the stored file only when the zip writer reaches it, so one file is open at a time. */
function lazyFile(storage: StorageAdapter, key: string): ReadableStream<Uint8Array> {
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  return new ReadableStream<Uint8Array>({
    async pull(ctrl) {
      if (!reader) {
        const obj = await storage.get(key);
        if (!obj) throw new Error(`Missing file ${key}`);
        reader = obj.body.getReader();
      }
      const { done, value } = await reader.read();
      if (done) ctrl.close();
      else ctrl.enqueue(value);
    },
    cancel(reason) {
      return reader?.cancel(reason);
    },
  });
}

export function exportRoutes(app: Hono<AppEnv>) {
  app.get('/api/courses/:id/export', async (c) => {
    const { db, storage, assets } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    if (!(await courseRole(db, me, id))) return c.json({ error: 'Course not found' }, 404);
    const version = ScormVersion.safeParse(c.req.query('version') ?? '1.2');
    if (!version.success) return c.json({ error: 'version must be 1.2 or 2004' }, 400);

    const player = await assets.player();
    if (!player) return c.json({ error: 'Player bundle missing. Run "pnpm build:player" first.' }, 500);

    const [row] = await db.select().from(courses).where(eq(courses.id, id));
    const course = migrateCourse(JSON.parse(row.doc));

    const rows = await mediaByIds(db, collectMediaIds(course));
    // Media may come from another course (duplicated courses keep refs); only include what this user can access.
    const allowedCourses = new Set<string>();
    for (const cid of new Set(rows.map((m) => m.courseId))) {
      if (cid === course.id || (await courseRole(db, me, cid))) allowedCourses.add(cid);
    }
    const files = rows.filter((m) => allowedCourses.has(m.courseId)).map((m) => ({ id: m.id, ext: m.ext, size: m.size, data: lazyFile(storage, m.storageKey) }));
    const fonts = await packageFonts(fontsUsed(course.theme.fonts), assets.font);

    const zip = streamScormPackage({ course, version: version.data, playerJs: player.js, playerCss: player.css, media: files, fonts });

    const now = Date.now();
    const approxSize = files.reduce((n, f) => n + f.size, 0) + player.js.length + player.css.length + fonts.files.reduce((n, f) => n + f.data.byteLength, 0);
    await db.insert(exportsLog).values({ courseId: course.id, scormVersion: version.data, revision: row.revision, size: approxSize, createdBy: me.id, createdAt: now });
    await db.insert(courseVersions).values({ courseId: course.id, revision: row.revision, doc: row.doc, label: `Export SCORM ${version.data}`, createdBy: me.id, createdAt: now });

    const name = `${slugify(course.title)}-scorm${version.data.replace('.', '')}.zip`;
    return new Response(zip.body, {
      headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
    });
  });

  /** The course and the files it uses, to import into SCOmposer again (another install, or a copy to keep). */
  app.get('/api/courses/:id/course-file', async (c) => {
    const { db, storage } = c.var;
    const me = c.var.user!;
    const id = param(c, 'id');
    if (!(await courseRole(db, me, id))) return c.json({ error: 'Course not found' }, 404);
    const [row] = await db.select().from(courses).where(eq(courses.id, id));
    const course = migrateCourse(JSON.parse(row.doc));

    const rows = await mediaByIds(db, collectMediaIds(course));
    const readable = new Set<string>();
    for (const cid of new Set(rows.map((m) => m.courseId))) {
      if (cid === course.id || (await courseRole(db, me, cid))) readable.add(cid);
    }
    const media = rows
      .filter((m) => readable.has(m.courseId))
      .map((m) => ({ id: m.id, filename: m.filename, mime: m.mime, ext: m.ext, size: m.size, alt: m.alt ?? null, data: lazyFile(storage, m.storageKey) }));

    const zip = streamCourseFile({ course, media });
    const name = `${slugify(course.title)}.scomposer.zip`;
    return new Response(zip.body, {
      headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
    });
  });
}
