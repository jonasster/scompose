import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Settings for running on Node (local development or a plain server). Cloudflare uses wrangler.jsonc instead. */
const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, '../../..');
const serverRoot = path.resolve(here, '..');

export const config = {
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? '127.0.0.1',
  dataDir: path.resolve(serverRoot, process.env.DATA_DIR ?? './data'),
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@example.local',
  adminPassword: process.env.ADMIN_PASSWORD ?? '',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  /** Extra origins allowed to make cookie-authenticated writes (the Vite dev server proxies with a different Host). */
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  sessionDays: 14,
  /** Public repository shown on the landing page. Leave empty to hide the links. */
  sourceUrl: process.env.SOURCE_URL ?? '',
  /** A site this copy belongs to, linked as "Part of Toodls" on the landing and sign-in pages. Leave empty to hide it. */
  hubUrl: process.env.HUB_URL ?? '',
  /** true asks search engines not to list this copy (an X-Robots-Tag header on every response). */
  noindex: process.env.NOINDEX === 'true',
  /** JSON file with the organisation's brand colours (see brands/README.md); relative paths start at the repository root. Empty = the neutral default. */
  brandFile: process.env.BRAND_FILE ?? '',
  playerDist: path.join(repoRoot, 'packages/player/dist'),
  editorDist: path.join(repoRoot, 'apps/editor/dist'),
};

/** Same limits as on Cloudflare, so uploads behave the same everywhere. */
export const UPLOAD_LIMITS = {
  /** one request; Cloudflare's Free and Pro plans accept request bodies up to 100 MB */
  singleUploadBytes: 95 * 1024 * 1024,
  maxUploadBytes: 2 * 1024 * 1024 * 1024,
};

export const mediaDir = () => path.join(config.dataDir, 'media');
