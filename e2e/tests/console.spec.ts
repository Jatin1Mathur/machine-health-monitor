import { expect, test } from '@playwright/test';
import { createMachine, recordCycles, uniqueName } from './helpers';

/**
 * Every page loads without browser console errors. Against the Nginx build this
 * also proves the Content-Security-Policy does not block any script, style or font.
 */
test('pages load without console errors or CSP violations', async ({ page, request }) => {
  const machine = await createMachine(request, uniqueName('Console Rig'));
  await recordCycles(request, machine.id, 2);

  const problems: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(msg.text());
  });
  page.on('pageerror', (err) => problems.push(err.message));

  for (const path of ['/machines', `/machines/${machine.id}`, '/alerts', '/machines/new']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
  }
  await expect(page.locator('h1')).toBeVisible();
  expect(problems).toEqual([]);
});
