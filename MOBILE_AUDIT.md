# Mobile Audit

## Route inventory

### Public and authentication
- `/` home
- `/programmes`
- `/login`
- `/register`
- `/forgot-password`
- `/reset-password`
- Google sign-in flow in `/login` and `/register`

### Learner and parent
- `/my-profile` (learner account)
- `/my-learners`
- `/my-learners/:id`
- `/my-registrations`
- `/my-registrations/new`
- `/my-registrations/:id`
- `/payment-instructions`
- `/upload-proof/:paymentId`
- `/my-subjects`
- `/my-courseware`
- `/account`
- `/notifications`

### Administrator
- `/admin`
- `/admin/users`
- `/admin/learners`
- `/admin/registrations`
- `/admin/registrations/:id`
- `/admin/programmes`
- `/admin/subjects`
- `/admin/courseware`
- `/admin/payment-verification`
- `/admin/bank-details`
- `/admin/audit-log`
- `/admin/account`
- `/notifications`

## Initial static findings

| Area | Width/risk | Problem | Offending pattern |
|---|---:|---|---|
| Viewport | All | Zoom-disabled legacy setting | `frontend/index.html` viewport is `1.0` without `viewport-fit=cover` |
| Global layout | All narrow | No global overflow/text safety rules | `frontend/src/index.css` lacks box sizing, 100dvh, wrapping, and reduced-motion foundations |
| Learner/admin shells | Below 768px | Drawer currently switches at `md` rather than the required `lg`; drawer lacks focus trap, Esc, body scroll lock, and safe areas | `DashboardLayout.tsx`, `AdminLayout.tsx` |
| Top bars | 320px | Breadcrumbs and user names may crowd bell controls | Both layout top bars |
| Mobile main content | Below 768px | Fixed `h-16` headers and page overflow patterns risk keyboard/safe-area issues | Both layouts |
| Modals | 320px | Desktop padding and close target are not robust as phone bottom sheets; no focus return/trap | `components/ui/Modal.tsx` |
| Notification panel | 320px | Panel is desktop-width/position oriented; mobile needs full-width or bottom sheet behavior | `components/layout/NotificationBell.tsx` |
| Forms | All narrow | Shared input is only `text-sm` and desktop-height oriented; field labels are not reliably associated | `components/ui/FormField.tsx` |
| Tables/lists | Below 768px | Admin lists remain tables or independent layouts instead of one responsive card/table component | Admin list pages |
| Admin audit | 320px | Dense table is contained but scroll affordance is not explicit | `AdminAuditLogPage.tsx` |
| Registration/upload | 320px | Upload and stepper/payment controls need explicit mobile verification | Registration/detail/payment/upload pages |

## Fix plan
- Add viewport and global mobile-safe foundations.
- Upgrade both shells with an accessible off-canvas drawer and compact mobile top bar.
- Update shared modal, notification, form, button, table/list, and upload patterns.
- Convert primary admin lists to a reusable responsive table/card component.
- Add route-level lazy loading for admin/heavy surfaces.
- Add Playwright mobile projects and a route overflow/tap-target audit.
- Add targeted Vitest coverage and README/mobile verification documentation.

## Verification limitation

Authentication-backed route checks require seeded learner/admin sessions. The reusable Playwright matrix
supports unauthenticated public/auth audit immediately and reserves role-fixture setup for the seeded
environment. This audit is therefore a baseline report, not a claim that real authenticated routes have
already been visually verified.
