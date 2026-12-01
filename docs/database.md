# Database operations

## Architecture and environment separation

PostgreSQL on Neon is the authoritative database. The API uses Prisma 5.22.
Runtime traffic uses `DATABASE_URL` (the Neon pooled URL); Prisma CLI
migrations use `DIRECT_URL` (the direct URL). Both URLs must refer to the same
branch and database for a given environment.

Maintain separate Neon `development`, `test`, and `production` branches. Do not
run development seeds, test suites, `migrate dev`, `db push`, or `migrate reset`
against production. Before any database-changing operation, verify the project,
branch, endpoint, and database name in Neon and confirm that both URLs identify
that same target. If the branch cannot be verified, stop.

Keep actual connection strings in local environment configuration or a
deployment secret store. The checked-in `.env.example` files contain
placeholders only. Do not print or commit credentials.

## Entity relationship diagram

```mermaid
erDiagram
  User ||--o{ Session : owns
  User ||--o{ UserIdentity : links
  User ||--o{ PasswordReset : requests
  User ||--o{ Learner : manages
  Grade ||--o{ Learner : assigns
  Learner ||--o| NextOfKin : has
  Learner ||--o{ Registration : submits
  Programme ||--o{ Registration : receives
  Programme ||--o{ ProgrammeGrade : offers
  Grade ||--o{ ProgrammeGrade : qualifies
  Programme ||--o{ ProgrammeSubject : offers
  Subject ||--o{ ProgrammeSubject : included
  Registration ||--o{ RegistrationSubject : selects
  Subject ||--o{ RegistrationSubject : selected
  Registration ||--o| ResultsDocument : requires
  Registration ||--o{ Payment : incurs
  Registration ||--o{ PaymentProof : records
  Payment ||--o{ PaymentProof : evidence
  Programme ||--o{ Courseware : provides
  Subject ||--o{ Courseware : categorizes
  User ||--o{ Courseware : uploads
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : performs
```

## Current table inventory and data classification

| Model/table | Purpose | Data classification |
| --- | --- | --- |
| `User` | Login identity, profile, role, account status, consent | Personal, authentication |
| `Session` | Server-managed login token and expiry | Authentication secret |
| `UserIdentity` | External provider subject linked to an account | Personal identifier |
| `PasswordReset` | Password-reset token and expiry | Authentication secret |
| `Learner` | Learner profile, grade, school, guardian and emergency contact fields | Sensitive personal/education |
| `NextOfKin` | Additional learner contact | Personal |
| `Grade`, `Subject` | Academic reference data | Operational |
| `Programme`, `ProgrammeGrade`, `ProgrammeSubject` | Offerings, fees, grades and subjects | Operational/financial |
| `Registration`, `RegistrationSubject` | Applications, decisions and snapshots | Personal/education/financial |
| `ResultsDocument` | Results-file metadata and latest review decision | Sensitive education/file metadata |
| `Payment`, `PaymentProof` | Amounts, payment state, proof metadata and review | Financial/personal |
| `BankDetails` | Transfer instructions shown to users | Restricted financial |
| `Courseware` | Programme/subject file metadata and visibility | Operational/file metadata |
| `Notification` | User-facing and administrator messages | Personal/operational |
| `AuditLog` | Administrative and security events | Restricted operational |

Uploaded file contents are stored outside PostgreSQL. Database rows keep file
metadata and storage names. Never place passwords, full account numbers, or
document contents in audit details. Bank-detail audit entries record changed
field names only.

The current schema uses PostgreSQL enums for roles, account states, programme,
registration, payment, notification, and courseware types. Current monetary
columns include both `Decimal` rands and optional integer-cent fields; changing
those persisted representations requires a separately reviewed data
migration and application/API boundary conversion. Current application
timestamps use Prisma `DateTime` fields; a `timestamptz` conversion requires
an explicit timezone/data-preservation plan.

## Integrity and retention

The integrity migration adds:

- Case/whitespace-normalized unique user email enforcement.
- Unique non-null payment references.
- A partial unique index preventing concurrent active registrations for the
  same learner, programme, academic year, and intake. `CANCELLED` and `DECLINED`
  registrations do not block a later application.
- Non-negative checks for existing fee, snapshot, payment, proof, and file-size
  columns.
- Restrictive foreign keys for learner, registration, payment, and payment
  proof histories.
