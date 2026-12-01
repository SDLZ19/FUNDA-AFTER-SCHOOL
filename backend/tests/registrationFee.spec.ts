import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';
import { getRegistrationFeeCents } from '../src/services/registrationFee';

const originalFee = process.env.REGISTRATION_FEE_AMOUNT;

after(() => {
  if (originalFee === undefined) delete process.env.REGISTRATION_FEE_AMOUNT;
  else process.env.REGISTRATION_FEE_AMOUNT = originalFee;
});

describe('registration fee configuration', () => {
  it('uses the standard registration fee when no override is configured', () => {
    delete process.env.REGISTRATION_FEE_AMOUNT;
    assert.equal(getRegistrationFeeCents(), 100000);
  });

  it('does not apply the new default to legacy registrations missing a fee snapshot', () => {
    delete process.env.REGISTRATION_FEE_AMOUNT;
    assert.equal(getRegistrationFeeCents(undefined, '0'), 0);
  });

  it('uses the administrator-configured programme fee when present', () => {
    delete process.env.REGISTRATION_FEE_AMOUNT;
    assert.equal(getRegistrationFeeCents('150.50'), 15050);
  });

  it('allows an explicit zero registration fee', () => {
    process.env.REGISTRATION_FEE_AMOUNT = '0';
    assert.equal(getRegistrationFeeCents(), 0);
  });

  it('uses the configured default only when no programme fee is set', () => {
    process.env.REGISTRATION_FEE_AMOUNT = '250';
    assert.equal(getRegistrationFeeCents(), 25000);
  });
});
