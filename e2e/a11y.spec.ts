import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { applyStyle, blockCatalog, newQuestion, newQuizLesson, STYLE_IDS, type Course } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/**
 * Automated accessibility scan (axe-core, WCAG 2.2 A and AA) of what learners and authors see:
 * every lesson of the demo course in every course style, a course with every block and question type,
 * and the editor's main screens and dialogs.
 */

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const REPORT = process.env.A11Y_REPORT === '1';

const fixtureDir = path.resolve('docs/readme/fixture');
const fixture = JSON.parse(fs.readFileSync(path.join(fixtureDir, 'course.json'), 'utf8')) as { media: Record<string, string>; doc: Course };

async function signIn(page: Page) {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
}

/** The demo course with its pictures, saved as a new course. */
async function demoCourse(page: Page, style: string, mode?: 'light' | 'dark'): Promise<Course> {
  const { id } = await (await page.request.post('/api/courses', { data: { title: fixture.doc.title, language: 'en' } })).json();
  let text = JSON.stringify(fixture.doc);
  for (const [oldId, file] of Object.entries(fixture.media)) {
    const res = await page.request.post(`/api/courses/${id}/media?name=${encodeURIComponent(file)}`, { headers: { 'content-type': 'image/svg+xml' }, data: fs.readFileSync(path.join(fixtureDir, file)) });
    text = text.split(`media:${oldId}`).join(`media:${(await res.json()).id}`);
  }
  const doc: Course = { ...JSON.parse(text), id };
  doc.theme = applyStyle(doc.theme, style as never);
  if (mode) doc.theme.mode = mode;
  const { revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);
  return doc;
}

/** A course with every block in the insert menu and every question type, with their default content. */
async function everyBlockCourse(page: Page): Promise<Course> {
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Every block', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  doc.outline[0].blocks = blockCatalog.filter((e) => e.type !== 'continue').map((e) => e.create('en'));
  const quiz = newQuizLesson('Quiz', 'en') as any;
  quiz.quiz.questions = (['multiple', 'single', 'truefalse', 'blanks', 'matching', 'ordering', 'hotspot', 'dragdrop'] as const).map((k) => newQuestion(k, 'en'));
  quiz.quiz.partialCredit = true; // so the 'partly right' feedback is scanned too
  doc.outline.push(quiz);
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);
  return doc;
}

type Found = { where: string; id: string; impact: string; help: string; targets: string[] };
const found: Found[] = [];

async function scan(page: Page, where: string, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  for (const v of violations) found.push({ where, id: v.id, impact: v.impact ?? '', help: v.help, targets: v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.data ? JSON.stringify({ fg: (n.any[0].data as any).fgColor, bg: (n.any[0].data as any).bgColor, r: (n.any[0].data as any).contrastRatio, need: (n.any[0].data as any).expectedContrastRatio }) : '')) });
  return violations;
}

const lessonsOf = (c: Course) => c.outline.filter((l) => l.kind === 'lesson');

/** What a learner does on a lesson: start the quiz, open every expander and answer each question (first option, then Submit). */
async function interact(page: Page) {
  await page.evaluate(async () => {
    const root = document.querySelector('.sb-player')!;
    const start = [...root.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^Start quiz/.test(b.textContent?.trim() ?? ''));
    if (start) {
      start.click();
      await new Promise((r) => setTimeout(r, 300));
    }
    for (const b of root.querySelectorAll<HTMLElement>('[aria-expanded="false"]')) b.click();
    const groups = new Set<string>();
    for (const r of root.querySelectorAll<HTMLInputElement>('input[type=radio], input[type=checkbox]')) {
      if (r.name && groups.has(r.name)) continue;
      groups.add(r.name);
      r.click();
    }
    await new Promise((r) => setTimeout(r, 50));
    for (const b of root.querySelectorAll<HTMLButtonElement>('button')) if (!b.disabled && /^(Submit|Check)/.test(b.textContent?.trim() ?? '')) b.click();
    await new Promise((r) => setTimeout(r, 300));
  });
}

// Final states only: with motion on, axe measures text halfway through its reveal animation.
test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => signIn(page));

test.afterAll(() => {
  if (!REPORT) return;
  const byRule = new Map<string, Found[]>();
  for (const f of found) byRule.set(f.id, [...(byRule.get(f.id) ?? []), f]);
  const lines = [...byRule].map(([id, list]) => `${id} (${list[0].impact}, ${list.length}×): ${list[0].help}\n` + list.map((f) => `   ${f.where}: ${f.targets.join(' | ')}`).join('\n'));
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/a11y-report.txt', lines.join('\n\n') + '\n');
  fs.writeFileSync('test-results/a11y-report.json', JSON.stringify(found, null, 1));
});

