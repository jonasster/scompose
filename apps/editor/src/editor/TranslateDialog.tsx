import { useRef, useState } from 'react';
import { applyXliff, buildXliff, parseXliff, XliffError, type ApplyResult, type Course } from '@scomposer/schema';
import { api } from '../api';
import { fmt, useI18n } from '../i18n';
import { Modal } from '../Modal';

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[øØ]/g, 'oe')
    .replace(/[åÅ]/g, 'aa')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60) || 'course';

/** Reads a text file in UTF-8, or UTF-16 when it starts with a UTF-16 byte order mark (some tools write that). */
async function readText(file: File): Promise<string> {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xfe && buf[1] === 0xff) return new TextDecoder('utf-16be').decode(buf);
  return new TextDecoder('utf-8').decode(buf);
}

type ImportState = { status: 'busy' } | { status: 'done'; id: string; result: ApplyResult } | { status: 'error'; message: string };

export function TranslateDialog({ course, beforeExport, onClose, onOpen }: { course: Course; beforeExport: () => Promise<void>; onClose: () => void; onOpen: (courseId: string) => void }) {
  const { t } = useI18n();
  const [target, setTarget] = useState<'da' | 'en'>(course.language === 'da' ? 'en' : 'da');
  const [state, setState] = useState<ImportState | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const langName = (l: string) => (l === 'da' ? 'Dansk' : l === 'en' ? 'English' : l);

  const download = async () => {
    await beforeExport();
    const blob = new Blob([buildXliff(course, { targetLanguage: target })], { type: 'application/x-xliff+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${slug(course.title)}.${course.language}-${target}.xlf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };

  const runImport = async (file: File) => {
    setState({ status: 'busy' });
    let copyId: string | null = null;
    try {
      await beforeExport();
      const parsed = parseXliff(await readText(file));
      // Check the file against this course before making anything.
      const check = applyXliff(course, parsed);
      if (!check.translated) throw new XliffError('no-translations');

      // The translation goes into a copy, which gets its own files; the original stays as it is.
      copyId = (await api.duplicateCourse(course.id)).id;
      const copy = await api.course(copyId);
      const result = applyXliff(copy.doc, parsed, course.id);
      const titleTranslated = check.course.title !== course.title;
      const lang = (result.language ?? parsed.targetLanguage).toUpperCase();
      const doc: Course = { ...result.course, title: titleTranslated ? result.course.title : `${course.title} (${lang})` };
      await api.saveCourse(copyId, copy.revision, doc);
      setState({ status: 'done', id: copyId, result });
    } catch (e) {
      if (copyId) await api.deleteCourse(copyId).catch(() => undefined);
      const code = e instanceof XliffError ? e.message : null;
      const message =
        code === 'not-xliff'
          ? t.xliffNotXliff
          : code === 'unsupported-version'
            ? t.xliffVersion
            : code === 'other-course'
              ? t.xliffOtherCourse
              : code === 'no-translations'
                ? t.xliffEmpty
                : fmt(t.importFailed, { message: (e as Error).message });
      setState({ status: 'error', message });
    }
  };

  return (
    <Modal title={t.translateTitle} onClose={() => state?.status !== 'busy' && onClose()}>
      <p>{t.translateHelp}</p>

      <h3 className="dialog-section">{t.translateStep1}</h3>
      <div className="row">
        <label className="field-label" htmlFor="xliff-target">
          {t.translateInto}
        </label>
        <select id="xliff-target" className="input input-auto" value={target} onChange={(e) => setTarget(e.target.value as 'da' | 'en')}>
          {(['da', 'en'] as const)
            .filter((l) => l !== course.language)
            .concat(course.language)
            .map((l) => (
              <option key={l} value={l}>
                {langName(l)}
              </option>
            ))}
        </select>
        <button type="button" className="btn" onClick={download}>
          {t.translateDownload}
        </button>
      </div>
      <p className="muted small">{fmt(t.translateFrom, { lang: langName(course.language) })}</p>

      <h3 className="dialog-section">{t.translateStep2}</h3>
      <p className="muted small">{t.translateImportHelp}</p>
      <div className="row">
        <button type="button" className="btn btn-ghost" disabled={state?.status === 'busy'} onClick={() => fileInput.current?.click()}>
          {t.translateImport}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".xlf,.xliff,.xml,application/x-xliff+xml"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void runImport(file);
          }}
        />
      </div>

      <div aria-live="polite">
        {state?.status === 'busy' && <p>{t.translateWorking}</p>}
        {state?.status === 'error' && (
          <p className="error" role="alert">
            {state.message}
          </p>
        )}
        {state?.status === 'done' && (
          <div className="translate-result">
            <p>{fmt(t.translateDone, { count: state.result.translated })}</p>
            {state.result.untranslated > 0 && <p className="muted">{fmt(t.translateUntranslated, { count: state.result.untranslated })}</p>}
            {state.result.changed > 0 && <p className="muted">{fmt(t.translateChanged, { count: state.result.changed })}</p>}
            {state.result.skipped > 0 && <p className="muted">{fmt(t.translateSkipped, { count: state.result.skipped })}</p>}
            {!state.result.language && <p className="muted">{t.translateOtherLanguage}</p>}
            <div className="row end">
              <button type="button" className="btn" onClick={() => onOpen(state.id)}>
                {t.translateOpen}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
