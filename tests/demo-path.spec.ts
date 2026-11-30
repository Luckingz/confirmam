import { test, expect } from '@playwright/test';
import path from 'path';

test('ConfirmAm end-to-end demo path', async ({ page }) => {
  await page.goto('http://localhost:3000');
  await expect(page.getByText('ConfirmAm')).toBeVisible();

  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles(path.join(process.cwd(), 'fixtures', '01_clean_receipt.png'));

  await expect(page.getByLabel('Verdict stamp: CONSISTENT')).toBeVisible({ timeout: 8000 });
});
