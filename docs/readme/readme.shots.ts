import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { applyStyle, STYLE_IDS, type Course, type StyleId } from '@scomposer/schema';
import { README_ADMIN } from '../../playwright.readme.config';

/**
 * Captures the README images from the real app: `pnpm readme:images`.
 * The demo course and its pictures are in docs/readme/fixture; the images go to docs/images.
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


  // The banner, drawn in the landing page's brand (its fonts and colours are loaded on /about).
  await page.setViewportSize({ width: 1280, height: 400 });
  await page.goto('/about');
  await expect(page.locator('.lp')).toBeVisible();
  await page.evaluate((html) => {
    document.body.innerHTML = html;
    document.body.style.margin = '0';
  }, BANNER);
  await settle(page);
  await page.locator('#banner').screenshot({ path: path.join(outDir, 'banner.png') });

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

const chip = (label: string, color: string, x: number, y: number, rot: number) =>
  `<span class="k-chip k-c-${color}" style="position:absolute;left:${x}px;top:${y}px;rotate:${rot}deg;font-size:21px">${label}</span>`;

const BANNER = `
<div id="banner" class="k" style="position:relative;width:1280px;height:400px;overflow:hidden;background:#14121f;
  background-image:radial-gradient(rgba(255,255,255,.07) 1.5px, transparent 1.6px);background-size:26px 26px;">
  <div style="position:absolute;left:72px;top:58px;width:640px">
    <div style="display:flex;align-items:center;gap:20px">
      <svg width="78" height="78" viewBox="0 0 32 32" aria-hidden="true">
        <rect x="2" y="20" width="28" height="10" rx="3" fill="#2b4bff" stroke="#f5f5f0" stroke-width="1.6"/>
        <rect x="9" y="11" width="19" height="10" rx="3" fill="#ffc93c" stroke="#f5f5f0" stroke-width="1.6"/>
        <rect x="4" y="2" width="13" height="10" rx="3" fill="#ff5a36" stroke="#f5f5f0" stroke-width="1.6"/>
      </svg>
      <span style="font-family:var(--k-display);font-weight:900;font-size:96px;line-height:1;letter-spacing:-.015em;color:#f5f5f0">SCOmposer</span>
    </div>
    <div style="margin-top:26px;font-family:var(--k-display);font-weight:900;font-size:54px;line-height:1;color:#f5f5f0">
      Blocks in. <span style="color:#ff5a36">SCORM out.</span>
    </div>
    <div style="margin-top:20px;font-family:var(--k-body);font-size:22px;color:#bdb9cf">Self-hosted authoring for interactive e-learning</div>
    <div style="margin-top:24px;display:flex;gap:10px;font-family:var(--k-body);font-weight:600;font-size:16px;color:#f5f5f0">
      ${['SCORM 1.2 + 2004', 'Built for Moodle', 'Danish + English', 'MIT'].map((t) => `<span style="padding:5px 13px;border:2px solid rgba(245,245,240,.35);border-radius:99px">${t}</span>`).join('')}
    </div>
  </div>

  <div style="position:absolute;left:820px;top:96px;width:330px;height:250px;rotate:-4deg;background:#fff;border:2.5px solid #14121f;border-radius:18px;box-shadow:0 10px 0 #ff5a36;padding:16px">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
      <i style="width:10px;height:10px;border-radius:50%;background:#ff5a36;box-shadow:16px 0 0 #ffc93c,32px 0 0 #3ddbb0;margin-right:36px"></i>
      <b style="font-family:var(--k-display);font-size:17px;color:#14121f">Lab safety basics</b>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;grid-template-rows:38px 52px 52px;gap:10px">
      <div style="grid-column:1/3;border:2px solid #14121f;border-radius:10px;box-shadow:0 4px 0 #14121f;display:flex;align-items:center;padding:0 12px;font-family:var(--k-display);font-weight:900;font-size:22px;color:#14121f">Aa</div>
      <div style="background:#3ddbb0;border:2px solid #14121f;border-radius:10px;box-shadow:0 4px 0 #14121f"></div>
      <div style="grid-row:2/4;grid-column:2;background:#ff5a36;border:2px solid #14121f;border-radius:10px;box-shadow:0 4px 0 #14121f"></div>
      <div style="background:#2b4bff;border:2px solid #14121f;border-radius:10px;box-shadow:0 4px 0 #14121f"></div>
    </div>
  </div>
  <div style="position:absolute;left:1100px;top:262px;width:120px;height:96px;rotate:7deg;background:#ffc93c;border:2.5px solid #14121f;border-radius:12px;box-shadow:0 7px 0 #14121f;display:flex;align-items:flex-end;justify-content:center;padding-bottom:10px;font-family:var(--k-display);font-weight:900;font-size:24px;color:#14121f">
    <i style="position:absolute;left:44%;top:-2px;bottom:36%;width:14%;background:#ff5a36;border-inline:2.5px solid #14121f"></i>.zip
  </div>
  <div style="position:absolute;left:1040px;top:44px;display:inline-flex;align-items:center;gap:8px;padding:7px 16px;rotate:5deg;background:#3ddbb0;border:2.5px solid #14121f;border-radius:99px;box-shadow:0 4px 0 #14121f;font-family:var(--k-display);font-weight:700;font-size:19px;color:#14121f">
    <svg width="18" height="18" viewBox="0 0 16 16"><path d="M3 8.5 L6.5 12 L13 4.5" fill="none" stroke="#14121f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>Completed 92 %
  </div>
  ${chip('Flashcards', 'cobalt', 742, 40, -9)}
  ${chip('Quiz', 'sun', 760, 318, 6)}
  ${chip('Scenario', 'tomato', 918, 352, -3)}
</div>`;
