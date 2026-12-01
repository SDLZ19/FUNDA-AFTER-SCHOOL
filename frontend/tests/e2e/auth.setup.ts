import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { test as setup, expect } from '@playwright/test';

interface E2ECredentials {
  admin: { email: string; password: string };
  learner: { email: string; password: string };
  parent: { email: string; password: string };
}

interface LoginResponse {
  success: boolean;
  data?: {
    token: string;
    user: {
      id: string;
      email: string;
      fullName: string;
      role: 'LEARNER' | 'ADMIN';
      accountType: 'PARENT_GUARDIAN' | 'LEARNER';
    };
  };
}

const authDirectory = path.resolve('playwright/.auth');
const credentialsPath = path.resolve('../backend/.e2e-credentials.json');
const roles: Array<keyof E2ECredentials> = ['learner', 'parent', 'admin'];

setup('create storage states from test-seeded accounts', async ({ browser, request }) => {
  const credentials = JSON.parse(await readFile(credentialsPath, 'utf8')) as E2ECredentials;
  await mkdir(authDirectory, { recursive: true });

  for (const role of roles) {
    const response = await request.post('http://127.0.0.1:3001/api/auth/login', {
      data: credentials[role],
    });
    expect(response.ok(), `Login API failed for ${role}: ${response.status()}`).toBe(true);
    const payload = await response.json() as LoginResponse;
    expect(payload.success && payload.data?.token).toBeTruthy();

    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/');
    await page.evaluate(({ token, user }) => {
      localStorage.setItem('funda_token', token);
      localStorage.setItem('funda_auth', JSON.stringify({
        state: { user, token, permissions: [], onboarding: null },
        version: 3,
      }));
    }, { token: payload.data!.token, user: payload.data!.user });
    await page.reload();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('funda_token'))).toBe(payload.data!.token);
    await context.storageState({ path: path.join(authDirectory, `${role}.json`) });
    await context.close();
  }
});
