import { Router, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { AuthRequest } from '../types';
import { createAuditLog } from '../utils/auditLogger';
import { assertOwnerOrAdmin, can } from '../auth/permissions';

const router = Router();
router.use(requireAuth, requirePermission('learners:read:own'));

const RELATIONSHIPS = ['parent', 'guardian', 'self', 'other'] as const;
const PHONE_PATTERN = /^[0-9+\s\-().]{7,20}$/;

function isValidDateOfBirth(value?: string): boolean {
  if (!value) return true;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date <= new Date();
}

function optionalText(value?: string): string | null {
  const trimmed = value?.trim();
  return trimmed || null;
}

// ─── GET /learners  (admin: all; learner: own) ────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const where = can(user.role, 'learners:read:all') ? {} : { userId: user.id };

    const learners = await prisma.learner.findMany({
      where,
      include: {
        grade: { select: { id: true, name: true } },
        registrations: {
          ...(can(user.role, 'registrations:read:all') ? {} : { where: { status: { not: 'CANCELLED' } } }),
          select: {
            id: true,
            referenceNumber: true,
            status: true,
            programmeNameSnapshot: true,
            programmeFeeSnapshot: true,
            programme: { select: { id: true, name: true, type: true, fee: true } },
            payments: { select: { id: true, status: true, amountDue: true } },
            subjects: { include: { subject: true } },
          },
        },
        nextOfKin: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: learners });
  } catch (err) {
    next(err);
  }
});

// ─── POST /learners ───────────────────────────────────────────────────────────
router.post(
  '/',
  requirePermission('learners:write:own'),
  [
    body('fullName').custom((value, { req }) => {
      if (req.body.relationship === 'self') return true;
      if (typeof value !== 'string' || value.trim().length < 2) {
        throw new Error('Learner full name is required.');
      }
      return true;
    }),
    body('gradeId').notEmpty().withMessage('Grade is required.'),
    body('relationship').trim().isIn(RELATIONSHIPS).withMessage('Select a valid relationship to the learner.'),
    body('relationshipOther').optional().trim().isLength({ max: 100 }),
    body('dateOfBirth').optional({ checkFalsy: true }).isISO8601({ strict: true }).withMessage('Enter a valid date of birth.')
      .bail().custom((value) => isValidDateOfBirth(value)).withMessage('Date of birth cannot be in the future.'),
    body('contactNumber').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid learner contact number.'),
    body('residentialAddress').optional().trim().isLength({ max: 500 }).withMessage('Learner address is too long.'),
    body('schoolName').optional().trim().isLength({ max: 200 }),
    body('parentName').optional().trim(),
    body('parentPhone').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid parent/guardian phone number.'),
    body('parentAlternativePhone').trim().notEmpty().withMessage('WhatsApp number is required.')
      .bail().matches(PHONE_PATTERN).withMessage('Invalid WhatsApp number.'),
    body('parentEmail').optional({ checkFalsy: true }).isEmail().withMessage('Invalid parent/guardian email address.'),
    body('parentAddress').optional().trim().isLength({ max: 500 }).withMessage('Parent/guardian address is too long.'),
    body('emergencyContactName').optional().trim().isLength({ max: 200 }),
    body('emergencyContactNumber').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid emergency contact number.'),
    body('alternativeEmergencyContactNumber').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid alternative emergency contact number.'),
    body('emergencyContact').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid emergency contact number.'),
    body('gender').trim().isIn(['Male', 'Female']).withMessage('Gender must be Male or Female.'),
    body('academicYear').optional().trim().isLength({ max: 20 }),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      const {
        fullName,
        dateOfBirth,
        contactNumber,
        residentialAddress,
        gradeId,
        schoolName,
        relationship,
        relationshipOther,
        emergencyContactName,
        emergencyContactNumber,
        alternativeEmergencyContactNumber,
        emergencyContact,
        parentName,
        parentPhone,
        parentAlternativePhone,
        parentEmail,
        parentAddress,
        notes,
      } = req.body as {
        fullName: string;
        dateOfBirth?: string;
        contactNumber?: string;
        residentialAddress?: string;
        gradeId: string;
        schoolName?: string;
        relationship: typeof RELATIONSHIPS[number];
        relationshipOther?: string;
        emergencyContactName?: string;
        emergencyContactNumber?: string;
        alternativeEmergencyContactNumber?: string;
        emergencyContact?: string;
        parentName?: string;
        parentPhone?: string;
        parentAlternativePhone?: string;
        parentEmail?: string;
        parentAddress?: string;
        notes?: string;
        gender?: string;
        academicYear?: string;
      };

      // Verify grade exists
      const grade = await prisma.grade.findUnique({ where: { id: gradeId } });
      if (!grade || !grade.isActive) {
        res.status(422).json({ success: false, message: 'Invalid or inactive grade selected.' });
        return;
      }

      if (relationship === 'other' && !relationshipOther?.trim()) {
        res.status(422).json({ success: false, message: 'Specify your relationship to the learner.' });
        return;
      }

      const account = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: { id: true, fullName: true, accountType: true },
      });
      if (!account) {
        res.status(401).json({ success: false, message: 'Authenticated account is no longer available.' });
        return;
      }
      if ((account.accountType === 'LEARNER') !== (relationship === 'self')) {
        res.status(422).json({ success: false, message: 'Your account type must match your relationship to the learner.' });
        return;
      }
      if (relationship === 'self' && await prisma.learner.findFirst({
        where: { userId: account.id, relationship: 'self' },
        select: { id: true },
      })) {
        res.status(409).json({ success: false, message: 'Your learner profile already exists.' });
        return;
      }
      const learnerName = relationship === 'self' ? account.fullName : fullName.trim();
      const normalizedEmergencyNumber = optionalText(emergencyContactNumber ?? emergencyContact);
      const learner = await prisma.learner.create({
        data: {
          userId: account.id,
          fullName: learnerName,
          dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
          contactNumber: optionalText(contactNumber),
          residentialAddress: optionalText(residentialAddress),
          gradeId,
          schoolName: optionalText(schoolName),
          relationship,
          relationshipOther: relationship === 'other' ? relationshipOther!.trim() : null,
          emergencyContactName: optionalText(emergencyContactName),
          emergencyContactNumber: normalizedEmergencyNumber,
          alternativeEmergencyContactNumber: optionalText(alternativeEmergencyContactNumber),
          emergencyContact: normalizedEmergencyNumber,
          parentName: optionalText(parentName),
          parentPhone: optionalText(parentPhone),
          parentAlternativePhone: optionalText(parentAlternativePhone),
          parentEmail: optionalText(parentEmail),
          parentAddress: optionalText(parentAddress),
          notes: optionalText(notes),
          gender: optionalText(req.body.gender),
          academicYear: optionalText(req.body.academicYear),
        },
        include: { grade: true, registrations: true, nextOfKin: true },
      });

      await createAuditLog({
        performedById: account.id,
        action: 'LEARNER_CREATED',
        entityType: 'Learner',
        entityId: learner.id,
        req,
      });
      res.status(201).json({ success: true, data: learner });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /learners/:id ────────────────────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const registrationsFilter = can(req.user!.role, 'registrations:read:all')
      ? undefined
      : { status: { not: 'CANCELLED' as const } };
    const learner = await prisma.learner.findUnique({
      where: { id: req.params.id },
      include: {
        grade: true,
        nextOfKin: true,
        registrations: {
          where: registrationsFilter,
          include: {
            programme: true,
            subjects: { include: { subject: true } },
            payments: { include: { proofs: { orderBy: { createdAt: 'desc' } } } },
          },
        },
      },
    });

    if (!learner) {
      res.status(404).json({ success: false, message: 'Learner not found.' });
      return;
    }

    // Ownership check
    assertOwnerOrAdmin(req.user!, learner.userId);

    res.json({ success: true, data: learner });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /learners/:id ──────────────────────────────────────────────────────
