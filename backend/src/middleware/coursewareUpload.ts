import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import multer from 'multer';

export const COURSEWARE_DIR = process.env.COURSEWARE_UPLOAD_DIR ||
  path.join(process.cwd(), 'uploads', 'courseware');

const MAX_FILE_SIZE_MB = Number.parseInt(process.env.MAX_COURSEWARE_FILE_SIZE_MB || '50', 10);
const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'video/mp4'];
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.mp4'];

if (!Number.isInteger(MAX_FILE_SIZE_MB) || MAX_FILE_SIZE_MB < 1) {
  throw new Error('MAX_COURSEWARE_FILE_SIZE_MB must be a positive integer.');
}

if (!fs.existsSync(COURSEWARE_DIR)) {
  fs.mkdirSync(COURSEWARE_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, COURSEWARE_DIR),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${Date.now()}-${randomBytes(16).toString('hex')}${extension}`);
  },
});

export const uploadCourseware = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME_TYPES.includes(file.mimetype) || !ALLOWED_EXTENSIONS.includes(extension)) {
      callback(new Error('Only PDF, JPG, PNG, and MP4 courseware files are accepted.'));
      return;
    }
    callback(null, true);
  },
}).single('file');

export { ALLOWED_MIME_TYPES };
