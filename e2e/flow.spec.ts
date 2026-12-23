import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Detail, Index } from '../packages/shared/src/schema';
import { fmt, fmtDelta } from '../apps/web/src/lib';

const read = <T>(path: string) => JSON.parse(readFileSync(new URL(`../apps/web/public/${path}`, import.meta.url), 'utf8')) as T;
const data = () => read<Index>('data/index.json');
const occ = (id: string) => data().occupations.find((o) => o.id === id)!;
const detail = (id: string) => read<Detail>(`data/occ/${id}.${occ(id).hash}.json`);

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

test('首页只问现职业，全部职业可搜索', async ({ page }) => {
  const log = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: '你现在做什么？' })).toBeVisible();
  await expect(rows(page)).toHaveCount(data().occupations.filter((o) => o.core || o.plus).length);
  const box = page.getByRole('searchbox', { name: '搜索职业' });
  await box.fill('护士');
  await expect(rows(page).first()).toContainText('护士');
  await box.fill('financial controller'); // 官方别名
  await expect(page.getByRole('link', { name: /财务经理/ })).toBeVisible();
  await box.fill('zzzz');
  await expect(page.getByRole('status')).toHaveText('没有符合条件的职业');
  await noOverflow(page);
  await expect(page.getByRole('contentinfo')).toContainText('不构成职业、财务或移民建议');
  expect(log.errors).toEqual([]);
  expect(log.external).toEqual([]);
});

test('按类别浏览全部职业', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '按职业类别浏览全部 →' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '按职业类别浏览' })).toBeFocused();
  await page.getByRole('link', { name: /ICT 专业人员/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'ICT 专业人员' })).toBeVisible();
  await expect(rows(page)).toHaveCount(data().occupations.filter((o) => o.code.startsWith('27')).length);
  await noOverflow(page);
});

test('薪资浏览器可搜索、筛选、排序、分批显示', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: '只想看薪资 →' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '薪资浏览器' })).toBeVisible();
  const cards = page.locator('ul.cards li');
  await expect(cards).toHaveCount(50);
  await page.getByRole('button', { name: /再显示一些/ }).click();
  await expect(cards).toHaveCount(100);
  await page.getByRole('searchbox').fill('网络安全架构师');
  await expect(cards.first()).toContainText('网络安全架构师');
  await page.getByRole('searchbox').fill('');
  await page.getByRole('combobox', { name: '类别' }).selectOption('27');
  await expect(page.getByRole('status')).toHaveText(`${data().occupations.filter((o) => o.code.startsWith('27')).length} 个职业`);
  await page.getByRole('combobox', { name: '排序' }).selectOption('high');
  const top = Math.max(...data().occupations.filter((o) => o.code.startsWith('27')).map((o) => o.pay?.median ?? 0));
  await expect(cards.first()).toContainText(fmt(top));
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
  await expect(page.getByText('年薪中位数变化').locator('..')).toContainText(fmtDelta(occ('data-scientist').pay!.median - occ('data-analyst').pay!.median));
  await expect(page.getByText('核心 8 项：已有 2，还差 6')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('%');

  const item = page.locator('.checklist li', { hasText: '机器学习建模与部署' });
  if (!(await item.isVisible())) await page.getByText(/其余 \d+ 项核心/).click();
  await item.locator('details.sources summary').click();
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
  await page.getByRole('link', { name: /网络管理员/ }).click();
  await page.goBack();
  await expect(page.getByRole('link', { name: /网络管理员/ })).toBeVisible();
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
  const stat = (id: string) => detail(id).links.find((l) => l.anzsco === occ(id).pay!.anzsco)!.stat!.salary;
  const pick = (estimated: boolean) => data().occupations.find((o) => o.grade === 'A' && Boolean(o.pay?.estimated) === estimated)!;
  const shown = pick(false), hidden = pick(true);
  await page.goto(`/#/role/${shown.id}`);
  await expect(page.locator('.facts').getByText(`${fmt(stat(shown.id).p25!)} – ${fmt(stat(shown.id).p75!)}`)).toBeVisible();
  await page.goto(`/#/role/${hidden.id}`);
  await expect(page.locator('.facts').getByText('区间拟合未通过检验')).toBeVisible();
  await expect(page.locator('.facts')).toContainText('估算');
});

