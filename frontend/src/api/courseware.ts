import { apiClient } from './client';
import type { ApiResponse, Courseware } from '../types';

export interface LearnerCourseware extends Courseware {
  eligibleRegistrations?: {
    id: string;
    referenceNumber: string;
    learner: { id: string; fullName: string };
  }[];
}

export async function getCourseware() {
  const { data } = await apiClient.get<ApiResponse<LearnerCourseware[]>>('/courseware');
  return data;
}

export async function uploadCourseware(payload: {
  title: string;
  description?: string;
  programmeId: string;
  subjectId: string;
  file: File;
}) {
  const form = new FormData();
  form.append('title', payload.title);
  form.append('description', payload.description ?? '');
  form.append('programmeId', payload.programmeId);
  form.append('subjectId', payload.subjectId);
  form.append('file', payload.file);
  const { data } = await apiClient.post<ApiResponse<Courseware>>('/courseware', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function updateCourseware(
  id: string,
  payload: { title?: string; description?: string; isActive?: boolean },
) {
  const { data } = await apiClient.patch<ApiResponse<Courseware>>(`/courseware/${id}`, payload);
  return data;
}

export async function removeCourseware(id: string) {
  const { data } = await apiClient.delete<ApiResponse<null>>(`/courseware/${id}`);
  return data;
}

export async function downloadCourseware(id: string) {
  const { data } = await apiClient.get<Blob>(`/courseware/${id}/download`, {
    responseType: 'blob',
  });
  return data;
}
