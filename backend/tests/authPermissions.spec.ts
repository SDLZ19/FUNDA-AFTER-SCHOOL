import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import request from 'supertest';
import type { Express } from 'express';
import type { PrismaClient, User } from '@prisma/client';

let app: Express;
let prisma: PrismaClient;
let signToken: (user: { id: string }) => string;
let syncAdminRoles: () => Promise<void>;
let migrateRegistrationFeeFlow: () => Promise<void>;
let getAdminEmail: () => string;
let rolePermissions: typeof import('../src/auth/permissions').rolePermissions;
let can: typeof import('../src/auth/permissions').can;
let testDataDir: string;

async function createUser(
  email: string,
  role: 'ADMIN' | 'LEARNER' = 'LEARNER',
  accountStatus: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' = 'ACTIVE',
): Promise<User> {
  return prisma.user.create({
    data: {
      email,
      fullName: email.split('@')[0],
      role,
      accountStatus,
      consentGiven: true,
    },
  });
}

async function tokenFor(user: User): Promise<string> {
  const token = signToken({ id: user.id });
  await prisma.session.create({
    data: { userId: user.id, token, expiresAt: new Date(Date.now() + 60_000) },
  });
  return token;
}

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-only-secret';
  process.env.ADMIN_EMAIL = '  Admin@Example.com ';
  testDataDir = mkdtempSync(path.join(os.tmpdir(), 'funda-access-test-'));
  process.env.FUNDA_DATA_DIR = testDataDir;
  process.env.UPLOAD_DIR = path.join(testDataDir, 'uploads', 'proofs');
  process.env.RESULTS_UPLOAD_DIR = path.join(testDataDir, 'uploads', 'results');

  app = (await import('../src/index')).default;
  prisma = (await import('../src/utils/prisma')).default;
  signToken = (await import('../src/utils/jwt')).signToken;
  syncAdminRoles = (await import('../src/auth/roleSync')).syncAdminRoles;
  migrateRegistrationFeeFlow = (await import('../src/services/registrationFeeMigration')).migrateRegistrationFeeFlow;
  getAdminEmail = (await import('../src/auth/adminConfig')).getAdminEmail;
  const permissions = await import('../src/auth/permissions');
  rolePermissions = permissions.rolePermissions;
  can = permissions.can;
});

after(async () => {
  if (prisma) await prisma.$disconnect();
  if (testDataDir) rmSync(testDataDir, { recursive: true, force: true });
});

