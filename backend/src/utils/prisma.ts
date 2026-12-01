import { PrismaClient } from '@prisma/client';

declare global {
  var __fundaPrisma: PrismaClient | undefined;
}

const prisma = global.__fundaPrisma ?? new PrismaClient({
  log: process.env.NODE_ENV === 'development'
    ? ['warn', 'error']
    : ['error'],
});

if (process.env.NODE_ENV !== 'production') {
  global.__fundaPrisma = prisma;
}

export default prisma;