router.patch(
  '/:id',
  requirePermission('learners:write:own'),
  [
    body('fullName').optional({ checkFalsy: true }).trim().isLength({ min: 2 }),
    body('gradeId').optional().notEmpty(),
    body('schoolName').optional().trim(),
    body('relationship').optional().trim().isIn(RELATIONSHIPS).withMessage('Select a valid relationship to the learner.'),
    body('relationshipOther').optional().trim().isLength({ max: 100 }),
    body('dateOfBirth').optional({ checkFalsy: true }).isISO8601({ strict: true }).withMessage('Enter a valid date of birth.')
      .bail().custom((value) => isValidDateOfBirth(value)).withMessage('Date of birth cannot be in the future.'),
    body('contactNumber').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid learner contact number.'),
    body('residentialAddress').optional().trim().isLength({ max: 500 }).withMessage('Learner address is too long.'),
    body('parentName').optional().trim(),
    body('parentPhone').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid parent/guardian phone number.'),
    body('parentAlternativePhone').optional().trim().notEmpty().withMessage('WhatsApp number is required.')
      .bail().matches(PHONE_PATTERN).withMessage('Invalid WhatsApp number.'),
    body('parentEmail').optional({ checkFalsy: true }).isEmail().withMessage('Invalid parent/guardian email address.'),
    body('parentAddress').optional().trim().isLength({ max: 500 }).withMessage('Parent/guardian address is too long.'),
    body('emergencyContactName').optional().trim().isLength({ max: 200 }),
    body('emergencyContactNumber').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid emergency contact number.'),
    body('alternativeEmergencyContactNumber').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid alternative emergency contact number.'),
    body('emergencyContact').optional({ checkFalsy: true }).matches(PHONE_PATTERN).withMessage('Invalid emergency contact number.'),
    body('gender').optional().trim().isIn(['Male', 'Female']).withMessage('Gender must be Male or Female.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      const learner = await prisma.learner.findUnique({ where: { id: req.params.id } });
      if (!learner) {
        res.status(404).json({ success: false, message: 'Learner not found.' });
        return;
      }

      assertOwnerOrAdmin(req.user!, learner.userId);

      const {
        fullName,
        dateOfBirth,
        contactNumber,
        residentialAddress,
        gradeId,
        schoolName,
        relationship,
        relationshipOther,
        emergencyContactName,
        emergencyContactNumber,
        alternativeEmergencyContactNumber,
        emergencyContact,
        parentName,
        parentPhone,
        parentAlternativePhone,
        parentEmail,
        parentAddress,
        notes,
        gender,
        academicYear,
      } = req.body as Record<string, string | undefined>;

      if (gradeId) {
        const grade = await prisma.grade.findUnique({ where: { id: gradeId } });
        if (!grade || !grade.isActive) {
          res.status(422).json({ success: false, message: 'Invalid or inactive grade selected.' });
          return;
        }
      }

      const effectiveRelationship = relationship ?? learner.relationship ?? '';
      if (effectiveRelationship === 'other' && !(relationshipOther ?? learner.relationshipOther)?.trim()) {
        res.status(422).json({ success: false, message: 'Specify your relationship to the learner.' });
        return;
      }
      const effectiveWhatsappNumber = parentAlternativePhone ?? learner.parentAlternativePhone;
      if (!effectiveWhatsappNumber?.trim()) {
        res.status(422).json({ success: false, message: 'WhatsApp number is required.' });
        return;
      }

      const account = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: { id: true, fullName: true, accountType: true },
      });
      if (!account) {
        res.status(401).json({ success: false, message: 'Authenticated account is no longer available.' });
        return;
      }
      const normalizedEmergencyNumber = emergencyContactNumber === undefined
        ? emergencyContact === undefined ? undefined : optionalText(emergencyContact)
        : optionalText(emergencyContactNumber);
      if ((account.accountType === 'LEARNER') !== (effectiveRelationship === 'self')) {
        res.status(422).json({ success: false, message: 'Your account type must match your relationship to the learner.' });
        return;
      }
      const updated = await prisma.learner.update({
        where: { id: req.params.id },
        data: {
          fullName: effectiveRelationship === 'self' ? account.fullName : fullName?.trim() || undefined,
          dateOfBirth: dateOfBirth === undefined ? undefined : dateOfBirth ? new Date(dateOfBirth) : null,
          contactNumber: contactNumber === undefined ? undefined : optionalText(contactNumber),
          residentialAddress: residentialAddress === undefined ? undefined : optionalText(residentialAddress),
          gradeId: gradeId ?? undefined,
          schoolName: schoolName === undefined ? undefined : optionalText(schoolName),
          relationship: relationship ?? undefined,
          relationshipOther: relationship === undefined
            ? relationshipOther === undefined ? undefined : optionalText(relationshipOther)
            : effectiveRelationship === 'other'
              ? optionalText(relationshipOther ?? learner.relationshipOther ?? undefined)
              : null,
          emergencyContactName: emergencyContactName === undefined ? undefined : optionalText(emergencyContactName),
          emergencyContactNumber: normalizedEmergencyNumber,
          alternativeEmergencyContactNumber: alternativeEmergencyContactNumber === undefined
            ? undefined
            : optionalText(alternativeEmergencyContactNumber),
          emergencyContact: normalizedEmergencyNumber,
          parentName: parentName === undefined ? undefined : optionalText(parentName),
          parentPhone: parentPhone === undefined ? undefined : optionalText(parentPhone),
          parentAlternativePhone: parentAlternativePhone === undefined ? undefined : optionalText(parentAlternativePhone),
          parentEmail: parentEmail === undefined ? undefined : optionalText(parentEmail),
          parentAddress: parentAddress === undefined ? undefined : optionalText(parentAddress),
          notes: notes === undefined ? undefined : optionalText(notes),
          gender: gender === undefined ? undefined : optionalText(gender),
          academicYear: academicYear === undefined ? undefined : optionalText(academicYear),
        },
        include: { grade: true, nextOfKin: true },
      });

      if (gender !== undefined) {
        const activeRegistrations = await prisma.registration.findMany({
          where: { learnerId: updated.id, status: { notIn: ['CONFIRMED', 'REJECTED', 'CANCELLED'] } },
          include: { programme: true },
        });
        for (const registration of activeRegistrations) {
          if (registration.programme.boardingRequired && !registration.accommodationOverride) {
            await prisma.registration.update({
              where: { id: registration.id },
              data: { accommodation: gender === 'Male' ? 'BOYS_BOARDING' : gender === 'Female' ? 'GIRLS_BOARDING' : null },
            });
          }
        }
      }

      await createAuditLog({
        performedById: account.id,
        action: 'LEARNER_UPDATED',
        entityType: 'Learner',
        entityId: updated.id,
        req,
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/:id/next-of-kin', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const learner = await prisma.learner.findUnique({
      where: { id: req.params.id },
      select: { id: true, userId: true },
    });
    if (!learner) {
      res.status(404).json({ success: false, message: 'Learner not found.' });
      return;
    }
    assertOwnerOrAdmin(req.user!, learner.userId);

    const nextOfKin = await prisma.nextOfKin.findUnique({ where: { learnerId: learner.id } });
    res.json({ success: true, data: nextOfKin });
  } catch (err) {
    next(err);
  }
});

