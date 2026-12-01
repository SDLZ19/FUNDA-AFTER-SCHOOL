import { randomBytes } from 'crypto';

/**
 * Generates a unique registration reference like FUNDA-2025-A1B2C3
 */
export function generateRegistrationReference(): string {
  const year = new Date().getFullYear();
  const random = randomBytes(3).toString('hex').toUpperCase();
  return `FUNDA-${year}-${random}`;
}

/**
 * Generates a secure single-use token for password reset
 */
export function generateResetToken(): string {
  return randomBytes(32).toString('hex');
}
