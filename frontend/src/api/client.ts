import axios, { type AxiosError } from 'axios';
import { useAuthStore } from '../store/authStore';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT from localStorage on every request
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('funda_token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const requestUrl = error.config?.url ?? '';
      const isPublicAuthRequest = /^\/auth\/(login|register|google|forgot-password|reset-password)(?:\?|$)/.test(requestUrl);
      if (error.response?.status === 401 && !isPublicAuthRequest) {
        useAuthStore.getState().clearAuth();
        if (window.location.pathname !== '/login') window.location.assign('/login');
      }
      if (error.response?.status === 403 && !isPublicAuthRequest && error.response.data) {
        const responseData = error.response.data as { message?: string };
        responseData.message = 'You do not have permission to access this feature.';
      }
    }
    return Promise.reject(error);
  },
);

// Global error normaliser – returns a readable message string
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const axiosErr = err as AxiosError<{ message?: string; errors?: string[] }>;
    const data = axiosErr.response?.data;
    if (data?.errors?.length) return data.errors.join(' ');
    if (data?.message) return data.message;
    if (axiosErr.message) return axiosErr.message;
  }
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}
