import type { Course } from './course';

export const MEDIA_PREFIX = 'media:';

export function isServerMedia(ref: string): boolean {
  return ref.startsWith(MEDIA_PREFIX);
}

export function mediaIdOf(ref: string): string | null {
  return isServerMedia(ref) ? ref.slice(MEDIA_PREFIX.length) : null;
}

/**
 * Walks every string in the course and rewrites media references.
 * Used to collect referenced media and to point them at packaged files on export.
 */
export function mapMediaRefs(course: Course, fn: (ref: string) => string): Course {
  const walk = (value: unknown): unknown => {
    if (typeof value === 'string') return isServerMedia(value) ? fn(value) : value;
    if (Array.isArray(value)) return value.map(walk);
    if (value && typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) out[k] = walk(v);
      return out;
    }
    return value;
  };
  return walk(course) as Course;
}

export function collectMediaIds(course: Course): string[] {
  const ids = new Set<string>();
  mapMediaRefs(course, (ref) => {
    const id = mediaIdOf(ref);
    if (id) ids.add(id);
    return ref;
  });
  return [...ids];
}