- A PostgreSQL trigger preventing application-level updates and deletes to
  audit rows. Referential `SET NULL` actions on the optional actor foreign key
  remain possible when an actor is removed.

The partial/expression indexes, `CHECK` constraints, and audit trigger are
PostgreSQL-specific and are intentionally maintained in migration SQL rather
than represented by Prisma schema attributes. The application must continue to
handle uniqueness conflicts as ordinary request conflicts.

The current schema does not yet include normalized-email storage, currency
columns, registration/payment status-history tables, a shared file metadata
model, or administrator-managed application settings. Add those only with
reviewed API and data migration plans; they are not required for the currently
implemented workflows.

## Migrations

Preserve the existing migration directory and apply migrations in order. The
current history starts with `0_init` and includes seven dated migrations. Do
not squash, rename, delete, or mark migrations as applied without first
verifying both the complete schema and `_prisma_migrations` history on the
target branch.

Before deploying:

1. Verify the Neon branch and both connection URLs.
2. Take a database backup and confirm a restore path.
3. Run `npm run db:check-migrations`, `npx prisma validate`, and
   `npm run db:migrate:status` from `backend`.
4. Review the SQL diff and test the complete migration chain on a disposable
   database or Neon test branch.
5. Apply reviewed migrations using `npm run db:migrate:deploy`.
6. Re-check migration status and application health.

`npm run db:migrate:dev` is for development branches only. Never use
`prisma db push` as a replacement for reviewed migrations. Do not use
`prisma migrate reset` on a branch containing data that must be retained.

## Environment and local commands

1. Create a Neon project and dedicated `development` and `test` branches.
2. Select the intended branch in Neon and copy its pooled and direct connection
   strings.
3. Copy `backend/.env.example` to `backend/.env`. Set `DATABASE_URL` to the
   pooled URL and `DIRECT_URL` to the direct URL for that same branch.
4. Confirm the Neon endpoint and database name before applying migrations.
5. From PowerShell:

```powershell
Set-Location .\backend
npm ci
npm run db:generate
npm run db:check-migrations
npm run db:migrate:status
npm run db:migrate:deploy
npm run db:seed
```

Use the test branch's URLs in a separate `backend/.env.test` when running API
or integration tests. `backend/.env.test.example` is a placeholder template,
not a ready-to-use connection. Set `FUNDA_DATABASE_BRANCH=test` only after
verifying the branch in Neon; the E2E seeder and test API check this explicit
operator assertion and matching pooled/direct targets.
Never allow automated tests to use production.

The database integrity integration test creates synthetic records inside one
transaction and deliberately rolls it back. Run it only against the verified
test branch:

```powershell
$env:NODE_ENV = "test"
$env:FUNDA_DATABASE_BRANCH = "test"
Set-Location .\backend
npm run test:integration
```

## Seeds and JSON import

`npm run db:seed` populates grades, subjects, programmes, and bank details. It
also performs legacy registration-fee and intake updates; review
`backend/prisma/seed.ts` before running it against a database with existing
records. The seed does not create administrator credentials.

The JSON importer is an explicit operator command. Use its `--dry-run` option
first, back up both the PostgreSQL target and JSON source, compare counts, and
retain the source until restore and reconciliation are complete. It does not
delete the source file.

## Backup, recovery, and branches

Use Neon branch restore/backup capabilities and scheduled backups appropriate
to the plan. For an additional logical backup, use a protected local session
and never put a real URL into shell history:

```powershell
pg_dump --format=custom --file=funda-backup.dump $env:DIRECT_URL
```

Restore into a separate recovery database or branch first, verify the schema,
application, and private uploads, and only then plan a production recovery.
Back up private file storage alongside database metadata; the database does
not contain uploaded document bytes.

Create test branches from development data only when that data is approved for
testing. Prefer synthetic fixtures. Never clone sensitive production records
into test without an approved sanitization process.

## Migration encoding and troubleshooting

All migration SQL must be valid UTF-8 without a BOM. `.editorconfig` sets UTF-8
and `.gitattributes` normalizes SQL line endings. Run
`npm run db:check-migrations`; the same check runs in backend unit tests and CI.

If Prisma reports pending migrations, compare the target's migration history
and schema before applying anything. If a migration fails, preserve the error
and target identity, inspect whether the migration partially applied, and
prepare a reviewed recovery migration. Do not edit an applied migration or
blindly mark it resolved.
