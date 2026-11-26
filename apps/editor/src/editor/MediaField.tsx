import { useRef, useState } from 'react';
import { api, type MediaItem, resolveMedia } from '../api';
import { fmt, useI18n } from '../i18n';
import { formatBytes, shrinkImage } from '../shrinkImage';

interface Props {
  courseId: string;
  value: string;
  /** `item` is set when a file was uploaded or picked, so callers can reuse its stored alt text */
  onChange: (ref: string, item?: MediaItem) => void;
  accept: string;
  label: string;
  /** file = captions (VTT); document = PDF/Office files for downloads */
  kind: 'image' | 'video' | 'audio' | 'file' | 'document';
}

export function MediaField({ courseId, value, onChange, accept, label, kind }: Props) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [library, setLibrary] = useState<MediaItem[] | null>(null);

  const upload = async (original: File) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const { file, reduced } = kind === 'image' ? await shrinkImage(original) : { file: original, reduced: undefined };
      const m = await api.upload(courseId, file, file.size > 20 * 1024 * 1024 ? setProgress : undefined);
      onChange(m.ref, m);
      if (reduced) setNote(fmt(t.imageReduced, { from: formatBytes(reduced.from), to: formatBytes(reduced.to) }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const openLibrary = async () => {
    const r = await api.media(courseId);
    setLibrary(
      r.media.filter((m) =>
        kind === 'file' ? m.filename.endsWith('.vtt') || m.mime === 'text/vtt' : kind === 'document' ? m.mime.startsWith('application/') : m.mime.startsWith(kind),
      ),
    );
  };

  return (
    <div className="field media-field">
      <span className="field-label">{label}</span>
      {value && kind === 'image' && <img className="media-thumb" src={resolveMedia(value)} alt="" />}
      {value && kind !== 'image' && <code className="media-ref">{value}</code>}
      {!value && <span className="muted">{t.noFile}</span>}
      <div className="row">
        <button type="button" className="btn btn-small" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? (progress != null ? `${t.uploading} ${Math.round(progress * 100)} %` : t.uploading) : value ? t.replace : t.upload}
        </button>
        <button type="button" className="btn btn-small btn-ghost" onClick={openLibrary}>
          {t.chooseExisting}
        </button>
        {value && (
          <button type="button" className="btn btn-small btn-ghost" onClick={() => onChange('')}>
            {t.remove}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
          e.target.value = '';
        }}
      />
      {error && <p className="error">{error}</p>}
      {note && <p className="field-help">{note}</p>}
      {library && (
        <ul className="media-library">
          {library.length === 0 && <li className="muted">—</li>}
          {library.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(m.ref, m);
                  setLibrary(null);
                }}
              >
                {m.mime.startsWith('image') && <img src={resolveMedia(m.ref)} alt="" />}
                <span>{m.filename}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
