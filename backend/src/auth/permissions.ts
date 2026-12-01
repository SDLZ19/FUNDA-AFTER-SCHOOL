import { createError } from '../middleware/errorHandler';

export type Role = 'ADMIN' | 'LEARNER';

export type Permission =
  | 'notifications:read'
  | 'notifications:manage'
  | 'learners:read:all'
  | 'learners:read:own'
  | 'learners:write:all'
  | 'learners:write:own'
  | 'registrations:read:all'
  | 'registrations:read:own'
  | 'registrations:create:own'
  | 'registrations:review'
  | 'registrations:cancel:own'
  | 'payments:read:all'
  | 'payments:read:own'
  | 'payments:verify'
  | 'payments:proof:upload:own'
  | 'subjects:manage'
  | 'subjects:read:own'
  | 'subjects:select:own'
  | 'programmes:manage'
  | 'programmes:read:own'
  | 'courseware:manage'
  | 'courseware:read:own'
  | 'users:read:all'
  | 'users:read:own'
  | 'users:manage:all'
  | 'users:manage:own'
  | 'bank-details:read:own'
  | 'bank-details:manage'
  | 'audit:read'
  | 'dashboard:read:all'
  | 'dashboard:read:own';

export const rolePermissions: Record<Role, readonly Permission[]> = {
  ADMIN: [
    'notifications:read',
    'notifications:manage',
    'learners:read:all',
    'learners:read:own',
    'learners:write:all',
    'learners:write:own',
    'registrations:read:all',
    'registrations:read:own',
    'registrations:create:own',
    'registrations:review',
    'registrations:cancel:own',
    'payments:read:all',
    'payments:read:own',
    'payments:verify',
    'payments:proof:upload:own',
    'subjects:manage',
    'subjects:read:own',
    'subjects:select:own',
    'programmes:manage',
    'programmes:read:own',
    'courseware:manage',
    'courseware:read:own',
    'users:read:all',
    'users:read:own',
    'users:manage:all',
    'users:manage:own',
    'bank-details:read:own',
    'bank-details:manage',
    'audit:read',
    'dashboard:read:all',
    'dashboard:read:own',
  ],
  LEARNER: [
    'notifications:read',
    'learners:read:own',
    'learners:write:own',
    'registrations:read:own',
    'registrations:create:own',
    'registrations:cancel:own',
    'payments:read:own',
    'payments:proof:upload:own',
    'subjects:read:own',
    'subjects:select:own',
    'programmes:read:own',
    'courseware:read:own',
    'users:read:own',
    'users:manage:own',
    'bank-details:read:own',
    'dashboard:read:own',
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return rolePermissions[role].includes(permission);
}

export function assertOwnerOrAdmin(user: { id: string; role: Role }, ownerId: string): void {
  if (user.id !== ownerId && !can(user.role, 'learners:read:all')) {
    throw createError('Access denied.', 403);
  }
}
