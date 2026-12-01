# FUNDA Application Updates Summary

## Updates Made (January 2025)

### 1. Logo Integration
- Added official FUNDA logo with fan/leaf icon
- Created SVG versions for navigation (simple) and auth pages (full)
- Updated all layouts to use actual logo instead of placeholder
- Files created:
  - `/frontend/public/assets/funda-logo.svg` (full logo)
  - `/frontend/public/assets/funda-logo-simple.svg` (navbar logo)

### 2. Color Scheme Update
- Changed from bright blue (#4A9FCC) to dark navy (#0f2942)
- Updated all components to match FUNDA branding
- Gradient backgrounds updated to navy tones
- Button colors, links, and accents now use navy palette

### 3. Registration Fee Updates
**New Standard: R1,000 non-refundable registration fee**

#### Backend Changes:
- Updated `backend/prisma/seed.ts`:
  - All programmes now have `registrationFee: 1000`
  - Upgrading Programme: R2,600/month + R1,000 registration
  - After-School Programme: R300/month + R1,000 registration
  - Boarding House: R2,600/month + R1,000 registration

#### Frontend Changes:
- `PaymentInstructionsPage.tsx`: Updated description to show "R1,000 non-refundable"
- `NewRegistrationPage.tsx`: Registration fee now highlighted with blue background
- `ProgrammesPage.tsx`: Registration fee displayed prominently with border and "Non-refundable" label

### 4. Bank Account Details
**New Bank Details:**
- Bank: FNB (First National Bank)
- Account Holder: Funda The After School Programme
- Account Number: **63028790293**
- Account Type: Current Account
- Payment Reference: Use learner's full name

#### Backend Changes:
- Added default bank details to seed file
- Created SQL migration script: `backend/prisma/add-default-bank-details.sql`
- Bank details auto-created on first seed

#### Frontend Changes:
- All payment pages now show correct FNB account details
- Bank account displayed on:
  - Payment Instructions page
  - Registration Detail page
  - Upload Proof page

### 5. Boarding House Programme Updates
**New Information (from 2027 flyer):**

**Programme Name:** Funda Boarding House

**Details:**
- **Grades:** 8-12 enrollment
- **Location:** Pietermaritzburg, Edendale
- **Monthly Fee:** R2,600
- **Registration Fee:** R1,000 (non-refundable)

**What's Included:**
- Accommodation
- Extra classes
- Homework support
- Meals

#### Updated in seed.ts:
```typescript
{
  id: 'BOARDING',
  name: 'Funda Boarding House',
  description: 'Grade 8-12 enrollment. Location: Pietermaritzburg, Edendale. Includes accommodation, extra classes, homework support, and meals. Monthly fee: R2,600.',
  type: 'BOARDING' as const,
  fee: 2600,
  registrationFee: 1000,
  requiresSubjectSelection: false,
  boardingRequired: true,
  academicYear: String(currentYear),
  intakeName: `${currentYear} Term 1`,
}
```

## How to Apply Changes

### Backend:
```bash
cd backend
npm run db:seed
```

This will:
- Update all programmes with R1,000 registration fee
- Create default FNB bank account
- Update boarding house description

### Frontend:
No action needed - changes are live after dev server reload.

### Database (Optional Manual Update):
```bash
cd backend
psql -U your_user -d your_database -f prisma/add-default-bank-details.sql
```

## Files Modified

### Backend:
- `backend/prisma/seed.ts`
- `backend/prisma/add-default-bank-details.sql` (new)

### Frontend:
- `frontend/public/assets/funda-logo.svg` (new)
- `frontend/public/assets/funda-logo-simple.svg` (new)
- `frontend/src/index.css`
- `frontend/src/pages/public/HomePage.tsx`
- `frontend/src/pages/public/ProgrammesPage.tsx`
- `frontend/src/pages/dashboard/PaymentInstructionsPage.tsx`
- `frontend/src/pages/dashboard/NewRegistrationPage.tsx`
- `frontend/src/components/layout/PublicLayout.tsx`
- `frontend/src/components/layout/DashboardLayout.tsx`
- `frontend/src/components/layout/AdminLayout.tsx`
- `frontend/src/pages/auth/LoginPage.tsx`
- `frontend/src/pages/auth/RegisterPage.tsx`
- `frontend/src/pages/auth/ForgotPasswordPage.tsx`
- `frontend/src/pages/auth/ResetPasswordPage.tsx`
- All color references updated across 20+ files

## Testing Checklist

- [ ] Logo displays correctly on all pages
- [ ] Navy color scheme applied throughout
- [ ] Registration fee shows as R1,000 on programmes page
- [ ] Bank account details show FNB 63028790293
- [ ] Boarding house programme shows updated description
- [ ] Payment instructions show non-refundable note
- [ ] New registrations calculate correct fees

## Notes

- Registration fee is **non-refundable** (emphasized in UI)
- Monthly fees are **separate** from registration fee
- Bank account details managed via Admin > Bank Details page
- Administrators can update programme fees via Admin > Programmes
