import { expect, test } from '@playwright/test';
import { blockCatalog, newBlocksLesson } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/** The editor's form controls (fields.tsx): what they are to a screen reader and the keyboard, and that they change the block. */

test.use({ reducedMotion: 'reduce' });

const make = (key: string) => blockCatalog.find((e) => e.key === key)!.create('en');

test('block settings: variant tiles, segments, swatches and a switch', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Field kit', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const lesson = newBlocksLesson('Lesson');
  lesson.blocks = [make('paragraph'), make('paragraph'), make('paragraph'), make('image')];
  doc.outline = [lesson];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);

  await page.goto(`/courses/${id}`);
  await page.locator('.canvas-block').first().click();
  const panel = page.getByRole('complementary', { name: 'Block settings' });

  // Variant tiles are a radio group; picking one changes the block on the canvas.
  const variant = panel.getByRole('group', { name: 'Variant' });
  await expect(variant.getByRole('radio')).toHaveCount(4);
  await expect(variant.getByRole('radio', { name: 'Paragraph', exact: true })).toBeChecked();
  await variant.getByText('Heading', { exact: true }).click();
  await expect(variant.getByRole('radio', { name: 'Heading', exact: true })).toBeChecked();
  await expect(panel.getByRole('textbox', { name: 'Heading', exact: true })).toBeVisible(); // the heading field appears

  // Segments move with the arrow keys, as any radio group does.
  await panel.getByText('Style', { exact: true }).click();
  const padding = panel.getByRole('group', { name: 'Padding' });
  await padding.getByRole('radio', { name: 'Medium' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(padding.getByRole('radio', { name: 'Large' })).toBeChecked();
  // the visible segment shows where focus is
  const ring = await padding.locator('input:focus-visible + span').evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(ring).not.toBe('none');

  // Swatches: a named colour each.
  const bg = panel.getByRole('group', { name: 'Background' });
  await bg.getByText('Dark', { exact: true }).click();
  await expect(bg.getByRole('radio', { name: 'Dark' })).toBeChecked();

  // A switch for on/off: marking the image decorative hides its alt text field.
  await page.locator('.canvas-block').nth(3).click();
  const decorative = panel.getByRole('switch', { name: /Decorative/ });
  await expect(decorative).not.toBeChecked();
  await expect(panel.getByRole('textbox', { name: 'Alt text' })).toBeVisible();
  await decorative.click();
  await expect(decorative).toBeChecked();
  await expect(panel.getByRole('textbox', { name: 'Alt text' })).toHaveCount(0);

  // It all saved.
  // (autosave waits a moment, so ask the server until it has the edits)
  const saved = async () => (await (await page.request.get(`/api/courses/${id}`)).json()).doc.outline[0].blocks;
  await expect.poll(async () => (await saved())[3].decorative, { timeout: 10_000 }).toBe(true);
  expect((await saved())[0]).toMatchObject({ variant: 'heading', style: { padding: 'lg', background: 'dark' } });
});

test('an open block picker is above the insert buttons further down', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Picker on top', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const lesson = newBlocksLesson('Lesson');
  lesson.blocks = Array.from({ length: 6 }, () => make('paragraph'));
  doc.outline = [lesson];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);

  await page.goto(`/courses/${id}`);
  await page.getByRole('button', { name: 'Insert block here' }).first().click();
  const menu = page.locator('.insert-menu');
  await expect(menu).toBeVisible();
  // every insert button that lies under the menu is covered by it
  const exposed = await page.evaluate(() => {
    const m = document.querySelector('.insert-menu')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.insert-line:not(.is-open) .insert-btn')].filter((b) => {
      const r = b.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < m.left || x > m.right || y < m.top || y > m.bottom) return false;
      return document.elementFromPoint(x, y) === b;
    }).length;
  });
  expect(exposed).toBe(0);
});

