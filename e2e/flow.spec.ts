import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Dataset } from '../packages/shared/src/schema';
import { fmt, fmtDelta } from '../apps/web/src/lib';

const data = () => JSON.parse(readFileSync(new URL('../apps/web/public/data.json', import.meta.url), 'utf8')) as Dataset;
const salary = (id: string) => { const ds = data(); return ds.salaries.find((s) => s.anzsco === ds.roles.find((r) => r.id === id)!.anzsco[0])!.salary; };

/** 收集控制台错误与发往外站的请求 */
function watch(page: Page) {
  const errors: string[] = [], external: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http') && u.host !== 'localhost:4173') external.push(r.url()); });
  return { errors, external };
}
const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

const rows = (page: Page) => page.locator('a.row');

test('首页只问现岗位，可搜索', async ({ page }) => {
  const log = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: '你现在做什么？' })).toBeVisible();
  await expect(rows(page)).toHaveCount(24);
  await page.getByRole('searchbox', { name: '搜索岗位' }).fill('cyber');
  await expect(rows(page)).toHaveCount(3);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByRole('status')).toHaveText('没有符合条件的岗位');
  await noOverflow(page);
  await expect(page.getByRole('contentinfo')).toContainText('不构成职业、财务或移民建议');
  expect(log.errors).toEqual([]);
  expect(log.external).toEqual([]);
});

test('薪资浏览器可搜索、筛选、排序', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '只想看薪资 →' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '薪资浏览器' })).toBeVisible();
  const cards = page.locator('ul.cards li');
  await expect(cards).toHaveCount(24);
  await page.getByRole('searchbox').fill('cyber');
  await expect(cards).toHaveCount(3);
  await page.getByRole('searchbox').fill('');
  await page.getByRole('combobox', { name: '类别' }).selectOption('网络安全');
  await expect(cards).toHaveCount(3);
  await page.getByRole('combobox', { name: '类别' }).selectOption('');
  await page.getByRole('combobox', { name: '排序' }).selectOption('high');
  await expect(cards.first()).toContainText('网络安全架构师');
  await noOverflow(page);
});

