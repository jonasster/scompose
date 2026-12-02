import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { applyStyle, STYLE_IDS, type Course, type StyleId } from '@scompose/schema';
import { README_ADMIN } from '../../playwright.readme.config';

/**
 * Captures the README images from the real app: `pnpm readme:images`.
 * The demo course and its pictures are in docs/readme/fixture; the images go to docs/images.
 * The banner (docs/images/banner.png) isn't captured here: it's the shared Toodls README header,
 * rendered by scripts/readme-banners.mjs in the toodls.dev repository.
 */
const here = path.resolve('docs/readme'); // Playwright runs from the repository root
const fixtureDir = path.join(here, 'fixture');
const outDir = path.join(here, '..', 'images');
const fixture = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'course.json'), 'utf8')) as { media: Record<string, string>; doc: Course };

/** The lesson shown in the style gallery, and the one on the phone. */
const GALLERY_LESSON = 'x000000001';
const PHONE_LESSON = '51z2fuwwtq';

const settle = (page: Page) => page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400))));

test('README images', async ({ page, browser }) => {
  fs.mkdirSync(outDir, { recursive: true });

  // Sign in and check the server runs with the neutral default brand, as a fresh install does.
  expect((await page.request.post('/api/auth/login', { data: README_ADMIN })).ok()).toBe(true);
  expect((await (await page.request.get('/api/site')).json()).brand.name).toBe('Default');

  // The demo course: create it, upload its pictures, then save the fixture with the new media ids.
  const { id } = await (await page.request.post('/api/courses', { data: { title: fixture.doc.title, language: 'en' } })).json();
  let text = JSON.stringify(fixture.doc);
  for (const [oldId, file] of Object.entries(fixture.media)) {
    const res = await page.request.post(`/api/courses/${id}/media?name=${encodeURIComponent(file)}`, {
      headers: { 'content-type': 'image/svg+xml' },
      data: fs.readFileSync(path.join(fixtureDir, file)),
    });
    expect(res.ok()).toBe(true);
    text = text.split(`media:${oldId}`).join(`media:${(await res.json()).id}`);
  }
  const doc: Course = { ...JSON.parse(text), id };
  const save = async (next: Course) => {
    const { revision } = await (await page.request.get(`/api/courses/${id}`)).json();
    const res = await page.request.put(`/api/courses/${id}`, { data: { revision, doc: next } });
    expect(res.ok(), await res.text()).toBe(true);
  };
  const withStyle = (style: StyleId): Course => ({ ...doc, theme: style === doc.theme.style ? doc.theme : applyStyle(doc.theme, style) });

  // Every course style, same lesson.
  for (const style of STYLE_IDS) {
    await save(withStyle(style));
    await page.goto(`/courses/${id}/frame?lesson=${GALLERY_LESSON}`);
    await expect(page.locator('.sb-player')).toBeVisible();
    await settle(page);
    // The lesson area only: the outline sidebar looks alike in every style and wastes thumbnail space.
    await page.screenshot({ path: path.join(outDir, `style-${style}.jpg`), type: 'jpeg', quality: 85, clip: { x: 330, y: 0, width: 950, height: 600 } });
  }

  // The phone, in the course's own style (Poster).
  await save(doc);
  const phone = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce', storageState: await page.context().storageState() });
  const p = await phone.newPage();
  await p.goto(`/courses/${id}/frame?lesson=${PHONE_LESSON}`);
  await expect(p.locator('.sb-player')).toBeVisible();
  await settle(p);
  await p.screenshot({ path: path.join(outDir, 'phone.jpg'), type: 'jpeg', quality: 85 });
  await phone.close();

  // The editor with a block selected.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/courses/${id}`);
  await expect(page.locator('.canvas-block').nth(1)).toBeVisible();
  await page.locator('.canvas-block').nth(1).click();
  await settle(page);
  await page.screenshot({ path: path.join(outDir, 'editor.jpg'), type: 'jpeg', quality: 85 });


  // The landing page's pictures of the editor (apps/editor/public/landing): 1440 × 900 at 2×, as WebP.
  // Last, once the first page has left the editor and released its edit lock (or this one would open read-only).
  // Playwright writes PNG, so the page's own canvas encodes each one as WebP.
  const landingDir = path.resolve('apps/editor/public/landing');
  const wide = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce', locale: 'en-US', storageState: await page.context().storageState() });
  const w = await wide.newPage();
  const saveWebp = async (png: Buffer, file: string) => {
    const dataUrl = await w.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
      const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(img.width, img.height);
      canvas.getContext('2d')!.drawImage(img, 0, 0);
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
      return await new Promise<string>((done) => {
        const r = new FileReader();
        r.onload = () => done(r.result as string);
        r.readAsDataURL(blob);
      });
    }, png.toString('base64'));
    expect(dataUrl.startsWith('data:image/webp')).toBe(true);
    fs.writeFileSync(path.join(landingDir, file), Buffer.from(dataUrl.split(',')[1], 'base64'));
  };
  // the editor with a block selected
  await w.goto(`/courses/${id}`);
  await expect(w.locator('.canvas-block').nth(1)).toBeVisible();
  await w.locator('.canvas-block').nth(1).click();
  await settle(w);
  await saveWebp(await w.screenshot(), 'editor.webp');
  // the scenario editor, on the lesson with the branching scenario
  await w.goto(`/courses/${id}`);
  await w.locator('.outline-item', { hasText: 'A spill at the fume hood' }).click();
  await w.locator('.canvas-block', { has: w.locator('.sb-scenario, [class*="scn"]') }).first().click();
  await w.getByRole('button', { name: 'Open scenario editor' }).click();
  await expect(w.locator('dialog.modal-full[open]')).toBeVisible();
  await settle(w);
  await saveWebp(await w.screenshot(), 'scenario.webp');
  await w.keyboard.press('Escape');
  // the export dialog on its own
  await w.getByRole('button', { name: 'Export', exact: true }).click();
  await expect(w.locator('dialog[open]')).toBeVisible();
  await settle(w);
  await saveWebp(await w.locator('dialog[open]').screenshot(), 'export.webp');
  await wide.close();
});
