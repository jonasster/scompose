import { Course, CURRENT_SCHEMA_VERSION } from './course';

type Migration = (doc: any) => any;

/** migrations[n] upgrades a document from schemaVersion n to n + 1. */
const migrations: Record<number, Migration> = {
  // v1 → v2: single theme.font keyword replaced by heading/body/detail font roles.
  1: (doc) => {
    const old = doc?.theme?.font;
    const fonts =
      old === 'rounded'
        ? { heading: 'geist', body: 'geist', detail: 'geist-mono' }
        : old === 'serif'
          ? { heading: 'barlow-condensed', body: 'barlow', detail: 'barlow-condensed' }
          : { heading: 'inter-tight', body: 'inter', detail: 'inter' };
    const theme = { ...(doc.theme ?? {}), fonts };
    delete theme.font;
    return { ...doc, theme };
  },
};

export class CourseValidationError extends Error {
  constructor(public issues: unknown) {
    super('Course document is invalid');
  }
}

/** Upgrades an older stored document to the current schema and validates it. */
export function migrateCourse(raw: unknown): Course {
  let doc: any = raw;
  let version = typeof doc?.schemaVersion === 'number' ? doc.schemaVersion : 1;
  while (version < CURRENT_SCHEMA_VERSION) {
    const step = migrations[version];
    if (!step) throw new Error(`No migration from schema version ${version}`);
    doc = step(doc);
    version += 1;
    doc.schemaVersion = version;
  }
  const parsed = Course.safeParse(doc);
  if (!parsed.success) throw new CourseValidationError(parsed.error.issues);
  return parsed.data;
}
