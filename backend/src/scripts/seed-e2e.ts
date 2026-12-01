import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { Prisma } from '@prisma/client';
import app from '../index';
import prisma from '../utils/prisma';
import { getAdminEmail } from '../auth/adminConfig';
import { hashPassword, validatePasswordStrength } from '../utils/password';
import { assertTestDatabaseTarget } from './testDatabaseGuard';

const backendRoot = path.resolve(__dirname, '../..');
const credentialsPath = path.join(backendRoot, '.e2e-credentials.json');
const fixtureRoot = path.join(backendRoot, 'fixtures', 'e2e');
const proofRoot = path.resolve(process.env.UPLOAD_DIR ?? path.join(backendRoot, 'uploads', 'proofs'));
const resultsRoot = path.resolve(process.env.RESULTS_UPLOAD_DIR ?? path.join(backendRoot, 'backend', 'uploads', 'results'));

interface SignupResponse {
  success: boolean;
  data?: { user?: { id?: string } };
}

function isSignupResponse(value: unknown): value is SignupResponse {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('success' in value) ||
    typeof value.success !== 'boolean' ||
    !('data' in value) ||
    typeof value.data !== 'object' ||
    value.data === null ||
    !('user' in value.data) ||
    typeof value.data.user !== 'object' ||
    value.data.user === null ||
    !('id' in value.data.user)
  ) {
    return false;
  }
  return typeof value.data.user.id === 'string';
}

function passwordFromEnvironment(name: string): string {
  return process.env[name] || `E2e-${randomBytes(24).toString('base64url')}9A`;
}

