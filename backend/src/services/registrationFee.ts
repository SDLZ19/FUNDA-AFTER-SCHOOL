const DEFAULT_REGISTRATION_FEE_RANDS = '1000';

export function randsToCents(value: string, settingName = 'Amount', allowZero = false): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    throw new Error(`${settingName} must be a positive amount in rands with up to two decimal places.`);
  }
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents) || cents < 0 || (!allowZero && cents === 0)) {
    throw new Error(`${settingName} must be a positive amount in rands with up to two decimal places.`);
  }
  return cents;
}

export function centsToRands(cents: number): string {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new Error('Amount in cents must be a non-negative safe integer.');
  }
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

export function getRegistrationFeeCents(
  programmeFee?: number | string | null,
  defaultFeeRands = DEFAULT_REGISTRATION_FEE_RANDS,
): number {
  if (programmeFee !== null && programmeFee !== undefined) {
    const value = String(programmeFee).trim();
    if (value !== '' && Number(value) !== 0) {
      return randsToCents(value, 'Programme registration fee');
    }
  }

  const configuredFee = process.env.REGISTRATION_FEE_AMOUNT?.trim() || defaultFeeRands;
  return randsToCents(configuredFee, 'REGISTRATION_FEE_AMOUNT', true);
}

export function validateRegistrationFeeConfiguration(): void {
  const configuredFee = process.env.REGISTRATION_FEE_AMOUNT?.trim();
  if (configuredFee) randsToCents(configuredFee, 'REGISTRATION_FEE_AMOUNT', true);
}
