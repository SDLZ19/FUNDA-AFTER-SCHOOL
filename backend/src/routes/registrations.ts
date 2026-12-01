import { Router, Response, NextFunction, Request } from 'express';
import { body, validationResult } from 'express-validator';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { generateRegistrationReference } from '../utils/referenceGenerator';
import { createAuditLog } from '../utils/auditLogger';
import { createNotification, notifyAdmins } from '../utils/notificationService';
import { VALID_REGISTRATION_TRANSITIONS } from '../types';
import { isValidRegistrationTransition } from '../types';
import { AuthRequest } from '../types';
import { Prisma, RegistrationStatus } from '@prisma/client';
import { assertOwnerOrAdmin, can } from '../auth/permissions';
import { centsToRands, getRegistrationFeeCents, randsToCents } from '../services/registrationFee';
import { createError } from '../middleware/errorHandler';
import { uploadProof } from '../middleware/upload';
import { submitPaymentProof, removeUploadedFile } from '../services/paymentProof';
import fs from 'fs';
import path from 'path';
import { uploadResults, validateResultsSignature, RESULTS_UPLOAD_DIR } from '../middleware/resultsUpload';
import { sendMail } from '../utils/mailer';

const router = Router();
router.use(requireAuth, requirePermission('registrations:read:own'));

// ─── Helper: ownership check ──────────────────────────────────────────────────
async function getRegistrationWithOwnership(
  registrationId: string,
  userId: string,
  isAdminUser: boolean,
) {
  const reg = await prisma.registration.findUnique({
    where: { id: registrationId },
    include: {
      learner: { include: { grade: true } },
      programme: true,
      subjects: { include: { subject: true } },
      payments: { include: { proofs: { orderBy: { createdAt: 'desc' } } } },
      resultsDocument: true,
    },
  });
  if (!reg) return null;
  if (!isAdminUser && (reg.learner.userId !== userId || reg.status === 'CANCELLED')) return null;
  return reg;
}

