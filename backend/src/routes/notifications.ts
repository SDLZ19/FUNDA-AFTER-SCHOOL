import { Router, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { AuthRequest } from '../types';

const router = Router();
router.use(requireAuth, requirePermission('notifications:read'));

// GET /notifications
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { unreadOnly, page = '1', limit = '50' } = req.query as { unreadOnly?: string; page?: string; limit?: string };
    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const where: Record<string, unknown> = req.user!.role === 'ADMIN'
      ? { userId: req.user!.id, audience: 'ADMIN' }
      : { userId: req.user!.id };
    if (unreadOnly === 'true') where.isRead = false;

    const notifications = await prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (pageNumber - 1) * pageSize,
      take: pageSize,
    });

    const [unreadCount, total] = await Promise.all([
      prisma.notification.count({
        where: req.user!.role === 'ADMIN'
          ? { userId: req.user!.id, audience: 'ADMIN', isRead: false }
          : { userId: req.user!.id, isRead: false },
      }),
      prisma.notification.count({ where }),
    ]);

    res.json({ success: true, data: { notifications, unreadCount, total, page: pageNumber, limit: pageSize } });
  } catch (err) {
    next(err);
  }
});

// PATCH /notifications/:id/read
router.patch('/:id/read', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const notif = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (
      !notif ||
      notif.userId !== req.user!.id ||
      (req.user!.role === 'ADMIN' && notif.audience !== 'ADMIN')
    ) {
      res.status(404).json({ success: false, message: 'Notification not found.' });
      return;
    }
    await prisma.notification.update({ where: { id: req.params.id }, data: { isRead: true, readAt: notif.readAt ?? new Date() } });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// PATCH /notifications/mark-all-read
router.patch('/mark-all-read', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await prisma.notification.updateMany({
      where: req.user!.role === 'ADMIN'
        ? { userId: req.user!.id, audience: 'ADMIN', isRead: false }
        : { userId: req.user!.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
