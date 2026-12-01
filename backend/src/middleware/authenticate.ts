import { Response, NextFunction } from 'express';
import { verifyToken } from '../utils/jwt';
import { AuthRequest } from '../types';
import prisma from '../utils/prisma';

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ success: false, message: 'Authentication required.' });
      return;
    }

    const token = authHeader.substring(7);
    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      res.status(401).json({ success: false, message: 'Invalid or expired token.' });
      return;
    }

    await prisma.session.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    const session = await prisma.session.findUnique({
      where: { token },
      select: { userId: true },
    });
    if (!session || session.userId !== payload.sub) {
      res.status(401).json({ success: false, message: 'Invalid or expired session.' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || user.accountStatus !== 'ACTIVE') {
      res.status(401).json({ success: false, message: 'Account not found or inactive.' });
      return;
    }

    req.user = {
      id: user.id,
      role: user.role,
    };

    next();
  } catch (err) {
    next(err);
  }

}
