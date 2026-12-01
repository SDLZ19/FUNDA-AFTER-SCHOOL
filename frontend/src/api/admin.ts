import { apiClient } from './client';
import type { ApiResponse, AccountStatus, AdminStats, BankDetails, AuditLog, User } from '../types';

export async function getStats() {
  const { data } = await apiClient.get<ApiResponse<AdminStats>>('/admin/stats');
  return data;
}

// ─── Bank details ─────────────────────────────────────────────────────────────

export async function getBankDetails() {
  const { data } = await apiClient.get<ApiResponse<BankDetails | null>>('/admin/bank-details');
  return data;
}

export interface BankDetailsPayload {
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  accountType: string;
  branchCode?: string;
  paymentReferenceFormat?: string;
  additionalInstructions?: string;
}

export async function createBankDetails(payload: BankDetailsPayload) {
  const { data } = await apiClient.post<ApiResponse<BankDetails>>('/admin/bank-details', payload);
  return data;
}

export async function updateBankDetails(id: string, payload: Partial<BankDetailsPayload>) {
  const { data } = await apiClient.patch<ApiResponse<BankDetails>>(
    `/admin/bank-details/${id}`,
    payload,
  );
  return data;
}

// ─── Audit log ────────────────────────────────────────────────────────────────

export async function getAuditLogs(params?: {
  action?: string;
  entityType?: string;
  page?: number;
  limit?: number;
}) {
  const { data } = await apiClient.get<{
    success: boolean;
    data: { logs: AuditLog[]; total: number; page: number; limit: number };
  }>('/admin/audit-logs', { params });
  return data;
}

// ─── Users (admin) ────────────────────────────────────────────────────────────

export async function getUsers(params?: {
  search?: string;
  role?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const { data } = await apiClient.get<{
    success: boolean;
    data: { users: User[]; total: number; page: number; limit: number };
  }>('/users', { params });
  return data;
}

export async function updateUserStatus(id: string, accountStatus: AccountStatus) {
  const { data } = await apiClient.patch<ApiResponse<null>>(`/users/${id}/status`, {
    accountStatus,
  });
  return data;
}

// ─── Notifications ────────────────────────────────────────────────────────────

export async function sendAnnouncement(payload: {
  title: string;
  message: string;
  targetUserId?: string;
}) {
  const { data } = await apiClient.post<ApiResponse<null>>('/admin/announcements', payload);
  return data;
}

// ─── Reports ─────────────────────────────────────────────────────────────────

export async function getRegistrationReport(params?: {
  status?: string;
  programmeId?: string;
  startDate?: string;
  endDate?: string;
}) {
  const { data } = await apiClient.get<{ success: boolean; data: unknown[] }>(
    '/admin/reports/registrations',
    { params },
  );
  return data;
}
