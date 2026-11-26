import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type CourseSummary } from '../api';
import { fmt, useI18n } from '../i18n';
import { Modal } from '../Modal';

export function Dashboard() {
  const { t, lang } = useI18n();
  const nav = useNavigate();
  const [courses, setCourses] = useState<CourseSummary[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<'da' | 'en'>(lang);
  const [error, setError] = useState<string | null>(null);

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

  const dateFmt = new Intl.DateTimeFormat(lang === 'da' ? 'da-DK' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="page">
      <div className="page-head">
        <h1>{t.courses}</h1>
        <button type="button" className="btn" onClick={() => setCreating(true)}>
          + {t.newCourse}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {courses && courses.length === 0 && <p className="muted">{t.noCourses}</p>}
      <ul className="course-grid">
        {courses?.map((c) => (
          <li key={c.id} className="course-card">
            <Link to={`/courses/${c.id}`} className="course-card-main">
              <span className="course-card-band" aria-hidden="true" />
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
              <button
                type="button"
                className="btn btn-small btn-ghost danger"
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