router.put(
  '/:id/next-of-kin',
  requirePermission('learners:write:own'),
  [
    body('fullName').trim().isLength({ min: 2 }).withMessage('Full name is required.'),
    body('relationship').trim().notEmpty().withMessage('Relationship is required.'),
    body('contactNumber').matches(/^[0-9+\s\-().]{7,20}$/).withMessage('Enter a valid contact number.'),
    body('alternateNumber').optional({ checkFalsy: true }).matches(/^[0-9+\s\-().]{7,20}$/).withMessage('Enter a valid alternative contact number.'),
    body('email').optional({ checkFalsy: true }).isEmail().withMessage('Enter a valid email address.'),
    body('residentialAddress').optional().trim().isLength({ max: 500 }).withMessage('Address is too long.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((error) => error.msg) });
        return;
      }

      const learner = await prisma.learner.findUnique({
        where: { id: req.params.id },
        select: { id: true, userId: true },
      });
      if (!learner) {
        res.status(404).json({ success: false, message: 'Learner not found.' });
        return;
      }
      assertOwnerOrAdmin(req.user!, learner.userId);

      const { fullName, relationship, contactNumber, alternateNumber, email, residentialAddress } =
        req.body as Record<string, string>;
      const nextOfKin = await prisma.nextOfKin.upsert({
        where: { learnerId: learner.id },
        create: {
          learnerId: learner.id,
          fullName: fullName.trim(),
          relationship: relationship.trim(),
          contactNumber: contactNumber.trim(),
          alternateNumber: alternateNumber?.trim() || null,
          email: email?.trim() || null,
          residentialAddress: residentialAddress?.trim() || null,
        },
        update: {
          fullName: fullName.trim(),
          relationship: relationship.trim(),
          contactNumber: contactNumber.trim(),
          alternateNumber: alternateNumber?.trim() || null,
          email: email?.trim() || null,
          residentialAddress: residentialAddress?.trim() || null,
        },
      });
      await createAuditLog({
        performedById: req.user!.id,
        action: 'NEXT_OF_KIN_UPDATED',
        entityType: 'Learner',
        entityId: learner.id,
        req,
      });
      res.json({ success: true, data: nextOfKin });
    } catch (err) {
      next(err);
    }
  },
);