test('完整流程：现岗位 → 能去哪 → 差距清单与薪资变化', async ({ page }) => {
  const log = watch(page);
  await page.goto('/');
  await page.getByRole('link', { name: /数据分析师/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: '从数据分析师出发' })).toBeFocused();
  await expect(page.getByRole('heading', { name: /有现成基础/ })).toBeVisible();
  await noOverflow(page);

  await page.getByText(/技能计算 · 改一下/).click();
  const boxes = page.getByRole('checkbox');
  const total = await boxes.count();
  const checked = await page.locator('input[type=checkbox]:checked').count();
  expect(checked).toBeGreaterThan(3);
  expect(total).toBeGreaterThan(checked); // 组级「加分」项不预填
  await expect(page.getByRole('checkbox', { name: /机器学习/ })).not.toBeChecked();

  await page.getByRole('link', { name: /数据科学家/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('数据分析师 → 数据科学家');
  await expect(page.getByText('年薪中位数变化').locator('..')).toContainText(fmtDelta(salary('data-scientist').median - salary('data-analyst').median));
  await expect(page.getByText('核心 8 项：已有 2，还差 6')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('%');

  const item = page.locator('.checklist li', { hasText: '机器学习建模与部署' });
  if (!(await item.isVisible())) await page.getByText(/其余 \d+ 项核心/).click();
  await item.locator('summary').click();
  await expect(item.getByRole('link').first()).toHaveAttribute('href', /^https:\/\/www\.abs\.gov\.au\//);
  await expect(item.locator('q').first()).toContainText(/machine learning/i);
  await expect(page.getByText('还没有覆盖的内容')).toBeVisible();
  await expect(page.getByText('反馈问卷尚未开放。')).toBeVisible();
  await noOverflow(page);
  expect(log.errors).toEqual([]);
  expect(log.external).toEqual([]); // 未配置统计时不向外发任何请求
});

test('跨度大的方向折叠，可展开，返回后仍展开', async ({ page }) => {
  await page.goto('/#/from/data-analyst');
  await page.getByText(/跨度更大的方向/).click();
  await page.getByRole('link', { name: /网络分析师/ }).click();
  await page.goBack();
  await expect(page.getByRole('link', { name: /网络分析师/ })).toBeVisible();
  await page.getByRole('button', { name: '按薪资变化' }).click();
  await expect(page.getByRole('button', { name: '按薪资变化' })).toHaveAttribute('aria-pressed', 'true');
  await noOverflow(page);
});

test('打勾保存在本机：刷新后保留、可从首页接着看、可清除', async ({ page }) => {
  await page.goto('/#/gap/data-analyst/data-scientist');
  const first = page.locator('.checklist input').first();
  await first.check();
  await expect(page.getByText('核心 8 项：已有 3，还差 5')).toBeVisible();
  await expect(first).toBeFocused(); // 打勾后条目不跳走
  await page.reload();
  await expect(page.getByText('核心 8 项：已有 3，还差 5')).toBeVisible();

  await page.goto('/');
  await page.getByRole('link', { name: /接着上次/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('数据分析师 → 数据科学家');

  await page.getByRole('button', { name: '清除本机保存的记录' }).click();
  await expect(page.getByText('已清除')).toBeVisible();
  await expect(page.getByText('核心 8 项：已有 2，还差 6')).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('link', { name: /接着上次/ })).toHaveCount(0);
});

test('在「能去哪」页改勾选会影响结果', async ({ page }) => {
  await page.goto('/#/from/data-analyst');
  await page.getByText(/技能计算 · 改一下/).click();
  await page.getByRole('button', { name: '全部取消' }).click();
  await expect(page.getByRole('heading', { name: /有现成基础/ })).toHaveCount(0);
  await page.goto('/#/gap/data-analyst/data-scientist');
  await expect(page.getByText('核心 8 项：已有 0，还差 8')).toBeVisible();
  await page.goBack();
  await page.getByText(/技能计算 · 改一下/).click();
  await page.getByRole('button', { name: '恢复预填' }).click();
  await expect(page.getByRole('heading', { name: /有现成基础/ })).toBeVisible();
});

test('键盘可走完流程', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Web 开发者/ }).focus();
  await page.keyboard.press('Enter');
  // 换页后标题会接管焦点；等它接管完再聚焦链接，否则焦点被抢回
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.getByRole('link', { name: /软件工程师/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('软件工程师');
  const first = page.locator('.checklist input').first();
  await first.focus();
  await page.keyboard.press('Space');
  await expect(first).toBeChecked();
});

test('旧链接仍可用', async ({ page }) => {
  await page.goto('/#/start');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('你现在做什么？');
  await page.goto('/#/skills/data-analyst');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('从数据分析师出发');
});

test('区间：通过检验的显示区间，未通过的标估算', async ({ page }) => {
  const ds = data();
  const pick = (estimated: boolean) => ds.roles.find((r) => ds.salaries.some((s) => s.anzsco === r.anzsco[0] && s.salary.estimated === estimated))!;
  const shown = pick(false), hidden = pick(true);
  const range = salary(shown.id);
  await page.goto(`/#/role/${shown.id}`);
  await expect(page.getByText(`${fmt(range.p25!)} – ${fmt(range.p75!)}`)).toBeVisible();
  await page.goto(`/#/role/${hidden.id}`);
  await expect(page.getByText('区间拟合未通过检验')).toBeVisible();
  await expect(page.locator('.facts')).toContainText('估算');
});

test('坏链接与同岗位链接给出提示', async ({ page }) => {
  for (const hash of ['#/role/nope', '#/gap/data-analyst/data-analyst', '#/whatever/x/y/z']) {
    await page.goto(`/${hash}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('没有这个页面');
  }
});

test('说明页列出许可与免责声明', async ({ page }) => {
  await page.goto('/#/about');
  await expect(page.getByRole('heading', { name: '免责声明' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'CC BY 2.5 AU' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'CC BY 4.0' }).first()).toBeVisible();
  await expect(page.getByText('本站目前不向任何服务器发送使用数据')).toBeVisible();
  await noOverflow(page);
});

test('数据加载失败时有提示', async ({ page }) => {
  await page.route('**/data.json', (r) => r.fulfill({ status: 500 }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('数据加载失败');
});

test('配置了统计与问卷后：发匿名事件并显示问卷链接', async ({ page }) => {
  const sent: string[] = [];
  await page.route('**/config.json', (r) => r.fulfill({ json: { analyticsEndpoint: 'https://stats.example.test/e', surveyUrl: 'https://forms.example.test/s' } }));
  await page.route('https://stats.example.test/**', (r) => { sent.push(r.request().postData() ?? ''); return r.fulfill({ status: 204 }); });
  await page.goto('/');
  await page.getByRole('link', { name: /数据分析师/ }).click();
  await page.getByRole('link', { name: /数据科学家/ }).click();
  await expect(page.getByRole('link', { name: '填写问卷（第三方页面）' })).toHaveAttribute('href', 'https://forms.example.test/s');
  await expect.poll(() => new Set(sent.map((s) => (JSON.parse(s) as { type: string }).type))).toEqual(new Set(['started', 'gap_viewed']));
  for (const s of sent) expect(Object.keys(JSON.parse(s) as object).sort()).toEqual(['at', 'sessionId', 'type']);
});

test('从岗位详情页直接出发也记 started', async ({ page }) => {
  const types: string[] = [];
  await page.route('**/config.json', (r) => r.fulfill({ json: { analyticsEndpoint: 'https://stats.example.test/e' } }));
  await page.route('https://stats.example.test/**', (r) => { types.push((JSON.parse(r.request().postData()!) as { type: string }).type); return r.fulfill({ status: 204 }); });
  await page.goto('/#/role/data-analyst');
  await page.getByRole('link', { name: '从这个岗位出发转岗 →' }).click();
  await expect.poll(() => types).toContain('started');
});
