import { defineConfig } from '@playwright/test';

/**
 * README images (the banner, the editor, every course style and the phone view) and the landing page's pictures
 * of the editor (apps/editor/public/landing), captured from the real
 * app with the demo course in docs/readme/fixture. Run with `pnpm readme:images` (builds first); the
 * images land in docs/images/.
 */
export const README_PORT = 3397;
/** Local-only account for the capture server. */
export const README_ADMIN = { email: 'readme@example.test', password: 'readme-images-only-4h8w' };

export default defineConfig({
  testDir: 'docs/readme',
  testMatch: '*.shots.ts',
  timeout: 5 * 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${README_PORT}`,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1.5,
    locale: 'en-US',
    colorScheme: 'light',
    // Still images: every animation shows its finished state.
    reducedMotion: 'reduce',
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: 'node e2e/reset-data.mjs docs/readme/.data && pnpm --filter @scomposer/server exec tsx src/index.ts',
    url: `http://127.0.0.1:${README_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(README_PORT),
      HOST: '127.0.0.1',
      DATA_DIR: '../../docs/readme/.data',
      ADMIN_EMAIL: README_ADMIN.email,
      ADMIN_PASSWORD: README_ADMIN.password,
      COOKIE_SECURE: 'false',
      ALLOWED_ORIGINS: '',
      BRAND_FILE: '',
      SOURCE_URL: '',
    },
  },
});
