import 'dotenv/config';
import app from '../index';
import prisma from '../utils/prisma';
import { assertTestDatabaseTarget } from './testDatabaseGuard';

async function startTestApi(): Promise<void> {
  const target = assertTestDatabaseTarget();
  console.log(`Test API database target: host=${target.host}, database=${target.databaseName}, branch=test.`);
  await prisma.$connect();

  const port = Number.parseInt(process.env.PORT ?? '3001', 10);
  const server = app.listen(port, () => {
    console.log(`Test API listening on port ${port}.`);
  });

  const shutdown = async () => {
    server.close(async (error) => {
      await prisma.$disconnect();
      if (error) {
        console.error('Test API failed to close cleanly:', error);
        process.exitCode = 1;
      }
    });
  };
  process.once('SIGINT', () => void shutdown());
  process.once('SIGTERM', () => void shutdown());
}

startTestApi().catch((error: unknown) => {
  console.error('Test API startup failed:', error);
  process.exitCode = 1;
});
