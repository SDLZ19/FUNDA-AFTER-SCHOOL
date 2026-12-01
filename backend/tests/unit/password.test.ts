import { hashPassword, validatePasswordStrength, verifyPassword } from '../../src/utils/password';

describe('password utilities', () => {
  it('rejects weak passwords', () => {
    expect(validatePasswordStrength('weak')).toEqual([
      'Password must be at least 8 characters.',
      'Password must contain at least one uppercase letter.',
      'Password must contain at least one number.',
    ]);
  });

  it('accepts a strong password', () => {
    expect(validatePasswordStrength('Password123!')).toEqual([]);
  });

  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('Password123!');
    expect(hash).not.toBe('Password123!');
    await expect(verifyPassword('Password123!', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassword123!', hash)).resolves.toBe(false);
  });
});
