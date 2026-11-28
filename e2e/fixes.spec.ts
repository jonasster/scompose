import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';

/** Browser checks for fixes that unit tests can't see: edit locks per tab, deleting comments, labeled-graphic cards. */

async function signIn(page: Page) {
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /New course/ })).toBeVisible();
}

async function newCourse(page: Page, title: string) {
  const res = await page.request.post('/api/courses', { data: { title, language: 'en' } });
  expect(res.ok()).toBeTruthy();
  const { id } = await res.json();
  const got = await (await page.request.get(`/api/courses/${id}`)).json();
  return { id: id as string, doc: got.doc, revision: got.revision as number };
}

test.beforeEach(async ({ page }) => signIn(page));

test('the same author in two tabs: only one tab edits, and the other can take over', async ({ page, context }) => {
  const { id } = await newCourse(page, 'Two tabs');
  await page.goto(`/courses/${id}`);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const second = await context.newPage();
  await second.goto(`/courses/${id}`);
  await expect(second.locator('.lock-banner')).toContainText('You are editing this course in another tab or window');
  await expect(second.getByText('Open in another tab')).toBeVisible();

  // Take over in the second tab. The first finds out at its next save.
  second.once('dialog', (d) => d.accept());
  await second.getByRole('button', { name: 'Take over editing' }).click();
  await expect(second.locator('.lock-banner')).toBeHidden();
  await page.getByLabel('Title', { exact: true }).first().fill('Edited in the first tab');
  await expect(page.locator('.lock-banner')).toContainText('You are editing this course in another tab or window');
  await second.close();
});

test('authors can delete a comment thread, also on a block that no longer exists', async ({ page }) => {
  const { id, doc } = await newCourse(page, 'Comments');
  const lessonId = doc.outline[0].id;
  const root = await (await page.request.post(`/api/courses/${id}/comments`, { data: { lessonId, blockId: 'deleted-block', body: 'Typo here' } })).json();
  await page.request.post(`/api/courses/${id}/comments`, { data: { lessonId, blockId: 'deleted-block', parentId: root.id, body: 'Fixed' } });

  await page.goto(`/courses/${id}`);
  await page.getByRole('button', { name: /^Review/ }).click();
  await page.getByRole('menuitem', { name: /^Comments/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Comments' });
  await expect(dialog.getByText('the block no longer exists')).toBeVisible();
  await expect(dialog.getByText('Fixed')).toBeVisible();

  let asked = '';
  page.once('dialog', (d) => ((asked = d.message()), d.accept()));
  await dialog.getByRole('button', { name: /^Delete: / }).first().click();
  await expect(dialog.getByText('No comments.')).toBeVisible();
  expect(asked).toContain('all replies');
  expect((await (await page.request.get(`/api/courses/${id}/comments`)).json()).comments).toHaveLength(0);
});

test('labeled graphic: empty markers are hidden and a card near the edge stays inside the image', async ({ page }) => {
  const { id, doc, revision } = await newCourse(page, 'Labeled graphic');

  // Upload an 800 × 500 PNG drawn in the browser.
  const ref = await page.evaluate(async (courseId) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 800, height: 500 });
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#c9d6ea';
    ctx.fillRect(0, 0, 800, 500);
    const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
    const res = await fetch(`/api/courses/${courseId}/media?name=board.png`, { method: 'POST', body: blob, headers: { 'Content-Type': 'image/png' } });
    return (await res.json()).ref as string;
  }, id);

  const long = '<p>' + 'A longer explanation that makes the card tall. '.repeat(6) + '</p>';
  doc.outline[0].blocks = [
    {
      id: 'lg1',
      type: 'labeled-graphic',
      image: ref,
      alt: 'A plain board',
      markerStyle: 'number',
      items: [
        { id: 'empty', x: 20, y: 20, title: '', html: '<p></p>' },
        { id: 'edge', x: 94, y: 96, title: 'Bottom right', html: long },
      ],
    },
  ];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBeTruthy();

  await page.goto(`/courses/${id}/preview?lesson=${doc.outline[0].id}`);
  const frame = page.frameLocator('iframe');
  const markers = frame.locator('.sb-lg-marker');
  await expect(markers).toHaveCount(1);
  await expect(markers.first()).toHaveText('1');

  await markers.first().click();
  const card = frame.locator('.sb-lg-card');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Bottom right');
  const img = (await frame.locator('.sb-lg-image').boundingBox())!;
  const box = (await card.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(img.x - 1);
  expect(box.y).toBeGreaterThanOrEqual(img.y - 1);
  expect(box.x + box.width).toBeLessThanOrEqual(img.x + img.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(img.y + img.height + 1);
});
