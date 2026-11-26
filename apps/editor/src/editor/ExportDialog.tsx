import { useState } from 'react';
import type { Course, ScormVersion } from '@scomposer/schema';
import { fmt, useI18n } from '../i18n';
import { useA11yIssues } from './A11yPanel';
import { Modal } from '../Modal';

export function ExportDialog({ course, beforeExport, onClose, onReview }: { course: Course; beforeExport: () => Promise<void>; onClose: () => void; onReview?: () => void }) {
  const { t } = useI18n();
  const [version, setVersion] = useState<ScormVersion>(course.settings.scormVersion);
  const [busy, setBusy] = useState(false);
  // Warning gate: errors from the accessibility check must be acknowledged before downloading.
  const a11yErrors = useA11yIssues(course).filter((i) => i.severity === 'error').length;
  const [acknowledged, setAcknowledged] = useState(false);
  const blocked = a11yErrors > 0 && !acknowledged;

  const download = async () => {
    setBusy(true);
    try {
      await beforeExport(); // make sure the latest edits are saved first
      const a = document.createElement('a');
      a.href = `/api/courses/${course.id}/export?version=${version}`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setTimeout(() => setBusy(false), 1500);
    }
  };

  return (
    <Modal title={t.exportTitle} onClose={onClose}>
      <p>{t.exportHelp}</p>
      <fieldset className="field radio-cards">
        <legend className="sr-only">SCORM</legend>
        {(
          [
            ['1.2', 'SCORM 1.2', t.scorm12Help],
            ['2004', 'SCORM 2004 (4th ed.)', t.scorm2004Help],
          ] as const
        ).map(([v, name, help]) => (
          <label key={v} className={`radio-card${version === v ? ' is-selected' : ''}`}>
            <input type="radio" name="scorm" checked={version === v} onChange={() => setVersion(v)} />
            <span>
              <strong>{name}</strong>
              <span className="muted">{help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {a11yErrors > 0 && (
        <div className="export-a11y" role="alert">
          <p>{fmt(t.exportA11yWarning, { errors: a11yErrors })}</p>
          <div className="row">
            {onReview && (
              <button type="button" className="btn btn-small" onClick={onReview}>
                {t.exportA11yReview}
              </button>
            )}
            <label className="checkbox">
              <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
              <span>{t.exportAnyway}</span>
            </label>
          </div>
        </div>
      )}
      <div className="row end">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t.cancel}
        </button>
        <button type="button" className="btn" onClick={download} disabled={busy || blocked}>
          {t.download}
        </button>
      </div>
    </Modal>
  );
}
