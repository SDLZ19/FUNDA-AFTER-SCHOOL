import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { TextDecoder } from 'node:util';

export async function checkMigrationFiles(migrationsDirectory: string): Promise<string[]> {
  const entries = await readdir(migrationsDirectory, { withFileTypes: true });
  const migrationFiles = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(migrationsDirectory, entry.name, 'migration.sql'));
  const problems: string[] = [];
  const decoder = new TextDecoder('utf-8', { fatal: true });

  for (const filePath of migrationFiles) {
    let bytes: Buffer;
    try {
      bytes = await readFile(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }

    const relativePath = path.relative(migrationsDirectory, filePath);
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      problems.push(`${relativePath}: UTF-8 BOM detected`);
    }
    try {
      decoder.decode(bytes);
    } catch {
      problems.push(`${relativePath}: invalid UTF-8 encoding`);
    }
  }

  return problems;
}

async function main(): Promise<void> {
  const migrationsDirectory = path.resolve(__dirname, '../prisma/migrations');
  const problems = await checkMigrationFiles(migrationsDirectory);
  if (problems.length > 0) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
    return;
  }
  console.log('Migration SQL files are valid UTF-8 and contain no BOM.');
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error('Migration encoding check failed:', error);
    process.exitCode = 1;
  });
}
