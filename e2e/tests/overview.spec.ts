import { expect, test } from '@playwright/test';
import { createMachine, recordCycles, uniqueName } from './helpers';

test.describe('Shop-floor overview', () => {
  test('shows each machine with its status and opens the detail page', async ({ page, request }) => {
    const name = uniqueName('Overview Rig');
    const machine = await createMachine(request, name);
    await recordCycles(request, machine.id, 3, { flow: 5.4 }); // ends with severe pump leakage

    await page.goto('/');
    await expect(page).toHaveURL(/\/machines$/);
    await expect(page.getByRole('heading', { name: 'Shop-floor overview' })).toBeVisible();
    await expect(page.getByTestId('health')).toContainText('Online');

    const card = page.getByTestId('machine-card').filter({ hasText: name });
    await expect(card).toContainText('Critical');
    await expect(card).toContainText('E2E line');

    await card.click();
    await expect(page).toHaveURL(new RegExp(`/machines/${machine.id}$`));
    await expect(page.getByRole('heading', { name })).toBeVisible();
  });

  test('filters machines by production line', async ({ page, request }) => {
    await createMachine(request, uniqueName('Filter Rig'));
    await page.goto('/machines');
    await page.getByRole('radio', { name: 'E2E line' }).click();
    const cards = page.getByTestId('machine-card');
    await expect(cards.first()).toBeVisible();
    for (const text of await cards.allTextContents()) expect(text).toContain('E2E line');
  });
});
