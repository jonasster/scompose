import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { findBlock, type Course } from '@scomposer/schema';
import { createLocalRuntime } from '@scomposer/scorm';
import { Player } from '@scomposer/player';
import { api, type CourseComment } from '../api';
import { CommentThreads, commentTarget } from '../editor/Collab';
import { fmt, useI18n } from '../i18n';

const NAME_KEY = 'sb-reviewer-name';

/**
 * Public review page: the course in the player, plus a panel where reviewers (no account)
 * leave comments on a lesson or on a block they click.
 */
export function Review() {
  const { token = '' } = useParams();
  const { t, lang } = useI18n();
  const [course, setCourse] = useState<Course | null>(null);
  const [comments, setComments] = useState<CourseComment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [target, setTarget] = useState<{ lessonId: string; blockId: string | null } | null>(null);
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const runtime = useMemo(() => createLocalRuntime(`sb-review-${token}`), [token]);
  const resolveMedia = useCallback((ref: string) => (ref.startsWith('media:') ? `/api/review/${token}/media/${ref.slice(6)}` : ref), [token]);

  const load = useCallback(
    () =>
      api
        .review(token)
        .then((r) => {
          setCourse((c) => c ?? r.doc);
          setComments(r.comments);
        })
        .catch(() => setError(t.reviewInvalid)),
    [token, t.reviewInvalid],
  );
  useEffect(() => void load(), [load]);

  // Pick a block: the next click inside the player chooses it instead of acting on it.
  useEffect(() => {
    const el = stage.current;
    if (!el || !picking || !view) return;
    const onClick = (e: MouseEvent) => {
      const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-block-id]');
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      setTarget({ lessonId: view, blockId: hit.dataset.blockId ?? null });
      setPicking(false);
      setPanelOpen(true);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicking(false);
    el.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [picking, view]);

  // Mark blocks that have open comments, and the one being commented on.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const apply = () => {
      el.querySelectorAll('[data-sb-comments]').forEach((n) => n.removeAttribute('data-sb-comments'));
      el.querySelectorAll('.is-comment-target').forEach((n) => n.classList.remove('is-comment-target'));
      const counts: Record<string, number> = {};
      for (const c of comments) if (!c.parentId && !c.resolvedAt && c.blockId && c.lessonId === view) counts[c.blockId] = (counts[c.blockId] ?? 0) + 1;
      for (const [id, n] of Object.entries(counts)) el.querySelector(`[data-block-id="${CSS.escape(id)}"]`)?.setAttribute('data-sb-comments', String(n));
      if (target?.blockId) el.querySelector(`[data-block-id="${CSS.escape(target.blockId)}"]`)?.classList.add('is-comment-target');
    };
    apply();
    const timer = setTimeout(apply, 400); // after the lesson has rendered
    return () => clearTimeout(timer);
  }, [comments, view, target]);

  // Changing lesson drops a target from another lesson.
  useEffect(() => {
    if (target && target.lessonId !== view) setTarget(null);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <p className="page-message error">{error}</p>;
  if (!course) return null;

  const lessonComments = comments.filter((c) => c.lessonId === view);
  const openHere = lessonComments.filter((c) => !c.parentId && !c.resolvedAt).length;
  const send = async (payload: { lessonId: string; blockId?: string | null; parentId?: string | null; body: string }) => {
    localStorage.setItem(NAME_KEY, name.trim());
    await api.addReviewComment(token, { ...payload, name: name.trim() });
    await load();
  };

  return (
    <div className={`review-page${picking ? ' is-picking' : ''}${panelOpen ? ' panel-open' : ''}`}>
      <div className="review-stage" ref={stage}>
        <Player course={course} runtime={runtime} resolveMedia={resolveMedia} onViewChange={setView} />
      </div>

      <button type="button" className="review-fab" onClick={() => setPanelOpen(true)}>
        💬 {t.comments}
        {openHere > 0 && <span className="a11y-count">{openHere}</span>}
      </button>

      <aside className="review-panel" aria-label={t.comments}>
        <header className="review-panel-head">
          <h2>{t.comments}</h2>
          <button type="button" className="icon-btn review-close" onClick={() => setPanelOpen(false)} aria-label={t.close}>
            ✕
          </button>
        </header>
        <div className="review-panel-body">
          <p className="muted">{t.reviewIntro}</p>
          <label className="field">
            <span className="field-label">{t.yourName}</span>
            <input className="input" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </label>

          {!view ? (
            <p className="muted">{t.reviewOpenLesson}</p>
          ) : (
            <>
              <div className="row">
                <button type="button" className="btn btn-small" aria-pressed={picking} onClick={() => (setPicking((p) => !p), setPanelOpen(false))}>
                  {picking ? t.pickBlock : `＋ ${t.commentMode}`}
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setTarget({ lessonId: view, blockId: null })}>
                  {t.wholeLesson}
                </button>
              </div>

              {target && (
                <form
                  className="comment-form review-new"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!name.trim() || !body.trim()) return;
                    setBusy(true);
                    try {
                      await send({ lessonId: target.lessonId, blockId: target.blockId, body: body.trim() });
                      setBody('');
                      setTarget(null);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <p className="comment-target">{fmt(t.commentOn, { what: commentTarget(course, target, t, lang) })}</p>
                  <textarea className="input" rows={3} value={body} maxLength={2000} aria-label={t.writeComment} placeholder={t.writeComment} autoFocus onChange={(e) => setBody(e.target.value)} />
                  {!name.trim() && <p className="field-help">{t.yourName} ↑</p>}
                  <div className="row">
                    <button type="submit" className="btn btn-small" disabled={busy || !name.trim() || !body.trim()}>
                      {t.send}
                    </button>
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => setTarget(null)}>
                      {t.cancel}
                    </button>
                  </div>
                </form>
              )}

              <h3 className="review-sub">{t.commentsHere}</h3>
              <CommentThreads
                course={course}
                comments={lessonComments}
                showResolved={false}
                onReply={async (c) => {
                  if (!name.trim()) {
                    alert(t.yourName);
                    throw new Error('name');
                  }
                  await send(c);
                }}
                onGo={(_, blockId) => {
                  const hit = blockId ? findBlock(course, blockId) : null;
                  if (!hit) return;
                  setPanelOpen(false);
                  stage.current?.querySelector(`[data-block-id="${CSS.escape(blockId!)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
                }}
              />
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
