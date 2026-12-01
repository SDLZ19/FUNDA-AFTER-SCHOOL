import { apiClient } from './client';
import type {
  ApiResponse,
  Learner,
  NextOfKin,
  Programme,
  RegistrationStatus,
  Subject,
  User,
} from '../types';

export type AdminLearner = Learner & {
  user?: Pick<User, 'email'>;
};

export interface CreateLearnerPayload {
  fullName: string;
  gradeId: string;
  schoolName?: string;
  relationship: 'parent' | 'guardian' | 'self' | 'other';
  relationshipOther?: string;
  dateOfBirth?: string;
  contactNumber?: string;
  residentialAddress?: string;
  parentName?: string;
  parentPhone?: string;
  parentAlternativePhone: string;
  parentEmail?: string;
  parentAddress?: string;
  notes?: string;
  gender: 'Male' | 'Female';
}

export async function getLearners() {
  const { data } = await apiClient.get<ApiResponse<Learner[]>>('/learners');
  return data;
}

export async function getLearner(id: string) {
  const { data } = await apiClient.get<ApiResponse<Learner>>(`/learners/${id}`);
  return data;
}

export async function createLearner(payload: CreateLearnerPayload) {
  const { data } = await apiClient.post<ApiResponse<Learner>>('/learners', payload);
  return data;
}

export async function updateLearner(id: string, payload: Partial<CreateLearnerPayload>) {
  const { data } = await apiClient.patch<ApiResponse<Learner>>(`/learners/${id}`, payload);
  return data;
}

export async function getNextOfKin(learnerId: string) {
  const { data } = await apiClient.get<ApiResponse<NextOfKin | null>>(
    `/learners/${learnerId}/next-of-kin`,
  );
  return data;
}

export async function saveNextOfKin(
  learnerId: string,
  payload: Omit<NextOfKin, 'id' | 'learnerId'>,
) {
  const { data } = await apiClient.put<ApiResponse<NextOfKin>>(
    `/learners/${learnerId}/next-of-kin`,
    payload,
  );
  return data;
}

export async function getLearnerSubjects(learnerId: string) {
  const { data } = await apiClient.get<ApiResponse<{
    subject: Subject;
    programme: Programme;
    registrationId: string;
    referenceNumber: string;
    registrationStatus: RegistrationStatus;
    learner: Pick<Learner, 'id' | 'fullName'>;
  }[]>>(`/learners/${learnerId}/subjects`);
  return data;
}

export async function getAdminLearners(params?: {
  search?: string;
  gradeId?: string;
  page?: number;
  limit?: number;
}) {
  const { data } = await apiClient.get<{
    success: boolean;
    data: { learners: AdminLearner[]; total: number; page: number; limit: number };
  }>('/learners/admin/all', { params });
  return data;
}
