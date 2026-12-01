import { apiClient } from './client';
import type { ApiResponse, BankDetails, Payment, PaymentProof, Registration } from '../types';

export interface UploadProofPayload {
  payerName: string;
  amountClaimed: string;
  transferDate: string;
  notes?: string;
  file: File;
}

export interface PaymentInstructions {
  registration: Registration;
  payment: Payment | null;
  bankDetails: BankDetails | null;
  paymentReference: string;
}

export interface PendingRegistrationFee {
  id: string;
  referenceNumber: string;
  status: string;
  registrationFeeCents: number | null;
  learner: { id: string; fullName: string };
  programme: { id: string; name: string };
}

export interface AdminPaymentProof extends PaymentProof {
  registration: Registration & {
    learner: Registration['learner'] & {
      user: { id: string; fullName: string; email: string };
    };
  };
  payment: Payment | null;
}

export async function getPaymentInstructions(registrationId: string) {
  const { data } = await apiClient.get<ApiResponse<PaymentInstructions>>(
    `/payments/registrations/${registrationId}/instructions`,
  );
  return data;
}

export async function getRegistrationFeeInstructions(registrationId: string) {
  const { data } = await apiClient.get<ApiResponse<PaymentInstructions>>(
    `/payments/registrations/${registrationId}/instructions`,
    { params: { type: 'REGISTRATION_FEE' } },
  );
  return data;
}

export async function getPackagePaymentInstructions(registrationId: string) {
  const { data } = await apiClient.get<ApiResponse<PaymentInstructions>>(
    `/payments/registrations/${registrationId}/instructions`,
    { params: { type: 'PACKAGE' } },
  );
  return data;
}

export async function getPayment(paymentId: string) {
  const { data } = await apiClient.get<ApiResponse<Payment>>(`/payments/${paymentId}`);
  return data;
}

export async function uploadProof(paymentId: string, payload: UploadProofPayload) {
  const form = createProofForm(payload);
  const { data } = await apiClient.post<ApiResponse<PaymentProof>>(
    `/payments/${paymentId}/proofs`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data;
}

export async function uploadRegistrationFeeProof(registrationId: string, payload: UploadProofPayload) {
  const form = createProofForm(payload);
  const { data } = await apiClient.post<ApiResponse<PaymentProof>>(
    `/registrations/${registrationId}/registration-fee/proof`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return data;
}

function createProofForm(payload: UploadProofPayload): FormData {
  const form = new FormData();
  form.append('payerName', payload.payerName);
  form.append('amountClaimed', payload.amountClaimed);
  form.append('transferDate', payload.transferDate);
  if (payload.notes) form.append('notes', payload.notes);
  form.append('proof', payload.file);
  return form;
}

export async function getProofs(paymentId: string) {
  const { data } = await apiClient.get<ApiResponse<PaymentProof[]>>(
    `/payments/${paymentId}/proofs`,
  );
  return data;
}

export async function downloadProof(proofId: string): Promise<Blob> {
  const { data } = await apiClient.get<Blob>(`/payments/proofs/${proofId}/download`, {
    responseType: 'blob',
  });
  return data;
}

export async function reviewProof(
  proofId: string,
  decision: 'CONFIRM' | 'REJECT' | 'REQUEST_RESUBMIT',
  rejectionReason?: string,
) {
  const { data } = await apiClient.patch<ApiResponse<null>>(
    `/payments/proofs/${proofId}/review`,
    { decision, rejectionReason },
  );
  return data;
}

export async function getPendingProofs(params?: {
  status?: string;
  type?: 'REGISTRATION_FEE' | 'PACKAGE';
  page?: number;
  limit?: number;
}) {
  const { data } = await apiClient.get<{
    success: boolean;
    data: { proofs: AdminPaymentProof[]; total: number; page: number; limit: number };
  }>('/payments/admin/pending-proofs', { params });
  return data;
}

export async function getPendingRegistrationFees() {
  const { data } = await apiClient.get<ApiResponse<PendingRegistrationFee[]>>(
    '/payments/admin/pending-registration-fees',
  );
  return data;
}

export async function waiveRegistrationFee(registrationId: string, reason: string) {
  const { data } = await apiClient.post<ApiResponse<null>>(
    `/registrations/${registrationId}/registration-fee/waive`,
    { reason },
  );
  return data;
}
