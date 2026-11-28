import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { blockCatalog } from '@scomposer/schema/catalog';
import { E2E_ADMIN } from '../playwright.config';

/**
 * The whole author journey in a real browser against a real server:
 * sign in → new course → insert every block type from the insert menu → autosave → preview →
 * export SCORM 1.2 and 2004 → run each package in a fake LMS and check the SCORM calls.
 */

const COURSE_TITLE = 'E2E – every block';

// The continue button hides everything after it in the player, so it goes last.
const entries = [...blockCatalog.filter((e) => e.type !== 'continue'), ...blockCatalog.filter((e) => e.type === 'continue')];

async function signIn(page: Page) {
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /New course/ })).toBeVisible();
}

/** Errors the page throws or logs; a broken block usually shows up here first. */
function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`console: ${m.text()}`));
  return errors;
}

type ApiCall = [string, ...string[]];

/** Opens an exported package inside a fake LMS page that provides the SCORM API and records every call. */
async function runInFakeLms(page: Page, zip: JSZip, version: '1.2' | '2004') {
  const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', xml: 'application/xml', woff2: 'font/woff2', svg: 'image/svg+xml' };
  await page.route('http://lms.test/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/lms.html') {
      const api =
        version === '1.2'
          ? `window.API = { LMSInitialize: (a) => rec('LMSInitialize', a), LMSFinish: (a) => rec('LMSFinish', a), LMSGetValue: (k) => (rec('LMSGetValue', k), store[k] ?? ''),
               LMSSetValue: (k, v) => (store[k] = String(v), rec('LMSSetValue', k, String(v))), LMSCommit: (a) => rec('LMSCommit', a),
               LMSGetLastError: () => '0', LMSGetErrorString: () => '', LMSGetDiagnostic: () => '' };`
          : `window.API_1484_11 = { Initialize: (a) => rec('Initialize', a), Terminate: (a) => rec('Terminate', a), GetValue: (k) => (rec('GetValue', k), store[k] ?? ''),
               SetValue: (k, v) => (store[k] = String(v), rec('SetValue', k, String(v))), Commit: (a) => rec('Commit', a),
               GetLastError: () => '0', GetErrorString: () => '', GetDiagnostic: () => '' };`;
      const html = `<!doctype html><html><body><script>
        window.calls = []; const store = {};
        function rec(...args) { window.calls.push(args); return 'true'; }
        ${api}
      </script><iframe id="sco" src="/pkg/index.html" style="width:1200px;height:900px;border:0"></iframe></body></html>`;
      return route.fulfill({ status: 200, contentType: 'text/html', body: html });
    }
    const file = zip.file(decodeURIComponent(url.pathname.replace(/^\/pkg\//, '')));
    if (!file) return route.fulfill({ status: 404, body: 'not in package' });
    const ext = url.pathname.split('.').pop() ?? '';
    return route.fulfill({ status: 200, contentType: types[ext] ?? 'application/octet-stream', body: Buffer.from(await file.async('uint8array')) });
  });
  await page.goto('http://lms.test/lms.html');
  const sco = page.frameLocator('#sco');
  await expect(sco.locator('h1').first()).toBeVisible();
  await expect.poll(async () => ((await page.evaluate('window.calls')) as ApiCall[]).length).toBeGreaterThan(2);
  return { sco, calls: async () => (await page.evaluate('window.calls')) as ApiCall[] };
}

test('author builds a course with every block type, previews it and exports working SCORM packages', async ({ page, browser }) => {
  const errors = collectErrors(page);
  await signIn(page);

  // New course in English.
  await page.getByRole('button', { name: /New course/ }).click();
  await page.locator('#new-title').fill(COURSE_TITLE);
  await page.locator('#new-lang').selectOption('en');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(page).toHaveURL(/\/courses\/[^/]+$/);
  const courseId = page.url().split('/').pop()!;

  // A new course starts with a heading + paragraph. Append every catalogue entry after it through the insert menu.
  // Each one is found by searching for its name; the column layouts are behind one Columns entry.
  const menu = page.locator('.insert-menu');
  for (const e of entries) {
    await page.getByRole('button', { name: 'Insert block here' }).last().click();
    await expect(menu).toBeVisible();
    if (e.family === 'layout') {
      await menu.getByRole('searchbox', { name: 'Search blocks' }).fill('columns');
      await menu.getByRole('button', { name: 'Columns', exact: true }).click();
    } else {
      await menu.getByRole('searchbox', { name: 'Search blocks' }).fill(e.label.en);
    }
    await menu.getByRole('button', { name: e.label.en, exact: true }).click();
    await expect(menu).toBeHidden();
  }
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // The server has them all, in order.
  const saved = await (await page.request.get(`/api/courses/${courseId}`)).json();
  const blocks: { id: string; type: string }[] = saved.doc.outline[0].blocks;
  expect(blocks.map((b) => b.type)).toEqual(['text', ...entries.map((e) => e.type)]);

  // Preview (the player runs in an iframe): every block renders.
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page).toHaveURL(/\/preview/);
  await page.goto(`/courses/${courseId}/preview?lesson=${saved.doc.outline[0].id}`);
  const frame = page.frameLocator('iframe');
  for (const b of blocks) {
    // A continue block is drawn as the gate's button, not as a block of its own.
    if (b.type === 'continue') await expect(frame.getByRole('button', { name: /Continue/ })).toBeVisible();
    else await expect(frame.locator(`[data-block-id="${b.id}"]`).first(), `block ${b.type} in preview`).toBeAttached();
  }
  await page.getByRole('link', { name: /Back/ }).first().click();
  await expect(page).toHaveURL(/\/courses\/[^/]+$/);

  for (const version of ['1.2', '2004'] as const) {
    // Export through the dialog. The course has placeholder images without alt text,
    // so the accessibility gate has to be acknowledged first.
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Export SCORM package' });
    await dialog.getByText(version === '1.2' ? 'SCORM 1.2' : 'SCORM 2004 (4th ed.)', { exact: true }).click();
    const gate = dialog.getByLabel('Export anyway');
    if (await gate.count()) await gate.check();
    const downloading = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download package' }).click();
    const download = await downloading;
    expect(download.suggestedFilename()).toMatch(/\.zip$/);
    const zip = await JSZip.loadAsync(await download.createReadStream().then(streamToBuffer));
    await page.keyboard.press('Escape');

    // Package contents.
    const manifest = await zip.file('imsmanifest.xml')!.async('string');
    expect(manifest).toContain(version === '1.2' ? '<schemaversion>1.2</schemaversion>' : '<schemaversion>2004 4th Edition</schemaversion>');
    for (const f of ['index.html', 'course.js', 'assets/player.js', 'assets/player.css']) expect(zip.file(f), f).toBeTruthy();
    const courseJs = await zip.file('course.js')!.async('string');
    for (const b of blocks) expect(courseJs, `block ${b.type} in course.js`).toContain(b.id);

    // Run it in a fake LMS (a fresh page, so the editor's session isn't involved).
    const lmsPage = await browser.newPage();
    const lmsErrors = collectErrors(lmsPage);
    const { calls } = await runInFakeLms(lmsPage, zip, version);
    const got = await calls();
    if (version === '1.2') {
      expect(got[0]).toEqual(['LMSInitialize', '']);
      expect(got).toContainEqual(['LMSSetValue', 'cmi.core.lesson_status', 'incomplete']);
    } else {
      expect(got[0]).toEqual(['Initialize', '']);
      expect(got).toContainEqual(['SetValue', 'cmi.completion_status', 'incomplete']);
    }
    expect(lmsErrors).toEqual([]);
    await lmsPage.close();
  }

  expect(errors).toEqual([]);
});

async function streamToBuffer(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as string));
  return Buffer.concat(chunks);
}
