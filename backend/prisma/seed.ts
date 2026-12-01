import 'dotenv/config';
import prisma from '../src/utils/prisma';
import { getAdminEmail } from '../src/auth/adminConfig';
import { syncAdminRoles } from '../src/auth/roleSync';
import { migrateRegistrationFeeFlow } from '../src/services/registrationFeeMigration';

async function main() {
  console.log('🌱 Seeding JSON application data...');

  const adminEmail = getAdminEmail();

  // ─── Grades ─────────────────────────────────────────────────────────────────
  const grades = [
    { name: 'Grade 8', sortOrder: 8 },
    { name: 'Grade 9', sortOrder: 9 },
    { name: 'Grade 10', sortOrder: 10 },
    { name: 'Grade 11', sortOrder: 11 },
    { name: 'Grade 12', sortOrder: 12 },
  ];

  for (const grade of grades) {
    await prisma.grade.upsert({
      where: { name: grade.name },
      update: {},
      create: grade,
    });
  }
  console.log('✅ Grades seeded');

  // ─── Subjects ────────────────────────────────────────────────────────────────
  const subjects = [
    { name: 'Mathematics', code: 'MATH' },
    { name: 'Mathematical Literacy', code: 'ML' },
    { name: 'Physical Sciences', code: 'PS' },
    { name: 'Life Sciences', code: 'LS' },
    { name: 'Accounting', code: 'ACC' },
    { name: 'Business Studies', code: 'BS' },
    { name: 'Economics', code: 'ECO' },
    { name: 'Geography', code: 'GEO' },
    { name: 'History', code: 'HIST' },
    { name: 'English Home Language', code: 'EHL' },
    { name: 'English First Additional Language', code: 'EFAL' },
    { name: 'Afrikaans', code: 'AFR' },
    { name: 'Life Orientation', code: 'LO' },
    { name: 'Information Technology', code: 'IT' },
    { name: 'Computer Applications Technology', code: 'CAT' },
  ];

  for (const subject of subjects) {
    await prisma.subject.upsert({
      where: { name: subject.name },
      update: {},
      create: subject,
    });
  }
  console.log('✅ Subjects seeded');

  await syncAdminRoles();
  await migrateRegistrationFeeFlow();
  console.log(`ℹ️  Sign up with ${adminEmail} to create the administrator account if it does not exist.`);

  // ─── Sample programmes ────────────────────────────────────────────────────────
  const intakeYear = '2027';
  const programmes = [
    {
      id: 'UPGRADING',
      name: 'Upgrading Programme',
      description: 'Intensive subject upgrading for learners wanting to improve their results in key subjects.',
      type: 'SUBJECT_UPGRADING' as const,
      fee: 2600,
      registrationFee: 1000,
      requiresSubjectSelection: false,
      boardingRequired: false,
      academicYear: intakeYear,
      intakeName: `${intakeYear} Term 1`,
    },
    {
      id: 'BOARDING',
      name: 'Funda Boarding House',
      description: 'Grade 8-12 enrollment at Funda Boarding House in Pietermaritzburg, Edendale. Includes accommodation, extra classes, homework support, and meals. Monthly fee: R2,600. A non-refundable R1,000 registration fee is required to reserve a space.',
      type: 'BOARDING' as const,
      fee: 2600,
      registrationFee: 1000,
      requiresSubjectSelection: false,
      boardingRequired: true,
      academicYear: intakeYear,
      intakeName: `${intakeYear} Term 1`,
    },
    {
      id: 'AFTER_SCHOOL',
      name: 'After-School Programme',
      description: 'Ongoing after-school academic support for learners who need help in specific subjects.',
      type: 'AFTER_SCHOOL' as const,
      fee: 300,
      registrationFee: 1000,
      requiresSubjectSelection: false,
      boardingRequired: false,
      academicYear: intakeYear,
      intakeName: `${intakeYear} Term 1`,
    },
  ];

  for (const programme of programmes) {
    const legacyNames = programme.id === 'UPGRADING'
      ? ['Subject Upgrading 2025', programme.name]
      : programme.id === 'AFTER_SCHOOL' ? ['After-School Programme 2025', programme.name] : [];
    const existing = await prisma.programme.findUnique({ where: { id: programme.id } });
    const legacyProgramme = !existing && legacyNames.length > 0
      ? await prisma.programme.findFirst({ where: { name: { in: legacyNames } } })
      : null;
    if (legacyProgramme) {
      await prisma.programme.update({
        where: { id: legacyProgramme.id },
        data: {
          name: programme.name,
          description: programme.description,
          fee: programme.fee,
          registrationFee: programme.registrationFee,
          academicYear: programme.academicYear,
          intakeName: programme.intakeName,
          billingFrequency: 'MONTHLY',
          requiresSubjectSelection: false,
          boardingRequired: programme.boardingRequired,
          status: 'ACTIVE',
        },
      });
    } else {
      await prisma.programme.upsert({
        where: { id: programme.id },
        update: {
          ...(programme.id === 'BOARDING' ? { description: programme.description, fee: programme.fee } : {}),
          registrationFee: programme.registrationFee,
          academicYear: programme.academicYear,
          intakeName: programme.intakeName,
          requiresSubjectSelection: false,
          boardingRequired: programme.boardingRequired,
        },
        create: {
          ...programme,
          billingFrequency: 'MONTHLY',
          status: 'ACTIVE',
        },
      });
    }
  }
  console.log('✅ Initial programmes seeded');

  const storedProgrammes = await prisma.programme.findMany();
  for (const programme of storedProgrammes) {
    const intakeName = programme.intakeName?.replace(/^2026\b/, '2027');
    if (!intakeName || intakeName === programme.intakeName) continue;
    await prisma.programme.update({
      where: { id: programme.id },
      data: {
        academicYear: programme.academicYear === '2026' ? '2027' : undefined,
        intakeName,
      },
    });
  }

  const registrations = await prisma.registration.findMany();
  for (const registration of registrations) {
    const intakeName = registration.intakeName?.replace(/^2026\b/, '2027');
    if (!intakeName || intakeName === registration.intakeName) continue;
    await prisma.registration.update({
      where: { id: registration.id },
      data: {
        academicYear: registration.academicYear === '2026' ? '2027' : undefined,
        intakeName,
      },
    });
  }

  const pendingBoardingRegistrations = await prisma.registration.findMany({
    where: { programmeId: 'BOARDING', status: 'REGISTRATION_FEE_PENDING' },
    include: {
      payments: {
        where: { type: 'REGISTRATION_FEE', status: 'NOT_PAID' },
        include: { proofs: true },
      },
    },
  });
  let updatedPendingBoardingFees = 0;
  for (const registration of pendingBoardingRegistrations) {
    const untouchedPayments = registration.payments.filter((payment) =>
      (payment.amountClaimed === null || payment.amountClaimed === undefined) &&
      payment.proofs.length === 0,
    );
    if (untouchedPayments.length === 0) continue;

    await prisma.registration.update({
      where: { id: registration.id },
      data: { registrationFeeCents: 100000, registrationFeeSnapshot: '1000.00' },
    });
    for (const payment of untouchedPayments) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { amountCents: 100000, amountDue: '1000.00' },
      });
      updatedPendingBoardingFees++;
    }
  }
  if (updatedPendingBoardingFees > 0) {
    console.log(`✅ ${updatedPendingBoardingFees} unpaid boarding registration fee(s) updated`);
  }

  // ─── Default Bank Details ──────────────────────────────────────────────────────
  const bankDetails = {
    bankName: 'FNB',
    accountHolder: 'Funda The After School Programme',
    accountNumber: '63028790293',
    accountType: 'Current Account',
    branchCode: '',
    paymentReferenceFormat: 'Use the registration reference shown on your account',
    additionalInstructions: 'A non-refundable R1,000 registration fee is required to reserve a space. Please use your registration reference as the payment reference and upload proof of payment after transfer.',
  };
  const updatedBankDetails = await prisma.bankDetails.updateMany({
    where: { isActive: true },
    data: bankDetails,
  });
  if (updatedBankDetails.count === 0) {
    await prisma.bankDetails.create({
      data: { ...bankDetails, isActive: true },
    });
    console.log('✅ Default bank details created');
  } else {
    console.log('✅ Active bank details updated');
  }

  console.log('\n🎉 JSON application data seeded successfully!');
  console.log(`   Administrator email: ${adminEmail}`);
  console.log('   The administrator password is set during the first signup.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
