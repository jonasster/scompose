import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { api, type User } from './api';
import { I18nProvider, useI18n } from './i18n';
import { Dashboard } from './pages/Dashboard';
import { EditorPage } from './pages/EditorPage';
import { Login } from './pages/Login';
import { Preview, PreviewFrame } from './pages/Preview';
import { Review } from './pages/Review';
import { Users } from './pages/Users';
import { ChangePassword } from './ChangePassword';
import { LogoMark } from './LogoMark';

// The landing page (and its animation library) loads only when someone opens it.
const LandingPage = lazy(() => import('./landing/Landing').then((m) => ({ default: m.Landing })));
const Landing = ({ user }: { user: User | null }) => (
  <Suspense fallback={null}>
    <LandingPage user={user} />
  </Suspense>
);

function Shell({ user, onLogout, children }: { user: User; onLogout: () => void; children: React.ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const [pwOpen, setPwOpen] = useState(false);
  return (
    <div className="shell">
      <header className="app-bar">
        <Link to="/" className="brand" translate="no">
          <LogoMark size={26} />
          {t.appName}
        </Link>
        <nav className="app-nav">
          <NavLink to="/" end>
            {t.courses}
          </NavLink>
          {user.role === 'admin' && <NavLink to="/users">{t.users}</NavLink>}
        </nav>
        <button type="button" className="btn btn-ghost btn-small app-user" onClick={() => setPwOpen(true)} title={t.changePassword}>
          {user.name}
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setLang(lang === 'da' ? 'en' : 'da')}>
          {t.uiLanguage}
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onLogout}>
          {t.signOut}
        </button>
      </header>
      {children}
      {pwOpen && <ChangePassword onClose={() => setPwOpen(false)} />}
    </div>
  );
}

function AppRoutes() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const location = useLocation();

  useEffect(() => {
    api
      .me()
      .then((r) => setUser(r.user))
      .catch(() => setUser(null));
  }, []);

  // Review links work without an account.
  if (location.pathname.startsWith('/review/')) {
    return (
      <Routes>
        <Route path="/review/:token" element={<Review />} />
      </Routes>
    );
  }

  if (user === undefined) return null;
  if (!user) {
    // Signed out: the landing page at / (and /about), the sign-in form everywhere else,
    // so a deep link to a course still lands on that course after signing in.
    return (
      <Routes>
        <Route path="/" element={<Landing user={null} />} />
        <Route path="/about" element={<Landing user={null} />} />
        <Route path="*" element={<Login onLogin={setUser} />} />
      </Routes>
    );
  }

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  // The editor and preview use the full window; list pages get the app bar.
  const fullScreen = /^\/courses\/[^/]+/.test(location.pathname) || location.pathname === '/about';

  const routes = (
    <Routes>
      <Route path="/" element={<Dashboard />} />
      <Route path="/about" element={<Landing user={user} />} />
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/users" element={user.role === 'admin' ? <Users /> : <Navigate to="/" />} />
      <Route path="/courses/:courseId" element={<EditorPage />} />
      <Route path="/courses/:courseId/preview" element={<Preview />} />
      <Route path="/courses/:courseId/frame" element={<PreviewFrame />} />
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );

  return fullScreen ? routes : <Shell user={user} onLogout={logout}>{routes}</Shell>;
}

export function App() {
  return (
    <I18nProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </I18nProvider>
  );
}
