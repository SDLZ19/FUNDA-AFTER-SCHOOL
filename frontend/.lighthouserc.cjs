const path = require('node:path');
const fixtureIds = require('../backend/.e2e-fixture-ids.json');

module.exports = {
  ci: {
    collect: {
      url: [
        'http://127.0.0.1:5173/login',
        'http://127.0.0.1:5173/register',
        'http://127.0.0.1:5173/my-learners',
        `http://127.0.0.1:5173/my-registrations/new?learnerId=${fixtureIds.parentLearnerIds[0]}`,
        `http://127.0.0.1:5173/payment-instructions?registrationId=${fixtureIds.parentRegistrationId}`,
        `http://127.0.0.1:5173/my-registrations/${fixtureIds.learnerRegistrationId}`,
        'http://127.0.0.1:5173/admin',
        'http://127.0.0.1:5173/admin/users',
        'http://127.0.0.1:5173/admin/audit-log',
      ],
      chromeFlags: ['--no-sandbox', '--disable-dev-shm-usage'],
      numberOfRuns: 1,
      puppeteerScript: path.resolve(__dirname, 'scripts/lighthouse-auth.cjs'),
      settings: {
        formFactor: 'mobile',
        screenEmulation: {
          mobile: true,
          width: 375,
          height: 812,
          deviceScaleFactor: 2,
          disabled: false,
        },
        disableStorageReset: true,
      },
    },
    assert: {
      assertions: {
        'categories:accessibility': ['error', { minScore: 0.9 }],
        'categories:best-practices': ['error', { minScore: 0.9 }],
        'categories:performance': ['warn', { minScore: 0.7 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: path.resolve(__dirname, 'artifacts/lighthouse'),
      reportFilenamePattern: '%PATHNAME%-%DATETIME%.report.%EXTENSION%',
    },
  },
};
