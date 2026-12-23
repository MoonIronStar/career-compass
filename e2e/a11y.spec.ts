import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/#/salaries', '/#/browse', '/#/browse/27', '/#/from/data-analyst', '/#/from/primary-school-teacher', '/#/gap/data-analyst/data-scientist', '/#/gap/primary-school-teacher/secondary-school-teacher', '/#/role/software-engineer', '/#/role/primary-school-teacher', '/#/about', '/#/compare', '/#/plan/data-analyst/data-scientist'];

for (const scheme of ['light', 'dark'] as const) {
  test(`无障碍扫描（WCAG A/AA，${scheme}）`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ colorScheme: scheme });
    // 第二轮带着记录扫：进展首页与比较表
    for (const [seeded, path] of [...PAGES.map((p) => [false, p] as const), [true, '/'], [true, '/#/compare'], [true, '/#/gap/data-analyst/data-scientist']] as const) {
      await page.goto(path);
      if (seeded) {
        await page.evaluate(() => localStorage.setItem('cc.saved', JSON.stringify({ have: {}, from: 'data-analyst', last: { from: 'data-analyst', to: 'data-scientist' }, shortlist: [{ from: 'data-analyst', to: 'data-scientist' }, { from: 'data-analyst', to: 'statistician' }], focus: { 'data-analyst/data-scientist': ['x'] } })));
        await page.reload();
      }
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText(/正在加载/)).toHaveCount(0);
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => d.setAttribute('open', '')));
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`), path).toEqual([]);
    }
  });
}
