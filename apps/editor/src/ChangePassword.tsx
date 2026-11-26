import { useState } from 'react';
import { api } from './api';
import { useI18n } from './i18n';
import { Modal } from './Modal';

/** Change your own password. Other sessions are signed out by the server. */
export function ChangePassword({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <Modal title={t.changePassword} onClose={onClose}>
      {done ? (
        <>
          <p className="ok" role="status">
            {t.passwordChanged}
          </p>
          <div className="row end">
            <button type="button" className="btn" onClick={onClose}>
              {t.close}
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            if (next !== repeat) return setError(t.passwordsDiffer);
            setBusy(true);
            try {
              await api.changePassword(current, next);
              setDone(true);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="field">
            <span className="field-label">{t.currentPassword}</span>
            <input className="input" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t.newPassword}</span>
            <input className="input" type="password" autoComplete="new-password" minLength={10} required value={next} onChange={(e) => setNext(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t.repeatPassword}</span>
            <input className="input" type="password" autoComplete="new-password" minLength={10} required value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="row end">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              {t.cancel}
            </button>
            <button type="submit" className="btn" disabled={busy}>
              {t.save}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
