import { CourseValidationError, mapMediaRefs, MEDIA_PREFIX, mediaIdOf, migrateCourse, type Course } from '@scomposer/schema';
import { CourseFileError, courseFileMediaPath, readCourseFile, zipEntryBlob } from '@scomposer/scorm/course-file';
import { api, ApiError } from './api';

export type ImportProblem = 'not-a-zip' | 'not-a-course-file' | 'newer-version' | 'unsupported-compression' | 'invalid-course';

export class ImportError extends Error {
  constructor(public problem: ImportProblem | null, message: string) {
    super(message);
  }
}

export interface ImportProgress {
  /** files uploaded so far, and in all */
  done: number;
  total: number;
  /** the current file's upload, 0–1 */
  fraction: number;
}

export interface ImportResult {
  id: string;
  title: string;
  /** files the course referred to that were not in the course file */
  missing: number;
  /** the course's design was outside the locked brand and was replaced with the default */
  themeReset: boolean;
}

/**
 * Imports a course file (from "Download course file") as a new course: creates the course, uploads each file
 * through the normal upload path (in parts when big), then saves the document with the new file refs.
 * A course left half-made by a failure is deleted again.
 */
export async function importCourseFile(file: File, onProgress?: (p: ImportProgress) => void): Promise<ImportResult> {
  let manifest;
  let entries;
  try {
    ({ manifest, entries } = await readCourseFile(file));
  } catch (e) {
    if (e instanceof CourseFileError) throw new ImportError(e.message as ImportProblem, e.message);
    throw e;
  }
  let doc: Course;
  try {
    doc = migrateCourse(manifest.course);
  } catch (e) {
    if (e instanceof CourseValidationError) throw new ImportError('invalid-course', e.message);
    throw e;
  }

  const used = new Set<string>();
  mapMediaRefs(doc, (ref) => (used.add(mediaIdOf(ref)!), ref));
  const files = manifest.media.filter((m) => used.has(m.id) && entries.has(courseFileMediaPath(m)));

  const { id } = await api.createCourse(doc.title, doc.language);
  try {
    const map = new Map<string, string>();
    for (let i = 0; i < files.length; i++) {
      const m = files[i];
      onProgress?.({ done: i, total: files.length, fraction: 0 });
      const blob = await zipEntryBlob(file, entries.get(courseFileMediaPath(m))!, m.mime);
      const uploaded = await api.upload(id, new File([blob], m.filename || `${m.id}.${m.ext}`, { type: m.mime }), (fraction) =>
        onProgress?.({ done: i, total: files.length, fraction }),
      );
      if (m.alt) await api.updateMedia(id, uploaded.id, { alt: m.alt });
      map.set(m.id, uploaded.id);
    }
    onProgress?.({ done: files.length, total: files.length, fraction: 1 });

    // Refs to files that were not in the course file become empty, the same as in a SCORM export.
    const next: Course = { ...mapMediaRefs(doc, (ref) => (map.has(mediaIdOf(ref)!) ? MEDIA_PREFIX + map.get(mediaIdOf(ref)!) : '')), id };
    const missing = [...used].filter((u) => !map.has(u)).length;
    const created = await api.course(id);
    try {
      await api.saveCourse(id, created.revision, next);
      return { id, title: next.title, missing, themeReset: false };
    } catch (e) {
      // Brand lock: keep the content, take the design the new course got from the server.
      if (!(e instanceof ApiError && e.status === 422 && e.body?.brand)) throw e;
      await api.saveCourse(id, created.revision, { ...next, theme: created.doc.theme });
      return { id, title: next.title, missing, themeReset: true };
    }
  } catch (e) {
    await api.deleteCourse(id).catch(() => undefined);
    throw e;
  }
}
