# Funda After-School Programme

Funda is a full-stack learner registration and programme administration system.

- Frontend: React 18, TypeScript, Vite, React Router, Zustand, React Hook Form,
  Zod, and Tailwind CSS.
- Backend: Express and TypeScript.
- Database: PostgreSQL with Prisma ORM.
- Authentication: Email/password, password reset, Google sign-in, JWT, and
  server-managed sessions.
- File handling: Private local or production storage for payment proofs,
  certified results, and courseware.

PostgreSQL is the authoritative database. The previous `app-store.json`
adapter remains only as migration-source tooling and must not be used for
normal application operation.

## Recent application features

- Parent/guardian and learner account types with learner self-profiles.
- Multiple learner profiles and expanded parent, guardian, emergency, and
  next-of-kin information.
- 2027 Upgrading, Boarding, and After-School programmes.
- Boarding accommodation assigned from learner gender.
- Required certified results upload with PDF, JPG, and PNG validation.
- Administrator review and replacement of certified results documents.
- Programme-specific, once-off registration fees.
- Audited registration-fee waivers.
- Payment-proof upload, rejection, replacement, and administrator verification.
- Configurable bank details and payment references.
- Programme-and-subject courseware.
- Notifications and a searchable administrator audit log.
- Permission-controlled administrator management pages.

## Neon PostgreSQL setup

Neon PostgreSQL is the application's database. Keep separate Neon branches for
development, testing, and production. Never point local tests or development
commands at the production branch.

1. Create a Neon project and create dedicated `development` and `test` branches.
   Keep `production` separate.
2. In Neon, select the intended branch and copy both its **pooled** and
   **direct** connection strings. Confirm the branch before saving either URL.
3. Configure the backend environment:

```powershell
Copy-Item backend\.env.example backend\.env
```

Set `DATABASE_URL` to the branch's pooled URL and `DIRECT_URL` to that same
branch's direct URL. Neon connection strings should require TLS:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST-pooler/DBNAME?sslmode=require&connect_timeout=15"
DIRECT_URL="postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require&connect_timeout=15"
JWT_SECRET="replace-this-with-a-long-random-secret"
ADMIN_EMAIL="admin@example.com"
PORT=3001
NODE_ENV=development
ALLOWED_ORIGINS="http://localhost:5173"
FRONTEND_URL="http://localhost:5173"
```

Use the pooled URL for runtime access and the direct URL for Prisma migrations.
Both URLs must refer to the same Neon branch and database. URL-encode special
characters in passwords. Never commit real credentials or paste full
connection strings into logs or support requests.

## Install and initialise

```powershell
cd backend
npm install
npm run db:generate
npm run db:check-migrations
npm run db:migrate:status
npm run db:migrate:deploy
npm run db:seed
npm run dev
```

Before applying migrations, verify the Neon project, branch, host, and database
name from the Neon console and compare them with the configured URLs. Back up
the target first if it contains data. Do not run migration commands when the
target branch cannot be confirmed.

In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

The API normally runs at `http://localhost:3001`; the frontend normally runs at
`http://localhost:5173`.

For fresh development databases, `db:migrate:dev` creates development
migrations. For deployed databases, use only `db:migrate:deploy`.

Do not mark a baseline as applied or replace migration history based only on
the apparent presence of tables. Verify the complete schema and migration
history first; see [Database operations](docs/database.md).

## Prisma migration commands

Run these commands from `backend`:

| Command | Purpose |
| --- | --- |
| `npm run db:generate` | Generate the Prisma Client |
| `npm run db:migrate:dev` | Create and apply a development migration |
| `npm run db:migrate:deploy` | Apply committed migrations in development or production |
| `npm run db:migrate:status` | Check migration status |
| `npm run db:check-migrations` | Reject SQL migration files with a UTF-8 BOM or invalid UTF-8 |
| `npm run db:seed` | Seed grades, subjects, programmes, and bank details |

Do not use `prisma db push` as a production migration strategy.

## Migrate existing JSON data

The JSON store is at `backend/data/app-store.json` by default. Set
`FUNDA_DATA_DIR` to use a different location.

Before importing:

1. Back up the PostgreSQL database.
2. Back up `app-store.json`.
3. Apply migrations.
4. Run a dry run:

```powershell
cd backend
npm run db:import-json -- --dry-run
```

Then perform the operator-controlled import:

```powershell
npm run db:import-json
```

The import:

- Runs explicitly; it is never executed during API startup.
- Preserves original IDs where they can be safely imported.
- Imports relationships and historical registration/payment snapshots.
- Reports missing relationships and skipped records.
- Detects email and ID conflicts instead of overwriting existing PostgreSQL
  records.
- Is idempotent for already imported records.
- Does not modify the original JSON file.

Reconcile source counts and PostgreSQL counts before removing or archiving the
JSON backup. Retain the backup until verification and restoration testing are
complete.

## Seeded data

The seed is idempotent and creates or updates:

- Grades 8 through 12.
- Initial academic subjects.
- 2027 Upgrading, Boarding, and After-School programmes.
- Boarding accommodation configuration.
- Program-specific registration fees.
- One active bank-details configuration.

