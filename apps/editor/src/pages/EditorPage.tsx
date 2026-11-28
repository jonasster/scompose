import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { effectiveAccent, findBlock } from '@scomposer/schema';
import { api, type CourseComment } from '../api';
import { fmt, useI18n } from '../i18n';
import { CommentsDialog, HistoryDialog, openCountsByBlock } from '../editor/Collab';
import { BlockForm, blockHead } from '../editor/BlockForm';
import { CourseSettings, type SettingsTab } from '../editor/CourseSettings';
import { ExportDialog } from '../editor/ExportDialog';
import { TranslateDialog } from '../editor/TranslateDialog';
import { LogoMark } from '../LogoMark';
import { Menu } from '../editor/Menu';
import { LessonCanvas } from '../editor/LessonCanvas';
import { MediaLibrary } from '../editor/MediaLibrary';
import { A11yPanel, useA11yIssues } from '../editor/A11yPanel';
import { Outline } from '../editor/Outline';
import { QuizEditor } from '../editor/QuizEditor';
import { useCourseDoc, type SaveStatus } from '../editor/useCourseDoc';

const isPending = (s: SaveStatus) => s === 'saving' || s === 'unsaved';

/**
 * Autosave runs after almost every edit. A pending state ("Unsaved", "Saving…") shows only once it
 * has lasted 300ms, and then stays at least 500ms, so quick saves never make the top bar flicker.
 */
function useSteadyStatus(status: SaveStatus) {
  const [shown, setShown] = useState(status);
  const shownAt = useRef(0);
  useEffect(() => {
    if (isPending(status)) {
      if (isPending(shown)) return setShown(status);
      const id = window.setTimeout(() => {
        shownAt.current = Date.now();
        setShown(status);
      }, 300);
      return () => window.clearTimeout(id);
    }
    const hold = isPending(shown) ? Math.max(0, 500 - (Date.now() - shownAt.current)) : 0;
    const id = window.setTimeout(() => setShown(status), hold);
    return () => window.clearTimeout(id);
  }, [status, shown]);
  return shown;
}

