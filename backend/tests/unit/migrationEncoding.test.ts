import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkMigrationFiles } from '../../scripts/check-migrations';

describe('migration SQL encoding', () => {
  let temporaryDirectory: string;

  beforeEach(async () => {
    temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), 'funda-migrations-'));
  });

  afterEach(async () => {
    await rm(temporaryDirectory, { recursive: true, force: true });
  });

  it('accepts the checked-in migration files', async () => {
    const migrationsDirectory = path.resolve(__dirname, '../../prisma/migrations');

    await expect(checkMigrationFiles(migrationsDirectory)).resolves.toEqual([]);
  });

  it('accepts UTF-8 SQL without a BOM', async () => {
    await mkdir(path.join(temporaryDirectory, 'valid'));
    await writeFile(path.join(temporaryDirectory, 'valid', 'migration.sql'), 'SELECT 1;\n', 'utf8');

    await expect(checkMigrationFiles(temporaryDirectory)).resolves.toEqual([]);
  });

  it('reports BOMs and invalid UTF-8', async () => {
    await mkdir(path.join(temporaryDirectory, 'bom'));
    await mkdir(path.join(temporaryDirectory, 'invalid'));
    await writeFile(
      path.join(temporaryDirectory, 'bom', 'migration.sql'),
      Buffer.from([0xef, 0xbb, 0xbf, 0x53, 0x45, 0x4c, 0x45, 0x43, 0x54]),
    );
    await writeFile(
      path.join(temporaryDirectory, 'invalid', 'migration.sql'),
      Buffer.from([0xc3, 0x28]),
    );

    await expect(checkMigrationFiles(temporaryDirectory)).resolves.toEqual([
      `bom${path.sep}migration.sql: UTF-8 BOM detected`,
      `invalid${path.sep}migration.sql: invalid UTF-8 encoding`,
    ]);
  });
});
