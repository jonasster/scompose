import { useEffect, useState } from 'react';
import { DEFAULT_BRAND_LOCK, type BrandLock } from '@scomposer/schema';
import { api, type User } from '../api';
import { useBrand } from '../brand';
import { Checkbox } from '../editor/fields';
import { fmt, useI18n } from '../i18n';

export function Users() {
  const { t } = useI18n();
  const brand = useBrand();
  const [users, setUsers] = useState<User[]>([]);
  const [form, setForm] = useState({ email: '', name: '', password: '', role: 'author' as User['role'] });
  const [error, setError] = useState<string | null>(null);
  const [resetFor, setResetFor] = useState<User | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [resetNote, setResetNote] = useState<string | null>(null);

  const load = () => api.users().then((r) => setUsers(r.users));
  const [lock, setLock] = useState<BrandLock>(DEFAULT_BRAND_LOCK);
  const [lockNote, setLockNote] = useState<string | null>(null);
  useEffect(() => {
    void load();
    void api.brandLock().then(setLock);
  }, []);
  const saveLock = async (next: BrandLock) => {
    setLock(next);
    setLockNote(null);
    try {
      setLock(await api.setBrandLock(next));
      setLockNote(t.saved);
    } catch (e) {
      setLockNote((e as Error).message);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api.createUser(form);
      setForm({ email: '', name: '', password: '', role: 'author' });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="page">
      <section className="card brand-settings">
        <h2>{fmt(t.brandTitle, { name: brand.name })}</h2>
        <p className="muted">{t.brandHelp}</p>
        <Checkbox label={t.brandLock} checked={lock.locked} onChange={(v) => void saveLock({ ...lock, locked: v })} />
        {lock.locked && <Checkbox label={t.brandAllowLight} checked={lock.allowLight} onChange={(v) => void saveLock({ ...lock, allowLight: v })} />}
        {lockNote && <p className="muted" role="status">{lockNote}</p>}
      </section>
      <h1>{t.users}</h1>
      <table className="table">
        <thead>
          <tr>
            <th>{t.name}</th>
            <th>{t.email}</th>
            <th>{t.role}</th>
            <th>
              <span className="sr-only">{t.resetPassword}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td>
              <td>{u.email}</td>
              <td>{u.role === 'admin' ? t.admin : t.author}</td>
              <td>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => (setResetFor(u), setResetPw(''), setResetNote(null))}>
                  {t.resetPassword}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {resetFor && (
        <form
          className="card user-form"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.resetPassword(resetFor.id, resetPw);
              setResetNote(fmt(t.passwordResetDone, { name: resetFor.name }));
              setResetFor(null);
            } catch (err) {
              setResetNote((err as Error).message);
            }
          }}
        >
          <h2 className="panel-title">{fmt(t.resetPasswordFor, { name: resetFor.name })}</h2>
          <p className="muted">{t.resetPasswordHelp}</p>
          <div className="row">
            <input className="input" type="password" autoComplete="new-password" minLength={10} required placeholder={t.newPassword} aria-label={t.newPassword} value={resetPw} onChange={(e) => setResetPw(e.target.value)} />
            <button type="submit" className="btn">
              {t.save}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setResetFor(null)}>
              {t.cancel}
            </button>
          </div>
        </form>
      )}
      {resetNote && <p className="muted" role="status">{resetNote}</p>}

      <form className="card user-form" onSubmit={submit}>
        <h2 className="panel-title">{t.newUser}</h2>
        <div className="row">
          <input className="input" placeholder={t.name} aria-label={t.name} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input className="input" type="email" placeholder={t.email} aria-label={t.email} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            placeholder={t.password}
            aria-label={t.password}
            minLength={10}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
          <select className="input" aria-label={t.role} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as User['role'] })}>
            <option value="author">{t.author}</option>
            <option value="admin">{t.admin}</option>
          </select>
          <button type="submit" className="btn">
            {t.create}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </form>
    </div>
  );
}
