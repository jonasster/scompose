import { and, eq, isNull } from 'drizzle-orm';
import type { SessionUser } from './auth';
import { courseMembers, courses, type Db } from './db';

export type CourseRole = 'owner' | 'editor' | 'viewer';

export async function courseRole(db: Db, user: SessionUser, courseId: string): Promise<CourseRole | null> {
  const [c] = await db
    .select({ ownerId: courses.ownerId })
    .from(courses)
    .where(and(eq(courses.id, courseId), isNull(courses.deletedAt)));
  if (!c) return null;
  if (c.ownerId === user.id) return 'owner';
  const [m] = await db
    .select({ role: courseMembers.role })
    .from(courseMembers)
    .where(and(eq(courseMembers.courseId, courseId), eq(courseMembers.userId, user.id)));
  if (m) return m.role;
  if (user.role === 'admin') return 'editor';
  return null;
}

export const canEdit = (role: CourseRole | null) => role === 'owner' || role === 'editor';
