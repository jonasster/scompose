import { useEffect, useMemo, useState } from 'react';
import { findBlock, type Course } from '@scomposer/schema';
import { api, reviewUrl, type CourseComment, type CourseVersion, type NewComment, type ReviewLink } from '../api';
import { fmt, useI18n } from '../i18n';
import { Modal } from '../Modal';
import { blockLabel } from './LessonCanvas';
import type { CourseDoc } from './useCourseDoc';

export const formatWhen = (ts: number, lang: 'da' | 'en') =>
  new Intl.DateTimeFormat(lang === 'da' ? 'da-DK' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(ts);

/** Version history: named and automatic snapshots, restore one. */
export function HistoryDialog({ courseId, doc, onClose }: { courseId: string; doc: CourseDoc; onClose: () => void }) {
  const { t, lang } = useI18n();
  const [versions, setVersions] = useState<CourseVersion[] | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = () =>
    api
      .versions(courseId)
      .then((r) => setVersions(r.versions))
      .catch((e) => setError(e.message));
  useEffect(() => void load(), [courseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const label = (v: CourseVersion) => (v.label === 'auto' ? t.versionAuto : v.label === 'before-restore' ? t.versionBeforeRestore : v.label);

  const save = async () => {
    setError(null);
    try {
      await doc.saveNow();
      await api.saveVersion(courseId, name.trim());
      setName('');
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const restore = async (v: CourseVersion) => {
    if (!confirm(fmt(t.restoreConfirm, { date: formatWhen(v.createdAt, lang) }))) return;
    setError(null);
    try {
      await doc.saveNow();
      const r = await api.restoreVersion(courseId, v.id, doc.revision());
      doc.replace(r.doc, r.revision);
      setNotice(t.restored);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal title={t.historyTitle} onClose={onClose} wide>
      <p className="muted">{t.historyHelp}</p>
      {!doc.readOnly && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) void save();
          }}
        >
          <input className="input" style={{ flex: 1 }} value={name} maxLength={120} placeholder={t.versionName} aria-label={t.versionName} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn btn-small" disabled={!name.trim()}>
            {t.saveVersion}
          </button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="ok" role="status">{notice}</p>}
      {versions && versions.length === 0 && <p className="muted">{t.noVersions}</p>}
      {versions && versions.length > 0 && (
        <ul className="version-list">
          {versions.map((v) => (
            <li key={v.id}>
              <div>
                <strong className={v.label === 'auto' || v.label === 'before-restore' ? 'is-auto' : ''}>{label(v)}</strong>
                <span className="muted">
                  {formatWhen(v.createdAt, lang)}
                  {v.createdByName ? ` · ${v.createdByName}` : ''}
                </span>
              </div>
              {!doc.readOnly && (
                <button type="button" className="btn btn-small btn-ghost" onClick={() => void restore(v)}>
                  {t.restore}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

/** Where a comment points, in words: "Lesson 2 › Image". */
export function commentTarget(course: Course, c: Pick<CourseComment, 'lessonId' | 'blockId'>, t: ReturnType<typeof useI18n>['t'], lang: 'da' | 'en') {
  const lesson = course.outline.find((i) => i.id === c.lessonId);
  const lessonTitle = lesson && lesson.kind === 'lesson' ? lesson.title : t.removedLesson;
  if (!c.blockId) return `${lessonTitle} › ${t.wholeLesson}`;
  const hit = findBlock(course, c.blockId);
  return `${lessonTitle} › ${hit ? blockLabel(hit.block, lang) : t.removedBlock}`;
}

/** Threads of comments with replies; resolving and jumping to the block are optional. */
export function CommentThreads({
  course,
  comments,
  showResolved,
  onReply,
  onResolve,
  onDelete,
  onGo,
}: {
  course: Course;
  comments: CourseComment[];
  showResolved: boolean;
  onReply: (c: NewComment) => Promise<void>;
  onResolve?: (id: string, resolved: boolean) => void;
  /** authors only: delete a reply, or a whole thread when given its first comment */
  onDelete?: (id: string) => void;
  onGo?: (lessonId: string, blockId: string | null) => void;
}) {
  const { t, lang } = useI18n();
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const roots = comments.filter((c) => !c.parentId && (showResolved || !c.resolvedAt));
  const replies = useMemo(() => {
    const m = new Map<string, CourseComment[]>();
    for (const c of comments) if (c.parentId) m.set(c.parentId, [...(m.get(c.parentId) ?? []), c]);
    return m;
  }, [comments]);

  if (roots.length === 0) return <p className="muted">{t.noComments}</p>;

  const one = (c: CourseComment) => (
    <div className="comment">
      <div className="comment-meta">
        <strong>{c.authorName}</strong>
        {!c.userId && <span className="comment-tag">{t.reviewer}</span>}
        <span className="muted">{formatWhen(c.createdAt, lang)}</span>
        {onDelete && (
          <button
            type="button"
            className="link-btn comment-delete"
            aria-label={`${t.delete}: ${c.authorName}, ${formatWhen(c.createdAt, lang)}`}
            onClick={() => confirm(c.parentId ? t.deleteReplyConfirm : t.deleteThreadConfirm) && onDelete(c.id)}
          >
            {t.delete}
          </button>
        )}
      </div>
      <p className="comment-body">{c.body}</p>
    </div>
  );

  return (
    <ul className="comment-threads">
      {roots.map((c) => (
        <li key={c.id} className={`comment-thread${c.resolvedAt ? ' is-resolved' : ''}`}>
          <div className="comment-target">
            {onGo ? (
              <button type="button" className="link-btn" onClick={() => onGo(c.lessonId, c.blockId)} title={t.goToBlock}>
                {commentTarget(course, c, t, lang)}
              </button>
            ) : (
              commentTarget(course, c, t, lang)
            )}
          </div>
          {one(c)}
          {(replies.get(c.id) ?? []).map((r) => (
            <div key={r.id} className="comment-reply">
              {one(r)}
            </div>
          ))}
          {replyTo === c.id ? (
            <form
              className="comment-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!body.trim()) return;
                setBusy(true);
                try {
                  await onReply({ lessonId: c.lessonId, blockId: c.blockId, parentId: c.id, body: body.trim() });
                  setBody('');
                  setReplyTo(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <textarea className="input" rows={2} value={body} maxLength={2000} aria-label={t.reply} autoFocus onChange={(e) => setBody(e.target.value)} />
              <div className="row">
                <button type="submit" className="btn btn-small" disabled={busy || !body.trim()}>
                  {t.send}
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setReplyTo(null)}>
                  {t.cancel}
                </button>
              </div>
            </form>
          ) : (
            <div className="row comment-actions">
              <button type="button" className="btn btn-small btn-ghost" onClick={() => (setReplyTo(c.id), setBody(''))}>
                {t.reply}
              </button>
              {onResolve && (
                <button type="button" className="btn btn-small btn-ghost" onClick={() => onResolve(c.id, !c.resolvedAt)}>
                  {c.resolvedAt ? t.reopen : `✓ ${t.resolve}`}
                </button>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function ReviewLinks({ courseId, canEdit }: { courseId: string; canEdit: boolean }) {
  const { t, lang } = useI18n();
  const [links, setLinks] = useState<ReviewLink[]>([]);
  const [days, setDays] = useState(14);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () =>
    api
      .reviewLinks(courseId)
      .then((r) => setLinks(r.links))
      .catch((e) => setError(e.message));
  useEffect(() => void load(), [courseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async (token: string) => {
    try {
      await navigator.clipboard.writeText(reviewUrl(token));
      setCopied(token);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // No clipboard access: select the address so it can be copied by hand.
      const input = document.getElementById(`rl-${token}`) as HTMLInputElement | null;
      input?.focus();
      input?.select();
      setError(t.copyManually);
    }
  };

  return (
    <section className="review-links">
      <h3>{t.reviewLinks}</h3>
      <p className="muted">{t.reviewLinksHelp}</p>
      {links.map((l) => (
        <div key={l.token} className={`review-link${l.expired ? ' is-expired' : ''}`}>
          <input id={`rl-${l.token}`} className="input" readOnly value={reviewUrl(l.token)} aria-label={t.reviewLinks} onFocus={(e) => e.target.select()} />
          <span className="muted">{l.expired ? t.expiredLink : fmt(t.expiresOn, { date: formatWhen(l.expiresAt, lang) })}</span>
          {!l.expired && (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => void copy(l.token)}>
              {copied === l.token ? `✓ ${t.linkCopied}` : t.copyLink}
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn btn-small btn-ghost danger" onClick={() => void api.revokeReviewLink(courseId, l.token).then(load)}>
              {t.revoke}
            </button>
          )}
        </div>
      ))}
      {canEdit && (
        <div className="row">
          <label className="row">
            <span className="field-label">{t.linkDays}</span>
            <input className="input input-number" type="number" min={1} max={90} value={days} onChange={(e) => setDays(Math.max(1, Math.min(90, Number(e.target.value) || 14)))} />
          </label>
          <button
            type="button"
            className="btn btn-small"
            onClick={async () => {
              try {
                const r = await api.createReviewLink(courseId, days);
                await load();
                void copy(r.token);
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.createReviewLink}
          </button>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}

/** Review links and all comments on the course. */
export function CommentsDialog({
  course,
  canEdit,
  comments,
  reload,
  onGo,
  onClose,
}: {
  course: Course;
  canEdit: boolean;
  comments: CourseComment[];
  reload: () => Promise<void>;
  onGo: (lessonId: string, blockId: string | null) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [showResolved, setShowResolved] = useState(false);
  return (
    <Modal title={t.comments} onClose={onClose} wide>
      <ReviewLinks courseId={course.id} canEdit={canEdit} />
      <section>
        <div className="row comments-head">
          <h3>{t.comments}</h3>
          <label className="checkbox">
            <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
            {t.showResolved}
          </label>
        </div>
        <CommentThreads
          course={course}
          comments={comments}
          showResolved={showResolved}
          onReply={async (c) => {
            await api.addComment(course.id, c);
            await reload();
          }}
          onResolve={
            canEdit
              ? async (id, resolved) => {
                  await api.resolveComment(course.id, id, resolved);
                  await reload();
                }
              : undefined
          }
          onDelete={
            canEdit
              ? async (id) => {
                  await api.deleteComment(course.id, id);
                  await reload();
                }
              : undefined
          }
          onGo={onGo}
        />
      </section>
    </Modal>
  );
}

/** Open comment threads per top-level canvas block (comments on blocks inside columns count for the columns block). */
export function openCountsByBlock(course: Course, comments: CourseComment[]) {
  const counts: Record<string, number> = {};
  for (const c of comments) {
    if (c.parentId || c.resolvedAt || !c.blockId) continue;
    const hit = findBlock(course, c.blockId);
    const id = hit?.parent?.block.id ?? c.blockId;
    counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}
