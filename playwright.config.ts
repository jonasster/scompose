import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests: a real server with an empty database, the built editor, and a browser.
 * Run with `pnpm e2e` (builds the editor and player first). See e2e/README.md.
 */
export const E2E_PORT = 3398;
/** Test-only admin account, created on the server's first start in e2e/.data. */
export const E2E_ADMIN = { email: 'e2e-admin@example.test', password: 'e2e-only-password-7f3k' };

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    locale: 'en-US',
    // Playwright's Chromium (`npx playwright install chromium`), or any Chromium build given in PW_CHROMIUM.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
    trace: 'retain-on-failure',
  },
  webServer: {
    // Starts from an empty data folder each run, so the first admin is created with the test password.
    command: 'node e2e/reset-data.mjs && pnpm --filter @scomposer/server exec tsx src/index.ts',
    url: `http://127.0.0.1:${E2E_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      PORT: String(E2E_PORT),
      HOST: '127.0.0.1',
      DATA_DIR: '../../e2e/.data',
      ADMIN_EMAIL: E2E_ADMIN.email,
      ADMIN_PASSWORD: E2E_ADMIN.password,
      COOKIE_SECURE: 'false',
      ALLOWED_ORIGINS: '',
    },
  },
});
