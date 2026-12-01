import { assertOwnerOrAdmin, can, rolePermissions } from '../../src/auth/permissions';

describe('role permissions', () => {
  it('grants administrator-only dashboard access', () => {
    expect(can('ADMIN', 'dashboard:read:all')).toBe(true);
    expect(can('LEARNER', 'dashboard:read:all')).toBe(false);
  });

  it('limits learner permissions to own-scoped operations', () => {
    expect(rolePermissions.LEARNER.every((permission) => permission.endsWith(':own') || permission === 'notifications:read')).toBe(true);
  });

  it('allows owners and administrators', () => {
    expect(() => assertOwnerOrAdmin({ id: 'learner-1', role: 'LEARNER' }, 'learner-1')).not.toThrow();
    expect(() => assertOwnerOrAdmin({ id: 'admin-1', role: 'ADMIN' }, 'learner-1')).not.toThrow();
  });

  it('rejects cross-owner access', () => {
    expect(() => assertOwnerOrAdmin({ id: 'learner-1', role: 'LEARNER' }, 'learner-2'))
      .toThrow('Access denied.');
  });
});
