import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import prisma from '../src/utils/prisma';

type JsonRow = Record<string, unknown>;
type JsonStore = Record<string, JsonRow[]>;

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const storePath = process.env.FUNDA_DATA_DIR
  ? path.join(path.resolve(process.env.FUNDA_DATA_DIR), 'app-store.json')
  : path.resolve(__dirname, '../data/app-store.json');

function rows(store: JsonStore, key: string): JsonRow[] {
  return Array.isArray(store[key]) ? store[key] : [];
}

function text(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function date(value: unknown): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function decimal(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  return String(value);
}

function existingIdCounts(store: JsonStore): Record<string, number> {
  const keys = [
    'users', 'grades', 'subjects', 'programmes', 'learners', 'registrations',
    'payments', 'paymentProofs', 'courseware', 'bankDetails', 'notifications',
    'auditLogs', 'resultsDocuments',
  ];
  return Object.fromEntries(keys.map((key) => [key, rows(store, key).length]));
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL is required.');
  }
  if (!fs.existsSync(storePath)) {
    throw new Error(`JSON store not found: ${storePath}`);
  }

  const store = JSON.parse(fs.readFileSync(storePath, 'utf8').replace(/^\uFEFF/, '')) as JsonStore;
  const sourceCounts = existingIdCounts(store);
  console.log(`JSON store: ${storePath}`);
  console.log(`Mode: ${dryRun ? 'DRY RUN' : 'IMPORT'}`);
  console.log('Source record counts:', sourceCounts);

  await prisma.$connect();

  const before = {
    users: await prisma.user.count(),
    grades: await prisma.grade.count(),
    subjects: await prisma.subject.count(),
    programmes: await prisma.programme.count(),
    learners: await prisma.learner.count(),
    registrations: await prisma.registration.count(),
    payments: await prisma.payment.count(),
    proofs: await prisma.paymentProof.count(),
    courseware: await prisma.courseware.count(),
    bankDetails: await prisma.bankDetails.count(),
    notifications: await prisma.notification.count(),
    auditLogs: await prisma.auditLog.count(),
  };
  console.log('PostgreSQL record counts before:', before);

  if (dryRun) {
    const conflicts: string[] = [];
    for (const user of rows(store, 'users')) {
      const id = text(user.id);
      const email = text(user.email)?.toLowerCase();
      if (!id || !email) {
        conflicts.push('User record missing id or email.');
        continue;
      }
      const foundById = await prisma.user.findUnique({ where: { id } });
      const foundByEmail = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      });
      if (foundById || (foundByEmail && foundByEmail.id !== id)) {
        conflicts.push('User ID or email conflicts with an existing PostgreSQL record.');
      }
    }
    console.log(`Dry-run conflicts: ${conflicts.length}`);
    conflicts.slice(0, 100).forEach((conflict) => console.log(`- ${conflict}`));
    return;
  }

  const imported: Record<string, number> = {};
  const skipped: Record<string, number> = {};

  await prisma.$transaction(async (tx) => {
    async function importUsers(): Promise<void> {
      imported.users = 0;
      skipped.users = 0;
      for (const row of rows(store, 'users')) {
        const id = text(row.id);
        const email = text(row.email)?.toLowerCase();
        if (!id || !email) { skipped.users++; continue; }
        const byId = await tx.user.findUnique({ where: { id } });
        const byEmail = await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
        if (byId || (byEmail && byEmail.id !== id)) { skipped.users++; continue; }
        await tx.user.create({
          data: {
            id,
            fullName: String(row.fullName ?? ''),
            email,
            mobileNumber: text(row.mobileNumber),
            residentialAddress: text(row.residentialAddress),
            dateOfBirth: date(row.dateOfBirth),
            passwordHash: text(row.passwordHash),
            role: row.role === 'ADMIN' || row.role === 'ADMINISTRATOR' ? 'ADMIN' : 'LEARNER',
            accountType: row.accountType === 'LEARNER' ? 'LEARNER' : 'PARENT_GUARDIAN',
            accountStatus: row.accountStatus === 'SUSPENDED' ? 'SUSPENDED'
              : row.accountStatus === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
            consentGiven: Boolean(row.consentGiven),
            consentGivenAt: date(row.consentGivenAt),
            createdAt: date(row.createdAt) ?? new Date(),
            updatedAt: date(row.updatedAt) ?? new Date(),
          },
        });
        imported.users++;
      }
    }

    async function importGradesAndSubjects(): Promise<void> {
      imported.grades = 0;
      imported.subjects = 0;
      skipped.grades = 0;
      skipped.subjects = 0;
      for (const row of rows(store, 'grades')) {
        const id = text(row.id);
        if (!id) { skipped.grades++; continue; }
        if (await tx.grade.findUnique({ where: { id } })) { skipped.grades++; continue; }
        await tx.grade.create({
          data: {
            id,
            name: String(row.name ?? ''),
            sortOrder: Number(row.sortOrder ?? 0),
            isActive: row.isActive !== false,
            createdAt: date(row.createdAt) ?? new Date(),
            updatedAt: date(row.updatedAt) ?? new Date(),
          },
        });
        imported.grades++;
      }
      for (const row of rows(store, 'subjects')) {
        const id = text(row.id);
        if (!id) { skipped.subjects++; continue; }
        if (await tx.subject.findUnique({ where: { id } })) { skipped.subjects++; continue; }
        await tx.subject.create({
          data: {
            id,
            name: String(row.name ?? ''),
            description: text(row.description),
            fee: decimal(row.fee) as never,
            code: text(row.code),
            isActive: row.isActive !== false,
            createdAt: date(row.createdAt) ?? new Date(),
            updatedAt: date(row.updatedAt) ?? new Date(),
          },
        });
        imported.subjects++;
      }
    }

    async function importProgrammes(): Promise<void> {
      imported.programmes = 0;
      skipped.programmes = 0;
      for (const row of rows(store, 'programmes')) {
        const id = text(row.id);
        if (!id) { skipped.programmes++; continue; }
        if (await tx.programme.findUnique({ where: { id } })) { skipped.programmes++; continue; }
        await tx.programme.create({
          data: {
            id,
            name: String(row.name ?? ''),
            description: text(row.description),
            duration: text(row.duration),
            eligibilityRequirements: text(row.eligibilityRequirements),
            type: row.type === 'BOARDING' ? 'BOARDING'
              : row.type === 'SUBJECT_UPGRADING' ? 'SUBJECT_UPGRADING' : 'AFTER_SCHOOL',
            fee: decimal(row.fee) ?? '0',
            billingFrequency: text(row.billingFrequency) ?? 'MONTHLY',
            registrationFee: decimal(row.registrationFee) as never,
            paymentDeadline: date(row.paymentDeadline),
            startDate: date(row.startDate),
            endDate: date(row.endDate),
            intakeName: text(row.intakeName),
            academicYear: text(row.academicYear),
            requiresSubjectSelection: row.requiresSubjectSelection !== false,
            boardingRequired: Boolean(row.boardingRequired),
            status: row.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
            maxLearners: typeof row.maxLearners === 'number' ? row.maxLearners : null,
            createdAt: date(row.createdAt) ?? new Date(),
            updatedAt: date(row.updatedAt) ?? new Date(),
          },
        });
        imported.programmes++;
      }
    }

    await importUsers();
    await importGradesAndSubjects();
    await importProgrammes();

    imported.sessions = 0;
    skipped.sessions = 0;
    for (const row of rows(store, 'sessions')) {
      const id = text(row.id);
      const userId = text(row.userId);
      const token = text(row.token);
      if (!id || !userId || !token || !(await tx.user.findUnique({ where: { id: userId } })) ||
          await tx.session.findUnique({ where: { token } })) {
        skipped.sessions++;
        continue;
      }
      const expiresAt = date(row.expiresAt);
      if (!expiresAt) {
        skipped.sessions++;
        continue;
      }
      await tx.session.create({
        data: {
          id,
          userId,
          token,
          expiresAt,
          createdAt: date(row.createdAt) ?? new Date(),
        },
      });
      imported.sessions++;
    }

    imported.identities = 0;
    skipped.identities = 0;
    for (const row of rows(store, 'userIdentities')) {
      const id = text(row.id);
      const userId = text(row.userId);
      if (!id || !userId || !(await tx.user.findUnique({ where: { id: userId } })) ||
          await tx.userIdentity.findUnique({ where: { id } })) {
        skipped.identities++;
        continue;
      }
      await tx.userIdentity.create({
        data: {
          id,
          userId,
          provider: text(row.provider) ?? 'google',
          providerSub: String(row.providerSub ?? ''),
          createdAt: date(row.createdAt) ?? new Date(),
        },
      });
      imported.identities++;
    }

    imported.passwordResets = 0;
    skipped.passwordResets = 0;
    for (const row of rows(store, 'passwordResets')) {
      const id = text(row.id);
      const userId = text(row.userId);
      const token = text(row.token);
      if (!id || !userId || !token || !(await tx.user.findUnique({ where: { id: userId } })) ||
          await tx.passwordReset.findUnique({ where: { token } })) {
        skipped.passwordResets++;
        continue;
      }
      await tx.passwordReset.create({
        data: {
          id,
          userId,
          token,
          expiresAt: date(row.expiresAt) ?? new Date(),
          usedAt: date(row.usedAt),
          createdAt: date(row.createdAt) ?? new Date(),
        },
      });
      imported.passwordResets++;
    }

    imported.learners = 0;
    skipped.learners = 0;
    for (const row of rows(store, 'learners')) {
      const id = text(row.id);
      const userId = text(row.userId);
      if (!id || !userId) { skipped.learners++; continue; }
      if (!(await tx.user.findUnique({ where: { id: userId } })) || await tx.learner.findUnique({ where: { id } })) {
        skipped.learners++;
        continue;
      }
      await tx.learner.create({
        data: {
          id,
          userId,
          fullName: String(row.fullName ?? ''),
          dateOfBirth: date(row.dateOfBirth),
          gender: text(row.gender),
          contactNumber: text(row.contactNumber),
          residentialAddress: text(row.residentialAddress),
          academicYear: text(row.academicYear),
          gradeId: text(row.gradeId),
          schoolName: text(row.schoolName),
          relationship: text(row.relationship),
          relationshipOther: text(row.relationshipOther),
          emergencyContact: text(row.emergencyContact),
          emergencyContactName: text(row.emergencyContactName),
          emergencyContactNumber: text(row.emergencyContactNumber),
          alternativeEmergencyContactNumber: text(row.alternativeEmergencyContactNumber),
          parentName: text(row.parentName),
          parentPhone: text(row.parentPhone),
          parentAlternativePhone: text(row.parentAlternativePhone),
          parentEmail: text(row.parentEmail),
          parentAddress: text(row.parentAddress),
          notes: text(row.notes),
          isActive: row.isActive !== false,
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
        },
      });
      imported.learners++;
    }

    imported.registrations = 0;
    skipped.registrations = 0;
    for (const row of rows(store, 'registrations')) {
      const id = text(row.id);
      const learnerId = text(row.learnerId);
      const programmeId = text(row.programmeId);
      if (!id || !learnerId || !programmeId) { skipped.registrations++; continue; }
      if (await tx.registration.findUnique({ where: { id } })) { skipped.registrations++; continue; }
      if (!(await tx.learner.findUnique({ where: { id: learnerId } })) ||
          !(await tx.programme.findUnique({ where: { id: programmeId } }))) {
        skipped.registrations++;
        continue;
      }
      await tx.registration.create({
        data: {
          id,
          referenceNumber: String(row.referenceNumber ?? id),
          learnerId,
          programmeId,
          academicYear: text(row.academicYear),
          intakeName: text(row.intakeName),
          programmeNameSnapshot: text(row.programmeNameSnapshot),
          accountHolderRoleSnapshot: text(row.accountHolderRoleSnapshot),
          status: String(row.status ?? 'DRAFT') as never,
          adminFeedback: text(row.adminFeedback),
          rejectionReason: text(row.rejectionReason),
          accommodation: row.accommodation === 'BOYS_BOARDING' ? 'BOYS_BOARDING'
            : row.accommodation === 'GIRLS_BOARDING' ? 'GIRLS_BOARDING' : null,
          accommodationOverride: Boolean(row.accommodationOverride),
          programmeFeeSnapshot: decimal(row.programmeFeeSnapshot) as never,
          registrationFeeSnapshot: decimal(row.registrationFeeSnapshot) as never,
          discountAmountSnapshot: decimal(row.discountAmountSnapshot) as never,
          totalAmountSnapshot: decimal(row.totalAmountSnapshot) as never,
          registrationFeeCents: typeof row.registrationFeeCents === 'number' ? row.registrationFeeCents : null,
          submittedAt: date(row.submittedAt),
          reviewedAt: date(row.reviewedAt),
          decidedAt: date(row.decidedAt),
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
        },
      });
      imported.registrations++;
    }

    imported.programmeGrades = 0;
    skipped.programmeGrades = 0;
    for (const row of rows(store, 'programmeGrades')) {
      const id = text(row.id);
      const programmeId = text(row.programmeId);
      const gradeId = text(row.gradeId);
      if (!id || !programmeId || !gradeId ||
          !(await tx.programme.findUnique({ where: { id: programmeId } })) ||
          !(await tx.grade.findUnique({ where: { id: gradeId } })) ||
          await tx.programmeGrade.findUnique({ where: { id } })) {
        skipped.programmeGrades++;
        continue;
      }
      await tx.programmeGrade.create({ data: { id, programmeId, gradeId } });
      imported.programmeGrades++;
    }

    imported.programmeSubjects = 0;
    skipped.programmeSubjects = 0;
    for (const row of rows(store, 'programmeSubjects')) {
      const id = text(row.id);
      const programmeId = text(row.programmeId);
      const subjectId = text(row.subjectId);
      if (!id || !programmeId || !subjectId ||
          !(await tx.programme.findUnique({ where: { id: programmeId } })) ||
          !(await tx.subject.findUnique({ where: { id: subjectId } })) ||
          await tx.programmeSubject.findUnique({ where: { id } })) {
        skipped.programmeSubjects++;
        continue;
      }
      await tx.programmeSubject.create({ data: { id, programmeId, subjectId } });
      imported.programmeSubjects++;
    }

    imported.registrationSubjects = 0;
    skipped.registrationSubjects = 0;
    for (const row of rows(store, 'registrationSubjects')) {
      const id = text(row.id);
      const registrationId = text(row.registrationId);
      const subjectId = text(row.subjectId);
      if (!id || !registrationId || !subjectId ||
          !(await tx.registration.findUnique({ where: { id: registrationId } })) ||
          !(await tx.subject.findUnique({ where: { id: subjectId } })) ||
          await tx.registrationSubject.findUnique({ where: { id } })) {
        skipped.registrationSubjects++;
        continue;
      }
      await tx.registrationSubject.create({
        data: {
          id,
          registrationId,
          subjectId,
          subjectNameSnapshot: text(row.subjectNameSnapshot),
          unitPriceSnapshot: decimal(row.unitPriceSnapshot) as never,
        },
      });
      imported.registrationSubjects++;
    }

    imported.nextOfKin = 0;
    skipped.nextOfKin = 0;
    for (const row of rows(store, 'nextOfKin')) {
      const id = text(row.id);
      const learnerId = text(row.learnerId);
      if (!id || !learnerId || !(await tx.learner.findUnique({ where: { id: learnerId } })) ||
          await tx.nextOfKin.findUnique({ where: { id } })) {
        skipped.nextOfKin++;
        continue;
      }
      await tx.nextOfKin.create({
        data: {
          id,
          learnerId,
          fullName: String(row.fullName ?? ''),
          relationship: String(row.relationship ?? ''),
          contactNumber: String(row.contactNumber ?? ''),
          alternateNumber: text(row.alternateNumber),
          email: text(row.email),
          residentialAddress: text(row.residentialAddress),
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
        },
      });
      imported.nextOfKin++;
    }

    imported.payments = 0;
    skipped.payments = 0;
    for (const row of rows(store, 'payments')) {
      const id = text(row.id);
      const registrationId = text(row.registrationId);
      if (!id || !registrationId || !(await tx.registration.findUnique({ where: { id: registrationId } })) ||
          await tx.payment.findUnique({ where: { id } })) {
        skipped.payments++;
        continue;
      }
      await tx.payment.create({
        data: {
          id,
          registrationId,
          ownerId: text(row.ownerId),
          type: row.type === 'REGISTRATION_FEE' ? 'REGISTRATION_FEE' : 'PACKAGE',
          amountCents: typeof row.amountCents === 'number' ? row.amountCents : null,
          amountDue: decimal(row.amountDue) ?? '0',
          amountClaimed: decimal(row.amountClaimed) as never,
          amountClaimedCents: typeof row.amountClaimedCents === 'number' ? row.amountClaimedCents : null,
          transferDate: date(row.transferDate),
          paymentReference: text(row.paymentReference),
          status: String(row.status ?? 'NOT_PAID') as never,
          confirmedAt: date(row.confirmedAt),
          submittedAt: date(row.submittedAt),
          verifiedAt: date(row.verifiedAt),
          rejectionReason: text(row.rejectionReason),
          reviewedById: text(row.reviewedById),
          reviewNote: text(row.reviewNote),
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
        },
      });
      imported.payments++;
    }

    imported.proofs = 0;
    skipped.proofs = 0;
    for (const row of rows(store, 'paymentProofs')) {
      const id = text(row.id);
      const registrationId = text(row.registrationId);
      if (!id || !registrationId || !(await tx.registration.findUnique({ where: { id: registrationId } })) ||
          await tx.paymentProof.findUnique({ where: { id } })) {
        skipped.proofs++;
        continue;
      }
      await tx.paymentProof.create({
        data: {
          id,
          registrationId,
          paymentId: text(row.paymentId),
          storedFilename: String(row.storedFilename ?? ''),
          originalName: String(row.originalName ?? ''),
          mimeType: String(row.mimeType ?? ''),
          fileSizeBytes: Number(row.fileSizeBytes ?? 0),
          payerName: String(row.payerName ?? ''),
          amountClaimed: decimal(row.amountClaimed) ?? '0',
          amountClaimedCents: typeof row.amountClaimedCents === 'number' ? row.amountClaimedCents : null,
          transferDate: date(row.transferDate) ?? new Date(),
          uploadedById: String(row.uploadedById ?? ''),
          status: String(row.status ?? 'PROOF_SUBMITTED') as never,
          rejectionReason: text(row.rejectionReason),
          notes: text(row.notes),
          reviewedById: text(row.reviewedById),
          reviewedAt: date(row.reviewedAt),
          createdAt: date(row.createdAt) ?? new Date(),
        },
      });
      imported.proofs++;
    }

    imported.resultsDocuments = 0;
    skipped.resultsDocuments = 0;
    for (const row of rows(store, 'resultsDocuments')) {
      const id = text(row.id);
      const registrationId = text(row.registrationId);
      if (!id || !registrationId || !(await tx.registration.findUnique({ where: { id: registrationId } })) ||
          await tx.resultsDocument.findUnique({ where: { id } })) {
        skipped.resultsDocuments++;
        continue;
      }
      await tx.resultsDocument.create({
        data: {
          id,
          registrationId,
          storedFilename: String(row.storedFilename ?? ''),
          originalName: String(row.originalName ?? ''),
          mimeType: String(row.mimeType ?? ''),
          fileSizeBytes: Number(row.fileSizeBytes ?? 0),
          uploadedById: String(row.uploadedById ?? ''),
          reviewStatus: String(row.reviewStatus ?? 'PENDING_REVIEW'),
          reviewFeedback: text(row.reviewFeedback),
          reviewedById: text(row.reviewedById),
          reviewedAt: date(row.reviewedAt),
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
        },
      });
      imported.resultsDocuments++;
    }

    imported.courseware = 0;
    skipped.courseware = 0;
    for (const row of rows(store, 'courseware')) {
      const id = text(row.id);
      const programmeId = text(row.programmeId);
      const subjectId = text(row.subjectId);
      const uploadedById = text(row.uploadedById);
      if (!id || !programmeId || !subjectId || !uploadedById ||
          !(await tx.programme.findUnique({ where: { id: programmeId } })) ||
          !(await tx.subject.findUnique({ where: { id: subjectId } })) ||
          !(await tx.user.findUnique({ where: { id: uploadedById } })) ||
          await tx.courseware.findUnique({ where: { id } })) {
        skipped.courseware++;
        continue;
      }
      await tx.courseware.create({
        data: {
          id,
          title: String(row.title ?? ''),
          description: text(row.description),
          type: String(row.type ?? 'OTHER') as never,
          storedFilename: String(row.storedFilename ?? ''),
          originalName: String(row.originalName ?? ''),
          mimeType: String(row.mimeType ?? ''),
          fileSizeBytes: Number(row.fileSizeBytes ?? 0),
          isActive: row.isActive !== false,
          programmeId,
          subjectId,
          uploadedById,
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
        },
      });
      imported.courseware++;
    }

    imported.bankDetails = 0;
    skipped.bankDetails = 0;
    for (const row of rows(store, 'bankDetails')) {
      const id = text(row.id);
      if (!id || await tx.bankDetails.findUnique({ where: { id } })) {
        skipped.bankDetails++;
        continue;
      }
      await tx.bankDetails.create({
        data: {
          id,
          bankName: String(row.bankName ?? ''),
          accountHolder: String(row.accountHolder ?? ''),
          accountNumber: String(row.accountNumber ?? ''),
          accountType: String(row.accountType ?? ''),
          branchCode: text(row.branchCode),
          paymentReferenceFormat: text(row.paymentReferenceFormat),
          additionalInstructions: text(row.additionalInstructions),
          isActive: row.isActive !== false,
          createdAt: date(row.createdAt) ?? new Date(),
          updatedAt: date(row.updatedAt) ?? new Date(),
          createdById: text(row.createdById),
          updatedById: text(row.updatedById),
        },
      });
      imported.bankDetails++;
    }

    imported.notifications = 0;
    skipped.notifications = 0;
    for (const row of rows(store, 'notifications')) {
      const id = text(row.id);
      const userId = text(row.userId);
      if (!id || !userId || !(await tx.user.findUnique({ where: { id: userId } })) ||
          await tx.notification.findUnique({ where: { id } })) {
        skipped.notifications++;
        continue;
      }
      await tx.notification.create({
        data: {
          id,
          userId,
          audience: text(row.audience) ?? 'ADMIN',
          type: String(row.type ?? 'GENERAL') as never,
          title: String(row.title ?? ''),
          message: String(row.message ?? ''),
          isRead: Boolean(row.isRead),
          readAt: date(row.readAt),
          relatedId: text(row.relatedId),
          link: text(row.link),
          entityType: text(row.entityType),
          entityId: text(row.entityId),
          dedupeKey: text(row.dedupeKey),
          createdAt: date(row.createdAt) ?? new Date(),
        },
      });
      imported.notifications++;
    }

    imported.auditLogs = 0;
    skipped.auditLogs = 0;
    for (const row of rows(store, 'auditLogs')) {
      const id = text(row.id);
      if (!id || await tx.auditLog.findUnique({ where: { id } })) {
        skipped.auditLogs++;
        continue;
      }
      await tx.auditLog.create({
        data: {
          id,
          performedById: text(row.performedById),
          action: String(row.action ?? ''),
          entityType: text(row.entityType),
          entityId: text(row.entityId),
          details: row.details && typeof row.details === 'object' ? row.details as never : undefined,
          ipAddress: text(row.ipAddress),
          userAgent: text(row.userAgent),
          createdAt: date(row.createdAt) ?? new Date(),
        },
      });
      imported.auditLogs++;
    }
  }, { timeout: 120_000 });

  console.log('Imported:', imported);
  console.log('Skipped:', skipped);

  const after = {
    users: await prisma.user.count(),
    grades: await prisma.grade.count(),
    subjects: await prisma.subject.count(),
    programmes: await prisma.programme.count(),
    learners: await prisma.learner.count(),
    registrations: await prisma.registration.count(),
  };
  console.log('PostgreSQL record counts after:', after);
  console.log('The original JSON file was not modified.');
}

main()
  .catch((error: unknown) => {
    console.error('JSON import failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
