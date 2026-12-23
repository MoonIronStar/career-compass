// 决定体验（v3）的新流程：进展首页、收藏比较、个人计划、一页总结、坏数据与坏存储。
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Detail, Index } from '../packages/shared/src/schema';

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../apps/web/public/${path}`, import.meta.url), 'utf8')) as T;
const data = () => read<Index>('data/index.json');
const occ = (id: string) => data().occupations.find((o) => o.id === id)!;
const detail = (id: string) => read<Detail>(`data/occ/${id}.${occ(id).hash}.json`);

const GAP = '/#/gap/data-analyst/data-scientist';
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const noOverflow = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
const stored = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cc.saved') ?? 'null'));
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};

test('先看结论，再按五段往下看', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto(GAP);
  const answers = page.getByRole('list', { name: '先看结论' });
  await expect(answers).toContainText(`${detail('data-scientist').tasks.length} 条里`);
  await expect(answers).toContainText('8 项里有 2 项');
  await expect(page.getByRole('heading', { level: 2 })).toContainText(['每天做什么', '带得走什么', '值不值', '门槛', '下一步', '还没有覆盖']);
  await answers.getByRole('button', { name: /中位数差/ }).click();
  await expect(page.getByRole('heading', { name: /值不值/ })).toBeFocused();
  await expect(page.getByRole('heading', { name: /值不值/ })).toBeInViewport();
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test('任务：中文整理、英文原文可展开、熟悉程度有标签、可并排看', async ({ page }) => {
  await page.goto(GAP);
  const tasks = page.locator('ol.tasks li');
  await expect(tasks).toHaveCount(detail('data-scientist').tasks.length);
  await expect(tasks.filter({ hasText: '对你是新的' }).first()).toBeVisible();
  await expect(tasks.filter({ hasText: '你有相关技能' }).first()).toBeVisible();
  await tasks.first().locator('summary').click();
  await expect(tasks.first().locator('p[lang=en]')).toHaveText(detail('data-scientist').tasks[0]!);
  await page.getByRole('button', { name: '和现在的并排看' }).click();
  await expect(page.locator('ol.tasks')).toHaveCount(2);
  await expect(page.getByRole('heading', { level: 3, name: '现在：数据分析师' })).toBeVisible();
  await expect(page.getByText('中文为本站整理翻译，非官方').first()).toBeVisible();
  await noOverflow(page);
});

test('翻译文件缺失时退回英文原文', async ({ page }) => {
  await page.route('**/data/task-zh.json', (r) => r.fulfill({ status: 404 }));
  await page.goto(GAP);
  await expect(page.locator('ol.tasks li').first()).toContainText(detail('data-scientist').tasks[0]!);
  await expect(page.getByText('还没有中文整理')).toBeVisible();
});

test('想先做最多三项，备注只存本机，刷新后还在', async ({ page }) => {
  await page.goto(GAP);
  const buttons = page.locator('.checklist .focus-btn');
  for (let i = 0; i < 3; i++) await buttons.nth(i).click();
  await page.getByText(/其余 \d+ 项核心/).click();
  await expect(buttons.nth(3)).toBeDisabled();
  await expect(page.locator('.plan-list li')).toHaveCount(3);

  const note = page.locator('.checklist li').first();
  await note.getByText('写备注').click();
  await note.getByRole('textbox').fill('做过一个分类模型的小项目');
  await page.reload();
  await expect(page.locator('.plan-list')).toContainText('做过一个分类模型的小项目');
  await expect(page.locator('.plan-list li')).toHaveCount(3);

  // 打勾后仍能取消「想先做」，名额不会卡住
  const first = page.locator('.checklist li').first();
  await first.locator('input[type=checkbox]').check();
  await expect(page.locator('.plan-list li.done')).toHaveCount(1);
  await first.locator('.focus-btn').click();
  await expect(page.locator('.plan-list li')).toHaveCount(2);
});

test('收藏 → 首页看进展 → 并排比较 → 取消收藏', async ({ page }) => {
  await page.goto('/#/from/data-analyst');
  for (const name of ['数据科学家', '统计师']) await page.getByRole('button', { name: `收藏：${name}` }).click();
  await expect(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: /比较/ })).toContainText('2');

  await page.goto('/');
  await expect(h1(page)).toHaveText('我的进展');
  await expect(page.locator('.directions li')).toHaveCount(2);
  await expect(page.locator('.directions li').first()).toContainText('核心 8 项，已有 2 项');
  await noOverflow(page);

  await page.getByRole('link', { name: '并排比较' }).click();
  await expect(h1(page)).toHaveText('方向比较');
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText(['数据科学家', '统计师']);
  await expect(table.getByRole('row', { name: /日常任务/ })).toContainText('条相关');
  await expect(table.getByRole('row', { name: /样本人数/ })).toContainText(/\d,\d{3}/);
  await noOverflow(page);
  await table.getByRole('button', { name: '收藏：统计师' }).click();
  await expect(table.getByRole('columnheader')).toHaveText(['数据科学家']);
  await expect(page.getByText('现在只有 1 个')).toBeVisible();
});

test('收藏超过三个时只比最近三个', async ({ page }) => {
  await page.goto('/');
  const to = ['data-scientist', 'statistician', 'ict-business-analyst', 'systems-analyst'];
  await page.evaluate((list) => localStorage.setItem('cc.saved', JSON.stringify({ have: {}, shortlist: list.map((t) => ({ from: 'data-analyst', to: t })) })), to);
  await page.goto('/#/compare');
  await page.reload();
  await expect(page.getByRole('table').getByRole('columnheader')).toHaveCount(3);
  await expect(page.getByText('共收藏 4 个')).toBeVisible();
  await noOverflow(page);
});

test('一页总结：内容齐全；复制可用时复制，被拦时给出可全选的文字', async ({ page }) => {
  await page.goto(GAP);
  await page.locator('.checklist .focus-btn').first().click();
  await page.getByRole('link', { name: '生成一页总结' }).click();
  await expect(h1(page)).toHaveText('转岗总结：数据分析师 → 数据科学家');
  for (const title of ['想先做的', '已经带着的', '还缺的核心技能', '门槛']) await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.locator('.sheet')).toContainText('不构成职业、财务或移民建议');
  await noOverflow(page);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }));
  await page.getByRole('button', { name: '复制全文' }).click();
  await expect(page.getByRole('textbox', { name: '总结全文' })).toHaveValue(/还缺的核心技能[\s\S]*ATO/);
});

test('打印版去掉导航和按钮', async ({ page }) => {
  await page.goto('/#/plan/data-analyst/data-scientist');
  await expect(page.locator('.sheet-grid')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('header.site')).toBeHidden();
  await expect(page.getByRole('button', { name: '复制全文' })).toBeHidden();
  await expect(page.locator('.sheet-grid')).toBeVisible();
});

test('招聘网站链接只带目标职业名', async ({ page }) => {
  await page.goto(GAP);
  for (const [name, host] of [['SEEK', 'www.seek.com.au'], ['LinkedIn', 'www.linkedin.com'], ['Indeed', 'au.indeed.com']]) {
    const link = page.getByRole('link', { name: new RegExp(`^${name}`) });
    const url = new URL((await link.getAttribute('href'))!);
    expect(url.host).toBe(host);
    expect(url.search).toContain('Data%20Scientist');
    expect(url.href).not.toMatch(/analyst/i);
    await expect(link).toHaveAttribute('rel', /noreferrer/);
  }
});

test('升级前保存的记录原样读出', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('cc.saved', JSON.stringify({ have: { 'data-analyst': [] }, last: { from: 'data-analyst', to: 'data-scientist' } })));
  await page.reload();
  await expect(h1(page)).toHaveText('我的进展');
  await page.getByRole('link', { name: /接着上次/ }).click();
  await expect(page.getByText('核心 8 项：已有 0，还差 8')).toBeVisible();
  expect((await stored(page)).have).toEqual({ 'data-analyst': [] });
});

for (const [name, raw] of [
  ['不是 JSON', '{oops'], ['类型全错', '{"have":[1],"shortlist":{},"focus":"x","notes":[1],"last":{"from":{}}}'],
  ['指向不存在的职业', '{"have":{"nope":["x"]},"from":"nope","last":{"from":"nope","to":"gone"},"shortlist":[{"from":"nope","to":"gone"}]}'],
] as const) {
  test(`本机记录损坏（${name}）：页面照常`, async ({ page }) => {
    const errors = errorsOf(page);
    await page.addInitScript((v) => localStorage.setItem('cc.saved', v), raw);
    await page.goto('/');
    await expect(h1(page)).toHaveText('你现在做什么？');
    await page.goto(GAP);
    await expect(page.getByText('核心 8 项：已有 2，还差 6')).toBeVisible();
    await page.goto('/#/compare');
    await expect(h1(page)).toHaveText('方向比较');
    expect(errors).toEqual([]);
  });
}

test('浏览器禁用本机存储：不白屏，照样能用，并说明不保存', async ({ page }) => {
  const errors = errorsOf(page);
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('blocked', 'SecurityError'); } }));
  await page.goto('/');
  await page.getByRole('link', { name: /数据分析师/ }).click();
  await page.getByRole('link', { name: /数据科学家/ }).click();
  await expect(page.getByText('这个浏览器不让保存')).toBeVisible();
  await page.locator('.checklist input').first().check();
  await expect(page.getByText('核心 8 项：已有 3，还差 5')).toBeVisible();
  await page.getByRole('button', { name: '收藏：数据科学家' }).click();
  await expect(page.getByRole('button', { name: '收藏：数据科学家' })).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});

test('详情内容不完整时给重试，不白屏', async ({ page }) => {
  const errors = errorsOf(page);
  await page.route('**/data/occ/**', (r) => r.fulfill({ json: { id: 'x' } }));
  await page.goto(GAP);
  await expect(page.getByRole('alert').first()).toContainText('内容不完整');
  await expect(page.getByText('核心 8 项：已有 2，还差 6')).toBeVisible();
  expect(errors).toEqual([]);
});

test('索引内容不完整时给提示', async ({ page }) => {
  await page.route('**/data/index.json', (r) => r.fulfill({ json: { meta: {} } }));
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('数据加载失败');
});

test('没有薪资、没有任务的目标：有说明，没有坏字样', async ({ page }) => {
  const errors = errorsOf(page);
  const noPay = data().occupations.find((o) => !o.pay && o.grade !== 'D')!;
  const noTask = data().occupations.find((o) => o.grade === 'D')!;
  for (const id of [noPay.id, noTask.id]) {
    await page.goto(`/#/gap/data-analyst/${id}`);
    await expect(h1(page)).toContainText(occ(id).zh);
    await expect(page.getByText('正在加载详情')).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText(/undefined|NaN|\[object/);
    await noOverflow(page);
    await page.goto(`/#/plan/data-analyst/${id}`);
    await expect(page.locator('.sheet-grid')).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/undefined|NaN|\[object/);
  }
  await page.goto(`/#/gap/data-analyst/${noTask.id}`);
  await expect(page.getByText('官方没有给这类「未另分类（nec）」职业列任务。').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('最长的职业名在窄屏也不撑破页面', async ({ page }) => {
  const longest = [...data().occupations].sort((a, b) => b.en.length - a.en.length).slice(0, 3);
  await page.goto('/');
  await page.evaluate((list) => localStorage.setItem('cc.saved', JSON.stringify({ have: {}, from: list[0], shortlist: list.slice(1).map((to) => ({ from: list[0], to })) })), longest.map((o) => o.id));
  for (const path of ['/', '/#/compare', `/#/from/${longest[0]!.id}`, `/#/gap/${longest[0]!.id}/${longest[1]!.id}`, `/#/plan/${longest[0]!.id}/${longest[1]!.id}`]) {
    await page.goto(path);
    await page.reload();
    await expect(h1(page)).toBeVisible();
    await noOverflow(page);
  }
});

test('清除记录后回到第一次来的样子', async ({ page }) => {
  await page.goto(GAP);
  await page.getByRole('button', { name: '收藏：数据科学家' }).click();
  await page.getByRole('button', { name: '清除本机保存的记录' }).click();
  await expect(page.getByText('已清除')).toBeVisible();
  expect(await stored(page)).toBeNull();
  await page.goto('/');
  await expect(h1(page)).toHaveText('你现在做什么？');
});
