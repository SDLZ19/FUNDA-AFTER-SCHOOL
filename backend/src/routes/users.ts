import { Router, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import prisma from '../utils/prisma';
import { hashPassword, validatePasswordStrength } from '../utils/password';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { createAuditLog } from '../utils/auditLogger';
import { AuthRequest } from '../types';
import { assertOwnerOrAdmin } from '../auth/permissions';

const router = Router();

// All user routes require authentication
router.use(requireAuth, requirePermission('users:read:own'));

// ─── GET /users  (admin only) ─────────────────────────────────────────────────
router.get('/', requirePermission('users:read:all'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { search, role, status, page = '1', limit = '20' } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: Record<string, unknown> = {};
    if (role) where.role = role;
    if (status) where.accountStatus = status;
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: { id: true, fullName: true, email: true, mobileNumber: true, accountType: true, role: true, accountStatus: true, createdAt: true, _count: { select: { learners: true } } },
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.count({ where }),
    ]);

    res.json({ success: true, data: { users, total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (err) {
    next(err);
  }
});

// ─── GET /users/:id  (admin or own account) ───────────────────────────────────
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    assertOwnerOrAdmin(req.user!, id);

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        mobileNumber: true,
        accountType: true,
        residentialAddress: true,
        dateOfBirth: true,
        role: true,
        accountStatus: true,
        consentGiven: true,
        createdAt: true,
      },
    });

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }

    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /users/me/profile ──────────────────────────────────────────────────
router.patch(
  '/me/profile',
  requirePermission('users:manage:own'),
  [
    body('fullName').optional().trim().isLength({ min: 2 }).withMessage('Full name must be at least 2 characters.'),
    body('mobileNumber').optional().matches(/^[0-9+\s\-().]{7,20}$/).withMessage('Invalid mobile number.'),
    body('residentialAddress').optional().trim().isLength({ max: 500 }).withMessage('Address is too long.'),
    body('dateOfBirth').optional({ checkFalsy: true }).isISO8601().withMessage('Invalid date of birth.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      const { fullName, mobileNumber, residentialAddress, dateOfBirth } = req.body as {
        fullName?: string;
        mobileNumber?: string;
        residentialAddress?: string;
        dateOfBirth?: string;
      };
      const updated = await prisma.user.update({
        where: { id: req.user!.id },
        data: {
          fullName: fullName ?? undefined,
          mobileNumber: mobileNumber ?? undefined,
          residentialAddress: residentialAddress === undefined ? undefined : residentialAddress || null,
          dateOfBirth: dateOfBirth === undefined ? undefined : dateOfBirth ? new Date(dateOfBirth) : null,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          mobileNumber: true,
          accountType: true,
          residentialAddress: true,
          dateOfBirth: true,
          role: true,
        },
      });

      const { id } = updated;
      await createAuditLog({ performedById: id, action: 'PROFILE_UPDATED', entityType: 'User', entityId: id, req });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

// ─── PATCH /users/me/password ─────────────────────────────────────────────────
router.patch(
  '/me/password',
  requirePermission('users:manage:own'),
  [
    body('currentPassword').notEmpty().withMessage('Current password is required.'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters.'),
    body('confirmNewPassword').custom((val, { req }) => {
      if (val !== req.body.newPassword) throw new Error('Passwords do not match.');
      return true;
    }),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
      const passwordErrors = validatePasswordStrength(newPassword);
      if (passwordErrors.length > 0) {
        res.status(422).json({ success: false, errors: passwordErrors });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
      if (!user || !user.passwordHash) {
        res.status(400).json({ success: false, message: 'Password change is not available for this account.' });
        return;
      }

      const { verifyPassword } = await import('../utils/password');
      const valid = await verifyPassword(currentPassword, user.passwordHash);
      if (!valid) {
        res.status(400).json({ success: false, message: 'Current password is incorrect.' });
        return;
      }

      const passwordHash = await hashPassword(newPassword);
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
      await createAuditLog({ performedById: user.id, action: 'PASSWORD_CHANGED', entityType: 'User', entityId: user.id, req });

      res.json({ success: true, message: 'Password updated successfully.' });
    } catch (err) {
      next(err);
    }
  },
);

// ─── PATCH /users/:id/status  (admin only) ────────────────────────────────────
router.patch('/:id/status', requirePermission('users:manage:all'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { accountStatus } = req.body as { accountStatus: string };

    if (!['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(accountStatus)) {
      res.status(422).json({ success: false, message: 'Invalid account status.' });
      return;
    }

    if (id === req.user!.id) {
      res.status(403).json({ success: false, message: 'You cannot change your own account status.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }

    await prisma.user.update({ where: { id }, data: { accountStatus: accountStatus as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' } });
    await createAuditLog({ performedById: req.user!.id, action: 'USER_STATUS_CHANGED', entityType: 'User', entityId: id, details: { accountStatus }, req });

    res.json({ success: true, message: 'Account status updated.' });
  } catch (err) {
    next(err);
  }
});

export default router;
