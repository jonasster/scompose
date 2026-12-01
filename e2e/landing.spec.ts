import { expect, test } from '@playwright/test';
import { E2E_ADMIN } from '../playwright.config';

/** The public landing page: shown to signed-out visitors, links to sign-in, switches language. */

test('landing page for signed-out visitors, sign-in and deep links', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Blocks in. SCORM out.');
  await expect(page).toHaveTitle(/Scompose/);
  // Every screenshot loads and has a text alternative.
  for (const img of await page.locator('.lp img:not(.logo-mark)').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect(img).toHaveAttribute('alt', /.+/);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  // The logo mark sits next to the name, so it is decorative (empty alt), and it loads.
  for (const mark of await page.locator('.lp img.logo-mark').all()) {
    await expect(mark).toHaveAttribute('alt', '');
    await mark.scrollIntoViewIfNeeded();
    await expect.poll(() => mark.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
  // The test server has no SOURCE_URL, so there are no GitHub links.
  await expect(page.getByRole('link', { name: /GitHub/ })).toHaveCount(0);
  await expect(page.locator('.k-code')).toContainText('<repository-url>');

  // The hero animation can be paused and resumed.
  const toggle = page.getByRole('button', { name: 'Pause animation' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.getByRole('button', { name: 'Play animation' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Play animation' }).click();

  // Danish and back.
  await page.getByRole('button', { name: 'Dansk' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Blokke ind. SCORM ud.');
  await expect(page.locator('html')).toHaveAttribute('lang', 'da');
  await page.getByRole('button', { name: 'English' }).click();

  // The header link goes to the sign-in form, which links back.
  await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('link', { name: 'About Scompose' }).click();
  await expect(page).toHaveURL(/\/$/);

  // Signing in from /login lands on the course list.
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /New course/ })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  // Signed in, the landing page is still at /about, with a link back to the courses.
  await page.goto('/about');
  await expect(page.getByRole('banner').getByRole('link', { name: 'Open your courses' })).toBeVisible();

  expect(errors).toEqual([]);
});

test('with reduced motion the hero shows the finished state and no pause button', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce', locale: 'en-US' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('.ks-done')).toBeVisible();
  await expect(page.locator('.ks-count')).toHaveText('92');
  await expect(page.getByRole('button', { name: /animation/ })).toHaveCount(0);
  await context.close();
});

test('the Moodle simulator follows the course progress rules', async ({ page }) => {
  await page.goto('/#moodle');
  const sim = page.locator('.km-sim');
  const moodle = sim.locator('.km-moodle');
  const lesson = (name: string) => sim.locator('.km-lesson', { hasText: name });

  // Default: free navigation, lessons and quizzes, 100 %, SCORM 1.2. Only lesson 1 is done.
  await expect(moodle.locator('.km-badge')).toHaveText('To do');
  await expect(moodle.locator('.km-data')).toContainText('cmi.core.lesson_status = "incomplete"');

  // Restricted navigation locks the later lessons and says which one to finish first.
  await sim.getByText('Restricted', { exact: true }).click();
  await lesson('Final quiz').click();
  await expect(sim.locator('.km-message')).toContainText('opens when lesson 2 is done');
  await sim.getByText('Free', { exact: true }).click();

  // A failed quiz reports failed; passing it with lessons still open is not complete yet.
  await lesson('Final quiz').click();
  await expect(moodle.locator('.km-data')).toContainText('"failed"');
  await lesson('Final quiz').click();
  await expect(moodle.locator('.km-data')).toContainText('"incomplete"');
  await sim.getByText('SCORM 2004', { exact: true }).click();
  await expect(moodle.locator('.km-data')).toContainText('cmi.success_status = "passed"');
  await expect(moodle.locator('.km-badge')).toHaveText('To do');

  // Finishing the remaining lessons completes the course.
  await lesson('Hazard symbols').click();
  await lesson('Protective gear').click();
  await expect(moodle.locator('.km-data')).toContainText('cmi.completion_status = "completed"');
  await expect(moodle.locator('.km-badge')).toHaveText('Done');
  await expect(moodle).toContainText('92.00 / 100');
});

test('a deep link while signed out shows the sign-in form, then the page', async ({ page }) => {
  await page.goto('/users');
  await expect(page.locator('#email')).toBeVisible();
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/users$/);
  await expect(page.getByRole('heading', { name: 'New user' })).toBeVisible();
});
