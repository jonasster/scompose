import type { Block, BlocksLesson, BrandLock, Course, OrgBrand, StyleId } from '@scompose/schema';

/**
 * A random id for this page load, sent with every request. The server uses it to keep the edit lock to one tab,
 * so the same author in two tabs can't overwrite their own work.
 */
const TAB_ID = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const TAB_HEADER = 'X-Editor-Tab';

/** Files up to this size go in one request; bigger ones in parts. Matches the server. */
const SINGLE_UPLOAD_BYTES = 90 * 1024 * 1024;

export class ApiError extends Error {
  constructor(public status: number, message: string, public body: any) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: 'same-origin', headers: { [TAB_HEADER]: TAB_ID } };
  if (body instanceof Blob) {
    init.body = body;
    (init.headers as Record<string, string>)['Content-Type'] = body.type || 'application/octet-stream';
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, init);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? res.statusText, data);
  return data as T;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'author';
}

export interface CourseSummary {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string | null;
  updatedAt: number;
  /** the course's style and accent as rendered, for its card */
  look?: { style: StyleId; accent: string; mode: 'dark' | 'light' | null } | null;
}

export interface MediaItem {
  id: string;
  ref: string;
  filename: string;
  mime: string;
  size: number;
  /** alt text stored with the file (images) */
  alt?: string;
  createdAt?: number;
}

export type CourseRole = 'owner' | 'editor' | 'viewer';

