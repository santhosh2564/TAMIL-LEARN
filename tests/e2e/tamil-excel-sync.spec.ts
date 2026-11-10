import { test, expect } from '@playwright/test';

test.describe('Tamil Excel Synchronization Regression Tests (FTS0031 & FTS0028)', () => {
  test('FTS0031 renders as Arrange Tamil Units activity, NOT 4 spelling choice buttons', async ({ page }) => {
    await page.goto('/session/3/tamil/play?activityId=FTS0031');

    // Instruction prompt
    const promptLocator = page.locator('text=எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.').first();
    await expect(promptLocator).toBeVisible({ timeout: 10000 });

    // Verify it is NOT rendering 4 spelling-choice buttons with wrong choices
    await expect(page.locator('button:has-text("அமுதன்")')).not.toBeVisible();
    await expect(page.locator('button:has-text("அமுதம்ம்")')).not.toBeVisible();

    // Verify arrange letter tiles (ம், அ, மு, த)
    await expect(page.locator('button:has-text("ம்")').first()).toBeVisible();
    await expect(page.locator('button:has-text("அ")').first()).toBeVisible();
    await expect(page.locator('button:has-text("மு")').first()).toBeVisible();
    await expect(page.locator('button:has-text("த")').first()).toBeVisible();
  });

  test('FTS0028 renders as Picture -> Arrange with image and arrange units', async ({ page }) => {
    await page.goto('/session/3/tamil/play?activityId=FTS0028');

    // Instruction prompt
    const promptLocator = page.locator('text=படத்தில் காணப்படும் பொருளுக்கான தமிழ்ச் சொல்லின் எழுத்துத் தொகுதிகளைச் சரியான வரிசையில் அமைக்கவும்.').first();
    await expect(promptLocator).toBeVisible({ timeout: 10000 });

    // Verify image is visible
    const img = page.locator('img[data-testid="activity-asset-image"]');
    await expect(img).toBeVisible({ timeout: 10000 });
    const src = await img.getAttribute('src');
    expect(src).toContain('FTS0028.jpg');

    // Verify arrange tiles (அ, ப், ள, ம், ப)
    await expect(page.locator('button:has-text("அ")').first()).toBeVisible();
    await expect(page.locator('button:has-text("ப்")').first()).toBeVisible();
    await expect(page.locator('button:has-text("ள")').first()).toBeVisible();
    await expect(page.locator('button:has-text("ம்")').first()).toBeVisible();
    await expect(page.locator('button:has-text("ப")').first()).toBeVisible();
  });
});

