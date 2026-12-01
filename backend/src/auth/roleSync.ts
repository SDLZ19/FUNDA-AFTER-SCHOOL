import prisma from '../utils/prisma';
import { getAdminEmail, normalizeEmail } from './adminConfig';

export async function syncAdminRoles(): Promise<void> {
  const adminEmail = getAdminEmail();
  const users = await prisma.user.findMany({
    select: { id: true, email: true, role: true },
  });

  for (const user of users) {
    const role = normalizeEmail(user.email) === adminEmail ? 'ADMIN' : 'LEARNER';
    if (user.role !== role) {
      await prisma.user.update({ where: { id: user.id }, data: { role } });
    }
  }
}
