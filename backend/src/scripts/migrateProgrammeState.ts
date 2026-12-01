import 'dotenv/config';
import prisma from '../utils/prisma';
import { migrateProgrammeState } from '../services/registrationFeeMigration';

const dryRun = process.argv.includes('--dry-run');

async function main(): Promise<void> {
  console.log('Before applying migrations, back up PostgreSQL and the private upload directories.');
  const report = await migrateProgrammeState(dryRun);
  console.log(JSON.stringify({
    mode: dryRun ? 'dry-run' : 'apply',
    registrationFeeConfirmationsAffected: report.registrationFeeConfirmations,
    accommodationBackfillsAffected: report.accommodationBackfills,
  }, null, 2));
  await prisma.$disconnect();
}

void main();
