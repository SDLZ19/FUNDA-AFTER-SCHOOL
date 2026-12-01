import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types';
import { can, Permission } from '../auth/permissions';

export function requirePermission(...permissions: Permission[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Authentication required.' });
      return;
    }
    if (!permissions.some((permission) => can(req.user!.role, permission))) {
      res.status(403).json({ success: false, message: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
