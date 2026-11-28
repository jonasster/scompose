import { expect, test, type Page } from '@playwright/test';
import { blockCatalog, newBlocksLesson, type Block } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/** Pass 9: the course settings dialog, the scene form of the scenario editor, and the toolbar on blocks inside columns. */

test.use({ reducedMotion: 'reduce' });

const make = (key: string) => blockCatalog.find((e) => e.key === key)!.create('en');

async function courseWith(page: Page, title: string, blocks: Block[]) {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title, language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const lesson = newBlocksLesson('Lesson');
  lesson.blocks = blocks;
  doc.outline = [lesson];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);
  const saved = async () => (await (await page.request.get(`/api/courses/${id}`)).json()).doc;
  return { id, saved };
}

test('course settings: the Course menu opens each tab, and the choices are segments', async ({ page }) => {
  const { id, saved } = await courseWith(page, 'Settings', [make('paragraph')]);
  await page.goto(`/courses/${id}`);

  await page.getByRole('button', { name: 'Course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Progress & LMS' }).click();
  const dialog = page.getByRole('dialog', { name: 'Course settings' });
  await expect(dialog.getByRole('tab', { name: 'Progress & LMS' })).toHaveAttribute('aria-selected', 'true');

  // Short names on the segments; the chosen one's sentence below.
  const nav = dialog.getByRole('group', { name: 'Navigation' });
  await nav.getByText('In order', { exact: true }).click();
  await expect(nav.getByRole('radio', { name: 'In order' })).toBeChecked();
  await expect(nav).toHaveAccessibleDescription(/unlock in order/i);
  const done = dialog.getByRole('group', { name: /complete when/ });
  await done.getByText('Quizzes', { exact: true }).click();
  await expect(done).toHaveAccessibleDescription(/quizzes are passed/i);
  await expect(dialog.getByRole('spinbutton', { name: 'Share of lessons' })).toHaveCount(0); // only for lessons
  await done.getByText('Lessons', { exact: true }).click();
  await expect(dialog.getByRole('spinbutton', { name: 'Share of lessons' })).toBeVisible();
  await dialog.getByRole('group', { name: 'Default SCORM version' }).getByText('SCORM 2004 (4th ed.)').click();

  // Design: the corners are tiles; Sharing: the role is a segment.
  await dialog.getByRole('tab', { name: 'Design' }).click();
  await dialog.getByRole('group', { name: 'Corners' }).getByText('Sharp', { exact: true }).click();
  await dialog.getByRole('tab', { name: 'Sharing' }).click();
  await expect(dialog.getByRole('group', { name: 'Role' }).getByRole('radio', { name: 'Can edit' })).toBeChecked();

  await expect
    .poll(async () => {
      const d = await saved();
      return [d.settings.navigation, d.settings.completion.mode, d.settings.scormVersion, d.theme.shape];
    }, { timeout: 10_000 })
    .toEqual(['restricted', 'lessons', '2004', 'sharp']);
});

test('scenario editor: a new choice links to a new ending in one go; outcome and the scene menu', async ({ page }) => {
  const { id, saved } = await courseWith(page, 'Scenario', [make('scenario')]);
  await page.goto(`/courses/${id}`);
  await page.locator('.canvas-block').first().click();
  await page.getByRole('button', { name: 'Open scenario editor' }).click();
  const editor = page.locator('dialog.modal-full[open]');
  await expect(editor).toBeVisible();

  // The diagram's scenes have names for screen readers.
  await expect(editor.getByRole('group', { name: 'Scene: Start' })).toBeVisible();

  // The start scene is selected. Its choices are cards; a new one is not connected yet.
  const side = editor.locator('.scn-side');
  await expect(side.locator('.item-card')).toHaveCount(2);
  await side.getByRole('button', { name: '+ Add choice' }).click();
  const fresh = side.locator('.item-card').nth(2);
  await expect(fresh.getByRole('combobox', { name: 'Goes to' })).toHaveValue('');
  await fresh.getByRole('button', { name: '+ New ending' }).click();
  await expect(fresh.getByRole('combobox', { name: 'Goes to' })).not.toHaveValue('');
  await expect(fresh.getByRole('button', { name: '+ New ending' })).toHaveCount(0);

  // The start scene has no "⋯" (it can't be deleted); an ending has one, with Delete.
  await expect(side.getByRole('button', { name: /^More actions/ })).toHaveCount(0);
  await editor.getByRole('group', { name: 'View' }).getByText('List', { exact: true }).click();
  await editor.getByRole('button', { name: /^Ending · Failure Poor outcome/ }).click();
  const outcome = side.getByRole('group', { name: 'Outcome' });
  await expect(outcome.getByRole('radio', { name: 'Failure' })).toBeChecked();
  await outcome.getByText('Neutral', { exact: true }).click();
  await side.getByRole('button', { name: /^More actions/ }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Delete scene']);
  await page.keyboard.press('Escape');

  await expect
    .poll(async () => {
      const sc = (await saved()).outline[0].blocks[0];
      const start = sc.scenes.find((s: { id: string }) => s.id === sc.startSceneId);
      return { scenes: sc.scenes.length, linked: !!start.choices[2]?.next, poor: sc.scenes.find((s: { title: string }) => s.title === 'Poor outcome').outcome };
    }, { timeout: 10_000 })
    .toEqual({ scenes: 4, linked: true, poor: 'neutral' });
});

test('blocks inside columns: the toolbar has a "⋯" menu, take out of the columns, and a narrow cell keeps only edit and "⋯"', async ({ page }) => {
  const columns = make('columns-25-75') as Extract<Block, { type: 'columns' }>;
  const narrow = make('paragraph');
  const wide = make('quote');
  columns.columns[0].blocks = [narrow as never];
  columns.columns[1].blocks = [wide as never];
  const { id, saved } = await courseWith(page, 'Columns', [columns]);
  await page.goto(`/courses/${id}`);

  // The wide cell (75 %): ↑/↓, duplicate and delete on the toolbar, the rest in "⋯".
  const wideCell = page.locator('.canvas-cell', { has: page.locator('blockquote') });
  await wideCell.hover();
  await expect(wideCell.getByRole('button', { name: 'Move up' })).toBeVisible();
  await wideCell.getByRole('button', { name: 'More actions: Quote' }).click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: 'Move to right column' })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: 'Take out of the columns' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeHidden(); // it's on the toolbar here

  // The narrow cell (25 %): the toolbar keeps edit and "⋯"; its menu has the moves too.
  await page.keyboard.press('Escape');
  const narrowCell = page.locator('.canvas-cell').first();
  await narrowCell.hover();
  await expect(narrowCell.getByRole('button', { name: 'Move up' })).toBeHidden();
  await expect(narrowCell.getByRole('button', { name: 'Edit' })).toBeVisible();
  await narrowCell.getByRole('button', { name: 'More actions: Paragraph' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem', { name: 'Delete' })).toBeVisible();

  // Take out of the columns: the paragraph goes into the lesson right after the columns block.
  await page.getByRole('menuitem', { name: 'Take out of the columns' }).click();
  await expect
    .poll(async () => {
      const blocks = (await saved()).outline[0].blocks;
      return [blocks.map((b: { type: string }) => b.type), blocks[0].columns[0].blocks.length, blocks[1]?.id];
    }, { timeout: 10_000 })
    .toEqual([['columns', 'text'], 0, narrow.id]);
});
