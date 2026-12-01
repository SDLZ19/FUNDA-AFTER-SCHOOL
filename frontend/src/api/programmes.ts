import { apiClient } from './client';
import type { ApiResponse, Programme, Grade, Subject } from '../types';

export async function getProgrammes() {
  const { data } = await apiClient.get<ApiResponse<Programme[]>>('/programmes');
  return data;
}

export async function getAdminProgrammes() {
  const { data } = await apiClient.get<ApiResponse<Programme[]>>('/programmes/admin/all');
  return data;
}

export async function getProgramme(id: string) {
  const { data } = await apiClient.get<ApiResponse<Programme>>(`/programmes/${id}`);
  return data;
}

export interface CreateProgrammePayload {
  name: string;
  description?: string;
  type: 'SUBJECT_UPGRADING' | 'BOARDING' | 'AFTER_SCHOOL';
  fee: string;
  registrationFee?: string;
  paymentDeadline?: string;
  startDate?: string;
  endDate?: string;
  intakeName?: string;
  academicYear?: string;
  maxLearners?: number;
  duration?: string;
  eligibilityRequirements?: string;
  gradeIds?: string[];
  subjectIds?: string[];
}

export async function createProgramme(payload: CreateProgrammePayload) {
  const { data } = await apiClient.post<ApiResponse<Programme>>('/programmes', payload);
  return data;
}

export async function updateProgramme(id: string, payload: Partial<CreateProgrammePayload> & { status?: string }) {
  const { data } = await apiClient.patch<ApiResponse<Programme>>(`/programmes/${id}`, payload);
  return data;
}

export async function getGrades() {
  const { data } = await apiClient.get<ApiResponse<Grade[]>>('/programmes/grades/all');
  return data;
}

export async function getSubjects() {
  const { data } = await apiClient.get<ApiResponse<Subject[]>>('/programmes/subjects/all');
  return data;
}

export async function createSubject(payload: {
  name: string;
  code?: string;
  description?: string;
  fee?: string;
}) {
  const { data } = await apiClient.post<ApiResponse<Subject>>('/programmes/subjects/create', payload);
  return data;
}

export async function updateSubject(id: string, payload: {
  name?: string;
  code?: string | null;
  description?: string | null;
  fee?: string | null;
  isActive?: boolean;
}) {
  const { data } = await apiClient.patch<ApiResponse<Subject>>(`/programmes/subjects/${id}`, payload);
  return data;
}
