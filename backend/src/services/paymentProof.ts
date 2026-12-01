import fs from 'fs';
import type { Express } from 'express';
import prisma from '../utils/prisma';
import { assertOwnerOrAdmin } from '../auth/permissions';
import { createError } from '../middleware/errorHandler';
import { isValidRegistrationTransition } from '../types';
import { centsToRands } from './registrationFee';

export async function validatePaymentProofFile(filePath: string, declaredMime: string): Promise<boolean> {
  const { fileTypeFromFile } = await import('file-type');
  const type = await fileTypeFromFile(filePath);
  const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
  return Boolean(type && allowed.includes(type.mime) && type.mime === declaredMime);
}

function amountToCents(value: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) {
    throw createError('Enter a valid payment amount.', 422);
  }
  const [whole, fraction = ''] = value.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw createError('Enter a valid payment amount.', 422);
  return cents;
}

export async function submitPaymentProof(input: {
  paymentId: string;
  user: { id: string; role: 'ADMIN' | 'LEARNER' };
  file: Express.Multer.File;
  payerName: string;
  amountClaimed: string;
  transferDate: string;
  notes?: string;
}) {
  const payment = await prisma.payment.findUnique({
    where: { id: input.paymentId },
    include: {
      registration: {
        include: {
          learner: true,
          subjects: { select: { id: true } },
        },
      },
    },
  });
  if (!payment) throw createError('Payment record not found.', 404);

  assertOwnerOrAdmin(input.user, payment.ownerId ?? payment.registration.learner.userId);

  if (payment.type === 'PACKAGE') {
    throw createError('Package payments are not part of registration.', 409);
  }
  if (payment.registration.status === 'CANCELLED') {
    throw createError('This registration has been cancelled. Its payments are no longer payable.', 409);
  }
  if (payment.status === 'PAYMENT_CONFIRMED') {
    throw createError('Payment has already been confirmed. No further uploads are required.', 409);
  }
  if (!['NOT_PAID', 'PROOF_REJECTED'].includes(payment.status)) {
    throw createError('A proof for this payment is already awaiting review.', 409);
  }

  if (payment.registration.status !== 'REGISTRATION_FEE_PENDING') {
    throw createError('Registration fee is not awaiting payment.', 409);
  }
  const nextRegistrationStatus = 'REGISTRATION_FEE_SUBMITTED';
  if (!isValidRegistrationTransition(payment.registration.status, nextRegistrationStatus)) {
    throw createError('Invalid registration state transition.', 409);
  }

  const mimeValid = await validatePaymentProofFile(input.file.path, input.file.mimetype);
  if (!mimeValid) {
    throw createError('File content does not match the expected format. Only PDF, JPG, and PNG are accepted.', 422);
  }

  const amountClaimedCents = amountToCents(input.amountClaimed);
  return prisma.$transaction(async (tx) => {
    const proof = await tx.paymentProof.create({
      data: {
        registrationId: payment.registrationId,
        paymentId: payment.id,
        storedFilename: input.file.filename,
        originalName: input.file.originalname.substring(0, 255),
        mimeType: input.file.mimetype,
        fileSizeBytes: input.file.size,
        payerName: input.payerName,
        amountClaimed: centsToRands(amountClaimedCents),
        amountClaimedCents,
        transferDate: new Date(input.transferDate),
        notes: input.notes?.trim() || null,
        uploadedById: input.user.id,
        status: 'PROOF_SUBMITTED',
      },
    });

    const paymentUpdate = await tx.payment.updateMany({
      where: { id: payment.id, status: payment.status },
      data: {
        status: 'PROOF_SUBMITTED',
        amountClaimed: centsToRands(amountClaimedCents),
        amountClaimedCents,
        submittedAt: new Date(),
        rejectionReason: null,
      },
    });
    if (paymentUpdate.count !== 1) {
      throw createError('Payment status changed while uploading proof. Please try again.', 409);
    }

    const registrationUpdate = await tx.registration.updateMany({
      where: { id: payment.registrationId, status: 'REGISTRATION_FEE_PENDING' },
      data: { status: nextRegistrationStatus },
    });
    if (registrationUpdate.count !== 1) {
      throw createError('Registration status changed while uploading proof. Please try again.', 409);
    }

    return { proof, payment, registration: payment.registration };
  });
}

export function removeUploadedFile(filePath: string): void {
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}
