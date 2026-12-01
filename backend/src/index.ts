import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import learnerRoutes from './routes/learners';
import programmeRoutes from './routes/programmes';
import registrationRoutes from './routes/registrations';
import paymentRoutes from './routes/payments';
import adminRoutes from './routes/admin';
import notificationRoutes from './routes/notifications';
import coursewareRoutes from './routes/courseware';

import { errorHandler, notFound } from './middleware/errorHandler';
import { getAdminEmail } from './auth/adminConfig';
import { rolePermissions } from './auth/permissions';
import { syncAdminRoles } from './auth/roleSync';
import { migrateRegistrationFeeFlow } from './services/registrationFeeMigration';
import { validateRegistrationFeeConfiguration } from './services/registrationFee';
import { requireAuth } from './middleware/authenticate';
import { AuthRequest } from './types';
import prisma from './utils/prisma';

const app = express();

// ─── Security headers ─────────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'same-site' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  }),
);

// ─── CORS ─────────────────────────────────────────────────────────────────────
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173').split(',');
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`CORS: origin ${origin} not allowed`));
    },
    credentials: true,
  }),
);

// ─── Body parsing ─────────────────────────────────────────────────────────────
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());

// ─── Rate limiting ────────────────────────────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50,
  message: { success: false, message: 'Too many requests. Please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(generalLimiter);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => {
  void (async () => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'error', database: 'unavailable', timestamp: new Date().toISOString() });
    }
  })();
});

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/learners', learnerRoutes);
app.use('/api/programmes', programmeRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/courseware', coursewareRoutes);
app.get('/api/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { id: true, fullName: true, email: true, accountType: true },
    });
    if (!user) {
      res.status(401).json({ success: false, message: 'Account not found or inactive.' });
      return;
    }

    const [learners, registrations, paymentSubmitted] = await Promise.all([
      prisma.learner.findMany({ where: { userId: user.id }, select: { id: true } }),
      prisma.registration.findMany({
        where: { learner: { userId: user.id }, status: { not: 'CANCELLED' } },
        select: {
          status: true,
          subjects: { select: { id: true } },
          payments: { select: { type: true, status: true } },
        },
      }),
      prisma.paymentProof.count({ where: { uploadedById: user.id } }),
    ]);

    res.json({
      success: true,
      data: {
        id: user.id,
        name: user.fullName,
        email: user.email,
        role: req.user!.role,
        accountType: user.accountType,
        permissions: rolePermissions[req.user!.role],
        onboarding: {
          hasProfile: learners.length > 0,
          hasRegistration: registrations.length > 0,
          hasSubjects: registrations.some((registration) => registration.subjects.length > 0),
          paymentSubmitted: paymentSubmitted > 0,
          registrationFeePending: registrations.some((registration) => registration.status === 'REGISTRATION_FEE_PENDING'),
          awaitingPaymentVerification: registrations.some((registration) =>
            ['REGISTRATION_FEE_SUBMITTED', 'PACKAGE_PAYMENT_SUBMITTED'].includes(registration.status),
          ),
          subjectsUnlocked: registrations.some((registration) =>
            ['REGISTERED', 'PACKAGE_PAYMENT_PENDING', 'PACKAGE_PAYMENT_SUBMITTED', 'CONFIRMED'].includes(registration.status),
          ),
          packagePaymentPending: registrations.some((registration) => registration.status === 'PACKAGE_PAYMENT_PENDING'),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ─── 404 & error handling ─────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ─── Start server ─────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001', 10);

async function startServer(): Promise<void> {
  try {
    getAdminEmail();
    validateRegistrationFeeConfiguration();
    if (!process.env.DATABASE_URL?.trim()) {
      throw new Error('DATABASE_URL is required for PostgreSQL.');
    }
    await prisma.$connect();
    await syncAdminRoles();
    await migrateRegistrationFeeFlow();
    const server = app.listen(PORT, () => {
      console.log(`\n🚀 Funda backend running on http://localhost:${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    });
    const shutdown = async (signal: string) => {
      console.log(`\n${signal} received. Closing the API gracefully...`);
      server.close(async () => {
        await prisma.$disconnect();
        process.exit(0);
      });
    };
    process.once('SIGINT', () => void shutdown('SIGINT'));
    process.once('SIGTERM', () => void shutdown('SIGTERM'));
  } catch (error) {
    console.error('Funda startup failed:', error);
    process.exitCode = 1;
  }
}

if (process.env.NODE_ENV !== 'test') {
  void startServer();
}

export default app;
