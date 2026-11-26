import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { Course } from '@scomposer/schema';
import { createLocalRuntime } from '@scomposer/scorm';
import { Player } from '@scomposer/player';
import { api, resolveMedia } from '../api';
import { useI18n } from '../i18n';

const widths = { desktop: '100%', tablet: '820px', mobile: '390px' } as const;
type Device = keyof typeof widths;

const storageKey = (id: string) => `sb-preview-${id}`;

/** Preview shell: device switcher + an iframe so the player's responsive CSS reacts to the chosen width. */
export function Preview() {
  const { courseId = '' } = useParams();
  const [params] = useSearchParams();
  const { t } = useI18n();
  const [device, setDevice] = useState<Device>('desktop');
  const [nonce, setNonce] = useState(0);
  const lesson = params.get('lesson');

  const reset = () => {
    try {
      localStorage.removeItem(storageKey(courseId));
    } catch {
      /* ignore */
    }
    setNonce((n) => n + 1);
  };

  return (
    <div className="preview">
      <header className="editor-top">
        <Link to={`/courses/${courseId}`} className="btn btn-ghost btn-small">
          ← {t.backToEditor}
        </Link>
        <div className="segmented" role="group" aria-label={t.preview}>
          {(Object.keys(widths) as Device[]).map((d) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)}>
              {t[d]}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-small btn-ghost" onClick={reset}>
          {t.resetProgress}
        </button>
      </header>
      <div className="preview-stage">
        <iframe
          key={nonce}
          title={t.preview}
          className={`preview-frame is-${device}`}
          style={{ width: widths[device] }}
          src={`/courses/${courseId}/frame${lesson ? `?lesson=${lesson}` : ''}`}
        />
      </div>
    </div>
  );
}

/** Rendered inside the preview iframe: just the player against a local (no-LMS) runtime. */
export function PreviewFrame() {
  const { courseId = '' } = useParams();
  const [params] = useSearchParams();
  const [course, setCourse] = useState<Course | null>(null);
  const [error, setError] = useState<string | null>(null);
  const runtime = useMemo(() => createLocalRuntime(storageKey(courseId)), [courseId]);

  useEffect(() => {
    api
      .course(courseId)
      .then((r) => setCourse(r.doc))
      .catch((e) => setError(e.message));
  }, [courseId]);

  useEffect(() => {
    document.body.classList.add('is-frame');
    return () => document.body.classList.remove('is-frame');
  }, []);

  if (error) return <p className="page-message error">{error}</p>;
  if (!course) return null;
  return <Player course={course} runtime={runtime} resolveMedia={resolveMedia} startLessonId={params.get('lesson') ?? undefined} />;
}
