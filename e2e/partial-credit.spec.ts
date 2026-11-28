import { expect, test } from '@playwright/test';
import { newQuestion, newQuizLesson, type ChoiceQuestion } from '@scomposer/schema';
import { E2E_ADMIN } from '../playwright.config';

/** Partial credit as a learner sees it: a partly right answer, its feedback, and the score it adds up to. */

test.use({ reducedMotion: 'reduce' });

test('with partial credit, a half right answer says so and counts half', async ({ page }) => {
  expect((await page.request.post('/api/auth/login', { data: E2E_ADMIN })).ok()).toBe(true);
  const { id } = await (await page.request.post('/api/courses', { data: { title: 'Partial credit', language: 'en' } })).json();
  const { doc, revision } = await (await page.request.get(`/api/courses/${id}`)).json();
  const quiz = newQuizLesson('Quiz', 'en') as any;
  const q = newQuestion('multiple', 'en') as ChoiceQuestion; // two of three options are right
  quiz.quiz.questions = [q];
  quiz.quiz.partialCredit = true;
  quiz.quiz.passPercent = 50;
  doc.outline = [quiz];
  expect((await page.request.put(`/api/courses/${id}`, { data: { revision, doc } })).ok()).toBe(true);

  // The editor shows the setting, switched on, with its explanation.
  await page.goto(`/courses/${id}`);
  const box = page.getByRole('checkbox', { name: 'Partial credit' });
  await expect(box).toBeChecked();
  await expect(box).toHaveAccessibleDescription(/earn points for the part that is right/);

  // The learner ticks one of the two right answers.
  await page.goto(`/courses/${id}/frame?lesson=${quiz.id}`);
  await page.getByRole('button', { name: /Start quiz/ }).click();
  await page.locator('label.sb-choice', { hasText: q.choices[0].text }).click();
  await expect(page.locator('label.sb-choice.is-picked')).toHaveCount(1);
  await page.getByRole('button', { name: 'Submit' }).click();
  const feedback = page.locator('.sb-feedback');
  await expect(feedback).toHaveClass(/is-partial/);
  await expect(feedback).toContainText('Partly right');
  await expect(feedback).toContainText('50 % of the points for this question');

  await page.getByRole('button', { name: /See result/ }).click();
  await expect(page.getByText('Your score: 50 %', { exact: false })).toBeVisible();
});