export const api = {
  me: () => request<{ user: User | null }>('GET', '/api/auth/me'),
  /** public facts for the landing page */
  site: () => request<{ sourceUrl: string | null; hubUrl?: string | null; brand?: OrgBrand }>('GET', '/api/site'),
  login: (email: string, password: string) => request<{ user: User }>('POST', '/api/auth/login', { email, password }),
  logout: () => request('POST', '/api/auth/logout'),

  users: () => request<{ users: (User & { createdAt: number })[] }>('GET', '/api/users'),
  directory: () => request<{ users: Pick<User, 'id' | 'email' | 'name'>[] }>('GET', '/api/users/directory'),
  createUser: (u: { email: string; name: string; password: string; role: User['role'] }) => request('POST', '/api/users', u),
  changePassword: (current: string, next: string) => request('POST', '/api/auth/password', { current, next }),
  resetPassword: (userId: string, password: string) => request('PUT', `/api/users/${userId}/password`, { password }),

  courses: () => request<{ courses: CourseSummary[] }>('GET', '/api/courses'),
  createCourse: (title: string, language: 'da' | 'en') => request<{ id: string }>('POST', '/api/courses', { title, language }),
  course: (id: string) => request<{ id: string; revision: number; role: CourseRole; doc: Course }>('GET', `/api/courses/${id}`),
  saveCourse: (id: string, revision: number, doc: Course) =>
    request<{ revision: number }>('PUT', `/api/courses/${id}`, { revision, doc }),
  duplicateCourse: (id: string) => request<{ id: string }>('POST', `/api/courses/${id}/duplicate`),
  /** a plain link (the browser downloads the streamed zip itself) */
  courseFileUrl: (id: string) => `/api/courses/${id}/course-file`,
  deleteCourse: (id: string) => request('DELETE', `/api/courses/${id}`),

  members: (id: string) =>
    request<{ members: { userId: string; role: 'editor' | 'viewer'; name: string; email: string }[] }>('GET', `/api/courses/${id}/members`),
  addMember: (id: string, userId: string, role: 'editor' | 'viewer') => request('POST', `/api/courses/${id}/members`, { userId, role }),
  removeMember: (id: string, userId: string) => request('DELETE', `/api/courses/${id}/members/${userId}`),

  media: (courseId: string) => request<{ media: MediaItem[] }>('GET', `/api/courses/${courseId}/media`),
  /** Uploads a file: in one request when small, otherwise in parts (Cloudflare limits one request to 100 MB). */
  upload: async (courseId: string, file: File, onProgress?: (fraction: number) => void): Promise<MediaItem> => {
    if (file.size <= SINGLE_UPLOAD_BYTES) {
      const m = await request<MediaItem>('POST', `/api/courses/${courseId}/media?name=${encodeURIComponent(file.name)}`, file);
      onProgress?.(1);
      return m;
    }
    const mime = file.type || (file.name.toLowerCase().endsWith('.vtt') ? 'text/vtt' : 'application/octet-stream');
    const { uploadId, partSize } = await request<{ uploadId: string; partSize: number }>('POST', `/api/courses/${courseId}/uploads`, { filename: file.name, mime, size: file.size });
    const base = `/api/courses/${courseId}/uploads/${uploadId}`;
    try {
      const parts: { partNumber: number; etag: string }[] = [];
      for (let n = 1, offset = 0; offset < file.size; n++, offset += partSize) {
        const chunk = file.slice(offset, Math.min(offset + partSize, file.size), 'application/octet-stream');
        parts.push(await request<{ partNumber: number; etag: string }>('PUT', `${base}/${n}`, chunk));
        onProgress?.(Math.min(1, (offset + chunk.size) / file.size));
      }
      return await request<MediaItem>('POST', `${base}/complete`, { parts });
    } catch (e) {
      void request('DELETE', base).catch(() => undefined);
      throw e;
    }
  },
  updateMedia: (courseId: string, mediaId: string, patch: { alt?: string; filename?: string }) =>
    request('PATCH', `/api/courses/${courseId}/media/${mediaId}`, patch),
  deleteMedia: (courseId: string, mediaId: string) => request('DELETE', `/api/courses/${courseId}/media/${mediaId}`),

  brandLock: () => request<BrandLock>('GET', '/api/settings/brand'),
  setBrandLock: (lock: BrandLock) => request<BrandLock>('PUT', '/api/settings/brand', lock),

  library: () => request<{ items: LibraryItem[] }>('GET', '/api/library'),
  saveToLibrary: (body: { title: string; scope: 'personal' | 'org'; sourceCourseId: string; payload: { kind: 'blocks'; blocks: Block[] } | { kind: 'lesson'; lesson: BlocksLesson } }) =>
    request<{ id: string }>('POST', '/api/library', body),
  deleteLibraryItem: (id: string) => request('DELETE', `/api/library/${id}`),
  /** the item ready to insert: media copied into the course, fresh ids */
  insertFromLibrary: (courseId: string, itemId: string) =>
    request<{ kind: 'blocks'; blocks: Block[] } | { kind: 'lesson'; lesson: BlocksLesson }>('POST', `/api/courses/${courseId}/library/${itemId}`),
  importBlocks: (targetCourseId: string, body: { sourceCourseId: string; blocks: Block[]; lessonId?: string; newLessonTitle?: string }) =>
    request<{ lessonId: string; lessonTitle: string }>('POST', `/api/courses/${targetCourseId}/import-blocks`, body),

  versions: (id: string) => request<{ versions: CourseVersion[] }>('GET', `/api/courses/${id}/versions`),
  saveVersion: (id: string, label: string) => request('POST', `/api/courses/${id}/versions`, { label }),
  restoreVersion: (id: string, versionId: number, revision: number) =>
    request<{ revision: number; doc: Course }>('POST', `/api/courses/${id}/versions/${versionId}/restore`, { revision }),

  /** take or renew the edit lock; 423 with `lockedBy` (and `sameUser` for another tab of yours) when someone else has it */
  lock: (id: string, force = false) => request<{ expiresAt: number }>('POST', `/api/courses/${id}/lock`, { force }),
  /** sent as the page closes, so keepalive instead of the normal helper */
  unlock: (id: string) =>
    fetch(`/api/courses/${id}/lock`, { method: 'DELETE', credentials: 'same-origin', keepalive: true, headers: { [TAB_HEADER]: TAB_ID } }).catch(() => undefined),

  reviewLinks: (id: string) => request<{ links: ReviewLink[] }>('GET', `/api/courses/${id}/review-links`),
  createReviewLink: (id: string, days: number) => request<{ token: string; expiresAt: number }>('POST', `/api/courses/${id}/review-links`, { days }),
  revokeReviewLink: (id: string, token: string) => request('DELETE', `/api/courses/${id}/review-links/${token}`),

  comments: (id: string) => request<{ comments: CourseComment[] }>('GET', `/api/courses/${id}/comments`),
  addComment: (id: string, c: NewComment) => request<{ id: string }>('POST', `/api/courses/${id}/comments`, c),
  resolveComment: (id: string, commentId: string, resolved: boolean) => request('PATCH', `/api/courses/${id}/comments/${commentId}`, { resolved }),
  /** deletes the comment, and its replies when it starts a thread */
  deleteComment: (id: string, commentId: string) => request('DELETE', `/api/courses/${id}/comments/${commentId}`),

  review: (token: string) => request<{ doc: Course; comments: CourseComment[]; expiresAt: number }>('GET', `/api/review/${token}`),
  addReviewComment: (token: string, c: NewComment & { name: string }) => request<{ id: string }>('POST', `/api/review/${token}/comments`, c),
};

export interface CourseVersion {
  id: number;
  revision: number;
  /** 'auto', 'before-restore', 'Export SCORM …' or a name the author gave */
  label: string;
  createdAt: number;
  createdByName: string | null;
}

export interface ReviewLink {
  token: string;
  createdAt: number;
  expiresAt: number;
  expired: boolean;
}

export interface CourseComment {
  id: string;
  lessonId: string;
  blockId: string | null;
  parentId: string | null;
  authorName: string;
  /** set for authors; reviewers comment without an account */
  userId: string | null;
  body: string;
  createdAt: number;
  resolvedAt: number | null;
}

export interface NewComment {
  lessonId: string;
  blockId?: string | null;
  parentId?: string | null;
  body: string;
}

export const reviewUrl = (token: string) => `${location.origin}/review/${token}`;

/** Media refs → URLs the editor can load. */
export const resolveMedia = (ref: string) => (ref.startsWith('media:') ? `/api/media/${ref.slice(6)}` : ref);

export interface LibraryItem {
  id: string;
  title: string;
  scope: 'personal' | 'org';
  kind: 'blocks' | 'lesson';
  ownerName: string | null;
  mine: boolean;
  count: number;
  types: string[];
  createdAt: number;
}