async function seed(): Promise<void> {
  const target = assertTestDatabaseTarget();
  console.log(`E2E database target: host=${target.host}, database=${target.databaseName}, branch=test.`);
  const adminEmail = getAdminEmail();
  const stressEmail = `${'longaddress'.repeat(18)}@funda.test`;
  const credentials = {
    admin: { email: adminEmail, password: passwordFromEnvironment('E2E_ADMIN_PASSWORD') },
    learner: { email: 'e2e.learner@funda.test', password: passwordFromEnvironment('E2E_LEARNER_PASSWORD') },
    parent: { email: 'e2e.parent@funda.test', password: passwordFromEnvironment('E2E_PARENT_PASSWORD') },
  };
  for (const [role, { password }] of Object.entries(credentials)) {
    if (validatePasswordStrength(password).length > 0) {
      throw new Error(`${role} E2E password does not meet the application password rules.`);
    }
  }
  await fs.writeFile(credentialsPath, JSON.stringify(credentials, null, 2), { mode: 0o600 });

  execFileSync(process.execPath, ['node_modules/ts-node/dist/bin.js', 'prisma/seed.ts'], {
    cwd: backendRoot,
    env: process.env,
    stdio: 'inherit',
  });

  const fixtureEmails = [
    credentials.learner.email,
    credentials.parent.email,
    stressEmail,
    ...Array.from({ length: 110 }, (_, index) => `e2e.user.${String(index + 1).padStart(3, '0')}@funda.test`),
  ];
  const fixtureLearners = await prisma.learner.findMany({
    where: { user: { email: { in: [...fixtureEmails, adminEmail] } } },
    select: { id: true },
  });
  const existingRegistrations = await prisma.registration.findMany({
    where: {
      OR: [
        { referenceNumber: { startsWith: 'E2E-' } },
        ...(fixtureLearners.length > 0
          ? [{ learnerId: { in: fixtureLearners.map(({ id }) => id) } }]
          : []),
      ],
    },
    select: { id: true },
  });
  const existingRegistrationIds = existingRegistrations.map(({ id }) => id);
  if (existingRegistrationIds.length > 0) {
    await prisma.paymentProof.deleteMany({
      where: { registrationId: { in: existingRegistrationIds } },
    });
    await prisma.payment.deleteMany({
      where: { registrationId: { in: existingRegistrationIds } },
    });
    await prisma.registration.deleteMany({
      where: { id: { in: existingRegistrationIds } },
    });
  }
  await prisma.user.deleteMany({ where: { email: { in: fixtureEmails } } });
  await prisma.courseware.deleteMany({ where: { title: 'E2E Mathematics Workbook' } });
  await prisma.user.deleteMany({ where: { email: adminEmail } });

  const [grade8, grade9, grade10, grade11, grade12] = await Promise.all(
    ['Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'].map((name) =>
      prisma.grade.findUniqueOrThrow({ where: { name } }),
    ),
  );
  const [upgrading, boarding, afterSchool, mathematics] = await Promise.all([
    prisma.programme.findUniqueOrThrow({ where: { id: 'UPGRADING' } }),
    prisma.programme.findUniqueOrThrow({ where: { id: 'BOARDING' } }),
    prisma.programme.findUniqueOrThrow({ where: { id: 'AFTER_SCHOOL' } }),
    prisma.subject.findUniqueOrThrow({ where: { name: 'Mathematics' } }),
  ]);
  const learnerPasswordHash = await hashPassword(credentials.learner.password);
  const parentPasswordHash = await hashPassword(credentials.parent.password);
  const adminSignup = await request(app).post('/api/auth/register').send({
    fullName: 'E2E Administrator',
    email: credentials.admin.email,
    password: credentials.admin.password,
    confirmPassword: credentials.admin.password,
    accountType: 'PARENT_GUARDIAN',
    consentGiven: true,
  });
  const signupBody: unknown = adminSignup.body;
  if (adminSignup.status !== 201 || !isSignupResponse(signupBody)) {
    throw new Error(`Could not create E2E administrator through signup: ${adminSignup.status} ${JSON.stringify(signupBody)}`);
  }
  const adminId = signupBody.data?.user?.id;
  if (!signupBody.success || !adminId) {
    throw new Error(`Administrator signup response was incomplete: ${JSON.stringify(signupBody)}`);
  }
  const admin = await prisma.user.findUniqueOrThrow({ where: { id: adminId } });
  const learnerUser = await prisma.user.create({
    data: {
      fullName: 'E2E Learner',
      email: credentials.learner.email,
      passwordHash: learnerPasswordHash,
      role: 'LEARNER',
      accountType: 'LEARNER',
      mobileNumber: '+27123456780',
      consentGiven: true,
      consentGivenAt: new Date(),
    },
  });
  const parentUser = await prisma.user.create({
    data: {
      fullName: 'E2E Parent Guardian',
      email: credentials.parent.email,
      passwordHash: parentPasswordHash,
      role: 'LEARNER',
      accountType: 'PARENT_GUARDIAN',
      mobileNumber: '+27123456781',
      consentGiven: true,
      consentGivenAt: new Date(),
    },
  });

  const selfLearner = await prisma.learner.create({
    data: {
      userId: learnerUser.id, fullName: 'E2E Learner Profile', gradeId: grade11.id,
      schoolName: 'Funda E2E School', gender: 'Female', relationship: 'self',
      parentAlternativePhone: '+27123456780',
    },
  });
  const parentLearners = await Promise.all([
    prisma.learner.create({ data: { userId: parentUser.id, fullName: 'E2E Parent Learner One', gradeId: grade8.id, schoolName: 'E2E Secondary School', gender: 'Male', relationship: 'parent', parentName: parentUser.fullName, parentAlternativePhone: parentUser.mobileNumber } }),
    prisma.learner.create({ data: { userId: parentUser.id, fullName: 'E2E Parent Learner Two', gradeId: grade10.id, schoolName: 'E2E Secondary School', gender: 'Female', relationship: 'parent', parentName: parentUser.fullName, parentAlternativePhone: parentUser.mobileNumber } }),
    prisma.learner.create({ data: { userId: parentUser.id, fullName: 'E2E Parent Learner Three', gradeId: grade12.id, schoolName: 'E2E Secondary School', gender: 'Male', relationship: 'guardian', parentName: parentUser.fullName, parentAlternativePhone: parentUser.mobileNumber } }),
  ]);
  const stressUser = await prisma.user.create({
    data: {
      fullName: 'E2E Stress User',
      email: stressEmail,
      role: 'LEARNER',
      accountType: 'PARENT_GUARDIAN',
      passwordHash: await hashPassword(randomBytes(24).toString('hex')),
    },
  });
  const stressLearner = await prisma.learner.create({
    data: {
      userId: stressUser.id,
      fullName: `E2E Long Learner ${'X'.repeat(43)}`,
      gradeId: grade9.id,
      schoolName: 'E2E Long School '.repeat(12),
      residentialAddress: 'Long unbroken address '.repeat(16),
      gender: 'Male',
      relationship: 'parent',
    },
  });
  const paginationUsers = await Promise.all(fixtureEmails.slice(3).map(async (email, index) =>
    prisma.user.create({
      data: {
        fullName: `E2E Pagination User ${String(index + 1).padStart(3, '0')}`,
        email,
        role: 'LEARNER',
        accountType: index % 2 ? 'PARENT_GUARDIAN' : 'LEARNER',
        passwordHash: await hashPassword(randomBytes(24).toString('hex')),
      },
    }),
  ));

  await prisma.bankDetails.updateMany({ where: { isActive: true }, data: { bankName: 'Funda E2E Bank', accountHolder: 'Funda E2E', accountNumber: '000123456789', accountType: 'Current Account' } });
  const coursewareRoot = path.resolve(process.env.COURSEWARE_UPLOAD_DIR ?? path.join(backendRoot, 'uploads', 'courseware'));
  await prisma.courseware.create({
    data: {
      title: 'E2E Mathematics Workbook', description: 'Mobile test resource',
      type: 'PDF', storedFilename: 'e2e-courseware.pdf', originalName: 'E2E Mathematics Workbook.pdf',
      mimeType: 'application/pdf', fileSizeBytes: 120, programmeId: afterSchool.id,
      subjectId: mathematics.id, uploadedById: admin.id,
    },
  });
  await fs.mkdir(coursewareRoot, { recursive: true });
  await fs.mkdir(proofRoot, { recursive: true });
  await fs.mkdir(resultsRoot, { recursive: true });
  const pdfBuffer = await fs.readFile(path.join(fixtureRoot, 'sample-results.pdf'));
  const pngBuffer = await fs.readFile(path.join(fixtureRoot, 'sample-results.png'));
  const jpgBuffer = await fs.readFile(path.join(fixtureRoot, 'sample-results.jpg'));
  await Promise.all([
    fs.writeFile(path.join(resultsRoot, 'e2e-results.pdf'), pdfBuffer),
    fs.writeFile(path.join(resultsRoot, 'e2e-results.png'), pngBuffer),
    fs.writeFile(path.join(resultsRoot, 'e2e-results.jpg'), jpgBuffer),
    fs.writeFile(path.join(proofRoot, 'e2e-payment-proof.pdf'), pdfBuffer),
    fs.writeFile(path.join(coursewareRoot, 'e2e-courseware.pdf'), pdfBuffer),
  ]);

  const statuses = [
    'DRAFT', 'REGISTRATION_FEE_PENDING', 'REGISTRATION_FEE_SUBMITTED',
    'CONFIRMED', 'REJECTED', 'CANCELLED',
  ] as const;
  const reviewStates = ['PENDING_REVIEW', 'ACCEPTED', 'REJECTED'] as const;
  const createdRegistrations: Array<{ id: string; referenceNumber: string }> = [];
  const createdPayments: Array<{ id: string }> = [];
  for (let index = 0; index < 120; index += 1) {
    const status = statuses[index % statuses.length];
    const learner = index === 0 ? stressLearner : index % 4 === 0 ? selfLearner : parentLearners[index % parentLearners.length];
    const programme = index % 2 === 0 ? (index % 4 === 0 ? boarding : afterSchool) : upgrading;
    const resultExt = index % 3 === 0 ? 'pdf' : index % 3 === 1 ? 'jpg' : 'png';
    const resultMime = resultExt === 'pdf'
      ? 'application/pdf'
      : resultExt === 'jpg' ? 'image/jpeg' : 'image/png';
    const resultSize = resultExt === 'pdf' ? pdfBuffer.length : resultExt === 'jpg' ? jpgBuffer.length : pngBuffer.length;
    const resultOriginal = index === 0
      ? `${'very-long-results-document-name-'.repeat(8)}.pdf`
      : `E2E results ${index + 1}.${resultExt}`;
    const resultStored = `e2e-results.${resultExt}`;
    const registration = await prisma.registration.create({
      data: {
        referenceNumber: `E2E-${String(index + 1).padStart(4, '0')}`,
        learnerId: learner.id,
        programmeId: programme.id,
        programmeNameSnapshot: programme.name,
        programmeFeeSnapshot: new Prisma.Decimal(programme.fee),
        registrationFeeSnapshot: new Prisma.Decimal(programme.registrationFee ?? 1000),
        registrationFeeCents: 100000,
        totalAmountSnapshot: new Prisma.Decimal(programme.fee),
        accountHolderRoleSnapshot: learner.userId === learnerUser.id ? 'LEARNER' : 'PARENT_GUARDIAN',
        status,
        submittedAt: status === 'DRAFT' ? null : new Date(),
        accommodation: programme.id === boarding.id ? learner.gender === 'Female' ? 'GIRLS_BOARDING' : 'BOYS_BOARDING' : null,
      },
    });
    const reviewStatus = reviewStates[index % reviewStates.length];
    await prisma.resultsDocument.create({
      data: {
        registrationId: registration.id,
        storedFilename: resultStored,
        originalName: resultOriginal,
        mimeType: resultMime,
        fileSizeBytes: resultSize,
        uploadedById: learner.userId,
        reviewStatus,
        reviewFeedback: reviewStatus === 'REJECTED' ? 'E2E sample review feedback' : null,
        reviewedById: reviewStatus === 'PENDING_REVIEW' ? null : admin.id,
        reviewedAt: reviewStatus === 'PENDING_REVIEW' ? null : new Date(),
      },
    });
    const paymentStatus = status === 'REGISTRATION_FEE_SUBMITTED'
      ? 'PROOF_SUBMITTED'
      : status === 'CONFIRMED'
        ? 'PAYMENT_CONFIRMED'
        : status === 'REJECTED'
          ? 'PROOF_REJECTED'
          : 'NOT_PAID';
    const payment = await prisma.payment.create({
      data: {
        registrationId: registration.id,
        ownerId: learner.userId,
        type: 'REGISTRATION_FEE',
        amountCents: 100000,
        amountDue: '1000.00',
        amountClaimed: paymentStatus === 'NOT_PAID' ? null : '1000.00',
        transferDate: paymentStatus === 'NOT_PAID' ? null : new Date(),
        status: paymentStatus,
        submittedAt: paymentStatus === 'PROOF_SUBMITTED' ? new Date() : null,
        confirmedAt: paymentStatus === 'PAYMENT_CONFIRMED' ? new Date() : null,
        reviewNote: index === 3 ? 'Waived: E2E waived fee fixture' : null,
      },
    });
    createdPayments.push(payment);
    if (paymentStatus !== 'NOT_PAID') {
      const proofFilename = 'e2e-payment-proof.pdf';
      await prisma.paymentProof.create({
        data: {
          registrationId: registration.id,
          paymentId: payment.id,
          storedFilename: proofFilename,
          originalName: `E2E Payment Proof ${String(index + 1).padStart(3, '0')}.pdf`,
          mimeType: 'application/pdf',
          fileSizeBytes: pdfBuffer.length,
          payerName: 'E2E Demo Payer',
          amountClaimed: '1000.00',
          amountClaimedCents: 100000,
          transferDate: new Date(),
          uploadedById: learner.userId,
          status: paymentStatus,
          reviewedById: paymentStatus === 'PROOF_SUBMITTED' ? null : admin.id,
          reviewedAt: paymentStatus === 'PROOF_SUBMITTED' ? null : new Date(),
          rejectionReason: paymentStatus === 'PROOF_REJECTED' ? 'E2E demonstration rejection' : null,
        },
      });
    }
    createdRegistrations.push(registration);
  }

  await prisma.notification.deleteMany({ where: { title: { startsWith: 'E2E ' }, userId: { in: [parentUser.id, admin.id] } } });
  await prisma.notification.createMany({
    data: [
      { userId: parentUser.id, audience: 'LEARNER', type: 'GENERAL', title: 'E2E unread notice', message: 'Unread mobile notification.' },
      { userId: parentUser.id, audience: 'LEARNER', type: 'GENERAL', title: 'E2E read notice', message: 'Read mobile notification.', isRead: true, readAt: new Date() },
      { userId: admin.id, audience: 'ADMIN', type: 'ANNOUNCEMENT', title: 'E2E admin notice', message: 'Administrator notification.' },
    ],
  });
  await prisma.auditLog.createMany({
    data: [
      ...Array.from({ length: 70 }, (_, index) => ({
        performedById: admin.id,
        action: `E2E_AUDIT_${String(index + 1).padStart(3, '0')}`,
        entityType: 'Registration',
        entityId: createdRegistrations[index % createdRegistrations.length].id,
        details: { fixture: true, index: index + 1 },
      })),
      {
        performedById: admin.id,
        action: 'E2E_REGISTRATION_FEE_WAIVED',
        entityType: 'Registration',
        entityId: createdRegistrations[3].id,
        details: { reason: 'E2E waived fee fixture' },
      },
    ],
  });

  await fs.writeFile(path.join(backendRoot, '.e2e-fixture-ids.json'), JSON.stringify({
    learnerId: selfLearner.id,
    parentLearnerIds: parentLearners.map(({ id }) => id),
    stressLearnerId: stressLearner.id,
    registrationIds: createdRegistrations.map(({ id }) => id),
    learnerRegistrationId: createdRegistrations[4].id,
    parentRegistrationId: createdRegistrations[1].id,
    paymentReviewRegistrationId: createdRegistrations[2].id,
    stressRegistrationId: createdRegistrations[0].id,
    registrationReference: createdRegistrations[0].referenceNumber,
    learnerPaymentId: createdPayments[4].id,
    parentPaymentId: createdPayments[1].id,
  }, null, 2), { mode: 0o600 });

  console.log(`E2E fixtures seeded: ${paginationUsers.length + 4} users, ${createdRegistrations.length} registrations, 71 audit entries.`);
}

seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
