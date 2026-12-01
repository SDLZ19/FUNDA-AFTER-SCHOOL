import { Router, Response, NextFunction, Request } from 'express';
import { body, validationResult } from 'express-validator';
import path from 'path';
import fs from 'fs';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { uploadProof, UPLOAD_DIR } from '../middleware/upload';
import { createAuditLog } from '../utils/auditLogger';
import { createNotification, notifyAdmins } from '../utils/notificationService';
import { AuthRequest } from '../types';
import { PaymentStatus } from '@prisma/client';
import type { Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler';
import { assertOwnerOrAdmin } from '../auth/permissions';
import { isValidRegistrationTransition } from '../types';
import { removeUploadedFile, submitPaymentProof } from '../services/paymentProof';
import { sendMail } from '../utils/mailer';

const router = Router();
router.use(requireAuth, requirePermission('payments:read:own'));

router.get('/registrations/:registrationId/instructions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (req.query.type === 'PACKAGE') {
      res.status(409).json({ success: false, message: 'Package payments are not part of registration.' });
      return;
    }
    const requestedType = 'REGISTRATION_FEE';
    const registration = await prisma.registration.findUnique({
      where: { id: req.params.registrationId },
      include: {
        learner: true,
        programme: true,
        subjects: { include: { subject: true } },
        payments: {
          where: { type: requestedType },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!registration) {
      res.status(404).json({ success: false, message: 'Registration not found.' });
      return;
    }

    assertOwnerOrAdmin(req.user!, registration.learner.userId);
    if (registration.status === 'CANCELLED') {
      res.status(409).json({ success: false, message: 'This registration has been cancelled. No payment is due.' });
      return;
    }

    const bankDetails = await prisma.bankDetails.findFirst({
      where: { isActive: true },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({
      success: true,
      data: {
        registration,
        payment: registration.payments[0] ?? null,
        bankDetails,
        paymentReference: registration.referenceNumber,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── POST /payments/:paymentId/proofs  (upload proof of payment) ──────────────
router.post(
  '/:paymentId/proofs',
  requirePermission('payments:proof:upload:own'),
  (req: Request, res: Response, next: NextFunction) => {
    uploadProof(req, res, (err) => {
      if (err) {
        res.status(422).json({ success: false, message: err.message });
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
        // Clean up uploaded file if validation fails
        if (req.file) removeUploadedFile(req.file.path);
        res.status(422).json({ success: false, errors: errors.array().map((e) => e.msg) });
        return;
      }

      if (!req.file) {
        res.status(422).json({ success: false, message: 'Proof of payment file is required.' });
        return;
      }

      const { payerName, amountClaimed, transferDate, notes } = req.body as {
        payerName: string;
        amountClaimed: string;
        transferDate: string;
        notes?: string;
      };

      const result = await submitPaymentProof({
        paymentId: req.params.paymentId,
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
        title: 'Proof of Payment Received',
        message: `${result.payment.type === 'REGISTRATION_FEE' ? 'Registration fee' : 'Package'} payment proof uploaded for ${result.registration.referenceNumber} and awaiting verification.`,
        link: `/admin/payment-verification?paymentId=${result.payment.id}`,
        entityType: 'PaymentProof',
        entityId: result.proof.id,
        dedupeKey: `payment-proof:${result.proof.id}`,
      });
      await createAuditLog({ performedById: req.user!.id, action: 'PROOF_UPLOADED', entityType: 'PaymentProof', entityId: result.proof.id, details: { type: result.payment.type }, req });

      res.status(201).json({ success: true, data: result.proof, message: 'Proof of payment uploaded. An administrator will review it shortly.' });
    } catch (err) {
      if (!proofSaved && req.file) removeUploadedFile(req.file.path);
      next(err);
    }
  },
);

// ─── GET /payments/:paymentId/proofs  ─────────────────────────────────────────
router.get('/:paymentId', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: req.params.paymentId },
      include: {
        registration: {
          include: {
            learner: true,
            programme: true,
            subjects: { include: { subject: true } },
          },
        },
      },
    });
    if (!payment) {
      res.status(404).json({ success: false, message: 'Payment record not found.' });
      return;
    }
    assertOwnerOrAdmin(req.user!, payment.registration.learner.userId);
    res.json({ success: true, data: payment });
  } catch (err) {
    next(err);
  }
});

router.get('/:paymentId/proofs', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: req.params.paymentId },
      include: { registration: { include: { learner: true } } },
    });

    if (!payment) {
      res.status(404).json({ success: false, message: 'Payment record not found.' });
      return;
    }

    assertOwnerOrAdmin(req.user!, payment.registration.learner.userId);

    const proofs = await prisma.paymentProof.findMany({
      where: { paymentId: req.params.paymentId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, originalName: true, mimeType: true, fileSizeBytes: true,
        payerName: true, amountClaimed: true, transferDate: true,
        status: true, rejectionReason: true, reviewedAt: true, createdAt: true,
      },
    });

    res.json({ success: true, data: proofs });
  } catch (err) {
    next(err);
  }
});

