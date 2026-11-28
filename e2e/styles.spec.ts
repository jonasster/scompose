import { expect, test, type Page } from '@playwright/test';
import JSZip from 'jszip';
import { E2E_ADMIN } from '../playwright.config';

/** Course styles: pick one in course settings, see it in the editor and preview, and get its fonts in the package. */

async function signIn(page: Page) {
  await page.goto('/login');
  await page.locator('#email').fill(E2E_ADMIN.email);
  await page.locator('#password').fill(E2E_ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: /New course/ })).toBeVisible();
}

test('an author switches a course to Signal (light) and back to Campus', async ({ page }) => {
  await signIn(page);
  const res = await page.request.post('/api/courses', { data: { title: 'Style test', language: 'en' } });
  const { id } = await res.json();
  await page.goto(`/courses/${id}`);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  const canvas = page.locator('.canvas.sb-player');
  await expect(canvas).toHaveAttribute('data-sb-style', 'campus');

  // Pick Signal, then its light version and the cyan accent.
  await page.getByRole('button', { name: 'Course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Design' }).click(); // opens Course settings on its Design tab
  await expect(page.getByRole('tab', { name: 'Design' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('radio', { name: /^Signal/ }).click();
  await expect(page.getByRole('radio', { name: /^Signal/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('IBM Plex Sans + IBM Plex Mono')).toBeVisible();
  await page.getByLabel('Light').check();
  await page.getByRole('radio', { name: 'Cyan (#4cc9f0)' }).click();
  await expect(canvas).toHaveAttribute('data-sb-style', 'signal');
  await expect(canvas).toHaveAttribute('data-sb-mode', 'light');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  // The learner preview uses the style, with the darker partner of the accent for the light version.
  await page.goto(`/courses/${id}/frame`);
  const player = page.locator('.sb-player');
  await expect(player).toHaveAttribute('data-sb-style', 'signal');
  await expect(page.locator('.sb-cover-title')).toHaveCSS('font-family', /IBM Plex Sans/);
  expect(await player.evaluate((el) => el.style.getPropertyValue('--sb-accent'))).toBe('#0b6f8c');

  // The package carries only the fonts the style uses.
  const pkg = await page.request.get(`/api/courses/${id}/export?version=2004`);
  expect(pkg.ok()).toBeTruthy();
  const zip = await JSZip.loadAsync(await pkg.body());
  const fonts = Object.keys(zip.files).filter((n) => n.startsWith('assets/fonts/') && n.endsWith('.woff2'));
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.every((f) => /ibm-plex/.test(f))).toBe(true);
  expect(await zip.file('course.js')!.async('string')).toContain('"style":"signal"');

  // Back to Campus restores the brand's default fonts and colour.
  await page.goto(`/courses/${id}`);
  await page.getByRole('button', { name: 'Course', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Design' }).click(); // opens Course settings on its Design tab
  await expect(page.getByRole('tab', { name: 'Design' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('radio', { name: /^Campus/ }).click();
  await expect(page.locator('.canvas.sb-player')).toHaveAttribute('data-sb-style', 'campus');
  await expect(page.getByText('Typefaces', { exact: true }).first()).toBeVisible();
});

test('a message to inspect reveals its red flags, and its link is never a real link', async ({ page }) => {
  await signIn(page);
  const res = await page.request.post('/api/courses', { data: { title: 'Message test', language: 'en' } });
  const { id } = await res.json();
  const got = await (await page.request.get(`/api/courses/${id}`)).json();
  const doc = got.doc;
  doc.outline[0].blocks = [
    { id: 'g1', type: 'glance', objective: 'Spot a fake login page.', duration: '4 min', risk: 'high', needs: '', items: [] },
    {
      id: 'm1', type: 'message', channel: 'email', senderName: 'IT', senderAddress: 'it@uni-help.example', subject: 'Act now',
      html: '<p>Log in to keep your account.</p>', linkLabel: 'Log in', linkUrl: 'http://uni-help.example/login', attachment: '',
      flags: [
        { id: 'f1', part: 'sender', text: 'Not the university domain.' },
        { id: 'f2', part: 'link', text: 'The link goes elsewhere.' },
      ],
    },
  ];
  const put = await page.request.put(`/api/courses/${id}`, { data: { revision: got.revision, doc } });
  expect(put.ok()).toBeTruthy();

  await page.goto(`/courses/${id}/frame?lesson=${doc.outline[0].id}`);
  await expect(page.locator('.sb-glance')).toContainText('High');
  const msg = page.locator('.sb-msg');
  await expect(msg.locator('a')).toHaveCount(0);
  await expect(msg.getByText('http://uni-help.example/login')).toHaveCount(0);
  const reveal = msg.getByRole('button', { name: 'Show the red flags (2)' });
  await expect(reveal).toHaveAttribute('aria-expanded', 'false');
  await reveal.click();
  await expect(msg.getByRole('button', { name: 'Hide the red flags' })).toHaveAttribute('aria-expanded', 'true');
  await expect(msg.locator('.sb-msg-flags li')).toHaveCount(2);
  await expect(msg.locator('.sb-msg-frame .sb-msg-flag')).toHaveCount(2);
  await expect(msg.getByText('http://uni-help.example/login')).toBeVisible();
  await expect(msg.locator('a')).toHaveCount(0);
});