// ─── GET /registrations  ──────────────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const { status, programmeId, search, page = '1', limit = '20' } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (programmeId) where.programmeId = programmeId;
    if (search?.trim()) {
      where.OR = [
        { referenceNumber: { contains: search.trim(), mode: 'insensitive' } },
        { learner: { fullName: { contains: search.trim(), mode: 'insensitive' } } },
      ];
    }

    // Learners see only their own registrations (via their profiles)
    if (!can(user.role, 'registrations:read:all')) {
      const learnerIds = await prisma.learner.findMany({
        where: { userId: user.id },
        select: { id: true },
      });
      where.learnerId = { in: learnerIds.map((l) => l.id) };
      where.NOT = { status: 'CANCELLED' };
    }

    const [registrations, total] = await Promise.all([
      prisma.registration.findMany({
        where,
        include: {
          learner: { include: { grade: true } },
          programme: true,
          subjects: { include: { subject: true } },
          payments: {
            select: {
              id: true,
              type: true,
              status: true,
              amountDue: true,
              proofs: {
                select: {
                  id: true,
                  amountClaimed: true,
                  status: true,
                  rejectionReason: true,
                  createdAt: true,
                },
              },
            },
          },
        },
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'desc' },
      }),
      prisma.registration.count({ where }),
    ]);

    res.json({ success: true, data: { registrations, total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (err) {
    next(err);
  }
});

// ─── POST /registrations  ─────────────────────────────────────────────────────
router.post(
  '/',
  requirePermission('registrations:create:own'),
  (req: Request, res: Response, next: NextFunction) => {
    uploadResults(req, res, (error) => {
      if (error) {
        res.status(422).json({ success: false, message: error.message });
        return;
      }
      next();
    });
  },
  [
    body('learnerId').notEmpty().withMessage('Learner is required.'),
    body('programmeId').notEmpty().withMessage('Programme is required.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }
      const submittedLearnerId = String((req.body as { learnerId?: string }).learnerId ?? '');
      const submittedLearner = submittedLearnerId
        ? await prisma.learner.findUnique({ where: { id: submittedLearnerId } })
        : null;
      if (submittedLearner) {
        assertOwnerOrAdmin(req.user!, submittedLearner.userId);
      }
      if (!req.file) {
        res.status(400).json({ success: false, message: 'A certified results document is required to submit registration.' });
        return;
      }
      if (!validateResultsSignature(req.file)) {
        fs.unlinkSync(req.file.path);
        res.status(422).json({ success: false, message: 'The results document content does not match a valid PDF, JPG, or PNG file.' });
        return;
      }

      const { learnerId, programmeId } = req.body as {
        learnerId: string;
        programmeId: string;
      };

      // Verify learner belongs to current user
      const learner = await prisma.learner.findUnique({ where: { id: learnerId } });
      if (!learner) {
        res.status(404).json({ success: false, message: 'Learner not found.' });
        return;
      }
      assertOwnerOrAdmin(req.user!, learner.userId);

      // Verify programme exists and is active
      const programme = await prisma.programme.findUnique({
        where: { id: programmeId },
        include: { grades: { select: { gradeId: true } } },
      });
      if (!programme || programme.status !== 'ACTIVE') {
        res.status(422).json({ success: false, message: 'Selected programme is not available.' });
        return;
      }

      if (programme.boardingRequired && !['Male', 'Female'].includes(learner.gender ?? '')) {
        fs.unlinkSync(req.file!.path);
        res.status(422).json({ success: false, message: 'Complete the learner profile with Male or Female gender before registering for a boarding programme.' });
        return;
      }
      const accommodation = programme.boardingRequired
        ? learner.gender === 'Male' ? 'BOYS_BOARDING' : 'GIRLS_BOARDING'
        : null;
      const academicYear = programme.academicYear ?? String(new Date().getFullYear());

      // Check for duplicate active registration
      const existing = await prisma.registration.findFirst({
        where: {
          learnerId,
          programmeId,
          academicYear,
          intakeName: programme.intakeName,
          status: { notIn: ['CANCELLED', 'DECLINED'] },
        },
      });
      if (existing) {
        res.status(409).json({ success: false, message: 'This learner is already registered for this programme.' });
        return;
      }

      const referenceNumber = generateRegistrationReference();
      const registrationFeeCents = getRegistrationFeeCents(
        programme.registrationFee?.toString(),
      );
      const account = await prisma.user.findUnique({
        where: { id: learner.userId },
        select: { id: true, accountType: true },
      });
      if (!account) {
        res.status(401).json({ success: false, message: 'Authenticated account is no longer available.' });
        return;
      }
      const registrationFeeConfigured = registrationFeeCents > 0;

      let registration;
      try {
        registration = await prisma.$transaction(async (tx) => {
          const duplicate = await tx.registration.findFirst({
            where: {
              learnerId,
              programmeId,
              academicYear,
              intakeName: programme.intakeName,
              status: { notIn: ['CANCELLED', 'DECLINED'] },
            },
          });
          if (duplicate) {
            throw createError('This learner is already registered for this programme.', 409);
          }
          const reg = await tx.registration.create({
            data: {
              referenceNumber,
              learnerId,
              programmeId,
              academicYear,
              intakeName: programme.intakeName,
              programmeNameSnapshot: programme.name,
              accountHolderRoleSnapshot: account.accountType,
              status: registrationFeeConfigured ? 'REGISTRATION_FEE_PENDING' : 'CONFIRMED',
              submittedAt: new Date(),
              programmeFeeSnapshot: programme.fee,
              registrationFeeSnapshot: centsToRands(registrationFeeCents),
              registrationFeeCents,
              discountAmountSnapshot: 0,
              accommodation,
              totalAmountSnapshot: centsToRands(
                randsToCents(String(programme.fee), 'Programme fee') + registrationFeeCents,
              ),
            },
          });

          if (registrationFeeConfigured) {
            await tx.payment.create({
              data: {
                registrationId: reg.id,
                ownerId: learner.userId,
                type: 'REGISTRATION_FEE',
                amountCents: registrationFeeCents,
                amountDue: centsToRands(registrationFeeCents),
                paymentReference: referenceNumber,
                status: 'NOT_PAID',
              },
            });
          }
          await tx.resultsDocument.create({
            data: {
              registrationId: reg.id,
              storedFilename: path.basename(req.file!.path),
              originalName: req.file!.originalname,
              mimeType: req.file!.mimetype,
              fileSizeBytes: req.file!.size,
              uploadedById: req.user!.id,
              reviewStatus: 'PENDING_REVIEW',
            },
          });

          return reg;
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          const concurrentDuplicate = await prisma.registration.findFirst({
            where: {
              learnerId,
              programmeId,
              academicYear,
              intakeName: programme.intakeName,
              status: { notIn: ['CANCELLED', 'DECLINED'] },
            },
            select: { id: true },
          });
          if (concurrentDuplicate) {
            throw createError('This learner is already registered for this programme.', 409);
          }
        }
        throw error;
      }

      await notifyAdmins({
        type: 'REGISTRATION_SUBMITTED',
        title: 'Registration Submitted',
        message: `Registration for ${learner.fullName} - ${programme.name} submitted with a certified results document attached. Reference: ${referenceNumber}`,
        link: `/admin/registrations/${registration.id}`,
        entityType: 'Registration',
        entityId: registration.id,
        dedupeKey: `registration-submitted:${registration.id}`,
      });
      await createAuditLog({ performedById: req.user!.id, action: 'REGISTRATION_CREATED', entityType: 'Registration', entityId: registration.id, req });

      const full = await prisma.registration.findUnique({
        where: { id: registration.id },
        include: {
          learner: { include: { grade: true } },
          programme: true,
          subjects: { include: { subject: true } },
          payments: true,
        },
      });

      res.status(201).json({ success: true, data: full });
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  '/:id/subjects',
  requirePermission('subjects:select:own'),
  [
    body('subjectIds').isArray().withMessage('Selected subjects must be a list.'),
    body('subjectIds.*').isString().notEmpty().withMessage('Every selected subject must be valid.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((error) => error.msg) });
        return;
      }

      const registration = await prisma.registration.findUnique({
        where: { id: req.params.id },
        include: { learner: true, programme: true, subjects: true, payments: true },
      });
      if (!registration) {
        res.status(404).json({ success: false, message: 'Registration not found.' });
        return;
      }
      assertOwnerOrAdmin(req.user!, registration.learner.userId);
      res.status(409).json({ success: false, message: 'Subject and package selection are not part of registration.' });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/:id/registration-fee/proof',
  requirePermission('payments:proof:upload:own'),
  (req: Request, res: Response, next: NextFunction) => {
    uploadProof(req, res, (error) => {
      if (error) {
        res.status(422).json({ success: false, message: error.message });
        return;
      }
      next();
    });
  },
  [
    body('payerName').trim().isLength({ min: 2 }).withMessage('Payer name is required.'),
    body('amountClaimed').isDecimal({ decimal_digits: '0,2' }).withMessage('Valid amount is required.'),
    body('transferDate').isISO8601().withMessage('Valid transfer date is required.'),
    body('notes').optional().trim().isLength({ max: 1000 }).withMessage('Payment notes are too long.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    let proofSaved = false;
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        if (req.file) removeUploadedFile(req.file.path);
        res.status(422).json({ success: false, errors: errors.array().map((error) => error.msg) });
        return;
      }
      if (!req.file) {
        res.status(422).json({ success: false, message: 'Proof of payment file is required.' });
        return;
      }

      const registration = await prisma.registration.findUnique({
        where: { id: req.params.id },
        include: { learner: true, payments: true },
      });
      if (!registration) {
        removeUploadedFile(req.file.path);
        res.status(404).json({ success: false, message: 'Registration not found.' });
        return;
      }
      const payment = registration.payments.find((item) => item.type === 'REGISTRATION_FEE');
      if (!payment) {
        removeUploadedFile(req.file.path);
        res.status(404).json({ success: false, message: 'Registration fee payment not found.' });
        return;
      }

      const { payerName, amountClaimed, transferDate, notes } = req.body as {
        payerName: string;
        amountClaimed: string;
        transferDate: string;
        notes?: string;
      };
      const result = await submitPaymentProof({
        paymentId: payment.id,
        user: req.user!,
        file: req.file,
        payerName,
        amountClaimed,
        transferDate,
        notes,
      });
      proofSaved = true;
      await notifyAdmins({
        type: 'PROOF_RECEIVED',
        title: 'Registration Fee Proof Received',
        message: `Registration fee proof uploaded for ${result.registration.referenceNumber} and awaiting verification.`,
        link: `/admin/payment-verification?paymentId=${result.payment.id}`,
        entityType: 'PaymentProof',
        entityId: result.proof.id,
        dedupeKey: `registration-fee-proof:${result.proof.id}`,
      });
      await createAuditLog({
        performedById: req.user!.id,
        action: 'REGISTRATION_FEE_PROOF_UPLOADED',
        entityType: 'PaymentProof',
        entityId: result.proof.id,
        req,
      });
      res.status(201).json({ success: true, data: result.proof });
    } catch (error) {
      if (!proofSaved && req.file) removeUploadedFile(req.file.path);
      next(error);
    }
  },
);

router.post(
  '/:id/registration-fee/waive',
  requirePermission('payments:verify'),
  [body('reason').trim().isLength({ min: 5, max: 1000 }).withMessage('A waiver reason is required.')],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((error) => error.msg) });
        return;
      }
      const registration = await prisma.registration.findUnique({
        where: { id: req.params.id },
        include: { learner: true, payments: true },
      });
      if (!registration) {
        res.status(404).json({ success: false, message: 'Registration not found.' });
        return;
      }
      if (registration.status !== 'REGISTRATION_FEE_PENDING') {
        res.status(409).json({ success: false, message: 'Only a pending registration fee can be waived.' });
        return;
      }
      const payment = registration.payments.find((item) => item.type === 'REGISTRATION_FEE');
      if (!payment || !['NOT_PAID', 'PROOF_REJECTED'].includes(payment.status)) {
        res.status(409).json({ success: false, message: 'The registration fee cannot be waived in its current state.' });
        return;
      }
      if (!isValidRegistrationTransition(registration.status, 'CONFIRMED')) {
        res.status(409).json({ success: false, message: 'Invalid registration state transition.' });
        return;
      }

      const reason = (req.body as { reason: string }).reason.trim();
      await prisma.$transaction(async (tx) => {
        const paymentUpdate = await tx.payment.updateMany({
          where: { id: payment.id, status: payment.status },
          data: {
            status: 'PAYMENT_CONFIRMED',
            confirmedAt: new Date(),
            verifiedAt: new Date(),
            reviewedById: req.user!.id,
            reviewNote: `Waived: ${reason}`,
            rejectionReason: null,
          },
        });
        if (paymentUpdate.count !== 1) {
          throw createError('Registration fee changed while it was being waived.', 409);
        }
        const registrationUpdate = await tx.registration.updateMany({
          where: { id: registration.id, status: 'REGISTRATION_FEE_PENDING' },
          data: { status: 'CONFIRMED', decidedAt: new Date() },
        });
        if (registrationUpdate.count !== 1) {
          throw createError('Registration state changed while the fee was being waived.', 409);
        }
      });
      await createAuditLog({
        performedById: req.user!.id,
        action: 'REGISTRATION_FEE_WAIVED',
        entityType: 'Registration',
        entityId: registration.id,
        details: { reason },
        req,
      });
      await createNotification(
        registration.learner.userId,
        'PAYMENT_CONFIRMED',
        'Registration Fee Waived',
        `The registration fee was waived and your registration is confirmed. Reason: ${reason}`,
        registration.id,
      );
      await createNotification(
        registration.learner.userId,
        'REGISTRATION_ACCEPTED',
        'Registration Confirmed',
        'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.',
        registration.id,
      );
      res.json({ success: true, message: 'Registration fee waived.' });
    } catch (error) {
      next(error);
    }
  },
);

