import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

interface FixtureIds {
  learnerId: string;
  parentLearnerIds: string[];
  stressLearnerId: string;
  registrationIds: string[];
  learnerRegistrationId: string;
  parentRegistrationId: string;
  paymentReviewRegistrationId: string;
  stressRegistrationId: string;
  learnerPaymentId: string;
  parentPaymentId: string;
}

async function getFixtureIds(): Promise<FixtureIds> {
  return JSON.parse(
    await readFile(path.resolve('../backend/.e2e-fixture-ids.json'), 'utf8'),
  ) as FixtureIds;
}
const screenshotsRoot = path.resolve('artifacts/screenshots');

async function assertNoOverflow(page: Page, route: string) {
  const audit = await page.evaluate(() => {
    const width = window.innerWidth;
    const offenders = Array.from(document.querySelectorAll<HTMLElement>('body *'))
      .filter((element) => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return style.display !== 'none' && rect.width > 0 && rect.right > width + 1 &&
          style.position !== 'fixed';
      })
      .slice(0, 10)
      .map((element) => `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}.${String(element.className).split(' ').join('.')}`);
    return { width, documentWidth: document.documentElement.scrollWidth, offenders };
  });
  expect(audit.documentWidth, `${route} overflows: ${JSON.stringify(audit)}`).toBeLessThanOrEqual(audit.width);
  expect(audit.offenders, `${route} has wide elements`).toEqual([]);
}

async function assertPrimaryActions(page: Page, route: string) {
  const actions = page.locator('main .btn-primary:visible');
  for (let index = 0; index < await actions.count(); index += 1) {
    const bounds = await actions.nth(index).boundingBox();
    expect(bounds?.width, `${route} primary action ${index + 1} is too narrow`).toBeGreaterThanOrEqual(44);
    expect(bounds?.height, `${route} primary action ${index + 1} is too short`).toBeGreaterThanOrEqual(44);
  }
}

async function checkRoutes(page: Page, testInfo: { project: { name: string }; title: string }, routes: string[]) {
  await mkdir(screenshotsRoot, { recursive: true });
  for (const route of routes) {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('main')).toBeVisible();
    await assertNoOverflow(page, route);
    await assertPrimaryActions(page, route);
    const axe = await new AxeBuilder({ page }).analyze();
    const severe = axe.violations.filter((item) => item.impact === 'serious' || item.impact === 'critical');
    expect(severe, `${route} axe violations: ${JSON.stringify(severe.map(({ id, help }) => ({ id, help })))}`).toEqual([]);
    const slug = route.replace(/[^a-zA-Z0-9]/g, '-') || 'home';
    const file = path.join(screenshotsRoot, testInfo.project.name, testInfo.title.replace(/\s+/g, '-'), `${slug}.png`);
    await mkdir(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, fullPage: true });
  }
}

test.describe('learner authenticated routes', () => {
  test.use({ storageState: path.resolve('playwright/.auth/learner.json') });

  test('route screenshots and overflow matrix', async ({ page }, testInfo) => {
    const fixtureIds = await getFixtureIds();
    await checkRoutes(page, testInfo, [
      '/my-profile', '/my-learners', `/my-learners/${fixtureIds.learnerId}`,
      '/my-registrations', '/my-registrations/new', `/my-registrations/${fixtureIds.learnerRegistrationId}`,
      '/payment-instructions', `/upload-proof/${fixtureIds.learnerPaymentId}`,
      '/my-subjects', '/my-courseware', '/account', '/notifications',
    ]);
  });
});

