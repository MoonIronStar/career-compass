import { expect, test } from '@playwright/test';

test('手机宽度截图', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', '只在手机视口截图');
  const shots: [string, string][] = [['home', '/'], ['from', '/#/from/data-analyst'], ['salaries', '/#/salaries'], ['gap', '/#/gap/data-analyst/data-scientist'], ['role', '/#/role/ict-business-analyst'], ['about', '/#/about'], ['browse', '/#/browse'], ['from-untagged', '/#/from/primary-school-teacher'], ['compare', '/#/gap/data-analyst/primary-school-teacher']];
  for (const [name, path] of shots) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/正在加载/)).toHaveCount(0);
    await page.screenshot({ path: `test-results/screenshots/${name}.png` });
  }
});
