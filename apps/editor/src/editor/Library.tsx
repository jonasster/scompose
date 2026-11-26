import { useEffect, useState } from 'react';
import { blockCatalog, type Block, type BlocksLesson } from '@scomposer/schema';
import { api, type LibraryItem } from '../api';
import { fmt, useI18n } from '../i18n';
import { Modal } from '../Modal';
import { RadioGroup, TextInput } from './fields';

const typeName = (type: string, lang: 'da' | 'en') => blockCatalog.find((e) => e.type === type)?.label[lang] ?? type;

/** Ask for a title and who can see it, then save blocks or a lesson to the library. */
export function SaveToLibraryDialog({
  courseId,
  payload,
  defaultTitle,
  onClose,
}: {
  courseId: string;
  payload: { kind: 'blocks'; blocks: Block[] } | { kind: 'lesson'; lesson: BlocksLesson };
  defaultTitle: string;
  onClose: (saved: boolean) => void;
}) {
  const { t } = useI18n();
  const [title, setTitle] = useState(defaultTitle);
  const [scope, setScope] = useState<'personal' | 'org'>('personal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.saveToLibrary({ title: title.trim() || defaultTitle, scope, sourceCourseId: courseId, payload });
      onClose(true);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title={payload.kind === 'lesson' ? t.libSaveLesson : t.libSaveBlock} onClose={() => onClose(false)}>
      <TextInput label={t.title} value={title} onChange={setTitle} />
      <RadioGroup
        label={t.libScope}
        value={scope}
        onChange={setScope}
        options={[
          ['personal', t.libPersonal],
          ['org', t.libOrg],
        ]}
      />
      <p className="field-help">{t.libSaveHelp}</p>
      {error && <p className="error">{error}</p>}
      <div className="row end">
        <button type="button" className="btn btn-ghost" onClick={() => onClose(false)}>
          {t.cancel}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={save}>
          {t.save}
        </button>
      </div>
    </Modal>
  );
}

/** The library list: pick an item to insert; the owner (or an admin) can delete it. */
export function LibraryList({ kind, onPick, isAdmin }: { kind: 'blocks' | 'lesson'; onPick: (item: LibraryItem) => Promise<void> | void; isAdmin?: boolean }) {
  const { t, lang } = useI18n();
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = () =>
    api
      .library()
      .then((r) => setItems(r.items.filter((i) => i.kind === kind)))
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  if (error) return <p className="error">{error}</p>;
  if (!items) return <p className="muted">{t.loading}</p>;
  if (!items.length) return <p className="muted lib-empty">{kind === 'lesson' ? t.libEmptyLessons : t.libEmptyBlocks}</p>;

  return (
    <ul className="lib-list">
      {items.map((it) => (
        <li key={it.id}>
          <button
            type="button"
            className="lib-item"
            disabled={busy !== null}
            onClick={async () => {
              setBusy(it.id);
              try {
                await onPick(it);
              } finally {
                setBusy(null);
              }
            }}
          >
            <strong>{it.title}</strong>
            <span className="muted">
              {[...new Set(it.types)].slice(0, 4).map((x) => typeName(x, lang)).join(', ')}
              {' · '}
              {it.scope === 'org' ? fmt(t.libSharedBy, { name: it.ownerName ?? '?' }) : t.libPersonal}
            </span>
          </button>
          {(it.mine || isAdmin) && (
            <button
              type="button"
              className="icon-btn danger"
              aria-label={`${t.delete}: ${it.title}`}
              title={t.delete}
              onClick={async () => {
                if (!window.confirm(fmt(t.libDeleteConfirm, { title: it.title }))) return;
                await api.deleteLibraryItem(it.id);
                void load();
              }}
            >
              ✕
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Insert a lesson template from the library. */
export function LessonLibraryDialog({ courseId, onInsert, onClose }: { courseId: string; onInsert: (lesson: BlocksLesson) => void; onClose: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal title={t.libLessonTitle} onClose={onClose}>
      {error && <p className="error">{error}</p>}
      <LibraryList
        kind="lesson"
        onPick={async (it) => {
          try {
            const r = await api.insertFromLibrary(courseId, it.id);
            if (r.kind === 'lesson') onInsert(r.lesson);
            onClose();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
    </Modal>
  );
}
