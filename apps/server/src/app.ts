import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { getCookie } from 'hono/cookie';
import { CourseValidationError, DEFAULT_BRAND } from '@scompose/schema';
import { SESSION_COOKIE, userFromToken } from './auth';
import type { AppEnv } from './env';
import { authRoutes } from './routes/auth';
import { collabRoutes } from './routes/collab';
import { courseRoutes } from './routes/courses';
import { exportRoutes } from './routes/export';
import { libraryRoutes } from './routes/library';
import { mediaRoutes } from './routes/media';
import { settingsRoutes } from './routes/settings';

/** Uploads stream their body; everything else is JSON and may be at most this big. */
const JSON_LIMIT = 20 * 1024 * 1024;
const isUpload = (method: string, path: string) =>
  (method === 'POST' && /^\/api\/courses\/[^/]+\/media$/.test(path)) || (method === 'PUT' && /^\/api\/courses\/[^/]+\/uploads\/[^/]+\/\d+$/.test(path));

/**
 * The API. `setDeps` is the entry point's middleware that puts the database, storage, package
 * assets and config on the context (better-sqlite3 + disk on Node, D1 + R2 on Cloudflare).
 */
export function buildApp(setDeps: MiddlewareHandler<AppEnv>) {
  const app = new Hono<AppEnv>();

  app.onError((err, c) => {
    if (err instanceof CourseValidationError) return c.json({ error: 'Course document is invalid', issues: err.issues }, 422);
    console.error(JSON.stringify({ level: 'error', message: err.message, path: c.req.path, method: c.req.method, stack: err.stack }));
    return c.json({ error: 'Something went wrong on the server' }, 500);
  });
  app.notFound((c) => c.json({ error: 'Not found' }, 404));

  // First: the database, storage and config every handler below uses.
  app.use('*', setDeps);

  // NOINDEX=true: keep this copy out of search results (the pages, the API and the built editor alike).
  app.use('*', async (c, next) => {
    await next();
    if (c.var.config.noindex) c.header('X-Robots-Tag', 'noindex, nofollow');
  });

  app.use('/api/*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'same-origin');
    if (!c.res.headers.has('Cache-Control')) c.header('Cache-Control', 'no-store');
  });

  // Basic CSRF defence for cookie-authenticated writes: require same-origin requests.
  app.use('/api/*', async (c, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) return next();
    const origin = c.req.header('origin');
    if (origin) {
      const host = c.req.header('host') ?? new URL(c.req.url).host;
      let originHost = '';
      try {
        originHost = new URL(origin).host;
      } catch {
        /* invalid origin */
      }
      if (originHost !== host && !c.var.config.allowedOrigins.includes(origin)) return c.json({ error: 'Cross-origin request blocked' }, 403);
    }
    return next();
  });

  const jsonLimit = bodyLimit({ maxSize: JSON_LIMIT, onError: (c) => c.json({ error: 'Request is too large' }, 413) });
  app.use('/api/*', (c, next) => (isUpload(c.req.method, c.req.path) ? next() : jsonLimit(c, next)));

  app.use('/api/*', async (c, next) => {
    c.set('user', await userFromToken(c.var.db, getCookie(c, SESSION_COOKIE)));
    await next();
  });

  app.get('/api/health', (c) => c.json({ ok: true }));
  // Public facts for the landing page and the editor: the source and Toodls links (http(s) only) and the brand colours.
  const safeUrl = (value?: string | null) => {
    const url = value?.trim() ?? '';
    return /^https?:\/\/[^\s"'<>]+$/i.test(url) ? url : null;
  };
  app.get('/api/site', (c) =>
    c.json({ sourceUrl: safeUrl(c.var.config.sourceUrl), hubUrl: safeUrl(c.var.config.hubUrl), brand: c.var.config.brand ?? DEFAULT_BRAND }),
  );
  authRoutes(app);
  courseRoutes(app);
  mediaRoutes(app);
  libraryRoutes(app);
  settingsRoutes(app);
  collabRoutes(app);
  exportRoutes(app);

  return app;
}
