import { expect, test } from '@playwright/test';
import { createMachine, recordCycles, uniqueName } from './helpers';

test.describe('Machine detail', () => {
  test('shows component health, the sensor trend and recent cycles', async ({ page, request }) => {
    const machine = await createMachine(request, uniqueName('Detail Rig'));
    await recordCycles(request, machine.id, 12, { coolingEfficiency: 20 });

    await page.goto(`/machines/${machine.id}`);

    const cooler = page.getByTestId('component-card').filter({ hasText: 'Cooler' });
    await expect(cooler).toContainText('Critical');
    await expect(cooler).toContainText('close to total failure', { ignoreCase: true });
    await expect(page.getByTestId('component-card').filter({ hasText: 'Pump' })).toContainText('OK');

    // The chart opens on the sensor that explains the problem: cooling efficiency for the cooler.
    await expect(page.getByTestId('sensor-select')).toContainText('CE');
    await expect(page.locator('canvas')).toBeVisible();

    await expect(page.getByTestId('cycle-row')).toHaveCount(10); // first page of the paginator
    await expect(page.getByTestId('cycle-row').first()).toContainText('#12');
  });

  test('switches the chart to another sensor', async ({ page, request }) => {
    const machine = await createMachine(request, uniqueName('Chart Rig'));
    await recordCycles(request, machine.id, 3);
    await page.goto(`/machines/${machine.id}`);

    await page.getByTestId('sensor-select').click();
    await page.getByRole('option', { name: /FS1/ }).click();
    await expect(page.getByTestId('sensor-select')).toContainText('Volume flow 1');
  });

  test('acknowledging an alert removes it from the open list', async ({ page, request }) => {
    const machine = await createMachine(request, uniqueName('Alert Rig'));
    await recordCycles(request, machine.id, 1, { peakPressure: 168 }); // severe valve lag

    await page.goto(`/machines/${machine.id}`);
    const alert = page.getByTestId('alert-row').filter({ hasText: 'Valve' });
    await expect(alert).toContainText('severe lag');

    await alert.getByRole('button', { name: /Acknowledge/ }).click();
    await expect(page.getByText('Alert acknowledged')).toBeVisible();
    await expect(page.getByTestId('alert-row')).toHaveCount(0);
    await expect(page.getByText('No open alerts.')).toBeVisible();

    await page.getByRole('link', { name: 'Alerts', exact: true }).click();
    await page.getByRole('radio', { name: 'Acknowledged' }).click();
    await expect(page.getByTestId('alert-table-row').filter({ hasText: machine.name })).toHaveCount(1);
  });

  test('an unknown machine id leads to the not-found page', async ({ page }) => {
    await page.goto('/machines/999999');
    await expect(page).toHaveURL(/\/not-found$/);
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