describe('authorization and role synchronization', () => {
  let admin: User;
  let learnerA: User;
  let learnerB: User;
  let learnerAToken: string;
  let learnerBToken: string;
  let adminToken: string;
  let learnerBProfileId: string;
  let learnerBRegistrationId: string;

  before(async () => {
    admin = await createUser('ADMIN@example.com', 'LEARNER');
    const incorrectlyPrivilegedUser = await createUser('former-admin@example.com', 'ADMIN');
    learnerA = await createUser('learner-a@example.com');
    learnerB = await createUser('learner-b@example.com');

    await syncAdminRoles();
    assert.equal(getAdminEmail(), 'admin@example.com');
    assert.equal((await prisma.user.findUnique({ where: { id: admin.id } }))?.role, 'ADMIN');
    assert.equal(await prisma.user.count({
      where: { email: { equals: 'admin@example.com', mode: 'insensitive' } },
    }), 1);
    assert.equal((await prisma.user.findUnique({ where: { id: incorrectlyPrivilegedUser.id } }))?.role, 'LEARNER');

    learnerAToken = await tokenFor(learnerA);
    learnerBToken = await tokenFor(learnerB);
    adminToken = await tokenFor(admin);

    const learnerBProfile = await prisma.learner.create({
      data: { userId: learnerB.id, fullName: 'Learner B Profile' },
    });
    learnerBProfileId = learnerBProfile.id;

    const programme = await prisma.programme.create({
      data: { name: 'Test Programme', type: 'AFTER_SCHOOL', fee: 100 },
    });
    const registration = await prisma.registration.create({
      data: {
        referenceNumber: 'TEST-REG-001',
        learnerId: learnerBProfile.id,
        programmeId: programme.id,
      },
    });
    learnerBRegistrationId = registration.id;
  });

  it('validates the required administrator email configuration', () => {
    const configuredEmail = process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_EMAIL;
    assert.throws(() => getAdminEmail(), /ADMIN_EMAIL must be set to a valid email address/);
    process.env.ADMIN_EMAIL = 'not-an-email';
    assert.throws(() => getAdminEmail(), /ADMIN_EMAIL must be set to a valid email address/);
    process.env.ADMIN_EMAIL = configuredEmail;
  });

  it('provides the public Google client configuration for the frontend', async () => {
    const response = await request(app)
      .get('/api/auth/google/config')
      .expect(200);
    assert.equal(response.body.success, true);
    assert.ok(response.body.data.clientId === null || typeof response.body.data.clientId === 'string');
  });

  it('resolves linked Google identities to their user record', async () => {
    const identityUser = await createUser('google-identity@example.com');
    await prisma.userIdentity.create({
      data: {
        userId: identityUser.id,
        provider: 'google',
        providerSub: 'test-google-subject',
      },
    });

    const linkedIdentity = await prisma.userIdentity.findUnique({
      where: {
        provider_providerSub: {
          provider: 'google',
          providerSub: 'test-google-subject',
        },
      },
      include: { user: true },
    });

    assert.ok(linkedIdentity);
    assert.equal(linkedIdentity.user.id, identityUser.id);
  });

  it('grants learners own-scoped permissions and access to their notifications', () => {
    assert.equal(rolePermissions.LEARNER.every(
      (permission) => permission === 'notifications:read' || permission.endsWith(':own'),
    ), true);
    assert.equal(can('LEARNER', 'notifications:read'), true);
  });

  it('synchronizes the configured administrator role from the normalized email', async () => {
    await syncAdminRoles();
    assert.equal((await prisma.user.findUnique({ where: { id: admin.id } }))?.role, 'ADMIN');
    assert.equal((await prisma.user.findUnique({ where: { id: learnerA.id } }))?.role, 'LEARNER');
  });

  it('limits learner notifications to their own account and rejects admin routes', async () => {
    const learnerNotification = await prisma.notification.create({
      data: {
        userId: learnerA.id,
        audience: 'USER',
        type: 'REGISTRATION_ACCEPTED',
        title: 'Registration Confirmed',
        message: 'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.',
      },
    });
    await prisma.notification.create({
      data: {
        userId: admin.id,
        audience: 'ADMIN',
        type: 'GENERAL',
        title: 'Admin-only notification',
        message: 'This must not be visible to learners.',
      },
    });

    const learnerNotifications = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(200);
    assert.ok(learnerNotifications.body.data.notifications.some(
      (notification: { id: string; message: string }) =>
        notification.id === learnerNotification.id &&
        notification.message === 'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.',
    ));
    assert.equal(learnerNotifications.body.data.notifications.some(
      (notification: { title: string }) => notification.title === 'Admin-only notification',
    ), false);

    await request(app)
      .patch(`/api/notifications/${learnerNotification.id}/read`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(200);

    await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(403);

    await request(app)
      .get('/api/payments/admin/pending-proofs')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(403);

    await request(app)
      .get('/api/programmes/subjects/all')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(403);

    await request(app)
      .get('/api/courseware')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(200);
  });

  it('lets an administrator reject results with feedback and notifies the learner', async () => {
    const document = await prisma.resultsDocument.create({
      data: {
        registrationId: learnerBRegistrationId,
        storedFilename: 'results-rejected.pdf',
        originalName: 'results.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 100,
        uploadedById: learnerB.id,
      },
    });

    await request(app)
      .patch(`/api/registrations/${learnerBRegistrationId}/results/review`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .send({ decision: 'REJECTED', feedback: 'Please upload a clearer report.' })
      .expect(403);

    await request(app)
      .patch(`/api/registrations/${learnerBRegistrationId}/results/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECTED', feedback: '   ' })
      .expect(422);

    await request(app)
      .patch(`/api/registrations/${learnerBRegistrationId}/results/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'REJECTED', feedback: 'Please upload a clearer report.' })
      .expect(200);

    assert.equal(
      (await prisma.resultsDocument.findUnique({ where: { id: document.id } }))?.reviewStatus,
      'REJECTED',
    );
    const notifications = await prisma.notification.findMany({
      where: { userId: learnerB.id, audience: 'USER', title: 'Results document rejected' },
    });
    assert.ok(notifications.some((notification) => notification.message.includes('Please upload a clearer report.')));
  });

  it('lets an administrator accept a pending results document', async () => {
    const sourceRegistration = await prisma.registration.findUnique({
      where: { id: learnerBRegistrationId },
      select: { programmeId: true },
    });
    assert.ok(sourceRegistration);
    const registration = await prisma.registration.create({
      data: {
        referenceNumber: 'TEST-REG-RESULT-ACCEPT',
        learnerId: learnerBProfileId,
        programmeId: sourceRegistration.programmeId,
      },
    });
    const document = await prisma.resultsDocument.create({
      data: {
        registrationId: registration.id,
        storedFilename: 'results-accepted.pdf',
        originalName: 'results.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 100,
        uploadedById: learnerB.id,
      },
    });

    await request(app)
      .patch(`/api/registrations/${registration.id}/results/review`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'ACCEPTED' })
      .expect(200);

    assert.equal(
      (await prisma.resultsDocument.findUnique({ where: { id: document.id } }))?.reviewStatus,
      'ACCEPTED',
    );
  });

  it('submits results for admin review even when the learner grade is outside programme grades', async () => {
    const gradeReviewUser = await createUser('grade-review@example.com');
    const gradeReviewToken = await tokenFor(gradeReviewUser);
    const learnerGrade = await prisma.grade.create({ data: { name: 'Grade 10' } });
    const programmeGrade = await prisma.grade.create({ data: { name: 'Grade 11' } });
    const gradeReviewLearner = await prisma.learner.create({
      data: {
        userId: gradeReviewUser.id,
        fullName: 'Grade Review Learner',
        gradeId: learnerGrade.id,
      },
    });
    const programme = await prisma.programme.create({
      data: { name: 'Grade review programme', type: 'AFTER_SCHOOL', fee: 100 },
    });
    await prisma.programmeGrade.create({
      data: { programmeId: programme.id, gradeId: programmeGrade.id },
    });

    const response = await request(app)
      .post('/api/registrations')
      .set('Authorization', `Bearer ${gradeReviewToken}`)
      .field('learnerId', gradeReviewLearner.id)
      .field('programmeId', programme.id)
      .attach('resultsDocument', Buffer.from('%PDF-1.4 test report'), {
        filename: 'results.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    const savedRegistration = await prisma.registration.findUnique({
      where: { id: response.body.data.id },
      include: { resultsDocument: true },
    });
    assert.equal(savedRegistration?.resultsDocument?.reviewStatus, 'PENDING_REVIEW');
    const adminNotifications = await prisma.notification.findMany({
      where: { userId: admin.id, audience: 'ADMIN', entityId: response.body.data.id },
    });
    assert.ok(adminNotifications.some((notification) => notification.title === 'Registration Submitted'));
  });

  it('uses the learner gender to count legacy boarding registrations without an accommodation value', async () => {
    const boardingUser = await createUser('boarding-learner@example.com');
    const boardingLearner = await prisma.learner.create({
      data: { userId: boardingUser.id, fullName: 'Boarding Learner', gender: 'Female' },
    });
    const programme = await prisma.programme.create({
      data: {
        name: 'Boarding allocation summary',
        type: 'BOARDING',
        fee: 100,
        boardingRequired: true,
      },
    });
    await prisma.registration.create({
      data: {
        referenceNumber: 'TEST-REG-BOARDING-ALLOCATION',
        learnerId: boardingLearner.id,
        programmeId: programme.id,
        academicYear: String(new Date().getFullYear()),
        status: 'REGISTRATION_FEE_PENDING',
      },
    });

    const response = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const summary = response.body.data.programmes.find(
      (item: { id: string }) => item.id === programme.id,
    );
    assert.equal(summary.girls.applied, 1);
    assert.equal(summary.boys.applied, 0);
    assert.equal(summary.unassigned, 0);
  });

  it('includes current-year registrations that do not have an academic year saved', async () => {
    const learnerUser = await createUser('yearless-registration@example.com');
    const learner = await prisma.learner.create({
      data: { userId: learnerUser.id, fullName: 'Yearless Registration Learner' },
    });
    const programme = await prisma.programme.create({
      data: { name: 'Yearless registration summary', type: 'AFTER_SCHOOL', fee: 100 },
    });
    await prisma.registration.create({
      data: {
        referenceNumber: 'TEST-REG-YEARLESS-STATS',
        learnerId: learner.id,
        programmeId: programme.id,
        status: 'REGISTRATION_FEE_PENDING',
      },
    });

    const response = await request(app)
      .get(`/api/admin/stats?academicYear=${new Date().getFullYear()}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const summary = response.body.data.programmes.find(
      (item: { id: string }) => item.id === programme.id,
    );
    assert.equal(summary.applied, 1);
  });

  it('includes current-year registrations even when their saved academic year differs', async () => {
    const year = new Date().getFullYear();
    const learnerUser = await createUser('mismatched-year-registration@example.com');
    const learner = await prisma.learner.create({
      data: { userId: learnerUser.id, fullName: 'Mismatched Year Registration Learner' },
    });
    const programme = await prisma.programme.create({
      data: { name: 'Mismatched year registration summary', type: 'AFTER_SCHOOL', fee: 100 },
    });
    await prisma.registration.create({
      data: {
        referenceNumber: 'TEST-REG-MISMATCHED-YEAR-STATS',
        learnerId: learner.id,
        programmeId: programme.id,
        academicYear: String(year + 1),
        status: 'CONFIRMED',
        createdAt: new Date(Date.UTC(year, 5, 15)),
      },
    });

    const response = await request(app)
      .get(`/api/admin/stats?academicYear=${year}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const summary = response.body.data.programmes.find(
      (item: { id: string }) => item.id === programme.id,
    );
    assert.equal(summary.applied, 1);
    assert.equal(summary.enrolled, 1);
  });

  it('prevents one learner from reading or modifying another learner’s profile and registration', async () => {
    await request(app)
      .get(`/api/learners/${learnerBProfileId}`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(403);

    await request(app)
      .patch(`/api/learners/${learnerBProfileId}`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .send({ schoolName: 'Unauthorised edit' })
      .expect(403);

    await request(app)
      .get(`/api/registrations/${learnerBRegistrationId}`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(404);

    await request(app)
      .delete(`/api/registrations/${learnerBRegistrationId}`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(404);

    const registration = await prisma.registration.findUnique({
      where: { id: learnerBRegistrationId },
      select: { programmeId: true },
    });
    assert.ok(registration);
    await request(app)
      .post('/api/registrations')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .send({
        learnerId: learnerBProfileId,
        programmeId: registration.programmeId,
        subjectIds: ['unselected-subject'],
      })
      .expect(403);
  });

  it('requires a WhatsApp number when creating a learner profile', async () => {
    const response = await request(app)
      .post('/api/learners')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .send({
        fullName: 'Learner Missing WhatsApp',
        gradeId: 'validation-only-grade',
        relationship: 'parent',
        gender: 'Female',
        contactNumber: '0612345678',
      })
      .expect(422);

    assert.ok(response.body.errors.includes('WhatsApp number is required.'));
  });

  it('returns the authenticated learner’s onboarding state', async () => {
    const response = await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${learnerBToken}`)
      .expect(200);
    assert.equal(response.body.data.accountType, learnerB.accountType);
    assert.deepEqual(response.body.data.onboarding, {
      hasProfile: true,
      hasRegistration: true,
      hasSubjects: false,
      paymentSubmitted: false,
      registrationFeePending: false,
      awaitingPaymentVerification: false,
      subjectsUnlocked: false,
      packagePaymentPending: false,
    });
  });

  it('ignores requested roles and grants ADMIN only to the first signup at ADMIN_EMAIL', async () => {
    const ordinarySignup = await request(app)
      .post('/api/auth/register')
      .send({
        fullName: 'Role Claim Test',
        email: 'role-claim@example.com',
        password: 'Password123!',
        confirmPassword: 'Password123!',
        consentGiven: true,
        role: 'ADMIN',
      })
      .expect(201);
    assert.equal(ordinarySignup.body.data.user.role, 'LEARNER');

    const configuredEmail = process.env.ADMIN_EMAIL;
    process.env.ADMIN_EMAIL = ' Bootstrap@Example.com ';
    try {
      const adminSignup = await request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'First Admin',
          email: 'BOOTSTRAP@example.com',
          password: 'Password123!',
          confirmPassword: 'Password123!',
          consentGiven: true,
          role: 'LEARNER',
        })
        .expect(201);
      assert.equal(adminSignup.body.data.user.role, 'ADMIN');

      const adminLogin = await request(app)
        .post('/api/auth/login')
        .send({ email: 'bootstrap@example.com', password: 'Password123!' })
        .expect(200);
      assert.equal(adminLogin.body.data.user.role, 'ADMIN');

      await request(app)
        .post('/api/auth/register')
        .send({
          fullName: 'Second Admin',
          email: 'bootstrap@example.com',
          password: 'Password123!',
          confirmPassword: 'Password123!',
          consentGiven: true,
          role: 'ADMIN',
        })
        .expect(409);
    } finally {
      process.env.ADMIN_EMAIL = configuredEmail;
    }

    assert.equal((await prisma.user.findFirst({
      where: { email: { equals: 'role-claim@example.com', mode: 'insensitive' } },
    }))?.role, 'LEARNER');
  });

  it('rejects old tokens after an account is disabled or deleted', async () => {
    const disabledUser = await createUser('disabled@example.com');
    const disabledToken = await tokenFor(disabledUser);
    await prisma.user.update({
      where: { id: disabledUser.id },
      data: { accountStatus: 'SUSPENDED' },
    });
    await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${disabledToken}`)
      .expect(401);

    const deletedUser = await createUser('deleted@example.com');
    const deletedToken = await tokenFor(deletedUser);
    await prisma.user.delete({ where: { id: deletedUser.id } });
    await request(app)
      .get('/api/me')
      .set('Authorization', `Bearer ${deletedToken}`)
      .expect(401);
  });

  it('allows the configured administrator to access notifications and admin features', async () => {
    const adminToken = await tokenFor(admin);
    const adminHeaders = { Authorization: `Bearer ${adminToken}` };

    await request(app).get('/api/notifications').set(adminHeaders).expect(200);
    const me = await request(app).get('/api/me').set(adminHeaders).expect(200);
    assert.equal(me.body.data.id, admin.id);
    assert.equal(me.body.data.role, 'ADMIN');
    assert.deepEqual(me.body.data.onboarding, {
      hasProfile: false,
      hasRegistration: false,
      hasSubjects: false,
      paymentSubmitted: false,
      registrationFeePending: false,
      awaitingPaymentVerification: false,
      subjectsUnlocked: false,
      packagePaymentPending: false,
    });
    await request(app).get('/api/admin/stats').set(adminHeaders).expect(200);
    await request(app).get('/api/learners/admin/all').set(adminHeaders).expect(200);
    await request(app).get('/api/registrations').set(adminHeaders).expect(200);
    await request(app).get('/api/payments/admin/pending-proofs').set(adminHeaders).expect(200);
    await request(app).get('/api/payments/admin/pending-registration-fees').set(adminHeaders).expect(200);
    await request(app).get('/api/programmes/admin/all').set(adminHeaders).expect(200);
    await request(app).get('/api/programmes/subjects/all').set(adminHeaders).expect(200);
    await request(app).get('/api/courseware').set(adminHeaders).expect(200);
    await request(app)
      .get(`/api/learners/${learnerBProfileId}`)
      .set(adminHeaders)
      .expect(200);
    await request(app)
      .get(`/api/registrations/${learnerBRegistrationId}`)
      .set(adminHeaders)
      .expect(200);
    await request(app)
      .patch(`/api/learners/${learnerBProfileId}`)
      .set(adminHeaders)
      .send({ schoolName: 'Admin update', parentAlternativePhone: '0612345678' })
      .expect(200);
  });

  it('blocks outstanding payment actions after a registration is cancelled', async () => {
    const profile = await prisma.learner.create({
      data: { userId: learnerA.id, fullName: 'Cancelled Payment Learner' },
    });
    const programme = await prisma.programme.create({
      data: { name: 'Cancelled Payment Programme', type: 'BOARDING', fee: '2200.00' },
    });
    const registration = await prisma.registration.create({
      data: {
        referenceNumber: 'CANCEL-PAYMENT-001',
        learnerId: profile.id,
        programmeId: programme.id,
        status: 'PACKAGE_PAYMENT_PENDING',
        programmeFeeSnapshot: '2200.00',
        registrationFeeSnapshot: '250.00',
        registrationFeeCents: 25000,
      },
    });
    const payment = await prisma.payment.create({
      data: {
        registrationId: registration.id,
        ownerId: learnerA.id,
        type: 'PACKAGE',
        amountCents: 220000,
        amountDue: '2200.00',
        paymentReference: registration.referenceNumber,
        status: 'NOT_PAID',
      },
    });

    await request(app)
      .delete(`/api/registrations/${registration.id}`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(200);

    const cancelled = await request(app)
      .get(`/api/registrations/${registration.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.equal(cancelled.body.data.status, 'CANCELLED');
    assert.equal(cancelled.body.data.payments[0].status, 'NOT_PAID');

    const learnerRegistrations = await request(app)
      .get('/api/registrations')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(200);
    assert.equal(
      learnerRegistrations.body.data.registrations.some((item: { id: string }) => item.id === registration.id),
      false,
    );

    const learnerProfiles = await request(app)
      .get('/api/learners')
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(200);
    const returnedProfile = learnerProfiles.body.data.find((item: { id: string }) => item.id === profile.id);
    assert.ok(returnedProfile);
    assert.equal(returnedProfile.registrations.length, 0);

    await request(app)
      .get(`/api/registrations/${registration.id}`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(404);

    await request(app)
      .get(`/api/payments/registrations/${registration.id}/instructions?type=PACKAGE`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .expect(409);

    await request(app)
      .post(`/api/payments/${payment.id}/proofs`)
      .set('Authorization', `Bearer ${learnerAToken}`)
      .field('payerName', 'Cancelled Payment')
      .field('amountClaimed', '2200.00')
      .field('transferDate', '2026-11-20')
      .attach('proof', Buffer.from('%PDF-1.4\nCancelled payment test'), {
        filename: 'cancelled-payment-proof.pdf',
        contentType: 'application/pdf',
      })
      .expect(409);
  });

  it('confirms registration after registration-fee verification and rejects package selection', async () => {
    const previousFee = process.env.REGISTRATION_FEE_AMOUNT;
    process.env.REGISTRATION_FEE_AMOUNT = '500.00';
    const profile = await prisma.learner.create({
      data: { userId: learnerA.id, fullName: 'Fee Flow Learner' },
    });
    const programme = await prisma.programme.create({
      data: { name: 'Fee Flow Programme', type: 'AFTER_SCHOOL', fee: '300.00', registrationFee: null },
    });
    const subject = await prisma.subject.create({
      data: { name: 'Fee Flow Subject', fee: '25.50' },
    });
    await prisma.programmeSubject.create({
      data: { programmeId: programme.id, subjectId: subject.id },
    });

    try {
      const created = await request(app)
        .post('/api/registrations')
        .set('Authorization', `Bearer ${learnerAToken}`)
        .field('learnerId', profile.id)
        .field('programmeId', programme.id)
        .attach('resultsDocument', Buffer.from('%PDF-1.4\n%%EOF'), {
          filename: 'results.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      const registrationId = created.body.data.id as string;
      const feePaymentId = created.body.data.payments.find(
        (payment: { type: string }) => payment.type === 'REGISTRATION_FEE',
      ).id as string;
      assert.equal(created.body.data.status, 'REGISTRATION_FEE_PENDING');
      assert.equal(created.body.data.registrationFeeCents, 50000);

      process.env.REGISTRATION_FEE_AMOUNT = '900';
      const unchangedSnapshot = await prisma.registration.findUnique({
        where: { id: registrationId },
        select: { registrationFeeCents: true },
      });
      assert.equal(unchangedSnapshot?.registrationFeeCents, 50000);

      await request(app)
        .put(`/api/registrations/${registrationId}/subjects`)
        .set('Authorization', `Bearer ${learnerAToken}`)
        .send({ subjectIds: [subject.id] })
        .expect(409);
      await request(app)
        .patch(`/api/registrations/${registrationId}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'CONFIRMED' })
        .expect(409);

      const earlyPackagePayment = await prisma.payment.create({
        data: {
          registrationId,
          ownerId: learnerA.id,
          type: 'PACKAGE',
          amountCents: 32550,
          amountDue: '325.50',
          status: 'NOT_PAID',
        },
      });
      await request(app)
        .post(`/api/payments/${earlyPackagePayment.id}/proofs`)
        .set('Authorization', `Bearer ${learnerAToken}`)
        .field('payerName', 'Fee Flow')
        .field('amountClaimed', '325.50')
        .field('transferDate', '2026-03-01')
        .attach('proof', Buffer.from('%PDF-1.4\nFee flow test'), {
          filename: 'package-proof.pdf',
          contentType: 'application/pdf',
        })
        .expect(409);
      await prisma.payment.delete({ where: { id: earlyPackagePayment.id } });

      const feeProofPayload = () => request(app)
        .post(`/api/registrations/${registrationId}/registration-fee/proof`)
        .set('Authorization', `Bearer ${learnerAToken}`)
        .field('payerName', 'Fee Flow')
        .field('amountClaimed', '500.00')
        .field('transferDate', '2026-03-01')
        .attach('proof', Buffer.from('%PDF-1.4\nFee flow test'), {
          filename: 'registration-fee-proof.pdf',
          contentType: 'application/pdf',
        });

      await request(app)
        .post(`/api/registrations/${registrationId}/registration-fee/proof`)
        .set('Authorization', `Bearer ${learnerBToken}`)
        .field('payerName', 'Other Learner')
        .field('amountClaimed', '500.00')
        .field('transferDate', '2026-03-01')
        .attach('proof', Buffer.from('%PDF-1.4\nOwner check'), {
          filename: 'other-proof.pdf',
          contentType: 'application/pdf',
        })
        .expect(403);

      const firstProof = await feeProofPayload().expect(201);
      await feeProofPayload().expect(409);
      await request(app)
        .patch(`/api/payments/proofs/${firstProof.body.data.id}/review`)
        .set('Authorization', `Bearer ${learnerAToken}`)
        .send({ decision: 'CONFIRM' })
        .expect(403);
      await request(app)
        .post(`/api/registrations/${registrationId}/registration-fee/waive`)
        .set('Authorization', `Bearer ${learnerAToken}`)
        .send({ reason: 'Not an administrator' })
        .expect(403);

      await request(app)
        .patch(`/api/payments/proofs/${firstProof.body.data.id}/review`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'REJECT', rejectionReason: 'Receipt is unreadable' })
        .expect(200);
      const replacementProof = await feeProofPayload().expect(201);
      await request(app)
        .patch(`/api/payments/proofs/${replacementProof.body.data.id}/review`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ decision: 'CONFIRM' })
        .expect(200);

      const beforeSelection = await prisma.registration.findUnique({
        where: { id: registrationId },
        select: { status: true, registrationFeeCents: true },
      });
      assert.equal(beforeSelection?.status, 'CONFIRMED');
      assert.equal(beforeSelection?.registrationFeeCents, 50000);

      const confirmationNotifications = await prisma.notification.findMany({
        where: { userId: learnerA.id, relatedId: registrationId },
        select: { type: true, title: true, message: true },
      });
      assert.ok(confirmationNotifications.some((notification) =>
        notification.type === 'PAYMENT_CONFIRMED' && notification.title === 'Payment Confirmed',
      ));
      assert.ok(confirmationNotifications.some((notification) =>
        notification.type === 'REGISTRATION_ACCEPTED' &&
        notification.title === 'Registration Confirmed' &&
        notification.message === 'Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.',
      ));

      await request(app)
        .put(`/api/registrations/${registrationId}/subjects`)
        .set('Authorization', `Bearer ${learnerAToken}`)
        .send({ subjectIds: [subject.id] })
        .expect(409);
      assert.equal(
        (await prisma.registration.findUnique({ where: { id: registrationId }, select: { status: true } }))?.status,
        'CONFIRMED',
      );

      const waiverRegistration = await request(app)
        .post('/api/registrations')
        .set('Authorization', `Bearer ${learnerAToken}`)
        .field('learnerId', profile.id)
        .field('programmeId', (await prisma.programme.create({
          data: { name: 'Waiver Programme', type: 'AFTER_SCHOOL', fee: '300.00', registrationFee: null },
        })).id)
        .attach('resultsDocument', Buffer.from('%PDF-1.4\n%%EOF'), {
          filename: 'results.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      await request(app)
        .post(`/api/registrations/${waiverRegistration.body.data.id}/registration-fee/waive`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'Approved fee waiver' })
        .expect(200);
      assert.equal(
        (await prisma.registration.findUnique({ where: { id: waiverRegistration.body.data.id }, select: { status: true } }))?.status,
        'CONFIRMED',
      );
      const waivedPayment = await prisma.payment.findFirst({
        where: { registrationId: waiverRegistration.body.data.id, type: 'REGISTRATION_FEE' },
      });
      assert.equal(waivedPayment?.reviewedById, admin.id);
      assert.equal(waivedPayment?.reviewNote, 'Waived: Approved fee waiver');
      assert.ok(await prisma.payment.findUnique({ where: { id: feePaymentId } }));
    } finally {
      if (previousFee === undefined) delete process.env.REGISTRATION_FEE_AMOUNT;
      else process.env.REGISTRATION_FEE_AMOUNT = previousFee;
    }
  });

  it('prevents an administrator from changing their own account status', async () => {
    const adminToken = await tokenFor(admin);
    await request(app)
      .patch(`/api/users/${admin.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'SUSPENDED' })
      .expect(403);

    assert.equal(
      (await prisma.user.findUnique({ where: { id: admin.id } }))?.accountStatus,
      'ACTIVE',
    );
  });

  it('migrates legacy registrations without replacing payment records or proof files', async () => {
    const programme = await prisma.programme.create({
      data: { name: 'Legacy Migration Programme', type: 'AFTER_SCHOOL', fee: '250.00' },
    });
    const registration = await prisma.registration.create({
      data: {
        referenceNumber: 'LEGACY-MIGRATION-001',
        learnerId: learnerBProfileId,
        programmeId: programme.id,
        status: 'PENDING_PAYMENT',
      },
    });
    const payment = await prisma.payment.create({
      data: {
        registrationId: registration.id,
        amountDue: '250.00',
        status: 'PROOF_SUBMITTED',
      },
    });
    const proof = await prisma.paymentProof.create({
      data: {
        registrationId: registration.id,
        paymentId: payment.id,
        storedFilename: 'legacy-proof.pdf',
        originalName: 'legacy-proof.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 16,
        payerName: 'Legacy Payer',
        amountClaimed: '250.00',
        transferDate: new Date('2026-03-01'),
        uploadedById: learnerB.id,
        status: 'PROOF_SUBMITTED',
      },
    });
    const verifiedRegistration = await prisma.registration.create({
      data: {
        referenceNumber: 'LEGACY-MIGRATION-002',
        learnerId: learnerBProfileId,
        programmeId: programme.id,
        status: 'PENDING_PAYMENT',
      },
    });
    const verifiedPayment = await prisma.payment.create({
      data: {
        registrationId: verifiedRegistration.id,
        amountDue: '250.00',
        status: 'PAYMENT_CONFIRMED',
        confirmedAt: new Date('2026-03-02'),
      },
    });

    await migrateRegistrationFeeFlow();

    const migratedRegistration = await prisma.registration.findUnique({
      where: { id: registration.id },
    });
    const migratedPayment = await prisma.payment.findUnique({ where: { id: payment.id } });
    const migratedProof = await prisma.paymentProof.findUnique({ where: { id: proof.id } });
    const migratedVerifiedRegistration = await prisma.registration.findUnique({
      where: { id: verifiedRegistration.id },
    });
    const migratedVerifiedPayment = await prisma.payment.findUnique({ where: { id: verifiedPayment.id } });
    assert.equal(migratedRegistration?.status, 'PACKAGE_PAYMENT_SUBMITTED');
    assert.equal(migratedPayment?.id, payment.id);
    assert.equal(migratedPayment?.type, 'PACKAGE');
    assert.equal(migratedProof?.id, proof.id);
    assert.equal(migratedProof?.storedFilename, 'legacy-proof.pdf');
    assert.equal(migratedVerifiedRegistration?.status, 'CONFIRMED');
    assert.equal(migratedVerifiedPayment?.id, verifiedPayment.id);
  });

  it('includes the acting user role and account type in audit logs', async () => {
    const adminToken = await tokenFor(admin);
    const target = await createUser('audit-target@example.com');

    await request(app)
      .patch(`/api/users/${target.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ accountStatus: 'INACTIVE' })
      .expect(200);

    const auditResponse = await request(app)
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const statusChange = auditResponse.body.data.logs.find(
      (log: { action: string; entityId?: string }) =>
        log.action === 'USER_STATUS_CHANGED' && log.entityId === target.id,
    );

    assert.equal(statusChange?.performedBy.role, 'ADMIN');
    assert.equal(statusChange?.performedBy.accountType, admin.accountType);
  });
});
