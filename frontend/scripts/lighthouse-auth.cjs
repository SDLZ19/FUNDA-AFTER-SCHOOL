const fs = require('node:fs');
const path = require('node:path');

const origin = 'http://127.0.0.1:5173';
const stateDirectory = path.resolve(__dirname, '../playwright/.auth');

module.exports = async function prepareLighthouseAuth(browser, { url }) {
  const target = new URL(url);
  if (target.pathname === '/login' || target.pathname === '/register') return;

  const isLearnerOwnedRoute = target.pathname.startsWith('/my-registrations/');
  const role = target.pathname.startsWith('/admin')
    ? 'admin'
    : isLearnerOwnedRoute && !target.pathname.endsWith('/new')
      ? 'learner'
      : 'parent';
  const statePath = path.join(stateDirectory, `${role}.json`);
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  const localStorage = state.origins.find((entry) => entry.origin === origin)?.localStorage ?? [];
  const page = await browser.newPage();
  await page.goto(origin);
  await page.evaluate((entries) => {
    for (const entry of entries) localStorage.setItem(entry.name, entry.value);
  }, localStorage);
  await page.close();
};
