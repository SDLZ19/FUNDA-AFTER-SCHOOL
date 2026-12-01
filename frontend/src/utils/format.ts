import { format, parseISO } from 'date-fns';
import type {
  RegistrationStatus,
  PaymentStatus,
  ProgrammeType,
  AccountStatus,
  AccountType,
  UserRole,
} from '../types';

export function formatDate(dateStr?: string | null, fmt = 'd MMM yyyy'): string {
  if (!dateStr) return '—';
  try {
    return format(parseISO(dateStr), fmt);
  } catch {
    return dateStr;
  }
}

export function formatCurrency(value?: string | number | null): string {
  if (value == null || value === '') return '—';
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '—';
  return `R ${num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── Status labels ────────────────────────────────────────────────────────────

const REGISTRATION_LABELS: Record<RegistrationStatus, string> = {
  DRAFT: 'Draft',
  REGISTRATION_FEE_PENDING: 'Registration Fee Pending',
  REGISTRATION_FEE_SUBMITTED: 'Registration Fee Under Review',
  REGISTERED: 'Subjects Unlocked',
  PACKAGE_PAYMENT_PENDING: 'Package Payment Pending',
  PACKAGE_PAYMENT_SUBMITTED: 'Package Payment Under Review',
  PENDING_PAYMENT: 'Pending Payment',
  PAYMENT_UNDER_VERIFICATION: 'Payment Under Verification',
  PAYMENT_REJECTED: 'Payment Rejected',
  CONFIRMED: 'Confirmed',
  REJECTED: 'Rejected',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  NOT_PAID: 'Not Paid',
  PROOF_SUBMITTED: 'Proof Submitted',
  UNDER_VERIFICATION: 'Under Verification',
  PAYMENT_CONFIRMED: 'Confirmed',
  PROOF_REJECTED: 'Proof Rejected',
};

const PROGRAMME_TYPE_LABELS: Record<ProgrammeType, string> = {
  SUBJECT_UPGRADING: 'Subject Upgrading',
  BOARDING: 'Boarding',
  AFTER_SCHOOL: 'After-School',
};

const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  SUSPENDED: 'Suspended',
};

export function registrationStatusLabel(s: RegistrationStatus): string {
  return REGISTRATION_LABELS[s] ?? s;
}

export function paymentStatusLabel(s: PaymentStatus): string {
  return PAYMENT_LABELS[s] ?? s;
}

export function programmeTypeLabel(t: ProgrammeType): string {
  return PROGRAMME_TYPE_LABELS[t] ?? t;
}

export function accountStatusLabel(s: AccountStatus): string {
  return ACCOUNT_STATUS_LABELS[s] ?? s;
}

export function userRoleLabel(role: UserRole, accountType: AccountType): string {
  if (role === 'ADMIN') return 'Admin';
  return accountType === 'LEARNER' ? 'Learner' : 'Parent / guardian';
}

// ─── Status badge CSS classes ─────────────────────────────────────────────────

export function registrationStatusClass(s: RegistrationStatus): string {
  const map: Record<RegistrationStatus, string> = {
    DRAFT: 'badge-draft',
    REGISTRATION_FEE_PENDING: 'badge-submitted',
    REGISTRATION_FEE_SUBMITTED: 'badge-under_review',
    REGISTERED: 'badge-accepted',
    PACKAGE_PAYMENT_PENDING: 'badge-submitted',
    PACKAGE_PAYMENT_SUBMITTED: 'badge-under_review',
    PENDING_PAYMENT: 'badge-submitted',
    PAYMENT_UNDER_VERIFICATION: 'badge-under_review',
    PAYMENT_REJECTED: 'badge-declined',
    CONFIRMED: 'badge-accepted',
    REJECTED: 'badge-rejected',
    SUBMITTED: 'badge-submitted',
    UNDER_REVIEW: 'badge-under_review',
    ACCEPTED: 'badge-accepted',
    DECLINED: 'badge-declined',
    CANCELLED: 'badge-cancelled',
  };
  return map[s] ?? 'badge-draft';
}

export function paymentStatusClass(s: PaymentStatus): string {
  const map: Record<PaymentStatus, string> = {
    NOT_PAID: 'badge-not_paid',
    PROOF_SUBMITTED: 'badge-proof_submitted',
    UNDER_VERIFICATION: 'badge-under_verification',
    PAYMENT_CONFIRMED: 'badge-payment_confirmed',
    PROOF_REJECTED: 'badge-proof_rejected',
  };
  return map[s] ?? 'badge-not_paid';
}
