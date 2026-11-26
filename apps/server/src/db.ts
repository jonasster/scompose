import { integer, primaryKey, sqliteTable, text, type BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['admin', 'author'] }).notNull(),
  createdAt: integer('created_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  /** sha256 of the cookie token, so a leaked database does not leak live sessions */
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  expiresAt: integer('expires_at').notNull(),
});

export const courses = sqliteTable('courses', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  ownerId: text('owner_id').notNull(),
  doc: text('doc').notNull(),
  revision: integer('revision').notNull(),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
});

export const courseMembers = sqliteTable(
  'course_members',
  {
    courseId: text('course_id').notNull(),
    userId: text('user_id').notNull(),
    role: text('role', { enum: ['editor', 'viewer'] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.userId] })],
);

export const courseVersions = sqliteTable('course_versions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  courseId: text('course_id').notNull(),
  revision: integer('revision').notNull(),
  doc: text('doc').notNull(),
  label: text('label').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const media = sqliteTable('media', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  ownerId: text('owner_id').notNull(),
  filename: text('filename').notNull(),
  mime: text('mime').notNull(),
  ext: text('ext').notNull(),
  size: integer('size').notNull(),
  storageKey: text('storage_key').notNull(),
  createdAt: integer('created_at').notNull(),
  /** alt text kept with the file, copied into blocks that pick it */
  alt: text('alt').notNull().default(''),
});

/** Saved blocks or lessons that authors can insert again (personal, or shared with everyone). */
export const libraryItems = sqliteTable('library_items', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  scope: text('scope', { enum: ['personal', 'org'] }).notNull(),
  kind: text('kind', { enum: ['blocks', 'lesson'] }).notNull(),
  title: text('title').notNull(),
  /** JSON: Block[] for kind=blocks, a blocks lesson for kind=lesson; media refs point at copies owned by the item */
  doc: text('doc').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** Who is editing a course right now; renewed by a heartbeat and released when the editor closes. */
export const editLocks = sqliteTable('edit_locks', {
  courseId: text('course_id').primaryKey(),
  userId: text('user_id').notNull(),
  userName: text('user_name').notNull(),
  expiresAt: integer('expires_at').notNull(),
  /** the editor tab holding the lock, so two tabs of one author don't both edit */
  tabId: text('tab_id'),
});

/** Links that let reviewers without an account open a course and leave comments. */
export const reviewLinks = sqliteTable('review_links', {
  token: text('token').primaryKey(),
  courseId: text('course_id').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
  revokedAt: integer('revoked_at'),
});

/** Comments pinned to a lesson (and optionally a block), from authors or reviewers. Replies point at a parent. */
export const comments = sqliteTable('comments', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  lessonId: text('lesson_id').notNull(),
  blockId: text('block_id'),
  parentId: text('parent_id'),
  authorName: text('author_name').notNull(),
  userId: text('user_id'),
  reviewToken: text('review_token'),
  body: text('body').notNull(),
  createdAt: integer('created_at').notNull(),
  resolvedAt: integer('resolved_at'),
});

/** Large uploads in progress (sent in parts). */
export const uploads = sqliteTable('uploads', {
  id: text('id').primaryKey(),
  courseId: text('course_id').notNull(),
  ownerId: text('owner_id').notNull(),
  storageKey: text('storage_key').notNull(),
  storageUploadId: text('storage_upload_id').notNull(),
  mediaId: text('media_id').notNull(),
  filename: text('filename').notNull(),
  mime: text('mime').notNull(),
  ext: text('ext').notNull(),
  size: integer('size').notNull(),
  createdAt: integer('created_at').notNull(),
});

/** Failed sign-ins per email and per IP address, to slow down password guessing. */
export const loginAttempts = sqliteTable('login_attempts', {
  key: text('key').primaryKey(),
  failures: integer('failures').notNull(),
  firstAt: integer('first_at').notNull(),
});

/** Organisation-wide settings, e.g. the brand lock. Values are JSON. */
export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const exportsLog = sqliteTable('exports', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  courseId: text('course_id').notNull(),
  scormVersion: text('scorm_version').notNull(),
  revision: integer('revision').notNull(),
  size: integer('size').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: integer('created_at').notNull(),
});