The seed does not create an administrator password. The account matching
`ADMIN_EMAIL` is created through signup or synchronized at startup.

## JSON and database configuration

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Required pooled PostgreSQL connection string for the selected Neon branch |
| `DIRECT_URL` | Required direct PostgreSQL connection string for the same branch; Prisma CLI |
| `FUNDA_DATA_DIR` | JSON migration source directory |
| `JWT_SECRET` | Secret used to sign authentication tokens |
| `JWT_EXPIRES_IN` | Login-token lifetime (default `7d`) |
| `PORT` | API port (default `3001`) |
| `NODE_ENV` | Runtime environment |
| `ALLOWED_ORIGINS` | Comma-separated origins allowed by CORS |
| `FRONTEND_URL` | Public frontend URL used by application links |
| `ADMIN_EMAIL` | Sole administrator bootstrap email |
| `GOOGLE_CLIENT_ID` | Google OAuth 2.0 Web client ID |
| `REGISTRATION_FEE_AMOUNT` | Default registration fee in rands |
| `UPLOAD_DIR` | Payment-proof directory |
| `MAX_FILE_SIZE_MB` | Maximum payment-proof size in MB |
| `COURSEWARE_UPLOAD_DIR` | Courseware directory |
| `MAX_COURSEWARE_FILE_SIZE_MB` | Maximum courseware size in MB |
| `RESULTS_UPLOAD_DIR` | Certified-results directory |
| `MAX_RESULTS_FILE_SIZE_MB` | Maximum results size in MB |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Email delivery settings |

Frontend API configuration:

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Optional API URL; defaults to same-origin `/api`. Set this when the API is hosted on a different origin, for example `https://api.example.com/api`. |

## Private file storage

Uploaded file contents are not stored in PostgreSQL. PostgreSQL stores file
metadata and private storage references.

Local defaults:

- Payment proofs: `backend/uploads/proofs`
- Courseware: `backend/uploads/courseware`
- Certified results: `backend/uploads/results`

Configure persistent private storage before deploying. Never expose these
directories as public static assets. Downloads must require authentication and
ownership or administrator permission.

Production deployments should use private persistent disk or object storage,
with short-lived signed URLs or authenticated streaming.

## Registration and payment flow

1. Create or select a learner profile.
2. Choose an active programme and upload a certified results document.
3. Pay the once-off, non-refundable registration fee.
4. Upload proof of payment.
5. An administrator verifies or rejects the proof.
6. Rejection allows the account owner to replace the proof.
7. Confirmation or administrator waiver completes the registration.

Programme names and fees are snapshotted at registration creation. A
programme-specific fee overrides `REGISTRATION_FEE_AMOUNT`. Legacy
registrations without a fee snapshot are not reassigned the current default.

Primary statuses are `DRAFT`, `REGISTRATION_FEE_PENDING`,
`REGISTRATION_FEE_SUBMITTED`, `CONFIRMED`, `REJECTED`, and `CANCELLED`.
Historical package statuses remain readable but are not part of the current
flow.

## Security and data protection

The application handles learner, family, financial, and educational data.
Backend permissions enforce ownership and least-privilege access. Database
IDs are not substitutes for authorisation. Audit records capture relevant
administrative actions and financial decisions.

Production deployments should:

- Require encrypted PostgreSQL connections.
- Use database connection pooling.
- Restrict database credentials to backend processes.
- Back up PostgreSQL and private uploads.
- Test restoration procedures.
- Define POPIA-aligned retention and deletion procedures.
- Keep credentials and document contents out of logs.

## Tests

Backend testing from `backend`:

```powershell
npm run test:unit
npm run test:coverage
npm run test:api
npm run typecheck
npm run build
```

Frontend testing from `frontend`:

```powershell
npm test
npm run test:watch
npm run test:coverage
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Use a dedicated Neon test branch or isolated test database for `npm run test:api`.
Never run automated tests against production data. Copy
`backend/.env.test.example` and set both `DATABASE_URL` and `DIRECT_URL` to that
test target before running database suites.

The API suite uses Supertest and the existing Prisma test database integration.
Frontend tests use Vitest, React Testing Library, jest-dom, and MSW-compatible
dependencies. Playwright currently covers public navigation and the
unauthenticated protected-route redirect.

## Backup and restore

Create PostgreSQL and file-storage backups using provider or operating-system
tools. Example logical backup with `pg_dump`:

```powershell
pg_dump "postgresql://USER:PASSWORD@HOST:5432/funda" --format=custom --file=funda-backup.dump
```

Restore into a separate database for verification before recovery:

```powershell
pg_restore --clean --if-exists --dbname="postgresql://USER:PASSWORD@HOST:5432/funda_restore" funda-backup.dump
```

Back up private upload directories together with the database and record the
application migration state. Test restores periodically.

## Useful commands

| Directory | Command | Purpose |
| --- | --- | --- |
| `backend` | `npm run dev` | Start the API |
| `backend` | `npm run start:test` | Start the API only against a guarded test database |
| `backend` | `npm run build` | Compile the API |
| `backend` | `npm start` | Run the compiled API |
| `backend` | `npm run db:seed` | Seed PostgreSQL |
| `backend` | `npm run db:seed:e2e` | Seed deterministic fixtures in a guarded test database |
| `frontend` | `npm run dev` | Start Vite |
| `frontend` | `npm run build` | Type-check and build |
| `frontend` | `npm run lint` | Lint frontend source |
| `frontend` | `npm run preview` | Preview the frontend build |

Press `Ctrl+C` in each terminal to stop a development server.

## Mobile testing

The application supports small phones, tablets, and desktop layouts. For a
phone on the same network as your Windows PC:

1. Start the frontend from `frontend` with `npm run dev -- --host 0.0.0.0`.
2. Find the PC's LAN IPv4 address and open `http://<PC-LAN-IP>:5173` on the
   phone.
