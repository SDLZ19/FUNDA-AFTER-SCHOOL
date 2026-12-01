import { test, expect } from '@playwright/test';

test('public home and login pages are available', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Funda/i);

  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
});

test('protected learner route redirects unauthenticated users', async ({ page }) => {
  await page.goto('/my-learners');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

test('signup displays client-side validation errors', async ({ page }) => {
  await page.goto('/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Full name must be at least 2 characters.')).toBeVisible();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await expect(page.getByText('You must accept the privacy notice and terms.')).toBeVisible();
});
