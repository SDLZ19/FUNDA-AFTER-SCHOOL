import { apiClient } from './client';
import type { AccountType, ApiResponse, AuthSession, LoginResponse, User } from '../types';

export interface RegisterPayload {
  fullName: string;
  email: string;
  accountType: AccountType;
  mobileNumber?: string;
  password: string;
  confirmPassword: string;
  consentGiven: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface GoogleAuthResponse extends LoginResponse {
  requiresConsent: boolean;
}

export async function getGoogleAuthConfig() {
  const { data } = await apiClient.get<ApiResponse<{ clientId: string | null }>>('/auth/google/config');
  return data;
}

export async function googleLogin(credential: string, accountType?: AccountType) {
  const { data } = await apiClient.post<ApiResponse<GoogleAuthResponse>>('/auth/google', {
    credential,
    ...(accountType ? { accountType } : {}),
  });
  return data;
}

export async function register(payload: RegisterPayload) {
  const { data } = await apiClient.post<ApiResponse<LoginResponse>>('/auth/register', payload);
  return data;
}

export async function login(payload: LoginPayload) {
  const { data } = await apiClient.post<ApiResponse<LoginResponse>>('/auth/login', payload);
  return data;
}

export async function getMe() {
  const { data } = await apiClient.get<ApiResponse<User>>('/auth/me');
  return data;
}

export async function getAuthSession() {
  const { data } = await apiClient.get<ApiResponse<AuthSession>>('/me');
  return data;
}

export async function forgotPassword(email: string) {
  const { data } = await apiClient.post<ApiResponse<null>>('/auth/forgot-password', { email });
  return data;
}

export async function resetPassword(token: string, password: string, confirmPassword: string) {
  const { data } = await apiClient.post<ApiResponse<null>>('/auth/reset-password', {
    token,
    password,
    confirmPassword,
  });
  return data;
}

export async function patchConsent(token?: string) {
  const { data } = await apiClient.patch<ApiResponse<null>>(
    '/auth/consent',
    undefined,
    token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
  );
  return data;
}
