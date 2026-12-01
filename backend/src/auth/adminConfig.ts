import type { Role } from './permissions';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getAdminEmail(): string {
  const configuredEmail = process.env.ADMIN_EMAIL;
  if (!configuredEmail || !EMAIL_PATTERN.test(normalizeEmail(configuredEmail))) {
    throw new Error('ADMIN_EMAIL must be set to a valid email address in backend/.env.');
  }
  return normalizeEmail(configuredEmail);
}

export function roleForEmail(email: string): Role {
  return normalizeEmail(email) === getAdminEmail() ? 'ADMIN' : 'LEARNER';
}
