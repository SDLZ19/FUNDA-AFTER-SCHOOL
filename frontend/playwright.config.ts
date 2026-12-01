import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  outputDir: './artifacts/playwright-results',
  reporter: [['html', { outputFolder: './artifacts/playwright-report', open: 'never' }], ['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'smoke-chromium', testMatch: /public-navigation\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'public-audit', testMatch: /mobile-audit\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    { name: 'iphone-se', testIgnore: /auth\.setup\.ts|mobile-audit\.spec\.ts/, dependencies: ['setup'], use: { ...devices['iPhone SE'] } },
    { name: 'iphone-13', testIgnore: /auth\.setup\.ts|mobile-audit\.spec\.ts/, dependencies: ['setup'], use: { ...devices['iPhone 13'] } },
    { name: 'pixel-7', testIgnore: /auth\.setup\.ts|mobile-audit\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Pixel 7'] } },
    { name: 'android-360', testIgnore: /auth\.setup\.ts|mobile-audit\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
    { name: 'ipad', testIgnore: /auth\.setup\.ts|mobile-audit\.spec\.ts/, dependencies: ['setup'], use: { ...devices['iPad (gen 7)'] } },
    { name: 'desktop-chrome', testIgnore: /auth\.setup\.ts|mobile-audit\.spec\.ts/, dependencies: ['setup'], use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
  ],
  webServer: {
    command: process.env.PLAYWRIGHT_USE_PREVIEW
      ? 'npm run preview -- --host 127.0.0.1 --port 5173'
      : 'npm run dev -- --host 127.0.0.1',
    cwd: '.',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
  },
});
