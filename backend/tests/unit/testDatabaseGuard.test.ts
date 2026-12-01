import { assertTestDatabaseTarget } from '../../src/scripts/testDatabaseGuard';

describe('test database target guard', () => {
  const originalEnvironment = {
    nodeEnv: process.env.NODE_ENV,
    branch: process.env.FUNDA_DATABASE_BRANCH,
    databaseUrl: process.env.DATABASE_URL,
    directUrl: process.env.DIRECT_URL,
  };

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    process.env.FUNDA_DATABASE_BRANCH = 'test';
    process.env.DATABASE_URL =
      'postgresql://test-user:test-password@ep-funda-pooler.us-east-2.aws.neon.tech/Funda?sslmode=require';
    process.env.DIRECT_URL =
      'postgresql://test-user:test-password@ep-funda.us-east-2.aws.neon.tech/Funda?sslmode=require';
  });

  afterEach(() => {
    const originalValues: Array<[string, string | undefined]> = [
      ['NODE_ENV', originalEnvironment.nodeEnv],
      ['FUNDA_DATABASE_BRANCH', originalEnvironment.branch],
      ['DATABASE_URL', originalEnvironment.databaseUrl],
      ['DIRECT_URL', originalEnvironment.directUrl],
    ];
    for (const [name, value] of originalValues) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('accepts paired pooled and direct URLs for an explicitly selected test target', () => {
    expect(assertTestDatabaseTarget()).toEqual({
      host: 'ep-funda-pooler.us-east-2.aws.neon.tech',
      databaseName: 'Funda',
    });
  });

  it('rejects a target without the test branch assertion', () => {
    process.env.FUNDA_DATABASE_BRANCH = 'development';

    expect(() => assertTestDatabaseTarget()).toThrow(
      'Test database operations require NODE_ENV=test and FUNDA_DATABASE_BRANCH=test.',
    );
  });

  it('rejects pooled and direct URLs that identify different endpoints', () => {
    process.env.DIRECT_URL =
      'postgresql://test-user:test-password@ep-other.us-east-2.aws.neon.tech/Funda?sslmode=require';

    expect(() => assertTestDatabaseTarget()).toThrow(
      'DATABASE_URL and DIRECT_URL must target the same test endpoint and database.',
    );
  });
});
