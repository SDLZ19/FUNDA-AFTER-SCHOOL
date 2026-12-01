# FUNDA API Test Inventory

This inventory reflects REST routes registered in `backend/src/routes/`.
`EXISTS` means an automated test or test invocation currently exists; it does
not mean every payload and error branch has been implemented.

## Test suites

| Suite | Command | Database required |
| --- | --- | --- |
| Backend unit tests | `cd backend && npm run test:unit` | No |
| Backend API/permission suite | `cd backend && npm run test:api` | PostgreSQL test database |
| Frontend component tests | `cd frontend && npm test` | No |
| Playwright smoke tests | `cd frontend && npm run test:e2e` | Frontend/optional backend |
| Backend build/type check | `cd backend && npm run typecheck && npm run build` | No |
| Frontend build/type check | `cd frontend && npm run typecheck && npm run build` | No |

## Route inventory

| Area | Routes | Authentication / authorization | Automated coverage |
| --- | --- | --- | --- |
| Authentication | `/api/auth/register`, `/api/auth/login`, `/api/auth/google/config`, `/api/auth/google`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/me`, `/api/auth/consent` | Public, authenticated as noted | Existing permission/API suite and unit validation tests |
| Session | `/api/me` | Bearer session | Existing API suite |
| Users | `/api/users` and user detail/status routes | Admin all-read/manage permissions or own access | Existing API suite partial |
| Learners | Profile list/create/detail/update and next-of-kin/subjects routes | Owner or administrator permissions | Existing API suite partial |
| Programmes | Public/list/detail plus admin and subject/grade management | Public or role permission | Existing API suite partial |
| Registrations | List/create/update/status/cancel/results/accommodation routes | Owner or registration-review permissions | Existing API suite partial |
| Payments | Instructions, proof upload/download, review, pending queues | Owner or payment-verification permission | Existing API suite partial |
| Courseware | List/upload/download/update/delete | Courseware owner/manage/read permissions | Existing API suite partial |
| Notifications | List/read/mark-all-read | Authenticated notification read | Existing API suite |
| Admin | Stats, bank details, audit logs, announcements, reports | Role and resource permissions | Existing API suite partial |

The route count is maintained through automated route searches and should be
expanded whenever routes are added.

## Required reporting fields

For each route, maintain:

| Field | Description |
| --- | --- |
| Endpoint | Registered HTTP route |
| Method | GET, POST, PUT, PATCH, or DELETE |
| Authentication | Public or Bearer authentication |
| Authorization | Owner, role, or permission |
| Request | Payload/query/path requirements |
| Success response | Status and response shape |
| Failure responses | Validation, authentication, authorization, conflict, and server errors |
| Test coverage | Specific automated test(s) |

## Current status

- PASS: Backend isolated unit tests execute without a database (14 tests).
- PASS: Frontend component tests execute without a backend (6 tests).
- PASS: Frontend coverage reporting executes.
- PASS: Chromium Playwright smoke tests execute (2 tests).
- PASS: Backend and frontend type checking and production builds execute.
- BLOCKED: Live PostgreSQL API suite requires a dedicated test database.
- NOT IMPLEMENTED: Complete exhaustive payload/HTTP coverage for every route.
- NOT IMPLEMENTED: Complete exhaustive payload/HTTP coverage for every route.
- NOT IMPLEMENTED: Production-grade vulnerability injection suite.
- NOT IMPLEMENTED: A complete frontend MSW contract suite.
