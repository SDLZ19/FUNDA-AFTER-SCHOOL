import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateResultsSignature } from '../../src/middleware/resultsUpload';

function resultFile(name: string, content: Buffer): Express.Multer.File {
  const filePath = path.join(os.tmpdir(), name);
  fs.writeFileSync(filePath, content);
  return {
    path: filePath,
    originalname: name,
  } as Express.Multer.File;
}

describe('results document signature validation', () => {
  it('recognises a PDF signature', () => {
    expect(validateResultsSignature(resultFile('result.pdf', Buffer.from('%PDF-1.4 test')))).toBe(true);
  });

  it('recognises a PNG signature', () => {
    expect(validateResultsSignature(resultFile('result.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])))).toBe(true);
  });

  it('rejects a disguised text file', () => {
    expect(validateResultsSignature(resultFile('result.pdf', Buffer.from('not a pdf')))).toBe(false);
  });
});
