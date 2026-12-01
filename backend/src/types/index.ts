import { Request } from 'express';
import { Role } from '../auth/permissions';

export interface AuthUser {
  id: string;
  role: Role;
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

export interface JwtPayload {
  sub: string;
  iat?: number;
  exp?: number;
}

export interface GoogleTokenPayload {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  aud: string;
  iss: string;
  exp: number;
}

export type ApiResponse<T = unknown> = {
  success: boolean;
  message?: string;
  data?: T;
  errors?: string[];
};

export const VALID_REGISTRATION_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['REGISTRATION_FEE_PENDING', 'PENDING_PAYMENT', 'CANCELLED', 'REJECTED'],
  REGISTRATION_FEE_PENDING: ['REGISTRATION_FEE_SUBMITTED', 'CONFIRMED', 'CANCELLED', 'REJECTED'],
  REGISTRATION_FEE_SUBMITTED: ['REGISTRATION_FEE_PENDING', 'CONFIRMED', 'REJECTED'],
  REGISTERED: ['CONFIRMED', 'CANCELLED', 'REJECTED'],
  PACKAGE_PAYMENT_PENDING: ['CANCELLED'],
  PACKAGE_PAYMENT_SUBMITTED: ['CANCELLED'],
  PENDING_PAYMENT: ['PAYMENT_UNDER_VERIFICATION', 'CANCELLED'],
  PAYMENT_UNDER_VERIFICATION: ['PAYMENT_REJECTED'],
  PAYMENT_REJECTED: ['PENDING_PAYMENT', 'CANCELLED'],
  CONFIRMED: [],
  REJECTED: [],
  // Keep old values readable for records created before the payment workflow.
  SUBMITTED: ['UNDER_REVIEW', 'CANCELLED'],
  UNDER_REVIEW: ['ACCEPTED', 'DECLINED'],
  ACCEPTED: ['CANCELLED'],
  DECLINED: [],
  CANCELLED: [],
};

export function isValidRegistrationTransition(from: string, to: string): boolean {
  return (VALID_REGISTRATION_TRANSITIONS[from] ?? []).includes(to);
}

export const VALID_PAYMENT_TRANSITIONS: Record<string, string[]> = {
  NOT_PAID: ['PROOF_SUBMITTED'],
  PROOF_SUBMITTED: ['UNDER_VERIFICATION', 'PROOF_REJECTED'],
  UNDER_VERIFICATION: ['PAYMENT_CONFIRMED', 'PROOF_REJECTED'],
  PAYMENT_CONFIRMED: [],
  PROOF_REJECTED: ['PROOF_SUBMITTED'],
};
