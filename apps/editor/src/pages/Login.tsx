import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type User } from '../api';
import { useI18n } from '../i18n';
import { LogoMark } from '../LogoMark';
import { PRODUCT } from '../landing/copy';
import '../landing/brand.css';
import '../landing/login.css';

/** Decorative blocks floating behind the sign-in card: colour, position (%), size (px), tilt. */
const FLOATERS = [
  { c: 'tomato', x: 8, y: 14, w: 120, h: 56, r: -12 },
  { c: 'sun', x: 80, y: 10, w: 88, h: 88, r: 9 },
  { c: 'cobalt', x: 84, y: 70, w: 140, h: 60, r: -7 },
  { c: 'mint', x: 6, y: 72, w: 72, h: 72, r: 14 },
  { c: 'sun', x: 22, y: 88, w: 96, h: 40, r: 5 },
] as const;

export function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const { t, lang, setLang } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hubUrl, setHubUrl] = useState<string | null>(null);

  useEffect(() => {
    api
      .site()
      .then((s) => setHubUrl(s.hubUrl ?? null))
      .catch(() => setHubUrl(null));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.login(email, password);
      onLogin(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="k k-login">
      {FLOATERS.map((f, i) => (
        <span
          key={i}
          className={`k-floater k-floater-${f.c}`}
          aria-hidden="true"
          style={{ left: `${f.x}%`, top: `${f.y}%`, width: f.w, height: f.h, rotate: `${f.r}deg`, animationDelay: `${0.15 + i * 0.09}s` }}
        />
      ))}
      <main className="k-login-main">
        <Link to="/" className="k-logo" translate="no">
          <LogoMark size={36} />
          <span className="k-logo-word">{PRODUCT}</span>
        </Link>
        <form className="k-login-card" onSubmit={submit}>
          <h1>{t.signIn}</h1>
          <div className="k-field">
            <label htmlFor="email">{t.email}</label>
            <input id="email" name="email" type="email" autoComplete="username" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="k-field">
            <label htmlFor="password">{t.password}</label>
            <input id="password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && (
            <p className="k-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="k-btn k-login-submit" disabled={busy}>
            {t.signIn}
          </button>
        </form>
        <div className="k-login-foot">
          <Link to="/">{t.aboutApp}</Link>
          {hubUrl && <a href={hubUrl}>{t.partOfToodls}</a>}
          <button type="button" className="k-text-btn" onClick={() => setLang(lang === 'da' ? 'en' : 'da')}>
            {t.uiLanguage}
          </button>
        </div>
      </main>
    </div>
  );
}
