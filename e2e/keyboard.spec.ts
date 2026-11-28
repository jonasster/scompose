import { expect, test, type Page } from '@playwright/test';
import { blockCatalog, newQuestion, newQuizLesson } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/**
 * Keyboard pass over the learner player: Tab through every lesson of a course with every block and
 * question type, and check that each stop is visible, shows a focus indicator, and that Tab reaches
 * every control on the page.
 */

const REPORT = process.env.A11Y_REPORT === '1';

test.use({ reducedMotion: 'reduce' });

type Stop = { label: string; visible: boolean; hidden: string | null; indicator: boolean };

/** What has focus now, and whether a sighted keyboard user can see where it is. */
const describeFocus = (page: Page) =>
  page.evaluate((): Stop | null => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    let hidden: string | null = null;
    for (let n: HTMLElement | null = el; n; n = n.parentElement) {
      if (n.getAttribute('aria-hidden') === 'true') hidden = 'aria-hidden';
      else if (n.hasAttribute('inert')) hidden = 'inert';
      else if (getComputedStyle(n).visibility === 'hidden') hidden = 'visibility';
      if (hidden) break;
    }
    // A focus indicator on the element itself, its ::before/::after, or a ring drawn by its parent (focus-within).
    const shows = (s: CSSStyleDeclaration) => (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow !== 'none' && s.boxShadow !== '');
    const parent = el.parentElement;
    const indicator =
      shows(getComputedStyle(el)) || shows(getComputedStyle(el, '::before')) || shows(getComputedStyle(el, '::after')) || (!!parent && parent.matches(':focus-within') && shows(getComputedStyle(parent)));
    const name = el.getAttribute('aria-label') || (el.textContent ?? '').trim().slice(0, 40) || (el as HTMLInputElement).value || '';
    const cls = (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '') || '';
    return { label: `${el.tagName.toLowerCase()}${cls} "${name}"`, visible: r.width > 0 && r.height > 0, hidden, indicator };
  });

/** Controls a keyboard user should be able to reach in the player. */
const tabbableCount = (page: Page) =>
  page.evaluate(() => {
    const sel = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll<HTMLElement>(`.sb-player :is(${sel})`)].filter((el) => {
      if (el.closest('[aria-hidden="true"], [inert]')) return false;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || s.display === 'none') return false;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return false;
      // a radio group is one Tab stop
      if (el instanceof HTMLInputElement && el.type === 'radio' && el.name) {
        const group = [...document.querySelectorAll<HTMLInputElement>(`input[type=radio][name="${CSS.escape(el.name)}"]`)];
        const stop = group.find((g) => g.checked) ?? group[0];
        return stop === el;
      }
      return true;
    }).length;
  });

test('every lesson: each Tab stop is visible and shows focus, and Tab reaches every control', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Keyboard', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  doc.outline[0].blocks = blockCatalog.filter((e) => e.type !== 'continue').map((e) => e.create('en'));
  const quiz = newQuizLesson('Quiz', 'en') as any;
  quiz.quiz.questions = (['single', 'multiple', 'truefalse', 'blanks', 'matching', 'ordering', 'hotspot', 'dragdrop'] as const).map((k) => newQuestion(k, 'en'));
  doc.outline.push(quiz);
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);

  const problems: string[] = [];
  const lessons = doc.outline.filter((l: { kind: string }) => l.kind === 'lesson');
  for (const lesson of lessons) {
    await page.goto(`/courses/${id}/frame?lesson=${lesson.id}`);
    await expect(page.locator('h1').first()).toBeVisible();
    if (lesson.lessonType === 'quiz') {
      await page.getByRole('button', { name: /Start quiz/ }).focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('button', { name: /Start quiz/ })).toHaveCount(0);
      // The quiz moves focus to its question counter on the next frame; let that land before starting
      // from the top, or it can arrive mid-walk (it did under a full suite's load).
      await expect(page.locator('.sb-quiz-counter')).toBeFocused();
    }
    await page.locator('body').focus();
    const expected = await tabbableCount(page);
    const seen = new Set<string>();
    let stops = 0;
    for (let i = 0; i < expected + 25; i++) {
      await page.keyboard.press('Tab');
      const f = await describeFocus(page);
      if (!f) continue;
      const key = await page.evaluate(() => {
        const el = document.activeElement!;
        return [...document.querySelectorAll('*')].indexOf(el).toString();
      });
      if (seen.has(key)) break; // wrapped around
      seen.add(key);
      stops++;
      if (f.hidden) problems.push(`${lesson.title}: focus on a hidden element (${f.hidden}): ${f.label}`);
      else if (!f.visible) problems.push(`${lesson.title}: focus on an element with no size: ${f.label}`);
      else if (!f.indicator) problems.push(`${lesson.title}: no visible focus indicator: ${f.label}`);
    }
    if (REPORT) console.log(`${lesson.title}: ${stops} Tab stops, ${expected} controls`);
    if (stops < expected) problems.push(`${lesson.title}: Tab reached ${stops} of ${expected} controls`);
  }
  if (REPORT) console.log(problems.join('\n') || 'no problems');
  expect(problems).toEqual([]);
});
