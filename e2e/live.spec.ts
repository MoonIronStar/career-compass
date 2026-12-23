// 对线上站点的冒烟：只在设了 LIVE_URL 时运行（部署后的工作流里）。
import { expect, test } from '@playwright/test';

test.skip(!process.env.LIVE_URL, '只用于线上核验');

test('首页能打开并进到下一步', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: '你现在做什么？' })).toBeVisible();
  await page.locator('a.row').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('出发');
  expect(errors).toEqual([]);
});
