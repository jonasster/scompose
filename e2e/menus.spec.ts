import { expect, test } from '@playwright/test';
import { blockCatalog, newBlocksLesson, newSection } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/** The editor's menus (editor/Menu.tsx): top bar, a block's "⋯", and the outline. */

test.use({ reducedMotion: 'reduce' });

const make = (key: string) => blockCatalog.find((e) => e.key === key)!.create('en');

test('menus: keyboard, the block "⋯" actions, and the outline', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Menus', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const first = newBlocksLesson('Basics');
  first.blocks = [make('paragraph'), make('image')];
  const second = newBlocksLesson('Practice');
  doc.outline = [newSection('Part one'), first, second];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);
  const saved = async () => (await (await page.request.get(`/api/courses/${id}`)).json()).doc;

  await page.goto(`/courses/${id}`);

  // Top bar: the occasional dialogs sit in Review and Course; the menu works from the keyboard.
  const review = page.getByRole('button', { name: /^Review/ });
  await expect(review).toHaveAttribute('aria-haspopup', 'menu');
  await review.focus();
  await page.keyboard.press('ArrowDown');
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText(['Comments', 'History']);
  await expect(menu.getByRole('menuitem', { name: 'Comments' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'History' })).toBeFocused();
  await page.keyboard.press('ArrowDown'); // wraps round
  await expect(menu.getByRole('menuitem', { name: 'Comments' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(review).toBeFocused();
  await page.getByRole('button', { name: 'Course', exact: true }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Course details', 'Design', 'Progress & LMS', 'Sharing', 'Media', 'Translate']);
  await page.getByRole('menuitem', { name: 'Course details' }).click();
  await expect(page.getByRole('dialog', { name: 'Course settings' })).toBeVisible();
  await page.keyboard.press('Escape');

  // A block's "⋯": the less frequent actions. Putting the paragraph in columns wraps it.
  await page.locator('.canvas-block').first().hover();
  await page.getByRole('button', { name: 'More actions: Paragraph' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Put in columns', 'Move or copy to another lesson', 'Save to library']);
  await page.getByRole('menuitem', { name: 'Put in columns' }).click();
  await expect.poll(async () => (await saved()).outline[1].blocks.map((b: { type: string }) => b.type), { timeout: 10_000 }).toEqual(['columns', 'image']);
  // ...and "Move or copy" opens its popover with the lesson list focused; Escape closes it.
  await page.locator('.canvas-block').nth(1).hover();
  await page.getByRole('button', { name: 'More actions: Image' }).click();
  await page.getByRole('menuitem', { name: 'Move or copy to another lesson' }).click();
  const transfer = page.getByRole('dialog', { name: 'Move or copy to another lesson' });
  await expect(transfer.getByRole('combobox').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(transfer).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'More actions: Image' })).toBeFocused();

  // The outline: one Add menu.
  const outline = page.getByRole('navigation', { name: 'Outline' });
  await outline.getByRole('button', { name: /^\+ Add/ }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Lesson', 'Quiz', 'Section', 'From library']);
  await page.getByRole('menuitem', { name: 'Quiz' }).click();
  await expect(outline.getByRole('textbox', { name: 'Rename' })).toBeFocused(); // a new item starts with its name
  await page.keyboard.type('Check yourself');
  await page.keyboard.press('Enter');
  await expect(outline.locator('.outline-item .outline-title', { hasText: 'Check yourself' })).toHaveText('Check yourself'); // typing replaced "Quiz"

  // A lesson's "⋯": duplicate makes a copy with new ids, named as a copy.
  await outline.getByRole('button', { name: 'Actions for Basics' }).click();
  await expect(page.getByRole('menu').getByRole('menuitem')).toHaveText(['Rename', 'Duplicate', 'Save as template', 'Move up', 'Move down', 'Delete']);
  await expect(page.getByRole('menuitem', { name: 'Move up' })).toBeEnabled();
  await page.getByRole('menuitem', { name: 'Duplicate' }).click();
  await page.keyboard.press('Enter'); // keep the suggested name
  await expect
    .poll(async () => (await saved()).outline.map((i: { title: string }) => i.title), { timeout: 10_000 })
    .toEqual(['Part one', 'Basics', 'Basics (copy)', 'Check yourself', 'Practice']);
  const after = await saved();
  expect(after.outline[2].id).not.toBe(after.outline[1].id);
  expect(after.outline[2].blocks[0].id).not.toBe(after.outline[1].blocks[0].id);

  // Delete asks first.
  page.once('dialog', (d) => void d.accept());
  await outline.getByRole('button', { name: 'Actions for Basics (copy)' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(outline.locator('.outline-title', { hasText: 'Basics (copy)' })).toHaveCount(0);

  // A section folds away the lessons under it.
  await outline.getByRole('button', { name: 'Collapse Part one' }).click();
  await expect(outline.locator('.outline-item', { hasText: 'Basics' })).toHaveCount(0);
  await expect(outline.getByRole('button', { name: 'Expand Part one' })).toHaveAttribute('aria-expanded', 'false');
  await outline.getByRole('button', { name: 'Expand Part one' }).click();
  await expect(outline.locator('.outline-item', { hasText: 'Basics' })).toBeVisible();
});
