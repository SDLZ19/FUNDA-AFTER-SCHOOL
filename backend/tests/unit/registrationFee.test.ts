describe('registration fee utility', () => {
  const original = process.env.REGISTRATION_FEE_AMOUNT;

  afterEach(() => {
    if (original === undefined) delete process.env.REGISTRATION_FEE_AMOUNT;
    else process.env.REGISTRATION_FEE_AMOUNT = original;
  });

  it('uses the seed programme fee for boarding', async () => {
    const { getRegistrationFeeCents } = await import('../../src/services/registrationFee');
    expect(getRegistrationFeeCents('1000')).toBe(100000);
  });

  it('uses the configured default for a standard registration', async () => {
    process.env.REGISTRATION_FEE_AMOUNT = '250';
    const { getRegistrationFeeCents } = await import('../../src/services/registrationFee');
    expect(getRegistrationFeeCents()).toBe(25000);
  });

  it('does not charge a legacy registration without a saved fee', async () => {
    const { getRegistrationFeeCents } = await import('../../src/services/registrationFee');
    expect(getRegistrationFeeCents(undefined, '0')).toBe(0);
  });

  it('rejects invalid decimal amounts', async () => {
    const { randsToCents } = await import('../../src/services/registrationFee');
    expect(() => randsToCents('12.345')).toThrow(/up to two decimal places/);
  });
});
