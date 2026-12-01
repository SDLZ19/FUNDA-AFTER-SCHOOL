import { Router, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { createAuditLog } from '../utils/auditLogger';
import { centsToRands, getRegistrationFeeCents } from '../services/registrationFee';
import { AuthRequest } from '../types';

const router = Router();

router.get('/admin/all', requireAuth, requirePermission('programmes:manage'), async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const programmes = await prisma.programme.findMany({
      include: {
        grades: { include: { grade: true } },
        subjects: { include: { subject: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: programmes });
  } catch (err) {
    next(err);
  }
});

// ─── GET /programmes  (public – active only) ──────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const where = { status: 'ACTIVE' as const };

    const programmes = await prisma.programme.findMany({
      where,
      include: {
        grades: { include: { grade: true } },
        subjects: { include: { subject: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: programmes.map((programme) => ({
        ...programme,
        registrationFee: centsToRands(getRegistrationFeeCents(
          programme.registrationFee?.toString(),
        )),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /programmes/:id  (public) ───────────────────────────────────────────
router.get('/:id', async (_req, res: Response, next: NextFunction) => {
  try {
    const programme = await prisma.programme.findUnique({
      where: { id: _req.params.id },
      include: {
        grades: { include: { grade: true } },
        subjects: { include: { subject: true } },
      },
    });

    if (!programme) {
      res.status(404).json({ success: false, message: 'Programme not found.' });
      return;
    }

    res.json({
      success: true,
      data: {
        ...programme,
        registrationFee: centsToRands(getRegistrationFeeCents(
          programme.registrationFee?.toString(),
        )),
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /programmes  (admin only) ──────────────────────────────────────────
router.post(
  '/',
  requireAuth,
  requirePermission('programmes:manage'),
  [
    body('name').trim().isLength({ min: 2 }).withMessage('Programme name is required.'),
    body('type').isIn(['SUBJECT_UPGRADING', 'BOARDING', 'AFTER_SCHOOL']).withMessage('Invalid programme type.'),
    body('fee').isDecimal({ decimal_digits: '0,2' }).withMessage('Valid fee is required.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      const { name, description, type, fee, registrationFee, paymentDeadline, startDate, endDate, intakeName, academicYear, maxLearners, gradeIds, subjectIds, duration, eligibilityRequirements } = req.body as {
        name: string;
        description?: string;
        type: 'SUBJECT_UPGRADING' | 'BOARDING' | 'AFTER_SCHOOL';
        fee: string;
        registrationFee?: string;
        paymentDeadline?: string;
        startDate?: string;
        endDate?: string;
        intakeName?: string;
        academicYear?: string;
        maxLearners?: number;
        gradeIds?: string[];
        subjectIds?: string[];
        duration?: string;
        eligibilityRequirements?: string;
      };

      const programme = await prisma.programme.create({
        data: {
          name,
          description: description ?? null,
          duration: duration ?? null,
          eligibilityRequirements: eligibilityRequirements ?? null,
          type,
          fee: parseFloat(fee),
          registrationFee: registrationFee ? parseFloat(registrationFee) : null,
          paymentDeadline: paymentDeadline ? new Date(paymentDeadline) : null,
          startDate: startDate ? new Date(startDate) : null,
          endDate: endDate ? new Date(endDate) : null,
          intakeName: intakeName ?? null,
          academicYear: academicYear ?? null,
          maxLearners: maxLearners ?? null,
          grades: gradeIds ? { create: gradeIds.map((gradeId) => ({ gradeId })) } : undefined,
          subjects: subjectIds ? { create: subjectIds.map((subjectId) => ({ subjectId })) } : undefined,
        },
        include: { grades: { include: { grade: true } }, subjects: { include: { subject: true } } },
      });

      await createAuditLog({ performedById: req.user!.id, action: 'PROGRAMME_CREATED', entityType: 'Programme', entityId: programme.id, req });

      res.status(201).json({ success: true, data: programme });
    } catch (err) {
      next(err);
    }
  },
);

// ─── PATCH /programmes/:id  (admin only) ─────────────────────────────────────
router.patch('/:id', requireAuth, requirePermission('programmes:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const programme = await prisma.programme.findUnique({ where: { id: req.params.id } });
    if (!programme) {
      res.status(404).json({ success: false, message: 'Programme not found.' });
      return;
    }

    const {
      name,
      description,
      fee,
      registrationFee,
      paymentDeadline,
      startDate,
      endDate,
      intakeName,
      academicYear,
      status,
      maxLearners,
      gradeIds,
      subjectIds,
      duration,
      eligibilityRequirements,
    } = req.body as {
      name?: string;
      description?: string;
      fee?: string | number;
      registrationFee?: string | number | null;
      paymentDeadline?: string | null;
      startDate?: string | null;
      endDate?: string | null;
      intakeName?: string;
      academicYear?: string;
      status?: 'ACTIVE' | 'INACTIVE';
      maxLearners?: number;
      gradeIds?: string[];
      subjectIds?: string[];
      duration?: string | null;
      eligibilityRequirements?: string | null;
    };

    const updated = await prisma.$transaction(async (tx) => {
      if (gradeIds) {
        await tx.programmeGrade.deleteMany({ where: { programmeId: req.params.id } });
        await tx.programmeGrade.createMany({
          data: gradeIds.map((gradeId) => ({ programmeId: req.params.id, gradeId })),
          skipDuplicates: true,
        });
      }
      if (subjectIds) {
        await tx.programmeSubject.deleteMany({ where: { programmeId: req.params.id } });
        await tx.programmeSubject.createMany({
          data: subjectIds.map((subjectId) => ({ programmeId: req.params.id, subjectId })),
          skipDuplicates: true,
        });
      }
      return tx.programme.update({
        where: { id: req.params.id },
        data: {
          name,
          description,
          duration,
          eligibilityRequirements,
          fee: fee === undefined ? undefined : Number(fee),
          registrationFee: registrationFee === undefined ? undefined : registrationFee === null || registrationFee === '' ? null : Number(registrationFee),
          paymentDeadline: paymentDeadline === undefined ? undefined : paymentDeadline ? new Date(paymentDeadline) : null,
          startDate: startDate === undefined ? undefined : startDate ? new Date(startDate) : null,
          endDate: endDate === undefined ? undefined : endDate ? new Date(endDate) : null,
          intakeName,
          academicYear,
          status,
          maxLearners,
        },
        include: { grades: { include: { grade: true } }, subjects: { include: { subject: true } } },
      });
    });

    await createAuditLog({ performedById: req.user!.id, action: 'PROGRAMME_UPDATED', entityType: 'Programme', entityId: programme.id, req });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// ─── Grades management (admin) ─────────────────────────────────────────────────
router.get('/grades/all', async (_req, res: Response, next: NextFunction) => {
  try {
    const grades = await prisma.grade.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    res.json({ success: true, data: grades });
  } catch (err) {
    next(err);
  }
});

router.post('/grades/create', requireAuth, requirePermission('programmes:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, sortOrder } = req.body as { name: string; sortOrder?: number };
    if (!name) {
      res.status(422).json({ success: false, message: 'Grade name is required.' });
      return;
    }
    const grade = await prisma.grade.create({ data: { name, sortOrder: sortOrder ?? 0 } });
    res.status(201).json({ success: true, data: grade });
  } catch (err) {
    next(err);
  }
});

// ─── Subjects management (admin) ───────────────────────────────────────────────
router.get('/subjects/all', requireAuth, requirePermission('subjects:manage'), async (_req, res: Response, next: NextFunction) => {
  try {
    const subjects = await prisma.subject.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, data: subjects });
  } catch (err) {
    next(err);
  }
});

router.post('/subjects/create', requireAuth, requirePermission('subjects:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, code, description, fee } = req.body as { name: string; code?: string; description?: string; fee?: string | number };
    if (!name) {
      res.status(422).json({ success: false, message: 'Subject name is required.' });
      return;
    }
    const subject = await prisma.subject.create({
      data: {
        name: name.trim(),
        code: code?.trim() || null,
        description: description?.trim() || null,
        fee: fee === undefined || fee === '' ? null : Number(fee),
      },
    });
    await createAuditLog({ performedById: req.user!.id, action: 'SUBJECT_CREATED', entityType: 'Subject', entityId: subject.id, req });
    res.status(201).json({ success: true, data: subject });
  } catch (err) {
    next(err);
  }
});

router.patch('/subjects/:id', requireAuth, requirePermission('subjects:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, code, description, fee, isActive } = req.body as {
      name?: string;
      code?: string | null;
      description?: string | null;
      fee?: string | number | null;
      isActive?: boolean;
    };
    if (name !== undefined && name.trim().length < 2) {
      res.status(422).json({ success: false, message: 'Subject name must be at least 2 characters.' });
      return;
    }
    if (fee !== undefined && fee !== null && (Number.isNaN(Number(fee)) || Number(fee) < 0)) {
      res.status(422).json({ success: false, message: 'Subject fee must be a non-negative number.' });
      return;
    }
    const updated = await prisma.subject.update({
      where: { id: req.params.id },
      data: {
        name: name?.trim(),
        code: code === undefined ? undefined : code?.trim() || null,
        description: description === undefined ? undefined : description?.trim() || null,
        fee: fee === undefined ? undefined : fee === null || fee === '' ? null : Number(fee),
        isActive,
      },
    });
    await createAuditLog({ performedById: req.user!.id, action: 'SUBJECT_UPDATED', entityType: 'Subject', entityId: updated.id, details: { isActive }, req });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
