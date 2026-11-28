import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';

/** Translation with XLIFF: download the course's text, translate it the way a tool would, load it back as a copy. */

async function signIn(page: Page) {
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /New course/ })).toBeVisible();
}

test.beforeEach(async ({ page }) => signIn(page));

test('an author downloads XLIFF, loads the translation and gets a translated copy', async ({ page }, info) => {
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Laboratoriesikkerhed', language: 'da' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  doc.outline[0].title = 'Introduktion';
  doc.outline[0].blocks = [
    { id: 'h1', type: 'text', variant: 'paragraph', html: '<p>Brug altid <strong>briller</strong>. Læs <a href="https://example.org/regler">reglerne</a>.</p>' },
    { id: 'acc', type: 'accordion', items: [{ id: 'i1', title: 'Før du starter', html: '<p>Tjek nødbruseren.</p>' }] },
  ];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBeTruthy();

  await page.goto(`/courses/${id}`);
  await page.getByRole('button', { name: 'Course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Translate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Translate the course' });
  await expect(dialog.getByLabel('Translate into')).toHaveValue('en');
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download XLIFF file' }).click()]);
  expect(download.suggestedFilename()).toBe('laboratoriesikkerhed.da-en.xlf');
  const xliff = fs.readFileSync(await download.path(), 'utf8');
  expect(xliff).toContain('<source><g id="1" ctype="x-html-p">Brug altid <g id="2" ctype="bold">briller</g>. Læs <g id="3" ctype="link">reglerne</g>.</g></source>');
  expect(xliff).not.toContain('example.org');

  // What a translation tool hands back: a target after each source.
  const english: Record<string, string> = {
    Laboratoriesikkerhed: 'Lab safety',
    Introduktion: 'Introduction',
    'Før du starter': 'Before you start',
    '<g id="1" ctype="x-html-p">Tjek nødbruseren.</g>': '<g id="1">Check the emergency shower.</g>',
    '<g id="1" ctype="x-html-p">Brug altid <g id="2" ctype="bold">briller</g>. Læs <g id="3" ctype="link">reglerne</g>.</g>':
      '<g id="1">Always wear <g id="2">goggles</g>. Read <g id="3">the rules</g>.</g>',
  };
  const translated = xliff.replace(/<source>([\s\S]*?)<\/source>/g, (all, src: string) => (english[src] ? `${all}<target state="translated">${english[src]}</target>` : all));
  const file = info.outputPath('translated.xlf');
  fs.writeFileSync(file, translated);

  await dialog.locator('input[type=file]').setInputFiles(file);
  await expect(dialog.getByText('The translated course is ready: 5 texts were translated.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Open the translated course' }).click();
  await page.waitForURL((url) => /\/courses\/[^/]+$/.test(url.pathname) && !url.pathname.endsWith(id));

  const copyId = page.url().split('/').pop()!;
  const copy = (await (await page.request.get(`/api/courses/${copyId}`)).json()).doc;
  expect(copy.title).toBe('Lab safety');
  expect(copy.language).toBe('en');
  expect(copy.outline[0].title).toBe('Introduction');
  expect(copy.outline[0].blocks[0].html).toBe('<p>Always wear <strong>goggles</strong>. Read <a href="https://example.org/regler">the rules</a>.</p>');
  expect(copy.outline[0].blocks[1].items[0]).toMatchObject({ id: 'i1', title: 'Before you start', html: '<p>Check the emergency shower.</p>' });
  await expect(page.getByText('Always wear', { exact: false }).first()).toBeVisible();

  // The original is untouched.
  const original = (await (await page.request.get(`/api/courses/${id}`)).json()).doc;
  expect(original.title).toBe('Laboratoriesikkerhed');
  expect(original.outline[0].blocks[0].html).toContain('briller');
});

test('a translation for another course is refused and nothing is created', async ({ page }, info) => {
  const mk = async (title: string) => (await (await page.request.post('/api/courses', { data: { title, language: 'da' } })).json()).id as string;
  const a = await mk('Kursus A');
  const b = await mk('Kursus B');
  const file = info.outputPath('a.xlf');
  fs.writeFileSync(
    file,
    `<?xml version="1.0"?><xliff version="1.2"><file original="scomposer:course:${a}" source-language="da" target-language="en" datatype="plaintext"><body><trans-unit id="title"><source>Kursus A</source><target>Course A</target></trans-unit></body></file></xliff>`,
  );
  const before = (await (await page.request.get('/api/courses')).json()).courses.length;
  await page.goto(`/courses/${b}`);
  await page.getByRole('button', { name: 'Course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Translate' }).click();
  const dialog = page.getByRole('dialog', { name: 'Translate the course' });
  await dialog.locator('input[type=file]').setInputFiles(file);
  await expect(dialog.getByRole('alert')).toHaveText('The file was downloaded from another course. Open the course it belongs to and load it there.');
  expect((await (await page.request.get('/api/courses')).json()).courses.length).toBe(before);
});
