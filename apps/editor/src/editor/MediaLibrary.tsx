import { useEffect, useMemo, useState } from 'react';
import { collectMediaIds, type Course } from '@scomposer/schema';
import { api, type MediaItem, resolveMedia } from '../api';
import { fmt, useI18n } from '../i18n';
import { Modal } from '../Modal';
import { formatBytes } from '../shrinkImage';

type Filter = 'all' | 'used' | 'unused';

/**
 * Every file uploaded to the course: where it is used, its alt text (images),
 * and removal of files nothing uses any more.
 */
export function MediaLibrary({ course, readOnly, onClose }: { course: Course; readOnly: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const used = useMemo(() => new Set(collectMediaIds(course)), [course]);

  const load = () =>
    api
      .media(course.id)
      .then((r) => setItems(r.media.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))))
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id]);

  const unused = (items ?? []).filter((m) => !used.has(m.id));
  const shown = (items ?? []).filter((m) => (filter === 'all' ? true : filter === 'used' ? used.has(m.id) : !used.has(m.id)));
  const totalSize = (items ?? []).reduce((n, m) => n + m.size, 0);

  const remove = async (list: MediaItem[]) => {
    if (!list.length) return;
    const msg = list.length === 1 ? fmt(t.mediaDeleteOne, { name: list[0].filename }) : fmt(t.mediaDeleteMany, { n: list.length });
    if (!window.confirm(msg)) return;
    setBusy(true);
    setError(null);
    try {
      for (const m of list) await api.deleteMedia(course.id, m.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      void load();
    }
  };

  const saveAlt = async (m: MediaItem, alt: string) => {
    if ((m.alt ?? '') === alt) return;
    try {
      await api.updateMedia(course.id, m.id, { alt });
      setItems((xs) => xs?.map((x) => (x.id === m.id ? { ...x, alt } : x)) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal title={t.mediaLibrary} onClose={onClose} wide>
      <div className="media-lib-head">
        <div className="tabs-nav" role="tablist">
          {(['all', 'used', 'unused'] as Filter[]).map((f) => (
            <button key={f} type="button" role="tab" className="tab-btn" aria-selected={filter === f} onClick={() => setFilter(f)}>
              {{ all: t.mediaAll, used: t.mediaUsed, unused: t.mediaUnused }[f]}
              {items && ` (${f === 'all' ? items.length : f === 'used' ? items.length - unused.length : unused.length})`}
            </button>
          ))}
        </div>
        {items && <span className="muted">{fmt(t.mediaTotal, { size: formatBytes(totalSize) })}</span>}
      </div>
      {error && <p className="error">{error}</p>}
      {!items ? (
        <p className="muted">{t.loading}</p>
      ) : shown.length === 0 ? (
        <p className="muted">{t.mediaEmpty}</p>
      ) : (
        <ul className="media-lib-list">
          {shown.map((m) => {
            const isUsed = used.has(m.id);
            const isImage = m.mime.startsWith('image/');
            return (
              <li key={m.id} className="media-lib-item">
                <div className="media-lib-thumb">{isImage ? <img src={resolveMedia(m.ref)} alt="" loading="lazy" /> : <span>{m.filename.split('.').pop()?.toUpperCase()}</span>}</div>
                <div className="media-lib-info">
                  <strong title={m.filename}>{m.filename}</strong>
                  <span className="muted">
                    {formatBytes(m.size)} · <span className={`badge ${isUsed ? 'is-used' : 'is-unused'}`}>{isUsed ? t.mediaInUse : t.mediaNotUsed}</span>
                  </span>
                  {isImage && (
                    <input
                      className="input"
                      defaultValue={m.alt ?? ''}
                      placeholder={t.altText}
                      aria-label={`${t.altText}: ${m.filename}`}
                      readOnly={readOnly}
                      onBlur={(e) => void saveAlt(m, e.target.value.trim())}
                    />
                  )}
                </div>
                {!readOnly && !isUsed && (
                  <button type="button" className="btn btn-small btn-ghost danger-text" disabled={busy} onClick={() => void remove([m])}>
                    {t.delete}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="field-help">{t.mediaHelp}</p>
      {!readOnly && unused.length > 0 && (
        <div className="row end">
          <button type="button" className="btn btn-small btn-ghost danger-text" disabled={busy} onClick={() => void remove(unused)}>
            {fmt(t.mediaDeleteUnused, { n: unused.length })}
          </button>
        </div>
      )}
    </Modal>
  );
}
