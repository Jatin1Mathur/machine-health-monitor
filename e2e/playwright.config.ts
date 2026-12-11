import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests of the full stack: Angular app -> Node.js API -> PostgreSQL
 * -> ML service. Start the stack first (docker compose up, or the dev servers),
 * then: npm test
 */
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Use a locally installed Chrome when given (e.g. CHROME_PATH=/usr/bin/google-chrome).
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'], browserName: 'chromium' }, testMatch: /overview/ },
  ],
});
