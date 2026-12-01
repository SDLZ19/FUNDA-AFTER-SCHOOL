import { Router, Request, Response, NextFunction } from 'express';
import { body, validationResult } from 'express-validator';
import fs from 'fs';
import path from 'path';
import prisma from '../utils/prisma';
import { requireAuth } from '../middleware/authenticate';
import { requirePermission } from '../middleware/authorize';
import { uploadCourseware, COURSEWARE_DIR, ALLOWED_MIME_TYPES } from '../middleware/coursewareUpload';
import { AuthRequest } from '../types';
import { createAuditLog } from '../utils/auditLogger';
import { createNotification } from '../utils/notificationService';
import { CoursewareType } from '@prisma/client';
import { can } from '../auth/permissions';

const router = Router();
router.use(requireAuth);

router.get('/', requirePermission('courseware:read:own'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (can(req.user!.role, 'courseware:manage')) {
      const courseware = await prisma.courseware.findMany({
        include: {
          programme: true,
          subject: true,
          uploadedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      res.json({ success: true, data: courseware });
      return;
    }

    const registrations = await prisma.registration.findMany({
      where: {
        status: 'CONFIRMED',
        learner: { userId: req.user!.id },
      },
      include: {
        learner: { select: { id: true, fullName: true } },
        subjects: { select: { subjectId: true } },
      },
    });

    const eligiblePairs = new Map<string, { programmeId: string; subjectId: string }>();
    for (const registration of registrations) {
      for (const { subjectId } of registration.subjects) {
        eligiblePairs.set(`${registration.programmeId}:${subjectId}`, {
          programmeId: registration.programmeId,
          subjectId,
        });
      }
    }

    if (eligiblePairs.size === 0) {
      res.json({ success: true, data: [] });
      return;
    }

    const resources = await prisma.courseware.findMany({
      where: { isActive: true, OR: [...eligiblePairs.values()] },
      include: { programme: true, subject: true },
      orderBy: { createdAt: 'desc' },
    });
    const data = resources.map((resource) => ({
      ...resource,
      eligibleRegistrations: registrations
        .filter((registration) =>
          registration.programmeId === resource.programmeId &&
          registration.subjects.some(({ subjectId }) => subjectId === resource.subjectId))
        .map((registration) => ({
          id: registration.id,
          referenceNumber: registration.referenceNumber,
          learner: registration.learner,
        })),
    }));

    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission('courseware:manage'),
  (req: Request, res: Response, next: NextFunction) => {
    uploadCourseware(req, res, (err) => {
      if (err) {
        res.status(422).json({ success: false, message: err.message });
        return;
      }
      next();
    });
  },
  [
    body('title').trim().isLength({ min: 2, max: 200 }).withMessage('A title is required.'),
    body('programmeId').notEmpty().withMessage('Programme is required.'),
    body('subjectId').notEmpty().withMessage('Subject is required.'),
    body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description is too long.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    let resourcePersisted = false;
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(422).json({ success: false, errors: errors.array().map((error) => error.msg) });
        return;
      }
      if (!req.file) {
        res.status(422).json({ success: false, message: 'A courseware file is required.' });
        return;
      }

      const actualType = await import('file-type').then(({ fileTypeFromFile }) => fileTypeFromFile(req.file!.path));
      if (!actualType || !ALLOWED_MIME_TYPES.includes(actualType.mime) || actualType.mime !== req.file.mimetype) {
        fs.unlinkSync(req.file.path);
        res.status(422).json({ success: false, message: 'File contents do not match an accepted courseware format.' });
        return;
      }

      const { title, description, programmeId, subjectId } = req.body as Record<string, string>;
      const association = await prisma.programmeSubject.findUnique({
        where: { programmeId_subjectId: { programmeId, subjectId } },
        include: { subject: true },
      });
      if (!association || !association.subject.isActive) {
        fs.unlinkSync(req.file.path);
        res.status(422).json({ success: false, message: 'Choose a subject that is active for this programme.' });
        return;
      }

      const type: CoursewareType = actualType.mime === 'application/pdf'
        ? 'PDF'
        : actualType.mime.startsWith('image/')
          ? 'IMAGE'
          : actualType.mime === 'video/mp4'
            ? 'VIDEO'
            : 'DOCUMENT';
      const resource = await prisma.courseware.create({
        data: {
          title: title.trim(),
          description: description?.trim() || null,
          type,
          storedFilename: req.file.filename,
          originalName: path.basename(req.file.originalname).slice(0, 255),
          mimeType: actualType.mime,
          fileSizeBytes: req.file.size,
          programmeId,
          subjectId,
          uploadedById: req.user!.id,
        },
        include: { programme: true, subject: true },
      });
      resourcePersisted = true;

      const enrolledUsers = await prisma.registration.findMany({
        where: {
          status: 'CONFIRMED',
          programmeId,
          subjects: { some: { subjectId } },
        },
        select: { learner: { select: { userId: true } } },
      });
      const userIds = [...new Set(enrolledUsers.map(({ learner }) => learner.userId))];
      await Promise.all(userIds.map((userId) =>
        createNotification(
          userId,
          'COURSEWARE_AVAILABLE',
          'New learning material available',
          `${resource.title} is now available for ${resource.subject.name}.`,
          resource.id,
        )));
      await createAuditLog({
        performedById: req.user!.id,
        action: 'COURSEWARE_CREATED',
        entityType: 'Courseware',
        entityId: resource.id,
        req,
      });
      res.status(201).json({ success: true, data: resource });
    } catch (err) {
      if (!resourcePersisted && req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      next(err);
    }
  },
);

router.get('/:id/download', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const resource = await prisma.courseware.findUnique({ where: { id: req.params.id } });
    const isManager = can(req.user!.role, 'courseware:manage');
    if (!resource || (!resource.isActive && !isManager)) {
      res.status(404).json({ success: false, message: 'Courseware not found.' });
      return;
    }

    if (!isManager) {
      const registration = await prisma.registration.findFirst({
        where: {
          programmeId: resource.programmeId,
          status: 'CONFIRMED',
          learner: { userId: req.user!.id },
          subjects: { some: { subjectId: resource.subjectId } },
        },
        select: { id: true },
      });
      if (!registration) {
        res.status(403).json({ success: false, message: 'A confirmed registration for this subject is required.' });
        return;
      }
    }

    const filePath = path.resolve(COURSEWARE_DIR, resource.storedFilename);
    if (path.dirname(filePath) !== path.resolve(COURSEWARE_DIR) || !fs.existsSync(filePath)) {
      res.status(404).json({ success: false, message: 'Courseware file is unavailable.' });
      return;
    }

    res.setHeader('Content-Type', resource.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.attachment(path.basename(resource.originalName));
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id',
  requirePermission('courseware:manage'),
  [
    body('title').optional().trim().isLength({ min: 2, max: 200 }).withMessage('Title must be 2 to 200 characters.'),
    body('description').optional().trim().isLength({ max: 2000 }).withMessage('Description is too long.'),
    body('isActive').optional().isBoolean().withMessage('isActive must be a boolean.'),
  ],
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(422).json({ success: false, errors: errors.array().map((error) => error.msg) });
        return;
      }
      const resource = await prisma.courseware.findUnique({ where: { id: req.params.id } });
      if (!resource) {
        res.status(404).json({ success: false, message: 'Courseware not found.' });
        return;
      }
      const { title, description, isActive } = req.body as {
        title?: string;
        description?: string;
        isActive?: boolean;
      };
      const updated = await prisma.courseware.update({
        where: { id: resource.id },
        data: {
          title: title ?? undefined,
          description: description === undefined ? undefined : description || null,
          isActive: isActive ?? undefined,
        },
        include: { programme: true, subject: true },
      });
      await createAuditLog({
        performedById: req.user!.id,
        action: 'COURSEWARE_UPDATED',
        entityType: 'Courseware',
        entityId: updated.id,
        req,
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.delete('/:id', requirePermission('courseware:manage'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const resource = await prisma.courseware.findUnique({ where: { id: req.params.id } });
    if (!resource) {
      res.status(404).json({ success: false, message: 'Courseware not found.' });
      return;
    }
    await prisma.courseware.update({ where: { id: resource.id }, data: { isActive: false } });
    await createAuditLog({
      performedById: req.user!.id,
      action: 'COURSEWARE_DEACTIVATED',
      entityType: 'Courseware',
      entityId: resource.id,
      req,
    });
    res.json({ success: true, message: 'Courseware removed from learner access.' });
  } catch (err) {
    next(err);
  }
});

export default router;
