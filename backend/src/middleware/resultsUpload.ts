import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import multer from 'multer';

export const RESULTS_UPLOAD_DIR = process.env.RESULTS_UPLOAD_DIR ||
  path.resolve(process.cwd(), 'backend', 'uploads', 'results');
export const MAX_RESULTS_FILE_SIZE_MB = parseInt(process.env.MAX_RESULTS_FILE_SIZE_MB || '10', 10);

fs.mkdirSync(RESULTS_UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, RESULTS_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${randomBytes(16).toString('hex')}${ext}`);
  },
});

export const uploadResults = multer({
  storage,
  limits: { fileSize: MAX_RESULTS_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.pdf', '.jpg', '.jpeg', '.png'].includes(ext) ||
        !['application/pdf', 'image/jpeg', 'image/png'].includes(file.mimetype)) {
      cb(new Error('Invalid results document type. Upload a PDF, JPG, or PNG.'));
      return;
    }
    cb(null, true);
  },
}).single('resultsDocument');

export function validateResultsSignature(file: Express.Multer.File): boolean {
  const buffer = fs.readFileSync(file.path);
  if (path.extname(file.originalname).toLowerCase() === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (['.jpg', '.jpeg'].includes(path.extname(file.originalname).toLowerCase())) {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (path.extname(file.originalname).toLowerCase() === '.png') {
    return buffer.length >= 8 &&
      buffer[0] === 0x89 && buffer.subarray(1, 4).toString('ascii') === 'PNG';
  }
  return false;
}
