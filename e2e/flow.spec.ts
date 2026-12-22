import { expect, test, type Page } from '@playwright/test';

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

test('首页：薪资浏览器可搜索、筛选、排序', async ({ page }) => {
  const log = watch(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: '薪资浏览器' })).toBeVisible();
  const cards = page.locator('ul.cards li');
  await expect(cards).toHaveCount(24);
  await page.getByRole('searchbox', { name: '搜索岗位' }).fill('cyber');
  await expect(cards).toHaveCount(3);
  await page.getByRole('searchbox').fill('zzz');
  await expect(page.getByRole('status')).toHaveText('没有符合条件的岗位');
  await page.getByRole('searchbox').fill('');
  await page.getByRole('combobox', { name: '类别' }).selectOption('网络安全');
  await expect(cards).toHaveCount(3);
  await page.getByRole('combobox', { name: '类别' }).selectOption('');
  await page.getByRole('combobox', { name: '排序' }).selectOption('high');
  await expect(cards.first()).toContainText('Cyber Security Architect');
  await noOverflow(page);
  await expect(page.getByRole('contentinfo')).toContainText('不构成职业、财务或移民建议');
  expect(log.errors).toEqual([]);
  expect(log.external).toEqual([]);
});

test('完整流程：现岗位 → 预填勾选 → 目标岗位 → 差距与薪资变化', async ({ page }) => {
  const log = watch(page);
  await page.goto('/');
  await page.getByRole('link', { name: '看技能差距 →' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.getByRole('link', { name: /Data Analyst（数据分析师）/ }).click();

  const boxes = page.getByRole('checkbox');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('第 2 步');
  const total = await boxes.count();
  const checked = await page.locator('input[type=checkbox]:checked').count();
  expect(checked).toBeGreaterThan(3);
  expect(total).toBeGreaterThan(checked); // 组级「加分」项不预填
  await expect(page.getByRole('checkbox', { name: /机器学习/ })).not.toBeChecked();

  await page.getByRole('link', { name: /Data Scientist（数据科学家）/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Data Scientist');
  await expect(page.getByText('年薪中位数变化').locator('..')).toContainText('+$15,509');
  const missing = page.locator('h2:has-text("还需要补的技能") + ul');
  await expect(missing).toContainText('机器学习建模与部署');

  const item = missing.locator('li', { hasText: '机器学习建模与部署' });
  await item.locator('summary').click();
  await expect(item.getByRole('link').first()).toHaveAttribute('href', /^https:\/\/www\.abs\.gov\.au\//);
  await expect(item.locator('q').first()).toContainText(/machine learning/i);
  await expect(page.getByText('还没有覆盖的内容')).toBeVisible();
  await expect(page.getByText('反馈问卷尚未开放。')).toBeVisible();
  await noOverflow(page);
  expect(log.errors).toEqual([]);
  expect(log.external).toEqual([]); // 未配置统计时不向外发任何请求
});

test('勾选会影响结果，后退与刷新后保留', async ({ page }) => {
  await page.goto('/#/skills/data-analyst');
  const ml = page.getByRole('checkbox', { name: /机器学习/ });
  await ml.check();
  await page.getByRole('link', { name: /Data Scientist/ }).click();
  await expect(page.locator('h2:has-text("已具备") + ul')).toContainText('机器学习建模与部署');
  await page.goBack();
  await expect(ml).toBeChecked();
  await page.reload();
  await expect(ml).toBeChecked();
  await page.getByRole('button', { name: '恢复预填' }).click();
  await expect(ml).not.toBeChecked();
  await page.getByRole('button', { name: '全部取消' }).click();
  await page.getByRole('link', { name: /Data Scientist/ }).click();
  await expect(page.getByText('目标岗位核心技能覆盖率').locator('..')).toContainText('0%');
});

test('键盘可走完流程', async ({ page }) => {
  await page.goto('/#/start');
  await page.getByRole('link', { name: /Web Developer/ }).focus();
  await page.keyboard.press('Enter');
  const first = page.getByRole('checkbox').first();
  await first.focus();
  await page.keyboard.press('Space');
  await expect(first).not.toBeChecked();
  await page.getByRole('link', { name: /Software Engineer（/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Software Engineer');
});

test('区间：通过检验的显示区间，未通过的标估算', async ({ page }) => {
  await page.goto('/#/role/ict-business-analyst');
  await expect(page.getByText('$73,000 – $162,000')).toBeVisible();
  await page.goto('/#/role/data-scientist');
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
  await page.goto('/#/start');
  await page.getByRole('link', { name: /Data Analyst/ }).click();
  await page.getByRole('link', { name: /Data Scientist/ }).click();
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
