import { drizzle } from 'drizzle-orm/d1';
import { DEFAULT_BRAND, parseBrand, type OrgBrand } from '@scompose/schema';
import { buildApp } from './app';
import { ensureAdmin } from './auth';
import { migrate } from './db';
import type { PackageAssets, RuntimeConfig } from './env';
import { r2Storage } from './storage-r2';

/**
 * Cloudflare Workers entry point: D1 for the database, R2 for media, and the built editor as
 * static assets (requests outside /api/* never reach this code).
 */

/** Migrations and the first admin run once per isolate, on the first request. */
let ready: Promise<void> | null = null;
function prepare(env: Env): Promise<void> {
  ready ??= (async () => {
    await env.DB.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)');
    await migrate({
      applied: async () => new Set((await env.DB.prepare('SELECT version FROM schema_migrations').all<{ version: number }>()).results.map((r) => r.version)),
      apply: async (version, statements) => {
        await env.DB.batch([...statements.map((s) => env.DB.prepare(s)), env.DB.prepare('INSERT INTO schema_migrations (version) VALUES (?)').bind(version)]);
      },
    });
    if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
      if (await ensureAdmin(drizzle(env.DB), env.ADMIN_EMAIL, env.ADMIN_PASSWORD)) console.log(JSON.stringify({ level: 'info', message: 'Created first admin account' }));
    }
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

/** Player bundle and fonts are deployed as static assets under /_pkg/ (see scripts/prepare-assets.ts). */
function assetsFrom(env: Env): PackageAssets {
  const get = (p: string) => env.ASSETS.fetch(new Request(new URL(p, 'https://assets.invalid')));
  return {
    async player() {
      const [js, css] = await Promise.all([get('/_pkg/player.js'), get('/_pkg/player.css')]);
      if (!js.ok || !css.ok) return null;
      return { js: await js.text(), css: await css.text() };
    },
    async font(_pkg, file) {
      const res = await get(`/_pkg/fonts/${file}`);
      if (!res.ok) throw new Error(`Font missing: ${file}`);
      return new Uint8Array(await res.arrayBuffer());
    },
  };
}

let cachedBrand: { json: string; brand: OrgBrand } | null = null;

/** The brand from the BRAND var (the contents of a brand file, as JSON), parsed once. */
function workerBrand(json: string | undefined): OrgBrand {
  if (!json) return DEFAULT_BRAND;
  if (cachedBrand?.json !== json) cachedBrand = { json, brand: parseBrand(JSON.parse(json)) };
  return cachedBrand.brand;
}

const runtimeConfig: RuntimeConfig = {
  cookieSecure: true,
  allowedOrigins: [],
  sessionDays: 14,
  singleUploadBytes: 95 * 1024 * 1024,
  maxUploadBytes: 2 * 1024 * 1024 * 1024,
};

const app = buildApp(async (c, next) => {
  const env = c.env as Env;
  await prepare(env);
  c.set('db', drizzle(env.DB));
  c.set('storage', r2Storage(env.MEDIA));
  c.set('assets', assetsFrom(env));
  // SOURCE_URL, HUB_URL, NOINDEX and BRAND are optional plain vars in wrangler.jsonc ("vars"), so they are not in the generated Env type.
  // NOINDEX only reaches /api/* here: static assets bypass this code, so also add an X-Robots-Tag rule in the assets' _headers.
  const vars = env as Env & { SOURCE_URL?: string; HUB_URL?: string; NOINDEX?: string; BRAND?: string };
  c.set('config', { ...runtimeConfig, sourceUrl: vars.SOURCE_URL, hubUrl: vars.HUB_URL, noindex: vars.NOINDEX === 'true', brand: workerBrand(vars.BRAND) });
  await next();
});

export default app;
