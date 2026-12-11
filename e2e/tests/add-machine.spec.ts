import { expect, test } from '@playwright/test';
import { createMachine, uniqueName } from './helpers';

test.describe('Add machine form', () => {
  test('validates input, saves and opens the new machine', async ({ page }) => {
    const name = uniqueName('Form Rig');
    await page.goto('/machines/new');

    await page.getByRole('button', { name: 'Save machine' }).click();
    await expect(page.getByText('Name is required')).toBeVisible();
    await expect(page.getByText('Production line is required')).toBeVisible();

    await page.getByLabel('Machine name').fill('AB');
    await page.getByLabel('Machine name').blur();
    await expect(page.getByText('At least 3 characters')).toBeVisible();

    await page.getByLabel('Machine name').fill(name);
    await page.getByLabel('Production line').fill('Line 7');
    await page.getByLabel('Location').fill('Hall 9');
    await page.getByRole('button', { name: 'Save machine' }).click();

    await expect(page).toHaveURL(/\/machines\/\d+$/);
    await expect(page.getByRole('heading', { name })).toBeVisible();
    await expect(page.getByText('No prediction yet').first()).toBeVisible();
  });

  test('shows the server error when the name is already taken', async ({ page, request }) => {
    const existing = await createMachine(request, uniqueName('Taken Rig'));
    await page.goto('/machines/new');
    await page.getByLabel('Machine name').fill(existing.name);
    await page.getByLabel('Production line').fill('Line 1');
    await page.getByLabel('Location').fill('Hall 1');
    await page.getByRole('button', { name: 'Save machine' }).click();

    await expect(page.getByText('A machine with this name already exists')).toBeVisible();
    await expect(page).toHaveURL(/\/machines\/new$/);
  });

  test('asks before leaving with unsaved input', async ({ page }) => {
    await page.goto('/machines/new');
    await page.getByLabel('Machine name').fill('Half typed');

    page.once('dialog', (d) => d.dismiss()); // "stay on page"
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/machines\/new$/);

    page.once('dialog', (d) => d.accept()); // "leave"
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(/\/machines$/);
  });
});
