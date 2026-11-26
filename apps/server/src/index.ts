import fs from 'node:fs/promises';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { buildApp } from './app';
import { ensureAdmin } from './auth';
import { config, mediaDir } from './config';
import { randomToken } from './crypto';
import { openDb } from './db-node';
import { nodeDeps } from './node-deps';
import { localStorage } from './storage-node';

/** Node entry point: local development, or running on a plain server. Cloudflare uses worker.ts. */
const db = await openDb(path.join(config.dataDir, 'scorm-builder.sqlite'));
const deps = nodeDeps(db, localStorage(mediaDir()));

const generated = config.adminPassword ? null : randomToken(12);
if (await ensureAdmin(db, config.adminEmail, config.adminPassword || generated!)) {
  console.log(`Created first admin account: ${config.adminEmail}`);
  // Printed once, only to the local server console. Change it after first sign-in.
  if (generated) console.log(`\n  First admin password (shown once): ${generated}\n`);
}

const app = buildApp(async (c, next) => {
  c.set('db', deps.db);
  c.set('storage', deps.storage);
  c.set('assets', deps.assets);
  c.set('config', deps.config);
  await next();
});

// Serve the built editor (production on Node); the Vite dev server handles it during development.
const hasEditor = await fs.stat(path.join(config.editorDist, 'index.html')).then(() => true, () => false);
if (hasEditor) {
  const root = path.relative(process.cwd(), config.editorDist);
  const files = serveStatic({ root });
  const spa = serveStatic({ root, path: 'index.html' });
  app.get('*', (c, next) => (c.req.path.startsWith('/api/') ? next() : files(c, next)));
  app.get('*', (c, next) => (c.req.path.startsWith('/api/') ? next() : spa(c, next)));
}

serve({ fetch: app.fetch, port: config.port, hostname: config.host }, (info) => console.log(`SCORM builder API on http://${info.address}:${info.port}`));