// ─── GET /registrations/:id ───────────────────────────────────────────────────
router.get('/results/:documentId/download', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const document = await prisma.resultsDocument.findUnique({
      where: { id: req.params.documentId },
      include: { registration: { include: { learner: true } } },
    });
    if (!document) {
      res.status(404).json({ success: false, message: 'Results document not found.' });
      return;
    }
    assertOwnerOrAdmin(req.user!, document.registration.learner.userId);
    const filePath = path.join(RESULTS_UPLOAD_DIR, document.storedFilename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, message: 'Results document file not found.' });
      return;
    }
    res.setHeader('Content-Type', document.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.attachment(document.originalName);
    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

router.post('/:id/results', requirePermission('registrations:create:own'), (req: Request, res: Response, next: NextFunction) => {
  uploadResults(req, res, (error) => {
    if (error) {
      res.status(422).json({ success: false, message: error.message });
      return;
    }
    next();
  });
}, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const registration = await prisma.registration.findUnique({
      where: { id: req.params.id },
      include: { learner: true, programme: true, resultsDocument: true },
    });
    if (!registration) {
      if (req.file) fs.unlinkSync(req.file.path);
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }
    assertOwnerOrAdmin(req.user!, registration.learner.userId);
    if (
      ['CONFIRMED', 'REJECTED', 'CANCELLED'].includes(registration.status) &&
      registration.resultsDocument?.reviewStatus !== 'REJECTED'
    ) {
      if (req.file) fs.unlinkSync(req.file.path);
      res.status(409).json({ success: false, message: 'The results document can only be replaced before confirmation or rejection.' });
      return;
    }
    if (!req.file || !validateResultsSignature(req.file)) {
      if (req.file) fs.unlinkSync(req.file.path);
      res.status(422).json({ success: false, message: 'Upload a valid PDF, JPG, or PNG results document.' });
      return;
    }
    const existing = await prisma.resultsDocument.findUnique({ where: { registrationId: registration.id } });
    if (existing) {
      const oldPath = path.join(RESULTS_UPLOAD_DIR, existing.storedFilename);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      await prisma.resultsDocument.update({
        where: { id: existing.id },
        data: {
          storedFilename: path.basename(req.file.path),
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          fileSizeBytes: req.file.size,
          uploadedById: req.user!.id,
          reviewStatus: 'PENDING_REVIEW',
          reviewFeedback: null,
          reviewedById: null,
          reviewedAt: null,
        },
      });
    } else {
      await prisma.resultsDocument.create({
        data: {
          registrationId: registration.id,
          storedFilename: path.basename(req.file.path),
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          fileSizeBytes: req.file.size,
          uploadedById: req.user!.id,
          reviewStatus: 'PENDING_REVIEW',
        },
      });
    }
    await notifyAdmins({
      type: 'REGISTRATION_SUBMITTED',
      title: 'Results Document Replaced',
      message: `A certified results document was replaced for registration ${registration.referenceNumber}.`,
      link: `/admin/registrations/${registration.id}`,
      entityType: 'Registration',
      entityId: registration.id,
      dedupeKey: `results-replaced:${registration.id}:${Date.now()}`,
    });
    res.json({ success: true, message: 'Results document replaced.' });
  } catch (error) {
    if (req.file) fs.unlinkSync(req.file.path);
    next(error);
  }
});