3. In untracked `backend/.env`, add the phone origin to `ALLOWED_ORIGINS` and
   set `FRONTEND_URL` to `http://<PC-LAN-IP>:5173`. Set `VITE_API_URL` in
   `frontend/.env.local` only when the frontend should call a different API
   origin.
4. Allow TCP ports 3001 and 5173 through Windows Defender Firewall.
5. For Google sign-in, add `http://<PC-LAN-IP>:5173` to the Google OAuth Web
   client's authorized JavaScript origins. Email/password login can be used
   for mobile testing if Google sign-in is not configured for the LAN origin.

Run the public viewport audit and screenshots after installing Chromium:

```powershell
cd frontend
npm run test:e2e
```

Public viewport screenshots are written under
`frontend/artifacts/screenshots/public/<width>/`; Playwright's HTML report and
failure traces are under `frontend/artifacts/`. The public audit checks
320–1440 px widths. The authenticated route matrix requires the dedicated
test database and seeded credentials described below. Device projects cover
iPhone, Android, iPad, and desktop Chromium.

See [docs/mobile-testing.md](./docs/mobile-testing.md) for a real-device
checklist and Windows LAN setup, and
[docs/mobile-screenshot-matrix.md](./docs/mobile-screenshot-matrix.md) for the
automated authenticated route matrix.

### Authenticated E2E setup (test database only)

Use a dedicated Neon test branch. The E2E seed requires
`NODE_ENV=test` and `FUNDA_DATABASE_BRANCH=test`.
It runs the regular seed first, then creates the deterministic mobile fixtures. Passwords
may be supplied through environment variables; otherwise the seeder generates
random values and writes them only to the git-ignored
`backend/.e2e-credentials.json` for the Playwright login setup. Never print or
commit that file.

In PowerShell, configure the test branch's pooled and direct URLs explicitly
in the same terminal before migrations and seeding. Replace the placeholders
with values copied from the Neon console; do not use production URLs.

```powershell
$env:NODE_ENV = "test"
$env:FUNDA_DATABASE_BRANCH = "test"
$env:DATABASE_URL = "postgresql://USER:PASSWORD@TEST-HOST-pooler/DBNAME_TEST?sslmode=require&connect_timeout=15"
$env:DIRECT_URL = "postgresql://USER:PASSWORD@TEST-HOST/DBNAME_TEST?sslmode=require&connect_timeout=15"
$env:ADMIN_EMAIL = "admin@example.com"
$env:JWT_SECRET = "test-only-secret"
cd backend
npm run db:check-migrations
npm run db:migrate:deploy
npm run db:seed:e2e
```

Optionally set `E2E_ADMIN_PASSWORD`, `E2E_LEARNER_PASSWORD`, and
`E2E_PARENT_PASSWORD` in the same terminal using private, test-only values.
When unset, the seed generates random passwords and stores them only in the
ignored credentials file for Playwright. Do not copy production credentials
or save these values in tracked files.

In a separate terminal, set the same test database/auth environment values,
including `FUNDA_DATABASE_BRANCH=test`, and start the test-only API with
`cd backend; npm run start:test`. It checks that both URLs identify the same
endpoint/database and that the operator explicitly selected the test branch.
In another terminal, run
`cd frontend; npm run test:e2e`.
The Playwright setup calls the real `/api/auth/login` endpoint for all three
roles and stores browser state under the ignored
`frontend/playwright/.auth/` directory.

The full mobile suite requires Chromium and WebKit:

```powershell
cd frontend
npx playwright install chromium webkit
npm run test:e2e
```

`--with-deps` is used by the Ubuntu CI job to install Linux system
dependencies; on Windows, Playwright downloads the browser binaries directly.

For Lighthouse, run the E2E suite first to create the Playwright storage-state
files, then build and start the production preview while the test API remains
available:

```powershell
cd frontend
npm run build
npm run preview -- --host 127.0.0.1 --port 5173
```

In another frontend terminal, run `npm run test:lighthouse`. Lighthouse reuses
the Playwright storage state for authenticated pages; reports and JavaScript
bundle measurements are written to the ignored `frontend/artifacts/`
directory. CI collects Lighthouse against the production build and fails
accessibility or best-practices scores below 90; performance below 70 is
reported as a warning.