export function EditorPage() {
  const { courseId = '' } = useParams();
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const doc = useCourseDoc(courseId);
  const saveStatus = useSteadyStatus(doc.status);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'settings' | 'export' | 'media' | 'a11y' | 'history' | 'comments' | 'translate' | null>(null);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const openSettings = (tab: SettingsTab) => {
    setSettingsTab(tab);
    setDialog('settings');
  };
  const [comments, setComments] = useState<CourseComment[]>([]);
  const loadComments = useCallback(
    () =>
      api
        .comments(courseId)
        .then((r) => setComments(r.comments))
        .catch(() => undefined),
    [courseId],
  );
  useEffect(() => void loadComments(), [loadComments]);

  const course = doc.doc;
  const a11yIssues = useA11yIssues(course);
  const a11yErrors = a11yIssues.filter((i) => i.severity === 'error').length;
  const a11yCount = a11yIssues.length;
  const commentCounts = useMemo(() => (course ? openCountsByBlock(course, comments) : {}), [course, comments]);
  const openComments = comments.filter((c) => !c.parentId && !c.resolvedAt).length;
  const goTo = (lid: string, bid: string | null) => {
    setDialog(null);
    setLessonId(lid);
    setBlockId(bid);
    if (bid) setTimeout(() => (document.getElementById(`canvas-${bid}`) ?? document.querySelector(`[data-canvas-block="${bid}"]`))?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
  };

  // Default to the first lesson.
  useEffect(() => {
    if (course && (!lessonId || !course.outline.some((i) => i.id === lessonId))) {
      setLessonId(course.outline.find((i) => i.kind === 'lesson')?.id ?? null);
    }
  }, [course, lessonId]);

  // Undo / redo shortcuts outside text fields (TipTap and inputs keep their own undo).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' && e.key.toLowerCase() !== 'y') return;
      e.preventDefault();
      if (e.key.toLowerCase() === 'y' || e.shiftKey) doc.redo();
      else doc.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc]);

  if (doc.loadError) return <div className="page-message error">{doc.loadError}</div>;
  if (!course) return <div className="page-message">{t.loading}</div>;

  const lesson = course.outline.find((i) => i.id === lessonId && i.kind === 'lesson');
  const selected = blockId ? findBlock(course, blockId) : null;
  const head = selected ? blockHead(selected.block, lang) : null;
  const statusText = { saved: t.saved, saving: t.saving, unsaved: t.unsaved, error: t.saveError, conflict: t.conflict }[saveStatus];

  return (
    <div className="editor">
      <header className="editor-top">
        <Link to="/" className="btn btn-ghost btn-small editor-home">
          <LogoMark size={18} />← {t.courses}
        </Link>
        <input
          className="course-title-input"
          value={course.title}
          readOnly={doc.readOnly}
          aria-label={t.courseTitle}
          onChange={(e) => doc.update((c) => void (c.title = e.target.value), 'course-title')}
        />
        <span className={`save-status is-${saveStatus}`} role="status">
          {doc.lockedBy ? (doc.lockedBySelf ? t.lockedSelfShort : fmt(t.lockedShort, { name: doc.lockedBy })) : doc.readOnly ? t.readOnly : statusText}
        </span>
        <div className="editor-actions">
          <button type="button" className="icon-btn" disabled={!doc.canUndo} onClick={doc.undo} aria-label={t.undo} title={`${t.undo} (Ctrl+Z)`}>
            ↶
          </button>
          <button type="button" className="icon-btn" disabled={!doc.canRedo} onClick={doc.redo} aria-label={t.redo} title={`${t.redo} (Ctrl+Shift+Z)`}>
            ↷
          </button>
          <button type="button" className={`btn btn-small btn-ghost a11y-btn${a11yErrors ? ' has-errors' : ''}`} onClick={() => setDialog('a11y')} title={t.a11yTitle}>
            {t.a11yCheck}
            {a11yCount > 0 && <span className="a11y-count">{a11yCount}</span>}
          </button>
          {/* Occasional work goes in two menus: reviewing the course, and the course as a whole. */}
          <Menu
            items={[
              { label: t.comments, badge: openComments > 0 ? openComments : undefined, onSelect: () => setDialog('comments') },
              { label: t.history, onSelect: () => setDialog('history') },
            ]}
          >
            {t.review}
            {openComments > 0 && <span className="a11y-count comment-count">{openComments}</span>}
            <span className="menu-caret" aria-hidden="true" />
          </Menu>
          <Menu
            align="end"
            items={[
              // one item per settings tab, so the menu says where things are
              ...([
                ['general', t.courseDetails],
                ['design', t.design],
                ['tracking', t.tracking],
                ['sharing', t.sharing],
              ] as [SettingsTab, string][]).map(([tab, label]) => ({ label, onSelect: () => openSettings(tab) })),
              { label: t.mediaLibrary, separator: true, onSelect: () => setDialog('media') },
              { label: t.translate, onSelect: () => setDialog('translate') },
            ]}
          >
            {t.courseMenu}
            <span className="menu-caret" aria-hidden="true" />
          </Menu>
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={async () => {
              await doc.saveNow();
              nav(`/courses/${courseId}/preview${lessonId ? `?lesson=${lessonId}` : ''}`);
            }}
          >
            {t.preview}
          </button>
          <button type="button" className="btn btn-small btn-kit" onClick={() => setDialog('export')}>
            {t.export}
          </button>
        </div>
      </header>

      {doc.lockedBy && (
        <div className="lock-banner" role="status">
          <span>🔒 {doc.lockedBySelf ? t.lockedSelf : fmt(t.lockedBy, { name: doc.lockedBy })}</span>
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={() => {
              if (confirm(doc.lockedBySelf ? t.takeOverSelfConfirm : fmt(t.takeOverConfirm, { name: doc.lockedBy ?? '' }))) void doc.takeOver();
            }}
          >
            {t.takeOver}
          </button>
        </div>
      )}

      <div className="editor-body">
        <aside className="editor-outline">
          <Outline
            course={course}
            selectedId={lessonId}
            onSelect={(id) => {
              setLessonId(id);
              setBlockId(null);
            }}
            update={doc.update}
            readOnly={doc.readOnly}
          />
        </aside>

        <main className="editor-canvas">
          {!lesson || lesson.kind !== 'lesson' ? (
            <p className="page-message">{t.selectLesson}</p>
          ) : lesson.lessonType === 'blocks' ? (
            <LessonCanvas
              course={course}
              lesson={lesson}
              selectedBlockId={blockId}
              onSelectBlock={setBlockId}
              update={doc.update}
              readOnly={doc.readOnly}
              commentCounts={commentCounts}
              onOpenComments={() => setDialog('comments')}
            />
          ) : (
            <QuizEditor lesson={lesson} update={doc.update} readOnly={doc.readOnly} contentLang={course.language} courseId={course.id} />
          )}
        </main>

        {selected && (
          <aside className="editor-panel" aria-label={t.blockSettings}>
            <header className="panel-head">
              <h2 className="panel-block-name">
                <span className={`insert-icon fam-${head!.family}`} aria-hidden="true" />
                {head!.name}
                <span className="sr-only">: {t.blockSettings}</span>
              </h2>
              <button type="button" className="icon-btn" onClick={() => setBlockId(null)} aria-label={t.close}>
                ✕
              </button>
            </header>
            <fieldset disabled={doc.readOnly} className="plain">
              <BlockForm
                key={selected.block.id}
                courseId={course.id}
                accent={effectiveAccent(course.theme)}
                block={selected.block}
                inColumn={!!selected.parent}
                change={(fn, key) =>
                  doc.update((c) => {
                    const hit = findBlock(c, selected.block.id);
                    if (hit) fn(hit.block);
                  }, key)
                }
                onUnwrap={(columnsId) =>
                  doc.update((c) => {
                    const hit = findBlock(c, columnsId);
                    if (hit?.block.type === 'columns' && !hit.parent) {
                      hit.container.splice(hit.index, 1, ...hit.block.columns.flatMap((col) => col.blocks));
                    }
                  })
                }
              />
            </fieldset>
          </aside>
        )}
      </div>

      {dialog === 'settings' && (
        <CourseSettings course={course} update={doc.update} isOwner={doc.role === 'owner'} initialTab={settingsTab} onClose={() => setDialog(null)} />
      )}
      {dialog === 'a11y' && (
        <A11yPanel
          course={course}
          onClose={() => setDialog(null)}
          onGo={(lid, bid) => {
            setDialog(null);
            setLessonId(lid);
            setBlockId(bid ?? null);
            if (bid) setTimeout(() => document.getElementById(`canvas-${bid}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
          }}
        />
      )}
      {dialog === 'history' && <HistoryDialog courseId={courseId} doc={doc} onClose={() => setDialog(null)} />}
      {dialog === 'comments' && (
        <CommentsDialog
          course={course}
          canEdit={doc.role !== 'viewer'}
          comments={comments}
          reload={loadComments}
          onGo={goTo}
          onClose={() => {
            setDialog(null);
            void loadComments();
          }}
        />
      )}
      {dialog === 'media' && <MediaLibrary course={course} readOnly={doc.readOnly} onClose={() => setDialog(null)} />}
      {dialog === 'translate' && (
        <TranslateDialog
          course={course}
          beforeExport={doc.saveNow}
          onClose={() => setDialog(null)}
          // a full load, so the edit lock and autosave start cleanly for the other course
          onOpen={(id) => window.location.assign(`/courses/${id}`)}
        />
      )}
      {dialog === 'export' && <ExportDialog course={course} beforeExport={doc.saveNow} onClose={() => setDialog(null)} onReview={() => setDialog('a11y')} />}
    </div>
  );
}