router.patch('/:id/results/review', requirePermission('registrations:review'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { decision, feedback } = req.body as { decision?: string; feedback?: string };
    if (!['ACCEPTED', 'REJECTED'].includes(decision ?? '')) {
      res.status(422).json({ success: false, message: 'Decision must be ACCEPTED or REJECTED.' });
      return;
    }

    const trimmedFeedback = feedback?.trim() ?? '';
    if (decision === 'REJECTED' && !trimmedFeedback) {
      res.status(422).json({ success: false, message: 'A rejection message is required.' });
      return;
    }

    const registration = await prisma.registration.findUnique({
      where: { id: req.params.id },
      include: { learner: true, resultsDocument: true },
    });
    if (!registration) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }
    if (!registration.resultsDocument) {
      res.status(404).json({ success: false, message: 'Results document not found.' });
      return;
    }
    if (registration.resultsDocument.reviewStatus !== 'PENDING_REVIEW') {
      res.status(409).json({ success: false, message: 'This results document has already been reviewed.' });
      return;
    }

    const reviewedAt = new Date();
    const updatedCount = await prisma.resultsDocument.updateMany({
      where: { id: registration.resultsDocument.id, reviewStatus: 'PENDING_REVIEW' },
      data: {
        reviewStatus: decision,
        reviewFeedback: trimmedFeedback || null,
        reviewedById: req.user!.id,
        reviewedAt,
      },
    });
    if (updatedCount.count !== 1) {
      res.status(409).json({ success: false, message: 'This results document was reviewed by another administrator. Refresh and try again.' });
      return;
    }

    const updatedDocument = await prisma.resultsDocument.findUnique({
      where: { id: registration.resultsDocument.id },
    });
    const accepted = decision === 'ACCEPTED';
    const message = accepted
      ? `Your results document for registration ${registration.referenceNumber} was accepted.${trimmedFeedback ? ` Message from the administrator: ${trimmedFeedback}` : ''}`
      : `Your results document for registration ${registration.referenceNumber} was rejected. Message from the administrator: ${trimmedFeedback}`;
    await createNotification(
      registration.learner.userId,
      'GENERAL',
      accepted ? 'Results document accepted' : 'Results document rejected',
      message,
      registration.id,
    );
    await createAuditLog({
      performedById: req.user!.id,
      action: `RESULTS_DOCUMENT_${decision}`,
      entityType: 'ResultsDocument',
      entityId: registration.resultsDocument.id,
      details: { registrationId: registration.id, feedback: trimmedFeedback || null },
      req,
    });

    res.json({ success: true, data: updatedDocument });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/accommodation', requirePermission('registrations:review'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const accommodation = (req.body as { accommodation?: string }).accommodation;
    if (!['BOYS_BOARDING', 'GIRLS_BOARDING'].includes(accommodation ?? '')) {
      res.status(422).json({ success: false, message: 'Accommodation must be BOYS_BOARDING or GIRLS_BOARDING.' });
      return;
    }
    const registration = await prisma.registration.findUnique({
      where: { id: req.params.id },
      include: { programme: true },
    });
    if (!registration) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }
    if (!registration.programme.boardingRequired) {
      res.status(409).json({ success: false, message: 'Accommodation overrides are only available for boarding programmes.' });
      return;
    }
    if (registration.status === 'CONFIRMED') {
      res.status(409).json({ success: false, message: 'Accommodation cannot be changed after confirmation.' });
      return;
    }
    const updated = await prisma.registration.update({
      where: { id: registration.id },
      data: { accommodation: accommodation as 'BOYS_BOARDING' | 'GIRLS_BOARDING', accommodationOverride: true },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const reg = await getRegistrationWithOwnership(
      req.params.id,
      req.user!.id,
      can(req.user!.role, 'registrations:read:all'),
    );
    if (!reg) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }
    res.json({ success: true, data: reg });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /registrations/:id/status  (admin only) ───────────────────────────
router.patch('/:id/status', requirePermission('registrations:review'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, adminFeedback, rejectionReason } = req.body as { status: string; adminFeedback?: string; rejectionReason?: string };

    const reg = await prisma.registration.findUnique({
      where: { id: req.params.id },
      include: { learner: { include: { user: true } }, programme: true },
    });
    if (!reg) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }

    const allowed = VALID_REGISTRATION_TRANSITIONS[reg.status] ?? [];
    if (!allowed.includes(status)) {
      res.status(409).json({ success: false, message: `Cannot transition from ${reg.status} to ${status}.` });
      return;
    }
    if (status === 'REJECTED' && !rejectionReason?.trim()) {
      res.status(422).json({ success: false, message: 'A rejection reason is required.' });
      return;
    }
    if (status === 'CONFIRMED' && reg.status !== 'CONFIRMED') {
      const verifiedRegistrationFee = await prisma.payment.findFirst({
        where: {
          registrationId: reg.id,
          type: 'REGISTRATION_FEE',
          status: 'PAYMENT_CONFIRMED',
        },
        select: { id: true },
      });
      if (!verifiedRegistrationFee) {
        res.status(409).json({ success: false, message: 'Verify the registration fee before confirming this registration.' });
        return;
      }
    }

    const updated = await prisma.registration.update({
      where: { id: req.params.id },
      data: {
        status: status as RegistrationStatus,
        adminFeedback: adminFeedback ?? null,
        rejectionReason: status === 'REJECTED' ? rejectionReason!.trim() : null,
        rejectedById: status === 'REJECTED' ? req.user!.id : null,
        rejectedAt: status === 'REJECTED' ? new Date() : null,
        reviewedAt: ['UNDER_REVIEW'].includes(status) ? new Date() : undefined,
        decidedAt: ['ACCEPTED', 'DECLINED', 'REJECTED', 'CANCELLED'].includes(status) ? new Date() : undefined,
      },
    });

    // Notify learner's parent/guardian
    const notifType = status === 'ACCEPTED' ? 'REGISTRATION_ACCEPTED' : status === 'DECLINED' ? 'REGISTRATION_DECLINED' : 'GENERAL';
    await createNotification(
      reg.learner.userId,
      notifType,
      `Registration ${status.replace('_', ' ')}`,
      `Your registration (${reg.referenceNumber}) has been updated to: ${status}${adminFeedback ? '. Note: ' + adminFeedback : ''}`,
      reg.id,
    );
    if (status === 'CONFIRMED' && reg.learner.user.email) {
      await sendMail({
        to: reg.learner.user.email,
        subject: 'Registration confirmed',
        text: 'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.',
        html: '<p>Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.</p>',
      });
    }
    if (status === 'REJECTED' && reg.learner.user.email) {
      await sendMail({
        to: reg.learner.user.email,
        subject: 'Registration update',
        text: `Your registration was rejected. Reason: ${rejectionReason!.trim()}`,
        html: `<p>Your registration was rejected.</p><p>Reason: ${rejectionReason!.trim()}</p>`,
      });
    }

    await createAuditLog({ performedById: req.user!.id, action: 'REGISTRATION_STATUS_CHANGED', entityType: 'Registration', entityId: reg.id, details: { from: reg.status, to: status }, req });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /registrations/:id (cancel by owner) ─────────────────────────────
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const reg = await getRegistrationWithOwnership(
      req.params.id,
      req.user!.id,
      can(req.user!.role, 'registrations:read:all'),
    );
    if (!reg) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }

    const allowed = VALID_REGISTRATION_TRANSITIONS[reg.status] ?? [];
    if (!allowed.includes('CANCELLED')) {
      res.status(409).json({ success: false, message: 'This registration cannot be cancelled.' });
      return;
    }

    const cancelled = await prisma.registration.updateMany({
      where: { id: req.params.id, status: reg.status },
      data: { status: 'CANCELLED' },
    });
    if (cancelled.count !== 1) {
      res.status(409).json({ success: false, message: 'Registration state changed before cancellation. Please refresh and try again.' });
      return;
    }
    res.json({ success: true, message: 'Registration cancelled.' });
  } catch (err) {
    next(err);
  }
});

export default router;