test('the settings panel names the block, and its Accessibility section says what is missing', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Panel sections', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const lesson = newBlocksLesson('Lesson');
  lesson.blocks = [make('image'), make('kc-single')];
  doc.outline = [lesson];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);

  await page.goto(`/courses/${id}`);
  await page.locator('.canvas-block').first().click();
  const panel = page.getByRole('complementary', { name: 'Block settings' });
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(/^Image/);

  // No alt text yet: the section is open and says so; with alt text it says Done.
  const a11y = panel.locator('details.settings-section', { hasText: 'Accessibility' });
  await expect(a11y).toHaveAttribute('open', '');
  await expect(a11y.locator('summary')).toContainText('Needs attention');
  await panel.getByRole('textbox', { name: 'Alt text' }).fill('A lab bench');
  await expect(a11y.locator('summary')).toContainText('Done');

  // The question type is folded away under its current name; its tiles change the question.
  await page.locator('.canvas-block').nth(1).click();
  await expect(panel.getByRole('heading', { level: 2 })).toHaveText(/^Knowledge check/);
  const type = panel.locator('details.settings-section', { hasText: 'Question type' });
  await expect(type.locator('summary')).toContainText('Multiple choice (one answer)');
  await type.locator('summary').click();
  await type.getByText('True/false', { exact: true }).click();
  await expect(type.getByRole('radio', { name: 'True/false' })).toBeChecked();
  await expect(type.locator('summary')).toContainText('True/false');
});

test('block picker: search, arrow keys, recently used and the Columns step', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Picker', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const lesson = newBlocksLesson('Lesson');
  lesson.blocks = [make('paragraph')];
  doc.outline = [lesson];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);
  await page.evaluate(() => localStorage.removeItem('scomposer.recentBlocks')).catch(() => undefined);

  await page.goto(`/courses/${id}`);
  const menu = page.locator('.insert-menu');
  const search = menu.getByRole('searchbox', { name: 'Search blocks' });
  const open = () => page.getByRole('button', { name: 'Insert block here' }).last().click();

  // Opens with the search focused; every block has its own icon; nine layouts are one entry.
  await open();
  await expect(search).toBeFocused();
  await expect(menu.locator('[data-no-icon]')).toHaveCount(0);
  await expect(menu.getByRole('button', { name: /^50 \/ 50/ })).toHaveCount(0);
  await expect(menu.getByRole('navigation', { name: 'Block groups' }).getByRole('button')).toHaveText(['Columns', 'Text', 'Images & media', 'Interactive', 'Knowledge check', 'Dividers & progress']);

  // Type, then Enter inserts the first match. Danish names match too.
  await search.fill('overskr');
  await expect(menu.locator('.insert-results .insert-item').first()).toHaveText('Heading');
  await search.fill('flash');
  await expect(menu.locator('.insert-results .insert-item')).toHaveText(['Flashcards', 'Flashcard stack']);
  await search.press('Enter');
  await expect(menu).toBeHidden();
  await expect(page.locator('.canvas-block')).toHaveCount(2);

  // Nothing matches: it says so. The first Escape clears the search, the second closes.
  await open();
  await search.fill('zzz');
  await expect(menu.getByRole('status')).toHaveText('No blocks match “zzz”.');
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(menu).toBeVisible();

  // Recently used comes first, with the flashcards just inserted.
  await expect(menu.locator('[data-group="recent"] .insert-item')).toHaveText(['Flashcards']);

  // Arrow keys: down from the search into the list, then right along it.
  await search.press('ArrowDown');
  await expect(menu.locator('.insert-item').first()).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(menu.locator('.insert-item').nth(1)).toBeFocused();

  // Columns leads on to the layouts; Escape goes back, clears the search, then closes.
  await search.fill('columns');
  await search.press('Enter');
  await expect(menu.getByRole('heading', { name: 'Choose the column widths' })).toBeVisible();
  await expect(menu.getByRole('button', { name: '50 / 50' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('columns'); // back where you were
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  // ...and a layout inserts a columns block.
  await open();
  await search.fill('columns');
  await search.press('Enter');
  await menu.getByRole('button', { name: '33 / 67' }).click();
  await expect(menu).toBeHidden();
  await expect.poll(async () => (await (await page.request.get(`/api/courses/${id}`)).json()).doc.outline[0].blocks.map((b: { type: string }) => b.type), { timeout: 10_000 }).toEqual(['text', 'flashcards', 'columns']);

  // Inside a column there is no Columns entry.
  await page.locator('.column-add-btn').first().click();
  const inner = page.locator('.column-add .insert-menu');
  await expect(inner).toBeVisible();
  await expect(inner.getByRole('button', { name: 'Columns', exact: true })).toHaveCount(0);
});
