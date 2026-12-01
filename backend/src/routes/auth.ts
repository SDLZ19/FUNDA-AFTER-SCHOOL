import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import { OAuth2Client } from 'google-auth-library';
import prisma from '../utils/prisma';
import { hashPassword, verifyPassword, validatePasswordStrength } from '../utils/password';
import { signToken } from '../utils/jwt';
import { generateResetToken } from '../utils/referenceGenerator';
import { createAuditLog } from '../utils/auditLogger';
import { sendMail, passwordResetEmail, welcomeEmail } from '../utils/mailer';
import { createNotification } from '../utils/notificationService';
import { createError } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/authenticate';
import { AuthRequest } from '../types';
import { getAdminEmail, normalizeEmail, roleForEmail } from '../auth/adminConfig';

const router = Router();

async function createSession(userId: string, token: string, expiresAt: Date): Promise<void> {
  await prisma.session.upsert({
    where: { token },
    update: { userId, expiresAt },
    create: { userId, token, expiresAt },
  });
}

// ─── Google OAuth client ──────────────────────────────────────────────────────
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

function getGoogleClient(): OAuth2Client {
  if (!GOOGLE_CLIENT_ID) throw createError('Google Sign-In is not configured on this server.', 503);
  return new OAuth2Client(GOOGLE_CLIENT_ID);
}

// ─── Validation helpers ───────────────────────────────────────────────────────
function handleValidationErrors(req: Request, res: Response): boolean {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(422).json({
      success: false,
      message: 'Validation failed.',
      errors: errors.array().map((e) => e.msg),
    });
    return true;
  }
  return false;
}

// ─── POST /auth/register ──────────────────────────────────────────────────────
router.post(
  '/register',
  [
    body('fullName').trim().isLength({ min: 2 }).withMessage('Full name is required.'),
    body('email').trim().isEmail().withMessage('Valid email address is required.'),
    body('accountType').optional().isIn(['PARENT_GUARDIAN', 'LEARNER']).withMessage('Select a valid account type.'),
    body('mobileNumber')
      .optional()
      .matches(/^[0-9+\s\-().]{7,20}$/)
      .withMessage('Invalid mobile number.'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
    body('confirmPassword').custom((val, { req }) => {
      if (val !== req.body.password) throw new Error('Passwords do not match.');
      return true;
    }),
    body('consentGiven')
      .isBoolean()
      .custom((val) => {
        if (!val) throw new Error('You must accept the privacy notice and terms.');
        return true;
      }),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (handleValidationErrors(req, res)) return;

      const { fullName, email: submittedEmail, mobileNumber, password, consentGiven, accountType } = req.body as {
        fullName: string;
        email: string;
        mobileNumber?: string;
        password: string;
        consentGiven: boolean;
        accountType?: 'PARENT_GUARDIAN' | 'LEARNER';
      };
      const email = normalizeEmail(submittedEmail);
      const isAdminEmail = email === getAdminEmail();

      const passwordErrors = validatePasswordStrength(password);
      if (passwordErrors.length > 0) {
        res.status(422).json({ success: false, errors: passwordErrors });
        return;
      }

      const existing = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      });
      if (existing) {
        res.status(409).json({ success: false, message: 'An account with this email address already exists.' });
        return;
      }

      const passwordHash = await hashPassword(password);

      const user = await prisma.user.create({
        data: {
          fullName,
          email,
          mobileNumber: mobileNumber ?? null,
          passwordHash,
          role: isAdminEmail ? 'ADMIN' : 'LEARNER',
          accountType: accountType ?? 'PARENT_GUARDIAN',
          consentGiven: Boolean(consentGiven),
          consentGivenAt: consentGiven ? new Date() : null,
          accountStatus: 'ACTIVE',
        },
      });

      await createNotification(user.id, 'ACCOUNT_CREATED', 'Welcome to Funda!', 'Your account has been created. You can now register a learner.');
      const welcomeMail = welcomeEmail(fullName);
      welcomeMail.to = email;
      await sendMail(welcomeMail);
      await createAuditLog({ performedById: user.id, action: 'USER_REGISTERED', entityType: 'User', entityId: user.id, req });

      const token = signToken({ id: user.id });
      await createSession(user.id, token, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

      res.status(201).json({
        success: true,
        message: 'Account created successfully.',
        data: {
          token,
          user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, accountType: user.accountType },
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── POST /auth/login ─────────────────────────────────────────────────────────
router.post(
  '/login',
  [
    body('email').trim().isEmail().withMessage('Valid email address is required.'),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (handleValidationErrors(req, res)) return;

      const { email: submittedEmail, password } = req.body as { email: string; password: string };
      const email = normalizeEmail(submittedEmail);

      const user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: 'insensitive' } },
      });

      // Constant-time-ish response to prevent user enumeration
      if (!user || !user.passwordHash) {
        res.status(401).json({ success: false, message: 'Invalid email address or password.' });
        return;
      }

      if (user.accountStatus !== 'ACTIVE') {
        res.status(403).json({ success: false, message: 'Your account has been suspended. Please contact support.' });
        return;
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ success: false, message: 'Invalid email address or password.' });
        return;
      }

      await createAuditLog({ performedById: user.id, action: 'USER_LOGIN', entityType: 'User', entityId: user.id, req });

      const token = signToken({ id: user.id });
      await createSession(user.id, token, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

      res.json({
        success: true,
        data: {
          token,
          user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, accountType: user.accountType },
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── POST /auth/google ────────────────────────────────────────────────────────
router.get('/google/config', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: { clientId: GOOGLE_CLIENT_ID ?? null },
  });
});