// Plain SQL migrations kept in step with the tables above (Postgres-compatible types).
const MIGRATIONS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
     password_hash TEXT NOT NULL, role TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS sessions (
     id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS courses (
     id TEXT PRIMARY KEY, title TEXT NOT NULL, owner_id TEXT NOT NULL, doc TEXT NOT NULL,
     revision INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
   CREATE TABLE IF NOT EXISTS course_members (
     course_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (course_id, user_id));
   CREATE TABLE IF NOT EXISTS course_versions (
     id INTEGER PRIMARY KEY AUTOINCREMENT, course_id TEXT NOT NULL, revision INTEGER NOT NULL, doc TEXT NOT NULL,
     label TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS media (
     id TEXT PRIMARY KEY, course_id TEXT NOT NULL, owner_id TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL,
     ext TEXT NOT NULL, size INTEGER NOT NULL, storage_key TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS exports (
     id INTEGER PRIMARY KEY AUTOINCREMENT, course_id TEXT NOT NULL, scorm_version TEXT NOT NULL, revision INTEGER NOT NULL,
     size INTEGER NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE INDEX IF NOT EXISTS idx_courses_owner ON courses(owner_id);
   CREATE INDEX IF NOT EXISTS idx_media_course ON media(course_id);`,
  `ALTER TABLE media ADD COLUMN alt TEXT NOT NULL DEFAULT '';`,
  `CREATE TABLE IF NOT EXISTS library_items (
     id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, scope TEXT NOT NULL, kind TEXT NOT NULL,
     title TEXT NOT NULL, doc TEXT NOT NULL, created_at INTEGER NOT NULL);
   CREATE INDEX IF NOT EXISTS idx_library_owner ON library_items(owner_id);
   CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
  `CREATE TABLE IF NOT EXISTS edit_locks (
     course_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, user_name TEXT NOT NULL, expires_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS review_links (
     token TEXT PRIMARY KEY, course_id TEXT NOT NULL, created_by TEXT NOT NULL, created_at INTEGER NOT NULL,
     expires_at INTEGER NOT NULL, revoked_at INTEGER);
   CREATE TABLE IF NOT EXISTS comments (
     id TEXT PRIMARY KEY, course_id TEXT NOT NULL, lesson_id TEXT NOT NULL, block_id TEXT, parent_id TEXT,
     author_name TEXT NOT NULL, user_id TEXT, review_token TEXT, body TEXT NOT NULL, created_at INTEGER NOT NULL,
     resolved_at INTEGER);
   CREATE INDEX IF NOT EXISTS idx_comments_course ON comments(course_id);
   CREATE INDEX IF NOT EXISTS idx_review_course ON review_links(course_id);`,
  `CREATE TABLE IF NOT EXISTS uploads (
     id TEXT PRIMARY KEY, course_id TEXT NOT NULL, owner_id TEXT NOT NULL, storage_key TEXT NOT NULL,
     storage_upload_id TEXT NOT NULL, media_id TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL,
     ext TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS login_attempts (key TEXT PRIMARY KEY, failures INTEGER NOT NULL, first_at INTEGER NOT NULL);`,
  `ALTER TABLE edit_locks ADD COLUMN tab_id TEXT;`,
];

/** The database, as either better-sqlite3 (Node) or D1 (Cloudflare). Every query is awaited, so both work. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = BaseSQLiteDatabase<'sync' | 'async', any>;

/** Applies the migrations above that the database has not seen yet. */
export interface MigrationRunner {
  applied(): Promise<Set<number>>;
  /** runs the statements and records the version, atomically */
  apply(version: number, statements: string[]): Promise<void>;
}

export const splitSql = (sql: string) =>
  sql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

export async function migrate(runner: MigrationRunner) {
  const applied = await runner.applied();
  for (let i = 0; i < MIGRATIONS.length; i++) {
    if (applied.has(i + 1)) continue;
    try {
      await runner.apply(i + 1, splitSql(MIGRATIONS[i]));
    } catch (e) {
      // Another instance may have applied it at the same moment.
      if (!(await runner.applied()).has(i + 1)) throw e;
    }
  }
}
