import { expect, test, type Page } from '@playwright/test';
import { blockCatalog, newBlocksLesson, type Block } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/** Pass 10: author text typed straight onto the lesson canvas (PlayerEnv.editField → editor/InlineField.tsx). */

test.use({ reducedMotion: 'reduce' });

const make = (key: string) => blockCatalog.find((e) => e.key === key)!.create('en');

async function setup(page: Page) {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Inline', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const lesson = newBlocksLesson('Lesson');
  const quote = make('quote') as Extract<Block, { type: 'quote' }>;
  quote.attribution = '';
  const image = make('image') as Extract<Block, { type: 'image' }>;
  image.caption = '';
  lesson.blocks = [make('heading-paragraph'), quote, make('list'), image];
  doc.outline = [lesson];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);
  const blocks = async () => (await (await page.request.get(`/api/courses/${id}`)).json()).doc.outline[0].blocks;
  return { id, lessonId: lesson.id, blocks };
}

test('type on the canvas: heading, Enter to the text, the floating toolbar, Escape, optional fields', async ({ page }) => {
  const { id, lessonId, blocks } = await setup(page);
  await page.goto(`/courses/${id}`);
  const canvas = page.locator('.canvas');

  // Click the heading: the block is selected and the caret is in the heading.
  const heading = canvas.getByRole('textbox', { name: 'Heading (Heading + paragraph)' });
  await heading.click();
  await expect(heading).toBeFocused();
  await expect(page.locator('.canvas-block').first()).toHaveClass(/is-selected/);
  await page.keyboard.press('End');
  await page.keyboard.type(' that matters');
  // Enter in a heading goes on to the text below it.
  await page.keyboard.press('Enter');
  const text = canvas.getByRole('textbox', { name: 'Text (Heading + paragraph)' });
  await expect(text).toBeFocused();
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('Read this first. ');

  // The panel shows the same text (it follows the canvas).
  const panel = page.getByRole('complementary', { name: 'Block settings' });
  await expect(panel.getByRole('textbox', { name: 'Heading', exact: true })).toHaveValue(/that matters$/);

  // Select a word and make it bold with the floating toolbar.
  await page.keyboard.press('Control+Home');
  for (let n = 0; n < 'Read this first.'.length; n++) await page.keyboard.press('Shift+ArrowRight');
  const toolbar = page.getByRole('toolbar', { name: 'Formatting' });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: 'Bold' }).click();

  // Escape leaves the text; the block stays selected and its ✎ button has focus.
  await page.keyboard.press('Escape');
  await expect(page.locator('.canvas-block').first().getByRole('button', { name: 'Edit' })).toBeFocused();
  await expect(page.locator('.canvas-block').first()).toHaveClass(/is-selected/);

  // An empty optional field shows a placeholder in the editor only, and can be typed into.
  const attribution = canvas.getByRole('textbox', { name: 'Attribution (Quote)' });
  await expect(attribution).toHaveAttribute('data-empty', '');
  await expect(attribution).toHaveAttribute('data-placeholder', 'Who said it? (optional)');
  await attribution.click();
  await page.keyboard.type('Ada Lovelace');
  await expect(attribution).not.toHaveAttribute('data-empty', '');

  // A list item and an image caption.
  const item = canvas.getByRole('textbox', { name: 'Item (List)' }).first();
  await item.click();
  await page.keyboard.press('End');
  await page.keyboard.type(' (edited)');
  const caption = canvas.getByRole('textbox', { name: 'Caption (Image)' });
  await caption.click();
  await page.keyboard.type('A lab bench');

  await expect
    .poll(async () => {
      const b = await blocks();
      return { heading: b[0].heading, html: b[0].html, attribution: b[1].attribution, item: b[2].items[0].html, caption: b[3].caption };
    }, { timeout: 10_000 })
    .toEqual({
      heading: expect.stringMatching(/that matters$/),
      html: expect.stringMatching(/^<p><strong>Read this first\.<\/strong> /),
      attribution: 'Ada Lovelace',
      item: expect.stringMatching(/ \(edited\)$/),
      caption: 'A lab bench',
    });

  // The learner's view has no editable text and no placeholders.
  await page.goto(`/courses/${id}/frame?lesson=${lessonId}`);
  await expect(page.locator('.sb-player')).toBeVisible();
  await expect(page.locator('[contenteditable], [data-edit-field]')).toHaveCount(0);
  await expect(page.locator('figcaption', { hasText: 'Ada Lovelace' })).toBeVisible();
});

test('pasted text keeps only what the field allows; Ctrl+Z undoes typing in the field', async ({ page }) => {
  const { id, blocks } = await setup(page);
  await page.goto(`/courses/${id}`);
  const text = page.locator('.canvas').getByRole('textbox', { name: 'Text (Heading + paragraph)' });
  await text.click();
  await page.keyboard.press('Control+a');
  // A snippet as Word puts it on the clipboard: styles, spans, a table.
  await text.evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/html', '<p style="color:red;font-family:Calibri"><span style="font-size:20pt"><b>Word</b> text</span></p><table><tr><td>cell</td></tr></table>');
    data.setData('text/plain', 'Word text cell');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect.poll(async () => (await blocks())[0].html, { timeout: 10_000 }).toMatch(/<strong>Word<\/strong> text/);
  const html: string = (await blocks())[0].html;
  expect(html).not.toMatch(/style=|<span|<table|<td/);

  // Undo inside the field is the field's own, as in the panel.
  await page.keyboard.type(' more');
  await expect(text).toContainText('more');
  await page.keyboard.press('Control+z');
  await expect(text).not.toContainText('more');
});


test('fields come and go without breaking the editor: a variant change, then read-only in another tab', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const { id, blocks } = await setup(page);
  const locked = page.waitForResponse((r) => r.url().endsWith(`/api/courses/${id}/lock`) && r.request().method() === 'POST' && r.ok());
  await page.goto(`/courses/${id}`);
  await locked;

  // Heading + paragraph → Paragraph: the heading field goes away (it once took the whole app with it).
  const heading = page.locator('.canvas').getByRole('textbox', { name: 'Heading (Heading + paragraph)' });
  await heading.click();
  const panel = page.getByRole('complementary', { name: 'Block settings' });
  await panel.getByRole('group', { name: 'Variant' }).getByText('Paragraph', { exact: true }).click();
  await expect(page.locator('.canvas').getByRole('textbox', { name: /^Heading/ })).toHaveCount(0);
  await expect(page.locator('.canvas').getByRole('textbox', { name: 'Text (Paragraph)' })).toBeVisible();
  await expect.poll(async () => (await blocks())[0].variant, { timeout: 10_000 }).toBe('paragraph');

  // Another tab of the same author opens read-only: same text, nothing editable.
  const other = await context.newPage();
  const otherErrors: string[] = [];
  other.on('pageerror', (e) => otherErrors.push(String(e)));
  await other.goto(`/courses/${id}`);
  await expect(other.locator('.lock-banner')).toBeVisible();
  await expect(other.locator('.canvas .sb-rich').first()).toBeVisible();
  await expect(other.locator('[data-edit-field]')).toHaveCount(0);
  await other.close();
  expect([...errors, ...otherErrors]).toEqual([]);
});
