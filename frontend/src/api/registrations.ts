import { apiClient } from './client';
import type { ApiResponse, Registration, RegistrationStatus } from '../types';

export interface CreateRegistrationPayload {
  learnerId: string;
  programmeId: string;
  academicYear?: string;
  intakeName?: string;
  resultsDocument: File;
}

export interface SelectRegistrationSubjectsPayload {
  subjectIds: string[];
}

export async function getRegistrations(params?: {
  status?: string;
  programmeId?: string;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const { data } = await apiClient.get<{
    success: boolean;
    data: { registrations: Registration[]; total: number; page: number; limit: number };
  }>('/registrations', { params });
  return data;
}

export async function getRegistration(id: string) {
  const { data } = await apiClient.get<ApiResponse<Registration>>(`/registrations/${id}`);
  return data;
}

export async function createRegistration(payload: CreateRegistrationPayload) {
  const formData = new FormData();
  formData.append('learnerId', payload.learnerId);
  formData.append('programmeId', payload.programmeId);
  if (payload.academicYear) formData.append('academicYear', payload.academicYear);
  if (payload.intakeName) formData.append('intakeName', payload.intakeName);
  formData.append('resultsDocument', payload.resultsDocument);
  const { data } = await apiClient.post<ApiResponse<Registration>>('/registrations', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function selectRegistrationSubjects(id: string, payload: SelectRegistrationSubjectsPayload) {
  const { data } = await apiClient.put<ApiResponse<Registration>>(
    `/registrations/${id}/subjects`,
    payload,
  );
  return data;
}

export async function updateRegistrationStatus(
  id: string,
  status: RegistrationStatus,
  adminFeedback?: string,
) {
  const { data } = await apiClient.patch<ApiResponse<Registration>>(
    `/registrations/${id}/status`,
    { status, adminFeedback },
  );
  return data;
}

export async function reviewResultsDocument(
  id: string,
  decision: 'ACCEPTED' | 'REJECTED',
  feedback?: string,
) {
  const { data } = await apiClient.patch<ApiResponse<Registration['resultsDocument']>>(
    `/registrations/${id}/results/review`,
    { decision, feedback },
  );
  return data;
}

export async function downloadResultsDocument(documentId: string): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`/registrations/results/${documentId}/download`, {
    responseType: 'blob',
  });
  return data;
}

export async function cancelRegistration(id: string) {
  const { data } = await apiClient.delete<ApiResponse<null>>(`/registrations/${id}`);
  return data;
}
