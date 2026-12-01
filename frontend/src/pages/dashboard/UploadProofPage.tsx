import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Upload, FileText, ArrowLeft, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadProof, uploadRegistrationFeeProof } from '../../api/payments';
import { getPayment } from '../../api/payments';
import type { Payment } from '../../types';
import { getErrorMessage } from '../../api/client';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Alert from '../../components/ui/Alert';
import { PaymentBadge } from '../../components/ui/StatusBadge';
import { FormInput } from '../../components/ui/FormField';
import { formatFileSize, formatCurrency } from '../../utils/format';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png'];

const schema = z.object({
  payerName: z.string().min(2, 'Payer name is required.'),
  amountClaimed: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid amount (e.g. 1500.00).'),
  transferDate: z.string().min(1, 'Transfer date is required.'),
  notes: z.string().max(1000, 'Notes must be 1000 characters or fewer.').optional(),
});
type FormValues = z.infer<typeof schema>;

export default function UploadProofPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [loading, setLoading] = useState(true);

  const { register, handleSubmit, formState: { errors, isSubmitting } } =
    useForm<FormValues>({ resolver: zodResolver(schema) });
  const canUpload = payment && ['NOT_PAID', 'PROOF_REJECTED'].includes(payment.status);

  useEffect(() => {
    let active = true;
    if (!paymentId) return;
    getPayment(paymentId)
      .then((response) => { if (active && response.data) setPayment(response.data); })
      .catch((error) => toast.error(getErrorMessage(error)))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [paymentId]);

  function handleFile(f: File) {
    setFileError('');
    if (!ACCEPTED.includes(f.type)) {
      setFileError('Only PDF, JPG, and PNG files are accepted.');
      return;
    }
    if (f.size > MAX_FILE_SIZE) {
      setFileError(`File is too large. Maximum size is ${formatFileSize(MAX_FILE_SIZE)}.`);
      return;
    }
    setFile(f);
  }

  async function onSubmit(values: FormValues) {
    if (!file) { setFileError('Please select a proof of payment file.'); return; }
    if (!paymentId || !payment?.registrationId) return;
    try {
      if (payment?.type === 'REGISTRATION_FEE' && payment.registrationId) {
        await uploadRegistrationFeeProof(payment.registrationId, { ...values, file });
      } else {
        await uploadProof(paymentId, { ...values, file });
      }
      navigate(`/my-registrations/${payment.registrationId}`, { replace: true });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (loading) return <div className="card p-6"><Spinner size="sm" /> Loading payment details…</div>;
  if (payment?.registration?.status === 'CANCELLED') {
    return (
      <div className="max-w-lg">
        <PageHeader title="Upload Proof of Payment" description="This payment is no longer available." dark />
        <Alert variant="info" className="mb-5">
          This registration was cancelled. No payment is due and proof cannot be uploaded.
        </Alert>
        <button type="button" className="btn-secondary" onClick={() => navigate('/my-registrations')}>
          Back to registrations
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-lg">
      <button
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[#0f2942] mb-4"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <PageHeader title="Upload Proof of Payment" description="Upload your bank transfer confirmation." dark />

      <Alert variant="info" className="mb-5">
        <div className="flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <span>
            Uploading proof of payment does <strong>not</strong> automatically confirm your payment.
            An administrator will verify your proof against Funda's bank account.
          </span>
        </div>
      </Alert>
      {payment && (
        <div className="card p-4 mb-5 text-sm">
          <p><span className="text-gray-500">Payment type: </span><strong>{payment.type === 'REGISTRATION_FEE' ? 'Registration fee' : 'Package'}</strong></p>
          <p><span className="text-gray-500">Registration: </span><strong>{payment.registration?.referenceNumber}</strong></p>
          <p className="mt-1"><span className="text-gray-500">Learner: </span>{payment.registration?.learner?.fullName}</p>
          <p className="mt-1"><span className="text-gray-500">Expected amount: </span><strong>{formatCurrency(payment.amountDue)}</strong></p>
          <p className="mt-2"><PaymentBadge status={payment.status} /></p>
        </div>
      )}

      {payment?.status === 'PROOF_SUBMITTED' || payment?.status === 'UNDER_VERIFICATION' ? (
        <Alert variant="info" className="mb-5">Your proof is awaiting administrator verification.</Alert>
      ) : payment?.status === 'PAYMENT_CONFIRMED' ? (
        <Alert variant="success" className="mb-5">This payment has been verified; no further proof is needed.</Alert>
      ) : payment?.rejectionReason ? (
        <Alert variant="error" className="mb-5">The previous proof was rejected: {payment.rejectionReason}. You may upload a replacement.</Alert>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="card p-6 space-y-5">
        {/* File drop zone */}
        <div>
          <label className="label">Proof of payment file <span className="text-red-500">*</span></label>
          <div
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors
              ${dragging ? 'border-indigo-500 bg-indigo-50' : 'border-gray-300 hover:border-indigo-400 hover:bg-gray-50'}`}
            onClick={() => document.getElementById('proof-file')?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) handleFile(f);
            }}
          >
            {file ? (
              <div className="flex min-w-0 items-center justify-center gap-3">
                <FileText className="w-8 h-8 text-indigo-500" />
                <div className="min-w-0 text-left">
                  <p className="truncate font-medium text-gray-900 text-sm">{file.name}</p>
                  <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                </div>
              </div>
            ) : (
              <>
                <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-gray-700">Drop your file here, or click to browse</p>
                <p className="text-xs text-gray-400 mt-1">PDF, JPG, PNG · Max 5 MB</p>
              </>
            )}
          </div>
          <input
            id="proof-file"
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
          />
          {fileError && <p className="mt-1 text-xs text-red-600">{fileError}</p>}
          {file && (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="btn-secondary w-full cursor-pointer sm:w-auto">
                Replace file
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="hidden"
                  onChange={(event) => {
                    const selected = event.target.files?.[0];
                    if (selected) handleFile(selected);
                  }}
                />
              </label>
              <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => setFile(null)}>
                Remove
              </button>
            </div>
          )}
        </div>

        <FormInput
          label="Payer name (name on bank account)"
          required
          placeholder="As it appears on your bank statement"
          error={errors.payerName?.message}
          {...register('payerName')}
        />

        <FormInput
          label="Payment notes"
          placeholder="Optional details to help identify the transfer"
          {...register('notes')}
        />

        <FormInput
          label="Amount transferred (ZAR)"
          required
          type="number"
          step="0.01"
          min="0"
          placeholder="e.g. 1500.00"
          error={errors.amountClaimed?.message}
          {...register('amountClaimed')}
        />

        <FormInput
          label="Date of transfer"
          required
          type="date"
          error={errors.transferDate?.message}
          max={new Date().toISOString().split('T')[0]}
          {...register('transferDate')}
        />

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)}>Cancel</button>
          <button type="submit" disabled={isSubmitting || !canUpload} className="btn-primary">
            {isSubmitting ? <Spinner size="sm" className="text-white" /> : (
              <><Upload className="w-4 h-4 mr-1.5" /> Upload proof</>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
