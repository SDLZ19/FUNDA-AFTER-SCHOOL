import type { Prisma } from '@prisma/client';
import prisma from '../utils/prisma';
import { centsToRands, getRegistrationFeeCents, randsToCents } from './registrationFee';

const CURRENT_STATUSES = new Set([
  'REGISTRATION_FEE_PENDING',
  'REGISTRATION_FEE_SUBMITTED',
  'REGISTERED',
  'PACKAGE_PAYMENT_PENDING',
  'PACKAGE_PAYMENT_SUBMITTED',
  'CONFIRMED',
  'CANCELLED',
]);

export interface MigrationReport {
  registrationFeeConfirmations: number;
  accommodationBackfills: number;
  dryRun: boolean;
}

export async function migrateProgrammeState(dryRun = false): Promise<MigrationReport> {
  const registrations = await prisma.registration.findMany({
    include: { programme: true, learner: true, payments: true },
  });
  let registrationFeeConfirmations = 0;
  let accommodationBackfills = 0;
  for (const registration of registrations) {
    if (!registration.programme.requiresSubjectSelection) {
      const verifiedFee = registration.payments.some((payment) =>
        payment.type === 'REGISTRATION_FEE' && payment.status === 'PAYMENT_CONFIRMED',
      );
      if (verifiedFee && ['REGISTRATION_FEE_PENDING', 'REGISTRATION_FEE_SUBMITTED', 'REGISTERED', 'PACKAGE_PAYMENT_PENDING', 'PACKAGE_PAYMENT_SUBMITTED'].includes(registration.status)) {
        registrationFeeConfirmations++;
        if (!dryRun) await prisma.registration.update({ where: { id: registration.id }, data: { status: 'CONFIRMED' } });
      }
    }
    if (registration.programme.boardingRequired) {
      const gender = registration.learner.gender;
      const accommodation = gender === 'Male' ? 'BOYS_BOARDING' : gender === 'Female' ? 'GIRLS_BOARDING' : null;
      if (!registration.accommodation && accommodation) {
        accommodationBackfills++;
        if (!dryRun && !registration.accommodationOverride) {
          await prisma.registration.update({ where: { id: registration.id }, data: { accommodation } });
        }
      }
    }
  }
  return { registrationFeeConfirmations, accommodationBackfills, dryRun };
}

export async function migrateRegistrationFeeFlow(): Promise<void> {
  const registrations = await prisma.registration.findMany({
    include: {
      learner: { include: { user: true } },
      programme: true,
      subjects: true,
      payments: { include: { proofs: { orderBy: { createdAt: 'desc' } } } },
    },
  });

  for (const registration of registrations) {
    const snapshotUpdates: Prisma.RegistrationUpdateInput = {};
    if (!registration.programmeNameSnapshot) snapshotUpdates.programmeNameSnapshot = registration.programme.name;
    if (registration.programmeFeeSnapshot === null || registration.programmeFeeSnapshot === undefined) {
      snapshotUpdates.programmeFeeSnapshot = registration.programme.fee;
    }
    if (!registration.accountHolderRoleSnapshot) {
      snapshotUpdates.accountHolderRoleSnapshot = registration.learner.user.accountType;
    }
    if (Object.keys(snapshotUpdates).length > 0) {
      await prisma.registration.update({
        where: { id: registration.id },
        data: snapshotUpdates,
      });
    }

    const feeCents = registration.registrationFeeCents ??
      getRegistrationFeeCents(
        registration.programme.registrationFee === null || registration.programme.registrationFee === undefined
          ? null
          : String(registration.programme.registrationFee),
        '0',
      );

    for (const payment of registration.payments) {
      if (!payment.type) {
        const latestProof = payment.proofs[0];
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            type: 'PACKAGE',
            ownerId: registration.learner.userId,
            amountCents: randsToCents(String(payment.amountDue), 'Legacy payment amount', true),
            submittedAt: ['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(payment.status)
              ? latestProof?.createdAt ?? null
              : null,
            verifiedAt: payment.confirmedAt ?? null,
          },
        });
      } else if (!payment.ownerId || payment.amountCents === null || payment.amountCents === undefined) {
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            ownerId: payment.ownerId ?? registration.learner.userId,
            amountCents: payment.amountCents ?? randsToCents(String(payment.amountDue), 'Legacy payment amount', true),
          },
        });
      }
    }

    if (registration.registrationFeeCents === undefined || registration.registrationFeeCents === null ||
        registration.registrationFeeSnapshot === undefined || registration.registrationFeeSnapshot === null) {
      await prisma.registration.update({
        where: { id: registration.id },
        data: {
          registrationFeeCents: feeCents,
          registrationFeeSnapshot: centsToRands(feeCents),
        },
      });
    }

    if (CURRENT_STATUSES.has(registration.status)) {
      if (registration.status === 'REGISTRATION_FEE_PENDING' &&
          !registration.payments.some((payment) => payment.type === 'REGISTRATION_FEE')) {
        if (feeCents > 0) {
          await prisma.payment.create({
            data: {
              registrationId: registration.id,
              ownerId: registration.learner.userId,
              type: 'REGISTRATION_FEE',
              amountCents: feeCents,
              amountDue: centsToRands(feeCents),
              paymentReference: registration.referenceNumber,
              status: 'NOT_PAID',
            },
          });
        } else {
          await prisma.registration.update({
            where: { id: registration.id },
            data: { status: 'REGISTERED' },
          });
        }
      }
      continue;
    }

    const packagePayment = registration.payments.find((payment) => payment.status === 'PAYMENT_CONFIRMED');
    const pendingPackagePayment = registration.payments.find((payment) =>
      ['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(payment.status),
    );
    const rejectedPackagePayment = registration.payments.some((payment) => payment.status === 'PROOF_REJECTED');

    const status = packagePayment
      ? 'CONFIRMED'
      : pendingPackagePayment
        ? 'PACKAGE_PAYMENT_SUBMITTED'
        : registration.subjects.length > 0
          ? 'PACKAGE_PAYMENT_PENDING'
          : rejectedPackagePayment
            ? 'PACKAGE_PAYMENT_PENDING'
            : 'REGISTRATION_FEE_PENDING';

    await prisma.registration.update({
      where: { id: registration.id },
      data: { status },
    });
    if (feeCents > 0 && status === 'REGISTRATION_FEE_PENDING' &&
        !registration.payments.some((payment) => payment.type === 'REGISTRATION_FEE')) {
      await prisma.payment.create({
        data: {
          registrationId: registration.id,
          ownerId: registration.learner.userId,
          type: 'REGISTRATION_FEE',
          amountCents: feeCents,
          amountDue: centsToRands(feeCents),
          paymentReference: registration.referenceNumber,
          status: 'NOT_PAID',
        },
      });
    }
  }
}