router.post(
  '/google',
  [
    body('credential').notEmpty().withMessage('Google credential is required.'),
    body('accountType')
      .optional()
      .isIn(['PARENT_GUARDIAN', 'LEARNER'])
      .withMessage('Select a valid account type.'),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (handleValidationErrors(req, res)) return;

      const { credential, accountType } = req.body as {
        credential: string;
        accountType?: 'PARENT_GUARDIAN' | 'LEARNER';
      };

      let googleClient: OAuth2Client;
      try {
        googleClient = getGoogleClient();
      } catch (err) {
        return next(err);
      }

      // ── Verify Google ID token on the backend ──────────────────────────────
      let ticket;
      try {
        ticket = await googleClient.verifyIdToken({
          idToken: credential,
          audience: GOOGLE_CLIENT_ID!,
        });
      } catch {
        res.status(401).json({ success: false, message: 'Google sign-in failed. Invalid or expired token.' });
        return;
      }

      const payload = ticket.getPayload();
      if (!payload || !payload.sub || !payload.email) {
        res.status(401).json({ success: false, message: 'Google sign-in failed. Could not retrieve account information.' });
        return;
      }

      if (!payload.email_verified) {
        res.status(401).json({ success: false, message: 'Your Google account email address is not verified.' });
        return;
      }

      const googleSub = payload.sub;
      const googleEmail = normalizeEmail(payload.email);
      const googleName = payload.name ?? googleEmail;

      // ── Look up existing identity ──────────────────────────────────────────
      let identity = await prisma.userIdentity.findUnique({
        where: { provider_providerSub: { provider: 'google', providerSub: googleSub } },
        include: { user: true },
      });

      let user;

      if (identity) {
        if (!identity.user) {
          console.error('[Google Auth] Identity references a missing user.', {
            identityId: identity.id,
          });
          res.status(401).json({
            success: false,
            message: 'This Google account link is no longer valid. Contact support for help.',
          });
          return;
        }
        // Existing linked account
        user = identity.user;
        if (user.accountStatus !== 'ACTIVE') {
          res.status(403).json({ success: false, message: 'Your account has been suspended.' });
          return;
        }
      } else {
        // No identity found – check if the email is already registered (email/password account)
        // IMPORTANT: Do NOT auto-link based solely on email. Create a new account or link explicitly.
        const existingUserByEmail = await prisma.user.findFirst({
          where: { email: { equals: googleEmail, mode: 'insensitive' } },
        });

        if (existingUserByEmail) {
          if (existingUserByEmail.accountStatus !== 'ACTIVE') {
            res.status(403).json({ success: false, message: 'Your account has been suspended.' });
            return;
          }
          // Link Google identity to existing email account (only if no Google identity attached yet)
          const alreadyLinked = await prisma.userIdentity.findFirst({
            where: { userId: existingUserByEmail.id, provider: 'google' },
          });
          if (alreadyLinked) {
            // Different Google account trying to link to same email – reject
            res.status(409).json({ success: false, message: 'This email address is already associated with a different Google account.' });
            return;
          }
          // Safe to link – the user owns this verified Google email
          await prisma.userIdentity.create({
            data: { userId: existingUserByEmail.id, provider: 'google', providerSub: googleSub },
          });
          user = existingUserByEmail;
        } else {
          // Brand new user via Google
          user = await prisma.$transaction(async (tx) => {
            const newUser = await tx.user.create({
              data: {
                fullName: googleName,
                email: googleEmail,
                role: roleForEmail(googleEmail),
                accountType: accountType ?? 'PARENT_GUARDIAN',
                consentGiven: false, // must accept terms on first login
                accountStatus: 'ACTIVE',
              },
            });
            await tx.userIdentity.create({
              data: { userId: newUser.id, provider: 'google', providerSub: googleSub },
            });
            return newUser;
          });
          await createNotification(user.id, 'ACCOUNT_CREATED', 'Welcome to Funda!', 'Your account has been created via Google Sign-In.');
        }
        identity = await prisma.userIdentity.findUnique({
          where: { provider_providerSub: { provider: 'google', providerSub: googleSub } },
          include: { user: true },
        });
      }

      const assignedRole = roleForEmail(user.email);
      if (user.role !== assignedRole) {
        user = await prisma.user.update({ where: { id: user.id }, data: { role: assignedRole } });
      }

      await createAuditLog({ performedById: user.id, action: 'USER_GOOGLE_LOGIN', entityType: 'User', entityId: user.id, req });

      const token = signToken({ id: user.id });
      await createSession(user.id, token, new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

      res.json({
        success: true,
        data: {
          token,
          user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role, accountType: user.accountType },
          requiresConsent: !user.consentGiven,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ─── POST /auth/forgot-password ───────────────────────────────────────────────
router.post(
  '/forgot-password',
  [body('email').isEmail().normalizeEmail().withMessage('Valid email address is required.')],
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (handleValidationErrors(req, res)) return;

      const { email } = req.body as { email: string };

      // Always return success to prevent email enumeration
      const user = await prisma.user.findUnique({ where: { email } });
      if (user && user.passwordHash) {
        const token = generateResetToken();
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
        await prisma.passwordReset.create({
          data: { userId: user.id, token, expiresAt },
        });

        const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${token}`;
        const mail = passwordResetEmail(user.fullName, resetUrl);
        mail.to = email;
        await sendMail(mail);
        await createAuditLog({ performedById: user.id, action: 'PASSWORD_RESET_REQUESTED', entityType: 'User', entityId: user.id, req });
      }

      res.json({ success: true, message: 'If an account with that email exists, a password reset link has been sent.' });
    } catch (err) {
      next(err);
    }
  },
);

// ─── POST /auth/reset-password ────────────────────────────────────────────────
router.post(
  '/reset-password',
  [
    body('token').notEmpty().withMessage('Reset token is required.'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.'),
    body('confirmPassword').custom((val, { req }) => {
      if (val !== req.body.password) throw new Error('Passwords do not match.');
      return true;
    }),
  ],
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (handleValidationErrors(req, res)) return;

      const { token, password } = req.body as { token: string; password: string };

      const passwordErrors = validatePasswordStrength(password);
      if (passwordErrors.length > 0) {
        res.status(422).json({ success: false, errors: passwordErrors });
        return;
      }

      const reset = await prisma.passwordReset.findUnique({ where: { token } });

      if (!reset || reset.usedAt || reset.expiresAt.getTime() < Date.now()) {
        res.status(400).json({ success: false, message: 'This password reset link is invalid or has expired.' });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: reset.userId } });
      if (!user) {
        res.status(400).json({ success: false, message: 'This password reset link is invalid or has expired.' });
        return;
      }

      const passwordHash = await hashPassword(password);
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
        await tx.passwordReset.update({ where: { token }, data: { usedAt: new Date() } });
      });

      await createAuditLog({ performedById: reset.userId, action: 'PASSWORD_RESET_COMPLETED', entityType: 'User', entityId: reset.userId, req });

      res.json({ success: true, message: 'Your password has been reset successfully. You can now log in.' });
    } catch (err) {
      next(err);
    }
  },
);

// ─── GET /auth/me ─────────────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        fullName: true,
        email: true,
        mobileNumber: true,
        residentialAddress: true,
        dateOfBirth: true,
        role: true,
        accountType: true,
        accountStatus: true,
        consentGiven: true,
        createdAt: true,
      },
    });
    if (!user) {
      res.status(404).json({ success: false, message: 'User not found.' });
      return;
    }

    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /auth/consent ──────────────────────────────────────────────────────
router.patch('/consent', requireAuth, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { consentGiven: true, consentGivenAt: new Date() },
    });
    res.json({ success: true, message: 'Consent recorded.' });
  } catch (err) {
    next(err);
  }
});

export default router;