// ─── GET /payments/proofs/:proofId/download  (secure file serving) ─────────────
router.get('/proofs/:proofId/download', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const proof = await prisma.paymentProof.findUnique({
      where: { id: req.params.proofId },
      include: { registration: { include: { learner: true } } },
    });

    if (!proof) {
      res.status(404).json({ success: false, message: 'Document not found.' });
      return;
    }

    // Ownership check
    assertOwnerOrAdmin(req.user!, proof.registration.learner.userId);

    const filePath = path.join(UPLOAD_DIR, proof.storedFilename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, message: 'File not found on server.' });
      return;
    }

    res.setHeader('Content-Type', proof.mimeType);
    res.attachment(path.basename(proof.originalName));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /payments/proofs/:proofId/review  (admin only) ────────────────────
router.patch('/proofs/:proofId/review', requirePermission('payments:verify'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { decision, rejectionReason } = req.body as { decision: 'CONFIRM' | 'REJECT' | 'REQUEST_RESUBMIT'; rejectionReason?: string };

    if (!['CONFIRM', 'REJECT', 'REQUEST_RESUBMIT'].includes(decision)) {
      res.status(422).json({ success: false, message: 'Invalid decision.' });
      return;
    }

    if (decision !== 'CONFIRM' && !rejectionReason?.trim()) {
      res.status(422).json({ success: false, message: 'A reason is required when rejecting proof or requesting a replacement.' });
      return;
    }

    const proof = await prisma.paymentProof.findUnique({
      where: { id: req.params.proofId },
      include: { payment: true, registration: { include: { learner: { include: { user: true } }, programme: true } } },
    });

    if (!proof) {
      res.status(404).json({ success: false, message: 'Proof of payment not found.' });
      return;
    }

    const newProofStatus: PaymentStatus = decision === 'CONFIRM' ? 'PAYMENT_CONFIRMED' : 'PROOF_REJECTED';
    const newPaymentStatus: PaymentStatus = decision === 'CONFIRM' ? 'PAYMENT_CONFIRMED' : 'PROOF_REJECTED';

    if (proof.status !== 'PROOF_SUBMITTED' && proof.status !== 'UNDER_VERIFICATION') {
      res.status(409).json({ success: false, message: 'This proof has already been reviewed.' });
      return;
    }
    if (!proof.paymentId || !proof.payment) {
      res.status(409).json({ success: false, message: 'This proof is not linked to a payment record.' });
      return;
    }
    if (proof.payment.type === 'PACKAGE') {
      res.status(409).json({ success: false, message: 'Package payments are not part of registration.' });
      return;
    }
    if (proof.registration.status === 'CANCELLED') {
      res.status(409).json({ success: false, message: 'This registration has been cancelled. Its payment cannot be reviewed.' });
      return;
    }
    const reviewedPayment = proof.payment;
    const reviewedPaymentId = proof.paymentId;
    const nextRegistrationStatus = decision === 'CONFIRM' ? 'CONFIRMED' : 'REGISTRATION_FEE_PENDING';
    if (!isValidRegistrationTransition(proof.registration.status, nextRegistrationStatus)) {
      res.status(409).json({ success: false, message: 'This payment cannot be reviewed in the registration’s current state.' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      const proofUpdate = await tx.paymentProof.updateMany({
        where: { id: proof.id, status: proof.status },
        data: {
          status: newProofStatus,
          rejectionReason: rejectionReason ?? null,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });
      if (proofUpdate.count !== 1) {
        throw createError('Proof status changed while it was being reviewed.', 409);
      }

      const paymentUpdate = await tx.payment.updateMany({
        where: {
          id: reviewedPaymentId,
          status: { in: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION'] },
        },
        data: {
          status: newPaymentStatus,
          confirmedAt: decision === 'CONFIRM' ? new Date() : null,
          verifiedAt: decision === 'CONFIRM' ? new Date() : null,
          reviewedById: req.user!.id,
          reviewNote: rejectionReason ?? null,
          rejectionReason: decision === 'CONFIRM' ? null : rejectionReason,
        },
      });
      if (paymentUpdate.count !== 1) {
        throw createError('Payment has already been reviewed or is not awaiting verification.', 409);
      }

      const registrationUpdate = await tx.registration.updateMany({
        where: { id: proof.registrationId, status: proof.registration.status },
        data: decision === 'CONFIRM'
          ? { status: nextRegistrationStatus, decidedAt: reviewedPayment.type === 'PACKAGE' ? new Date() : null }
          : { status: nextRegistrationStatus, decidedAt: null },
      });
      if (registrationUpdate.count !== 1) {
        throw createError('Registration state changed while the payment was being reviewed.', 409);
      }
    });

    const userId = proof.registration.learner.userId;
    const ref = proof.registration.referenceNumber;
    if (decision === 'CONFIRM') {
      await createNotification(
        userId,
        'PAYMENT_CONFIRMED',
        'Payment Confirmed',
        `Your registration fee payment for registration ${ref} has been confirmed.`,
        proof.registrationId,
      );
      if (nextRegistrationStatus === 'CONFIRMED') {
        const confirmationMessage = 'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.';
        await createNotification(
          userId,
          'REGISTRATION_ACCEPTED',
          'Registration Confirmed',
          confirmationMessage,
          proof.registrationId,
        );
      }
    } else {
      await createNotification(userId, 'PAYMENT_REJECTED', 'Proof of Payment Rejected', `Proof of payment for registration ${ref} was rejected. Reason: ${rejectionReason}`, proof.registrationId);
    }
    if (decision === 'CONFIRM' && nextRegistrationStatus === 'CONFIRMED' && proof.registration.learner.user?.email) {
      const confirmationMessage = 'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.';
      await sendMail({
        to: proof.registration.learner.user.email,
        subject: 'Registration confirmed',
        text: confirmationMessage,
        html: `<p>${confirmationMessage}</p>`,
      });
    }

    await createAuditLog({
      performedById: req.user!.id,
      action: `PAYMENT_${decision}`,
      entityType: 'PaymentProof',
      entityId: proof.id,
      details: { decision, ...(rejectionReason ? { rejectionReason } : {}) },
      req,
    });

    res.json({ success: true, message: `Payment proof ${decision.toLowerCase()}ed.` });
  } catch (err) {
    next(err);
  }
});

// ─── GET /payments/pending-proofs  (admin – list all pending) ────────────────
router.get('/admin/pending-proofs', requirePermission('payments:verify'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status = 'PROOF_SUBMITTED', page = '1', limit = '20' } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where: Prisma.PaymentProofWhereInput = {
      status: status as PaymentStatus,
      registration: { is: { status: { not: 'CANCELLED' } } },
      ...(req.query.type === 'REGISTRATION_FEE' || req.query.type === 'PACKAGE'
        ? { payment: { type: req.query.type } }
        : {}),
    };

    const [proofs, total] = await Promise.all([
      prisma.paymentProof.findMany({
        where,
        include: {
          registration: {
            include: {
              learner: {
                include: {
                  grade: true,
                  user: { select: { id: true, fullName: true, email: true } },
                },
              },
              programme: { select: { id: true, name: true, type: true } },
              subjects: { include: { subject: true } },
            },
          },
          payment: true,
        },
        skip,
        take: parseInt(limit),
        orderBy: { createdAt: 'asc' },
      }),
      prisma.paymentProof.count({ where }),
    ]);

    res.json({ success: true, data: { proofs, total, page: parseInt(page), limit: parseInt(limit) } });
  } catch (err) {
    next(err);
  }
});

router.get('/admin/pending-registration-fees', requirePermission('payments:verify'), async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const registrations = await prisma.registration.findMany({
      where: { status: 'REGISTRATION_FEE_PENDING' },
      include: {
        learner: { select: { id: true, fullName: true } },
        programme: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ success: true, data: registrations });
  } catch (error) {
    next(error);
  }
});

export default router;
