import { expect, test } from '@playwright/test';

test('blank scaffold starts without runtime errors', async ({ page }, testInfo) => {
  const runtimeErrors: string[] = [];

  page.on('pageerror', (error) => {
    runtimeErrors.push(error.message);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      runtimeErrors.push(message.text());
    }
  });

  await page.goto('/');

  const canvas = page.locator('#game-container canvas');
  await expect(page).toHaveTitle('TuckerGame');
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute('width', '320');
  await expect(canvas).toHaveAttribute('height', '240');
  // Allow scene startup and the first rendered frames before checking errors.
  await page.waitForTimeout(1000);
  await page.screenshot({ path: testInfo.outputPath('scaffold.png') });

  expect(runtimeErrors).toEqual([]);
});
