// ─── Enums ────────────────────────────────────────────────────────────────────

export type UserRole = 'LEARNER' | 'ADMIN';
export type Permission =
  | 'notifications:read'
  | 'notifications:manage'
  | 'learners:read:all'
  | 'learners:read:own'
  | 'learners:write:all'
  | 'learners:write:own'
  | 'registrations:read:all'
  | 'registrations:read:own'
  | 'registrations:create:own'
  | 'registrations:review'
  | 'registrations:cancel:own'
  | 'payments:read:all'
  | 'payments:read:own'
  | 'payments:verify'
  | 'payments:proof:upload:own'
  | 'subjects:manage'
  | 'subjects:read:own'
  | 'subjects:select:own'
  | 'programmes:manage'
  | 'programmes:read:own'
  | 'courseware:manage'
  | 'courseware:read:own'
  | 'users:read:all'
  | 'users:read:own'
  | 'users:manage:all'
  | 'users:manage:own'
  | 'bank-details:read:own'
  | 'bank-details:manage'
  | 'audit:read'
  | 'dashboard:read:all'
  | 'dashboard:read:own';

export interface Onboarding {
  hasProfile: boolean;
  hasRegistration: boolean;
  hasSubjects: boolean;
  paymentSubmitted: boolean;
  registrationFeePending: boolean;
  awaitingPaymentVerification: boolean;
  subjectsUnlocked: boolean;
  packagePaymentPending: boolean;
}

export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
export type AccountType = 'PARENT_GUARDIAN' | 'LEARNER';
export type ProgrammeType = 'SUBJECT_UPGRADING' | 'BOARDING' | 'AFTER_SCHOOL';
export type ProgrammeStatus = 'ACTIVE' | 'INACTIVE';

export type RegistrationStatus =
  | 'DRAFT'
  | 'REGISTRATION_FEE_PENDING'
  | 'REGISTRATION_FEE_SUBMITTED'
  | 'REGISTERED'
  | 'PACKAGE_PAYMENT_PENDING'
  | 'PACKAGE_PAYMENT_SUBMITTED'
  | 'PENDING_PAYMENT'
  | 'PAYMENT_UNDER_VERIFICATION'
  | 'PAYMENT_REJECTED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'CANCELLED';

export type PaymentStatus =
  | 'NOT_PAID'
  | 'PROOF_SUBMITTED'
  | 'UNDER_VERIFICATION'
  | 'PAYMENT_CONFIRMED'
  | 'PROOF_REJECTED';

export type PaymentType = 'REGISTRATION_FEE' | 'PACKAGE';

export type NotificationType =
  | 'ACCOUNT_CREATED'
  | 'REGISTRATION_SUBMITTED'
  | 'PAYMENT_INSTRUCTIONS'
  | 'PROOF_RECEIVED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_REJECTED'
  | 'REGISTRATION_ACCEPTED'
  | 'REGISTRATION_DECLINED'
  | 'ANNOUNCEMENT'
  | 'GENERAL';

// ─── Core entities ────────────────────────────────────────────────────────────

export interface User {
  id: string;
  fullName: string;
  email: string;
  mobileNumber?: string | null;
  accountType: AccountType;
  residentialAddress?: string | null;
  dateOfBirth?: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  consentGiven: boolean;
  createdAt: string;
}

