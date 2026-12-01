import { Router, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { createAuditLog } from '../utils/auditLogger';
import { AuthRequest } from '../types';

const router = Router();
router.use(requireAuth);

// ─── GET /admin/stats ─────────────────────────────────────────────────────────
router.get('/stats', requirePermission('dashboard:read:all'), async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { academicYear } = _req.query as { academicYear?: string };
    const year = academicYear?.trim() || String(new Date().getFullYear());
    const isCalendarYear = /^\d{4}$/.test(year);
    const yearStart = isCalendarYear ? new Date(Date.UTC(Number(year), 0, 1)) : undefined;
    const nextYearStart = isCalendarYear ? new Date(Date.UTC(Number(year) + 1, 0, 1)) : undefined;
    const yearFilter = yearStart && nextYearStart
      ? {
          OR: [
            { academicYear: year },
            {
              createdAt: { gte: yearStart, lt: nextYearStart },
            },
          ],
        }
      : { academicYear: year };
    const registrations = await prisma.registration.findMany({
      where: { ...yearFilter, status: { not: 'CANCELLED' } },
      include: { learner: true, programme: true },
    });
    const applied = registrations.filter((registration) => registration.status !== 'DRAFT');
    const confirmed = applied.filter((registration) => registration.status === 'CONFIRMED');
    const rejected = applied.filter((registration) => registration.status === 'REJECTED');
    const appliedLearnerIds = new Set(applied.map((registration) => registration.learnerId));
    const confirmedLearnerIds = new Set(confirmed.map((registration) => registration.learnerId));
    const rejectedLearnerIds = new Set(rejected.map((registration) => registration.learnerId));
    const programmes = new Map<string, { id: string; name: string; boardingRequired: boolean; applied: Set<string>; confirmed: Set<string>; rejected: Set<string>; boysApplied: Set<string>; boysConfirmed: Set<string>; girlsApplied: Set<string>; girlsConfirmed: Set<string>; unassigned: Set<string> }>();
    for (const registration of applied) {
      const entry = programmes.get(registration.programmeId) ?? {
        id: registration.programmeId,
        name: registration.programmeNameSnapshot || registration.programme.name,
        boardingRequired: registration.programme.boardingRequired,
        applied: new Set<string>(), confirmed: new Set<string>(), rejected: new Set<string>(),
        boysApplied: new Set<string>(), boysConfirmed: new Set<string>(), girlsApplied: new Set<string>(), girlsConfirmed: new Set<string>(),
        unassigned: new Set<string>(),
      };
      entry.applied.add(registration.learnerId);
      if (registration.status === 'CONFIRMED') entry.confirmed.add(registration.learnerId);
      if (registration.status === 'REJECTED') entry.rejected.add(registration.learnerId);
      if (entry.boardingRequired) {
        const accommodation = registration.accommodation ?? (
          registration.learner.gender === 'Male'
            ? 'BOYS_BOARDING'
            : registration.learner.gender === 'Female'
              ? 'GIRLS_BOARDING'
              : null
        );
        if (accommodation === 'BOYS_BOARDING') {
          entry.boysApplied.add(registration.learnerId);
          if (registration.status === 'CONFIRMED') entry.boysConfirmed.add(registration.learnerId);
        } else if (accommodation === 'GIRLS_BOARDING') {
          entry.girlsApplied.add(registration.learnerId);
          if (registration.status === 'CONFIRMED') entry.girlsConfirmed.add(registration.learnerId);
        } else {
          entry.unassigned.add(registration.learnerId);
        }
      }
      programmes.set(registration.programmeId, entry);
    }
    const gender: Record<'Male' | 'Female', { applied: number; enrolled: number; rejected: number }> = {
      Male: { applied: 0, enrolled: 0, rejected: 0 },
      Female: { applied: 0, enrolled: 0, rejected: 0 },
    };
    for (const genderName of ['Male', 'Female'] as const) {
      const learnerIds = new Set(applied.filter((registration) => registration.learner.gender === genderName).map((registration) => registration.learnerId));
      gender[genderName].applied = learnerIds.size;
      gender[genderName].enrolled = new Set(confirmed.filter((registration) => registration.learner.gender === genderName).map((registration) => registration.learnerId)).size;
      gender[genderName].rejected = new Set(rejected.filter((registration) => registration.learner.gender === genderName).map((registration) => registration.learnerId)).size;
    }
    res.json({
      success: true,
      data: {
        academicYear: year,
        applied: appliedLearnerIds.size,
        enrolled: confirmedLearnerIds.size,
        rejected: rejectedLearnerIds.size,
        inProgress: appliedLearnerIds.size - confirmedLearnerIds.size - rejectedLearnerIds.size,
        programmes: Array.from(programmes.values()).map((entry) => ({
          id: entry.id,
          name: entry.name,
          boardingRequired: entry.boardingRequired,
          applied: entry.applied.size,
          enrolled: entry.confirmed.size,
          rejected: entry.rejected.size,
          boys: { applied: entry.boysApplied.size, enrolled: entry.boysConfirmed.size },
          girls: { applied: entry.girlsApplied.size, enrolled: entry.girlsConfirmed.size },
          unassigned: entry.unassigned.size,
        })),
        gender,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── Bank Details ─────────────────────────────────────────────────────────────
router.get('/bank-details', requirePermission('bank-details:read:own'), async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const details = await prisma.bankDetails.findFirst({ where: { isActive: true }, orderBy: { updatedAt: 'desc' } });
    res.json({ success: true, data: details });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/bank-details',
  requirePermission('bank-details:manage'),
  [
    body('bankName').trim().isLength({ min: 2 }).withMessage('Bank name is required.'),
    body('accountHolder').trim().isLength({ min: 2 }).withMessage('Account holder name is required.'),
    body('accountNumber').trim().isLength({ min: 4 }).withMessage('Account number is required.'),
    body('accountType').trim().notEmpty().withMessage('Account type is required.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      const { bankName, accountHolder, accountNumber, accountType, branchCode, paymentReferenceFormat, additionalInstructions } = req.body as Record<string, string>;

      // Deactivate existing bank details before creating new
      await prisma.bankDetails.updateMany({ where: { isActive: true }, data: { isActive: false } });

      const details = await prisma.bankDetails.create({
        data: {
          bankName,
          accountHolder,
          accountNumber,
          accountType,
          branchCode: branchCode ?? null,
          paymentReferenceFormat: paymentReferenceFormat ?? null,
          additionalInstructions: additionalInstructions ?? null,
          isActive: true,
          createdById: req.user!.id,
          updatedById: req.user!.id,
        },
      });

      await createAuditLog({ performedById: req.user!.id, action: 'BANK_DETAILS_UPDATED', entityType: 'BankDetails', entityId: details.id, req });

      res.status(201).json({ success: true, data: details });
    } catch (err) {
      next(err);
    }
  },
);

router.patch('/bank-details/:id', requirePermission('bank-details:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { bankName, accountHolder, accountNumber, accountType, branchCode, paymentReferenceFormat, additionalInstructions } = req.body as Record<string, string>;

    const existing = await prisma.bankDetails.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Bank details not found.' });
      return;
    }

    const updated = await prisma.bankDetails.update({
      where: { id: req.params.id },
      data: {
        bankName: bankName ?? undefined,
        accountHolder: accountHolder ?? undefined,
        accountNumber: accountNumber ?? undefined,
        accountType: accountType ?? undefined,
        branchCode: branchCode ?? undefined,
        paymentReferenceFormat: paymentReferenceFormat ?? undefined,
        additionalInstructions: additionalInstructions ?? undefined,
        updatedById: req.user!.id,
      },
    });

    await createAuditLog({
      performedById: req.user!.id,
      action: 'BANK_DETAILS_UPDATED',
      entityType: 'BankDetails',
      entityId: updated.id,
      details: { changedFields: Object.keys(req.body) },
      req,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// ─── Audit Log ────────────────────────────────────────────────────────────────
router.get('/audit-logs', requirePermission('audit:read'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { action, entityType, page = '1', limit = '50' } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: Record<string, unknown> = {};
    if (action) where.action = { contains: action, mode: 'insensitive' };
    if (entityType) where.entityType = entityType;

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          performedBy: {
            select: { id: true, fullName: true, email: true, role: true, accountType: true },
          },
        },
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ success: true, data: { logs, total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (err) {
    next(err);
  }
});

// ─── Notifications (create announcement) ─────────────────────────────────────
router.post('/announcements', requirePermission('notifications:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { title, message, targetUserId } = req.body as { title: string; message: string; targetUserId?: string };

    if (!title || !message) {
      res.status(422).json({ success: false, message: 'Title and message are required.' });
      return;
    }

    if (targetUserId) {
      // Send to specific user
      await prisma.notification.create({ data: { userId: targetUserId, type: 'ANNOUNCEMENT', title, message } });
    } else {
      // Send to all learner accounts
      const users = await prisma.user.findMany({ where: { role: 'LEARNER', accountStatus: 'ACTIVE' }, select: { id: true } });
      await prisma.notification.createMany({
        data: users.map((u) => ({ userId: u.id, type: 'ANNOUNCEMENT' as const, title, message })),
      });
    }

    res.json({ success: true, message: 'Announcement sent.' });
  } catch (err) {
    next(err);
  }
});

// ─── Reports ──────────────────────────────────────────────────────────────────
router.get('/reports/registrations', requirePermission('registrations:read:all'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, programmeId, startDate, endDate } = req.query as Record<string, string>;

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (programmeId) where.programmeId = programmeId;
    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate ? { gte: new Date(startDate) } : {}),
        ...(endDate ? { lte: new Date(endDate) } : {}),
      };
    }

    const registrations = await prisma.registration.findMany({
      where,
      include: {
        learner: { include: { grade: true, user: { select: { email: true, mobileNumber: true } } } },
        programme: { select: { name: true, type: true } },
        payments: { select: { status: true, amountDue: true, amountClaimed: true, confirmedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: registrations });
  } catch (err) {
    next(err);
  }
});

export default router;
