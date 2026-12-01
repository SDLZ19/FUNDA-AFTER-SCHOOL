import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    // Return a stub transporter that logs but does not send
    console.warn('[Mailer] SMTP not configured. Emails will be logged only.');
    transporter = nodemailer.createTransport({ jsonTransport: true });
    return transporter;
  }

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
}

interface MailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendMail(opts: MailOptions): Promise<void> {
  const t = getTransporter();
  const from = process.env.MAIL_FROM || 'noreply@funda.co.za';

  try {
    const info = await t.sendMail({ from, ...opts });
    if (process.env.NODE_ENV !== 'production') {
      console.log('[Mailer] Email sent:', opts.subject, 'to', opts.to);
      if ((info as { message?: string }).message) {
        // JSON transport – log the message
        console.log('[Mailer Debug]', (info as { message: string }).message);
      }
    }
  } catch (err) {
    console.error('[Mailer] Failed to send email:', err);
    // Do not throw – email failure should not break business logic
  }
}

export function passwordResetEmail(fullName: string, resetUrl: string): MailOptions {
  return {
    to: '',
    subject: 'Funda – Reset your password',
    text: `Hi ${fullName},\n\nClick the link below to reset your password. This link expires in 1 hour and can only be used once.\n\n${resetUrl}\n\nIf you did not request this, please ignore this email.\n\nFunda After-School Programme`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f9f9f9;">
        <h2 style="color:#1a3c5e;">Funda After-School Programme</h2>
        <p>Hi <strong>${fullName}</strong>,</p>
        <p>Click the button below to reset your password. This link expires in <strong>1 hour</strong> and can only be used once.</p>
        <p style="text-align:center;margin:32px 0;">
          <a href="${resetUrl}" style="background:#1a3c5e;color:#fff;padding:14px 28px;text-decoration:none;border-radius:6px;font-weight:bold;">
            Reset Password
          </a>
        </p>
        <p style="font-size:12px;color:#888;">If the button does not work, copy and paste this URL into your browser:<br>${resetUrl}</p>
        <p style="font-size:12px;color:#888;">If you did not request a password reset, please ignore this email.</p>
        <hr style="border:none;border-top:1px solid #e0e0e0;margin:24px 0;"/>
        <p style="font-size:11px;color:#aaa;">Funda After-School Programme</p>
      </div>
    `,
  };
}

export function welcomeEmail(fullName: string): MailOptions {
  return {
    to: '',
    subject: 'Welcome to Funda After-School Programme',
    text: `Hi ${fullName},\n\nWelcome to Funda After-School Programme! Your account has been created successfully.\n\nLog in to register a learner and get started.\n\nFunda Team`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f9f9f9;">
        <h2 style="color:#1a3c5e;">Welcome to Funda!</h2>
        <p>Hi <strong>${fullName}</strong>,</p>
        <p>Your account has been successfully created. You can now log in to register a learner for one of our programmes.</p>
        <p style="font-size:12px;color:#888;">Funda After-School Programme</p>
      </div>
    `,
  };
}
