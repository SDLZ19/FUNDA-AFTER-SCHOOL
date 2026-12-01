import prisma from './prisma';
import { NotificationType } from '@prisma/client';

export interface NotifyAdminsInput {
  type: NotificationType;
  title: string;
  message: string;
  link: string;
  entityType: string;
  entityId: string;
  dedupeKey: string;
}

export async function notifyAdmins(input: NotifyAdminsInput): Promise<void> {
  try {
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', accountStatus: 'ACTIVE' },
      select: { id: true },
    });
    for (const admin of admins) {
      const existing = await prisma.notification.findFirst({
        where: { dedupeKey: `${input.dedupeKey}:${admin.id}` },
        select: { id: true },
      });
      if (existing) continue;
      await prisma.notification.create({
        data: {
          userId: admin.id,
          audience: 'ADMIN',
          type: input.type,
          title: input.title,
          message: input.message,
          link: input.link,
          relatedId: input.entityId,
          entityType: input.entityType,
          entityId: input.entityId,
          dedupeKey: `${input.dedupeKey}:${admin.id}`,
        },
      });
    }
  } catch (error) {
    console.error('[Notification] Failed to notify administrators.');
  }
}

export async function createNotification(
  userId: string,
  type: NotificationType,
  title: string,
  message: string,
  relatedId?: string,
): Promise<void> {
  try {
    await prisma.notification.create({
      data: { userId, audience: 'USER', type, title, message, relatedId: relatedId ?? null },
    });
  } catch (err) {
    console.error('[Notification] Failed to create notification:', err);
  }
}