test('合并口径与多个来源如实标注', async ({ page }) => {
  await page.goto('/#/role/software-engineer');
  await expect(page.locator('section.link')).toHaveCount(detail('software-engineer').links.length);
  await expect(page.getByText('口径只部分对应，或来自不止一个旧职业码。')).toBeVisible();
  await page.goto('/#/role/ict-business-analyst');
  await expect(page.getByText('合并口径：同一个数字还覆盖另外')).toBeVisible();
});

test('执照提示与技能等级显示在详情和差距结果旁', async ({ page }) => {
  const licensed = data().occupations.find((o) => o.licensed && o.grade === 'B')!;
  await page.goto(`/#/role/${licensed.id}`);
  await expect(page.getByText('可能需要注册或执照')).toBeVisible();
  await expect(page.getByText(detail(licensed.id).licensing!)).toBeVisible();
  await page.goto(`/#/gap/data-analyst/${licensed.id}`);
  await expect(page.getByText('可能需要注册或执照')).toBeVisible();
  await page.goto('/#/gap/data-analyst/data-scientist');
  await expect(page.getByText(/官方技能等级/)).toBeVisible();
});

test('没有整理技能的职业：比薪资与官方任务，不给差距清单', async ({ page }) => {
  const log = watch(page);
  await page.goto('/');
  await page.getByRole('searchbox').fill('primary school teacher');
  await page.getByRole('link', { name: /小学教师/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('从小学教师出发');
  await expect(page.getByText('暂时给不出差距清单')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('searchbox', { name: '搜索目标职业' }).fill('中学教师');
  await page.getByRole('link', { name: /中学教师/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('小学教师 → 中学教师');
  await expect(page.getByText('不算差距')).toBeVisible();
  await expect(page.getByText(detail('secondary-school-teacher').tasks[0]!)).toBeVisible();
  await noOverflow(page);
  expect(log.errors).toEqual([]);
});

test('官方没有任务的职业有说明', async ({ page }) => {
  const nec = data().occupations.find((o) => o.grade === 'D')!;
  await page.goto(`/#/role/${nec.id}`);
  await expect(page.getByText('官方没有给这类「未另分类（nec）」职业列任务。')).toBeVisible();
});

test('合并掉的旧链接跳到现在的页面，本机勾选跟着搬', async ({ page }) => {
  await page.goto('/#/role/network-analyst');
  await expect(page).toHaveURL(/#\/role\/network-systems-engineer$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(occ('network-systems-engineer').zh);
  await page.evaluate(() => localStorage.setItem('cc.saved', JSON.stringify({ have: { 'analyst-programmer': ['programming'] }, last: { from: 'analyst-programmer', to: 'data-analyst' } })));
  await page.goto('/');
  await page.reload();
  await page.getByRole('link', { name: /接着上次/ }).click();
  await expect(page).toHaveURL(/#\/gap\/software-engineer\/data-analyst$/);
});

test('详情加载失败可重试', async ({ page }) => {
  let fail = true;
  await page.route('**/data/occ/**', (r) => (fail ? r.fulfill({ status: 500 }) : r.continue()));
  await page.goto('/#/role/data-analyst');
  await expect(page.getByRole('alert').first()).toContainText('详情加载失败');
  fail = false;
  await page.getByRole('button', { name: '重试' }).first().click();
  await expect(page.locator('section.link').first()).toBeVisible();
});

test('全部职业详情页都能渲染', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '一种视口跑一遍即可');
  test.setTimeout(600_000);
  const log = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const bad: string[] = [];
  for (const o of data().occupations) {
    const ok = await page.evaluate(async ({ id, zh }) => {
      location.hash = `#/role/${id}`;
      for (let i = 0; i < 500; i++) {
        const main = document.querySelector('main')!;
        if (main.querySelector('h1')?.textContent === zh && main.querySelector('p[lang=en]') && !main.textContent!.includes('正在加载')) {
          const text = main.textContent!;
          return !/undefined|NaN|\[object/.test(text) && !main.querySelector('[role=alert]');
        }
        await new Promise((r) => setTimeout(r, 10));
      }
      return false;
    }, { id: o.id, zh: o.zh });
    if (!ok) bad.push(o.id);
    if (bad.length > 5) break;
  }
  expect(bad).toEqual([]);
  expect(log.errors).toEqual([]);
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
  await page.route('**/data/index.json', (r) => r.fulfill({ status: 500 }));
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
  await page.getByRole('link', { name: '从这个职业出发看转岗 →' }).click();
  await expect.poll(() => types).toContain('started');
});