export interface Grade {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Subject {
  id: string;
  name: string;
  description?: string | null;
  fee?: string | null;
  code?: string | null;
  isActive: boolean;
}

export interface Programme {
  id: string;
  name: string;
  description?: string | null;
  type: ProgrammeType;
  fee: string; // Decimal comes as string from JSON
  billingFrequency: 'MONTHLY' | string;
  registrationFee?: string | null;
  paymentDeadline?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  duration?: string | null;
  eligibilityRequirements?: string | null;
  intakeName?: string | null;
  academicYear?: string | null;
  status: ProgrammeStatus;
  maxLearners?: number | null;
  requiresSubjectSelection?: boolean;
  boardingRequired?: boolean;
  createdAt: string;
  grades: { grade: Grade }[];
  subjects: { subject: Subject }[];
}

export interface Learner {
  id: string;
  userId: string;
  fullName: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  contactNumber?: string | null;
  residentialAddress?: string | null;
  academicYear?: string | null;
  gradeId?: string | null;
  schoolName?: string | null;
  relationship?: string | null;
  relationshipOther?: string | null;
  emergencyContact?: string | null;
  emergencyContactName?: string | null;
  emergencyContactNumber?: string | null;
  alternativeEmergencyContactNumber?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentAlternativePhone?: string | null;
  parentEmail?: string | null;
  parentAddress?: string | null;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
  grade?: Grade | null;
  registrations?: Registration[];
  nextOfKin?: NextOfKin | null;
}

export interface NextOfKin {
  id: string;
  learnerId: string;
  fullName: string;
  relationship: string;
  contactNumber: string;
  alternateNumber?: string | null;
  email?: string | null;
  residentialAddress?: string | null;
}

export interface RegistrationSubject {
  id: string;
  subjectId: string;
  subjectNameSnapshot?: string | null;
  unitPriceSnapshot?: string | null;
  subject: Subject;
}

export interface PaymentProof {
  id: string;
  registrationId: string;
  paymentId?: string | null;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
  payerName: string;
  amountClaimed: string;
  transferDate: string;
  status: PaymentStatus;
  rejectionReason?: string | null;
  notes?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

export interface Payment {
  id: string;
  registrationId: string;
  ownerId?: string | null;
  type: PaymentType;
  amountCents?: number | null;
  amountDue: string;
  amountClaimed?: string | null;
  transferDate?: string | null;
  paymentReference?: string | null;
  status: PaymentStatus;
  confirmedAt?: string | null;
  submittedAt?: string | null;
  verifiedAt?: string | null;
  rejectionReason?: string | null;
  reviewedById?: string | null;
  reviewNote?: string | null;
  createdAt: string;
  proofs?: PaymentProof[];
  registration?: Pick<Registration, 'id' | 'referenceNumber' | 'status'> & {
    programmeNameSnapshot?: string | null;
    learner: Pick<Learner, 'id' | 'fullName'>;
    programme: Programme;
    subjects: RegistrationSubject[];
  };
}

export interface Registration {
  id: string;
  referenceNumber: string;
  learnerId: string;
  programmeId: string;
  academicYear?: string | null;
  intakeName?: string | null;
  programmeNameSnapshot?: string | null;
  accountHolderRoleSnapshot?: AccountType | null;
  status: RegistrationStatus;
  adminFeedback?: string | null;
  rejectionReason?: string | null;
  accommodation?: 'BOYS_BOARDING' | 'GIRLS_BOARDING' | null;
  resultsDocument?: {
    id: string;
    originalName: string;
    mimeType: string;
    fileSizeBytes: number;
    reviewStatus: 'PENDING_REVIEW' | 'ACCEPTED' | 'REJECTED';
    reviewFeedback?: string | null;
    reviewedAt?: string | null;
    createdAt: string;
  } | null;
  programmeFeeSnapshot?: string | null;
  registrationFeeSnapshot?: string | null;
  registrationFeeCents?: number | null;
  discountAmountSnapshot?: string | null;
  totalAmountSnapshot?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  decidedAt?: string | null;
  createdAt: string;
  learner: Learner;
  programme: Programme;
  subjects: RegistrationSubject[];
  payments: Payment[];
}

export type CoursewareType = 'PDF' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'OTHER';

export interface Courseware {
  id: string;
  title: string;
  description?: string | null;
  type: CoursewareType;
  originalName: string;
  mimeType: string;
  fileSizeBytes: number;
  isActive: boolean;
  programmeId: string;
  subjectId: string;
  programme: Programme;
  subject: Subject;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  relatedId?: string | null;
  link?: string | null;
  createdAt: string;
}

export interface BankDetails {
  id: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  accountType: string;
  branchCode?: string | null;
  paymentReferenceFormat?: string | null;
  additionalInstructions?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLog {
  id: string;
  performedById?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
  createdAt: string;
  performedBy?: Pick<User, 'id' | 'fullName' | 'email' | 'role' | 'accountType'> | null;
}

export interface AdminStats {
  academicYear: string;
  applied: number;
  enrolled: number;
  rejected: number;
  inProgress: number;
  programmes: Array<{
    id: string;
    name: string;
    boardingRequired: boolean;
    applied: number;
    enrolled: number;
    rejected: number;
    boys: { applied: number; enrolled: number };
    girls: { applied: number; enrolled: number };
    unassigned: number;
  }>;
  gender: {
    Male: { applied: number; enrolled: number; rejected: number };
    Female: { applied: number; enrolled: number; rejected: number };
  };
}

// ─── API response wrappers ────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  errors?: string[];
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: {
    total: number;
    page: number;
    limit: number;
  } & T;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  accountType: AccountType;
}

export interface AuthSession {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  accountType: AccountType;
  permissions: Permission[];
  onboarding: Onboarding;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
  requiresConsent?: boolean;
}