test.describe('parent authenticated routes', () => {
  test.use({ storageState: path.resolve('playwright/.auth/parent.json') });

  test('route screenshots, stress wrapping and drawer', async ({ page }, testInfo) => {
    const fixtureIds = await getFixtureIds();
    await checkRoutes(page, testInfo, [
      '/my-learners', `/my-learners/${fixtureIds.stressLearnerId}`,
      '/my-registrations', '/my-registrations/new', `/my-registrations/${fixtureIds.parentRegistrationId}`,
      '/payment-instructions', `/upload-proof/${fixtureIds.parentPaymentId}`,
      '/my-subjects', '/my-courseware', '/account', '/notifications',
    ]);
    if (await page.evaluate(() => window.innerWidth < 1024)) {
      const menu = page.getByRole('button', { name: 'Open navigation' });
      await menu.click();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      const drawer = page.getByRole('complementary', { name: 'Administrator navigation' });
      const firstDrawerLink = drawer.getByRole('link').first();
      await expect(firstDrawerLink).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(drawer.getByRole('button', { name: 'Log out' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(firstDrawerLink).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
    }
  });
});

test.describe('administrator authenticated routes', () => {
  test.use({ storageState: path.resolve('playwright/.auth/admin.json') });

  test('route screenshots, filter sheet and stress wrapping', async ({ page }, testInfo) => {
    const fixtureIds = await getFixtureIds();
    await checkRoutes(page, testInfo, [
      '/admin', '/admin/users', '/admin/learners', '/admin/registrations',
      `/admin/registrations/${fixtureIds.stressRegistrationId}`, '/admin/programmes',
      '/admin/subjects', '/admin/courseware', '/admin/payment-verification',
      '/admin/bank-details', '/admin/audit-log', '/admin/account', '/notifications',
    ]);

    if (await page.evaluate(() => window.innerWidth < 768)) {
      await page.goto('/admin/registrations');
      const filters = page.getByRole('button', { name: /Filters/ });
      await filters.click();
      const sheet = page.getByRole('dialog', { name: 'Filters' });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Close filters' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Filters' })).toHaveCount(0);
      await expect(filters).toBeFocused();
    }

    await page.goto('/admin/learners');
    await page.getByPlaceholder('Search by learner or school…').fill('Long Learner');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByText(/E2E Long Learner/)).toBeVisible();
    await assertNoOverflow(page, '/admin/learners?search=Long%20Learner');

    await page.goto(`/admin/registrations/${fixtureIds.stressRegistrationId}`);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download', exact: true }).click();
    const resultsDownload = await downloadPromise;
    expect(resultsDownload.suggestedFilename()).toContain('very-long-results-document-name');

    const resultsReview = page.getByRole('button', { name: 'Review results' });
    await resultsReview.click();
    const resultsDialog = page.getByRole('dialog', { name: 'Review Results Document' });
    await expect(resultsDialog).toBeVisible();
    await expect(resultsDialog.getByRole('button', { name: 'Close dialog' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(resultsDialog).toHaveCount(0);
    await expect(resultsReview).toBeFocused();

    await page.goto(`/admin/registrations/${fixtureIds.paymentReviewRegistrationId}`);
    const proofReview = page.getByRole('button', { name: 'Review', exact: true });
    await proofReview.click();
    const proofDialog = page.getByRole('dialog', { name: 'Review Proof of Payment' });
    await expect(proofDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(proofDialog).toHaveCount(0);
  });
});

test.describe('registration file chooser', () => {
  test.use({ storageState: path.resolve('playwright/.auth/learner.json') });

  test('uploads fixture PDF, JPG and PNG results documents', async ({ page }) => {
    test.setTimeout(60_000);
    const fixtureIds = await getFixtureIds();
    for (const [filename, expectedName] of [
      ['e2e-results.pdf', 'e2e-results.pdf'],
      ['e2e-results.jpg', 'e2e-results.jpg'],
      ['e2e-results.png', 'e2e-results.png'],
    ]) {
      await page.goto('/my-registrations/new');
      await page.locator('#learnerId').selectOption(fixtureIds.learnerId);
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.getByLabel(/Upgrading Programme/).check();
      await page.getByRole('button', { name: /Continue/ }).click();
      const fileInput = page.locator('input[type="file"]');
      await fileInput.setInputFiles(path.resolve(`../backend/backend/uploads/results/${filename}`));
      await expect(page.getByText(expectedName)).toBeVisible();
      await page.getByRole('button', { name: /Continue/ }).click();
      await page.getByLabel(/I confirm these learner, parent\/guardian and programme details are correct/).check();
      await page.getByRole('button', { name: 'Confirm and Submit Registration' }).click();
      await expect(page).toHaveURL(/\/my-registrations\/[^/]+$/);
      await expect(page.getByText(expectedName)).toBeVisible();
    }
  });
});
