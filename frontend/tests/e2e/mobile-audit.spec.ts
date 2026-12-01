import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const publicRoutes = ['/', '/programmes', '/login', '/register', '/forgot-password', '/reset-password'];
const widths = [320, 360, 375, 390, 414, 768, 1024, 1280, 1440];

for (const width of widths) {
  test(`public route overflow and screenshots at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: 800 });
    for (const route of publicRoutes) {
      await page.goto(route, { waitUntil: 'commit' });
      await expect(page.locator('#root > *').first()).toBeVisible({ timeout: 15_000 });
      const audit = await page.evaluate(() => {
        const viewportWidth = window.innerWidth;
        const wideElements = Array.from(document.querySelectorAll<HTMLElement>('body *'))
          .filter((element) => {
            const rect = element.getBoundingClientRect();
            return rect.width > viewportWidth + 1 && getComputedStyle(element).position !== 'fixed';
          })
          .slice(0, 20)
          .map((element) => ({
            selector: `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${element.className && typeof element.className === 'string' ? `.${element.className.trim().replace(/\s+/g, '.')}` : ''}`,
            width: Math.round(element.getBoundingClientRect().width),
          }));
        return {
          horizontalOverflow: document.documentElement.scrollWidth > viewportWidth,
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth,
          wideElements,
        };
      });

      expect(audit.horizontalOverflow, `${route} at ${width}px: ${JSON.stringify(audit)}`).toBe(false);
      expect(audit.wideElements, `${route} at ${width}px`).toEqual([]);
      const findings = JSON.stringify({ route, width, ...audit }, null, 2);
      await testInfo.attach(`audit-${route.replace(/[^a-zA-Z0-9]/g, '-')}-${width}`, {
        body: Buffer.from(findings),
        contentType: 'application/json',
      });
      const screenshotDir = path.resolve('artifacts/screenshots/public', String(width));
      await mkdir(screenshotDir, { recursive: true });
      await page.screenshot({
        path: path.join(screenshotDir, `${route.replace(/[^a-zA-Z0-9]/g, '-') || 'home'}.png`),
      });
    }
  });
}

test('public pages have no serious or critical axe violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const route of publicRoutes) {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(route, { waitUntil: 'commit' });
    await expect(page.locator('#root > *').first()).toBeVisible({ timeout: 15_000 });
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(blocking, `${route}: ${JSON.stringify(blocking.map(({ id, impact, help }) => ({ id, impact, help })))}`).toEqual([]);
  }
});
