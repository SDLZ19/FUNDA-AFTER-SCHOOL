import prisma from './prisma';
import { Request } from 'express';
import { Prisma } from '@prisma/client';

interface AuditOptions {
  performedById?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  details?: Prisma.InputJsonObject;
  req?: Request;
}

export async function createAuditLog(opts: AuditOptions): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        performedById: opts.performedById ?? null,
        action: opts.action,
        entityType: opts.entityType ?? null,
        entityId: opts.entityId ?? null,
        details: opts.details ?? undefined,
        ipAddress: opts.req ? (opts.req.ip ?? opts.req.socket?.remoteAddress ?? null) : null,
        userAgent: opts.req?.headers['user-agent'] ?? null,
      },
    });
  } catch (err) {
    // Audit log failure must never break main flow
    console.error('[AuditLog Error]', err);
  }
}
