import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: process.env.LIVE_URL ?? 'http://localhost:4173', trace: 'off' },
  // Firefox、WebKit（Safari 内核）默认不跑，需要先装对应浏览器；CI 里开启
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'narrow-320', use: { viewport: { width: 320, height: 640 } } },
    ...(process.env.ALL_BROWSERS ? [
      { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
      { name: 'webkit', use: { ...devices['Desktop Safari'] } },
      { name: 'iphone', use: { ...devices['iPhone 13'] } },
    ] : []),
  ],
  webServer: process.env.LIVE_URL ? undefined : { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 120_000 },
});
