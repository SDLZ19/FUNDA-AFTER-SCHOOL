interface TestDatabaseTarget {
  host: string;
  databaseName: string;
}

function parseDatabaseUrl(value: string, name: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL URL.`);
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error(`${name} must use PostgreSQL.`);
  }
  return url;
}

export function assertTestDatabaseTarget(): TestDatabaseTarget {
  if (process.env.NODE_ENV !== 'test' || process.env.FUNDA_DATABASE_BRANCH !== 'test') {
    throw new Error('Test database operations require NODE_ENV=test and FUNDA_DATABASE_BRANCH=test.');
  }

  const pooledValue = process.env.DATABASE_URL;
  const directValue = process.env.DIRECT_URL;
  if (!pooledValue || !directValue) {
    throw new Error('Both DATABASE_URL and DIRECT_URL must target the dedicated test branch.');
  }

  const pooled = parseDatabaseUrl(pooledValue, 'DATABASE_URL');
  const direct = parseDatabaseUrl(directValue, 'DIRECT_URL');
  const databaseName = decodeURIComponent(pooled.pathname.replace(/^\/+/, ''));
  const directDatabaseName = decodeURIComponent(direct.pathname.replace(/^\/+/, ''));
  const pooledHost = pooled.hostname.replace(/-pooler(?=\.|$)/, '');

  if (pooledHost !== direct.hostname || databaseName !== directDatabaseName) {
    throw new Error('DATABASE_URL and DIRECT_URL must target the same test endpoint and database.');
  }
  if (!databaseName) {
    throw new Error('The test database URL must include a database name.');
  }

  return { host: pooled.hostname, databaseName };
}
