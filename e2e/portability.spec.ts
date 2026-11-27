import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';

/** Moving a course: download a course file from the dashboard, import it again, and duplicate a course. */

async function signIn(page: Page) {
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /New course/ })).toBeVisible();
}

/** A course with one uploaded image (alt text stored with the file) in its first lesson. */
async function courseWithImage(page: Page, title: string) {
  const { id } = await (await page.request.post('/api/courses', { data: { title, language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const media = await page.evaluate(async (courseId) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 200 });
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#2b6cb0';
    ctx.fillRect(0, 0, 320, 200);
    const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
    const res = await fetch(`/api/courses/${courseId}/media?name=goggles.png`, { method: 'POST', body: blob, headers: { 'Content-Type': 'image/png' } });
    return (await res.json()) as { id: string; ref: string; size: number };
  }, id);
  await page.request.patch(`/api/courses/${id}/media/${media.id}`, { data: { alt: 'Safety goggles' } });
  doc.outline[0].blocks.push({ id: 'img1', type: 'image', variant: 'centered', src: media.ref, alt: 'Safety goggles', decorative: false, caption: '', html: '' });
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBeTruthy();
  return { id: id as string, media };
}

test.beforeEach(async ({ page }) => signIn(page));

test('a downloaded course file imports again as a new course with its files', async ({ page }, info) => {
  const { id, media } = await courseWithImage(page, 'Moving house');
  await page.reload();

  const card = page.locator('.course-card', { hasText: 'Moving house' });
  const [download] = await Promise.all([page.waitForEvent('download'), card.getByRole('link', { name: 'Download course file' }).click()]);
  expect(download.suggestedFilename()).toBe('moving-house.scomposer.zip');
  const file = info.outputPath(download.suggestedFilename());
  await download.saveAs(file);
  expect(fs.statSync(file).size).toBeGreaterThan(media.size);

  // Import it: the editor opens the new course straight away.
  await page.locator('input[type=file][accept*=zip]').setInputFiles(file);
  await page.waitForURL((url) => /\/courses\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith(id));
  const newId = page.url().split('/').pop()!;

  const { doc } = await (await page.request.get(`/api/courses/${newId}`)).json();
  expect(doc.id).toBe(newId);
  expect(doc.title).toBe('Moving house');
  const img = doc.outline[0].blocks.find((b: { id: string }) => b.id === 'img1');
  expect(img.src).toMatch(/^media:/);
  expect(img.src).not.toBe(media.ref);

  // The file is the new course's own, with its alt text, and has the same bytes.
  const list = (await (await page.request.get(`/api/courses/${newId}/media`)).json()).media;
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ ref: img.src, filename: 'goggles.png', alt: 'Safety goggles', size: media.size });
  const [a, b] = await Promise.all([page.request.get(`/api/media/${media.id}`), page.request.get(`/api/media/${list[0].id}`)]);
  expect(Buffer.compare(await a.body(), await b.body())).toBe(0);

  // And the image shows in the editor.
  await expect(page.locator('img[alt="Safety goggles"]').first()).toBeVisible();
});

test('a file that is not a course file is refused with a clear message', async ({ page }, info) => {
  const file = info.outputPath('notes.zip');
  fs.writeFileSync(file, 'not a zip at all');
  const before = (await (await page.request.get('/api/courses')).json()).courses.length;
  await page.locator('input[type=file][accept*=zip]').setInputFiles(file);
  const dialog = page.getByRole('dialog', { name: 'Importing course' });
  await expect(dialog.getByRole('alert')).toHaveText('The file is not a .zip file.');
  await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
  expect((await (await page.request.get('/api/courses')).json()).courses.length).toBe(before);
});

test('duplicating a course gives the copy its own files', async ({ page }) => {
  const { media } = await courseWithImage(page, 'Original lab');
  await page.reload();
  await page.locator('.course-card', { hasText: 'Original lab' }).getByRole('button', { name: 'Duplicate' }).click();
  const copyCard = page.locator('.course-card', { hasText: 'Original lab (copy)' });
  await expect(copyCard).toBeVisible();
  await copyCard.getByRole('link', { name: 'Original lab (copy)' }).click();
  const copyId = page.url().split('/').pop()!;
  const list = (await (await page.request.get(`/api/courses/${copyId}/media`)).json()).media;
  expect(list).toHaveLength(1);
  expect(list[0].id).not.toBe(media.id);
  await expect(page.locator('img[alt="Safety goggles"]').first()).toBeVisible();
});