const STYLES: [string, ('light' | 'dark')?][] = [...STYLE_IDS.map((s) => [s] as [string]), ['signal', 'light']];
for (const [style, mode] of STYLES) {
  const name = mode ? `${style} (${mode})` : style;
  test(`player: every lesson of the demo course in the ${name} style, before and after answering`, async ({ page }) => {
    const course = await demoCourse(page, style, mode);
    for (const lesson of lessonsOf(course)) {
      await page.goto(`/courses/${course.id}/frame?lesson=${lesson.id}`);
      await expect(page.locator('h1').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const when of ['opened', 'answered']) {
        if (when === 'answered') await interact(page);
        const v = await scan(page, `${name} · ${lesson.title} · ${when}`);
        if (!REPORT) expect(v.map((x) => `${when} ${x.id}: ${x.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
      }
    }
  });
}

test('player: every block and question type', async ({ page }) => {
  const course = await everyBlockCourse(page);
  for (const lesson of lessonsOf(course)) {
    await page.goto(`/courses/${course.id}/frame?lesson=${lesson.id}`);
    await expect(page.locator('h1').first()).toBeVisible();
    for (const when of ['opened', 'answered']) {
      if (when === 'answered') await interact(page);
      const v = await scan(page, `every block · ${lesson.title} · ${when}`);
      if (!REPORT) expect(v.map((x) => `${when} ${x.id}: ${x.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
    }
  }
});

test('editor: dashboard, editor, insert menu and dialogs', async ({ page }) => {
  const course = await demoCourse(page, 'campus');
  const checks: [string, () => Promise<void>, string?][] = [
    ['dashboard', async () => void (await page.goto('/'))],
    ['editor', async () => {
      await page.goto(`/courses/${course.id}`);
      await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    }],
  ];
  // Text being edited on the canvas, with the floating toolbar over a selection.
  checks.push(['canvas · editing text', async () => {
    const field = page.locator('.canvas [data-edit-field][aria-multiline="true"]').first();
    await field.click();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Shift+End');
    await expect(page.getByRole('toolbar', { name: 'Formatting' })).toBeVisible();
  }]);
  checks.push(['close editing', async () => {
    await page.keyboard.press('Escape');
  }]);
  // The open menus themselves, then each dialog (most are opened from the Course and Review menus).
  for (const menu of ['Review', 'Course']) {
    checks.push([`menu: ${menu}`, async () => {
      await page.getByRole('button', { name: new RegExp(`^${menu}`) }).click();
      await expect(page.getByRole('menu')).toBeVisible();
    }, '[role="menu"]']);
    checks.push([`close ${menu}`, async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('menu')).toHaveCount(0);
    }]);
  }
  const inMenu: Record<string, string> = { 'Course details': 'Course', Design: 'Course', 'Progress & LMS': 'Course', Sharing: 'Course', Media: 'Course', Translate: 'Course', History: 'Review', Comments: 'Review' };
  for (const name of ['Course details', 'Design', 'Progress & LMS', 'Sharing', 'Media', 'History', 'Translate', 'Comments', 'Export']) {
    checks.push([`dialog: ${name}`, async () => {
      if (inMenu[name]) {
        await page.getByRole('button', { name: new RegExp(`^${inMenu[name]}`) }).click();
        await page.getByRole('menuitem', { name: new RegExp(`^${name}`) }).click();
      } else await page.getByRole('button', { name, exact: true }).first().click();
      await expect(page.locator('dialog[open]')).toBeVisible();
    }, 'dialog[open]']);
    checks.push([`close ${name}`, async () => {
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }]);
  }
  // The scenario editor (diagram, then list view), on the demo course's branching scenario.
  checks.push(['scenario editor', async () => {
    await page.locator('.outline-item', { hasText: 'A spill at the fume hood' }).click();
    await page.locator('.canvas-block', { has: page.locator('.sb-scenario, [class*="scn"]') }).first().click();
    await page.getByRole('button', { name: 'Open scenario editor' }).click();
    await expect(page.locator('dialog.modal-full[open] .react-flow__node').first()).toBeVisible();
  }, 'dialog[open]']);
  checks.push(['scenario editor · list', async () => {
    await page.locator('dialog[open]').getByRole('group', { name: 'View' }).getByText('List', { exact: true }).click();
    await expect(page.locator('dialog[open] .scn-list')).toBeVisible();
  }, 'dialog[open]']);
  for (const [where, act, include] of checks) {
    await act();
    if (where.startsWith('close')) continue;
    const v = await scan(page, `editor · ${where}`, include);
    if (!REPORT) expect(v.map((x) => `${where} ${x.id}: ${x.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
  }
});
