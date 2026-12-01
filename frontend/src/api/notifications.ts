import { apiClient } from './client';
import type { ApiResponse, Notification } from '../types';

export async function getNotifications(unreadOnly = false) {
  const { data } = await apiClient.get<
    ApiResponse<{ notifications: Notification[]; unreadCount: number }>
  >('/notifications', {
    params: unreadOnly ? { unreadOnly: 'true' } : {},
  });
  return data;
}

export async function markRead(id: string) {
  const { data } = await apiClient.patch<ApiResponse<null>>(`/notifications/${id}/read`);
  return data;
}

export async function markAllRead() {
  const { data } = await apiClient.patch<ApiResponse<null>>('/notifications/mark-all-read');
  return data;
}