router.get('/:id/subjects', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const learner = await prisma.learner.findUnique({
      where: { id: req.params.id },
      include: {
        registrations: {
          where: { status: 'CONFIRMED' },
          include: {
            programme: true,
            subjects: { include: { subject: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!learner) {
      res.status(404).json({ success: false, message: 'Learner not found.' });
      return;
    }
    assertOwnerOrAdmin(req.user!, learner.userId);

    res.json({
      success: true,
      data: learner.registrations.flatMap((registration) =>
        registration.subjects.map(({ subject }) => ({
          subject,
          programme: registration.programme,
          registrationId: registration.id,
          referenceNumber: registration.referenceNumber,
          registrationStatus: registration.status,
          learner: { id: learner.id, fullName: learner.fullName },
        }))),
    });
  } catch (err) {
    next(err);
  }
});

// ─── Admin: GET /learners/all  ────────────────────────────────────────────────
router.get('/admin/all', requirePermission('learners:read:all'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { search, gradeId, page = '1', limit = '20' } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: Record<string, unknown> = {};
    if (gradeId) where.gradeId = gradeId;
    if (search) {
      where.OR = [
        { fullName: { contains: search, mode: 'insensitive' } },
        { schoolName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [learners, total] = await Promise.all([
      prisma.learner.findMany({
        where,
        include: { grade: true, user: { select: { id: true, fullName: true, email: true } } },
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.learner.count({ where }),
    ]);

    res.json({ success: true, data: { learners, total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (err) {
    next(err);
  }
});

export default router;
