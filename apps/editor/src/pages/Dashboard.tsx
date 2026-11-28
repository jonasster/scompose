import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { STYLES } from '@scomposer/schema';
import { api, type CourseSummary } from '../api';
import { fmt, useI18n } from '../i18n';
import { Modal } from '../Modal';
import { ImportError, importCourseFile, type ImportProgress, type ImportResult } from '../courseFile';

type ImportState = { status: 'busy'; progress: ImportProgress | null } | { status: 'done'; result: ImportResult } | { status: 'error'; message: string };

export function Dashboard() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<'da' | 'en'>(lang);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState<ImportState | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = () =>
    api
      .courses()
      .then((r) => setCourses(r.courses))
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const { id } = await api.createCourse(title.trim(), language);
    nav(`/courses/${id}`);
  };

  const runImport = async (file: File) => {
    setImporting({ status: 'busy', progress: null });
    try {
      const result = await importCourseFile(file, (progress) => setImporting({ status: 'busy', progress }));
      void load();
      if (!result.missing && !result.themeReset) {
        nav(`/courses/${result.id}`);
        return;
      }
      setImporting({ status: 'done', result });
    } catch (e) {
      const problem = e instanceof ImportError ? e.problem : null;
      const message =
        problem === 'not-a-zip'
          ? t.importNotZip
          : problem === 'not-a-course-file'
            ? t.importNotCourseFile
            : problem === 'newer-version'
              ? t.importNewer
              : problem === 'unsupported-compression'
                ? t.importCompression
                : problem === 'invalid-course'
                  ? t.importInvalid
                  : fmt(t.importFailed, { message: (e as Error).message });
      setImporting({ status: 'error', message });
    }
  };

  const dateFmt = new Intl.DateTimeFormat(lang === 'da' ? 'da-DK' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="page">
      <div className="page-head">
        <h1>{t.courses}</h1>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={() => fileInput.current?.click()}>
            {t.importCourse}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".zip,application/zip"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void runImport(file);
            }}
          />
          <button type="button" className="btn btn-kit" onClick={() => setCreating(true)}>
            + {t.newCourse}
          </button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {courses && courses.length === 0 && <p className="muted">{t.noCourses}</p>}
      <ul className="course-grid">
        {courses?.map((c) => (
          <li key={c.id} className="course-card">
            <Link to={`/courses/${c.id}`} className="course-card-main">
              <span
                className={`course-card-band${c.look?.mode === 'dark' ? ' is-dark' : ''}`}
                style={c.look ? ({ '--card-accent': c.look.accent } as React.CSSProperties) : undefined}
              >
                {c.look && STYLES[c.look.style] && <span className="course-card-style">{STYLES[c.look.style].name[lang]}</span>}
              </span>
              <h2>{c.title}</h2>
              <p className="muted">
                {t.updated} {dateFmt.format(c.updatedAt)}
                {c.ownerName && ` · ${c.ownerName}`}
              </p>
            </Link>
            <div className="course-card-actions">
              <button
                type="button"
                className="btn btn-small btn-ghost"
                onClick={async () => {
                  await api.duplicateCourse(c.id);
                  void load();
                }}
              >
                {t.duplicate}
              </button>
              <a className="btn btn-small btn-ghost" href={api.courseFileUrl(c.id)} download aria-label={t.downloadCourseFile} title={t.downloadCourseFileHelp}>
                {t.downloadShort}
              </a>
              <button
                type="button"
                className="btn btn-small btn-ghost danger course-card-delete"
                onClick={async () => {
                  if (!window.confirm(fmt(t.confirmDelete, { title: c.title }))) return;
                  await api.deleteCourse(c.id).catch((e) => setError(e.message));
                  void load();
                }}
              >
                {t.delete}
              </button>
            </div>
          </li>
        ))}
      </ul>

      {importing && (
        <Modal title={t.importingCourse} onClose={() => importing.status !== 'busy' && setImporting(null)}>
          {importing.status === 'busy' && (
            <div aria-live="polite">
              <p>{importing.progress && importing.progress.total ? fmt(t.importProgress, { done: Math.min(importing.progress.done + 1, importing.progress.total), total: importing.progress.total }) : t.importReading}</p>
              {importing.progress && importing.progress.total > 0 && (
                <progress
                  className="import-progress"
                  max={1}
                  value={(importing.progress.done + importing.progress.fraction) / importing.progress.total}
                />
              )}
            </div>
          )}
          {importing.status === 'error' && <p className="error" role="alert">{importing.message}</p>}
          {importing.status === 'done' && (
            <div aria-live="polite">
              <p>{fmt(t.importDone, { title: importing.result.title })}</p>
              {importing.result.missing > 0 && <p className="muted">{fmt(t.importMissing, { count: importing.result.missing })}</p>}
              {importing.result.themeReset && <p className="muted">{t.importThemeReset}</p>}
            </div>
          )}
          {importing.status !== 'busy' && (
            <div className="row end">
              <button type="button" className="btn btn-ghost" onClick={() => setImporting(null)}>
                {t.close}
              </button>
              {importing.status === 'done' && (
                <button type="button" className="btn" onClick={() => nav(`/courses/${importing.result.id}`)}>
                  {t.importOpen}
                </button>
              )}
            </div>
          )}
        </Modal>
      )}

      {creating && (
        <Modal title={t.newCourse} onClose={() => setCreating(false)}>
          <form onSubmit={create}>
            <div className="field">
              <label className="field-label" htmlFor="new-title">
                {t.courseTitle}
              </label>
              <input id="new-title" className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="new-lang">
                {t.courseLanguage}
              </label>
              <select id="new-lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value as 'da' | 'en')}>
                <option value="da">Dansk</option>
                <option value="en">English</option>
              </select>
            </div>
            <div className="row end">
              <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
                {t.cancel}
              </button>
              <button type="submit" className="btn">
                {t.create}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
