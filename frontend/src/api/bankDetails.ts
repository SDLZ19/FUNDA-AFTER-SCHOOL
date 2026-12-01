import { apiClient } from './client';
import type { ApiResponse, BankDetails } from '../types';

// Public endpoint – no auth needed to read bank details for payment page
export async function getPublicBankDetails() {
  const { data } = await apiClient.get<ApiResponse<BankDetails | null>>('/admin/bank-details');
  return data;
}
