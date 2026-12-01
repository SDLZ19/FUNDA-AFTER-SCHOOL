import { apiClient } from './client';
import type { ApiResponse, User } from '../types';

export async function updateProfile(payload: {
  fullName?: string;
  mobileNumber?: string;
  residentialAddress?: string;
  dateOfBirth?: string;
}) {
  const { data } = await apiClient.patch<ApiResponse<User>>('/users/me/profile', payload);
  return data;
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}) {
  const { data } = await apiClient.patch<ApiResponse<null>>('/users/me/password', payload);
  return data;
}
