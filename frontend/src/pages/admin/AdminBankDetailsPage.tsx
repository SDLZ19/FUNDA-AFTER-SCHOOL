import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Landmark, Plus, Edit2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { getBankDetails, createBankDetails, updateBankDetails } from '../../api/admin';
import type { BankDetails } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import { FormInput, FormTextarea } from '../../components/ui/FormField';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

const schema = z.object({
  bankName: z.string().min(2, 'Bank name is required.'),
  accountHolder: z.string().min(2, 'Account holder is required.'),
  accountNumber: z.string().min(4, 'Account number is required.'),
  accountType: z.string().min(2, 'Account type is required.'),
  branchCode: z.string().optional(),
  paymentReferenceFormat: z.string().optional(),
  additionalInstructions: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

export default function AdminBankDetailsPage() {
  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);

  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } =
    useForm<FormValues>({ resolver: zodResolver(schema) });

  function load() {
    setLoading(true);
    getBankDetails()
      .then((res) => {
        if (res.data) {
          setBankDetails(res.data as BankDetails);
          reset({
            bankName: res.data.bankName,
            accountHolder: res.data.accountHolder,
            accountNumber: res.data.accountNumber,
            accountType: res.data.accountType,
            branchCode: res.data.branchCode ?? '',
            paymentReferenceFormat: res.data.paymentReferenceFormat ?? '',
            additionalInstructions: res.data.additionalInstructions ?? '',
          });
        }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function onSubmit(values: FormValues) {
    try {
      if (editMode && bankDetails) {
        await updateBankDetails(bankDetails.id, values);
        toast.success('Bank details updated.');
      } else {
        await createBankDetails(values);
        toast.success('Bank details created.');
      }
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Bank Details"
        description="Funda's official bank account for payment transfers."
        action={
          bankDetails ? (
            <button className="btn-secondary" onClick={() => { setEditMode(true); setModalOpen(true); }}>
              <Edit2 className="w-4 h-4 mr-1" /> Edit
            </button>
          ) : (
            <button className="btn-primary" onClick={() => { setEditMode(false); reset({}); setModalOpen(true); }}>
              <Plus className="w-4 h-4 mr-1" /> Add Bank Details
            </button>
          )
        }
      />

      <Alert variant="warning" className="mb-4">
        Bank details are visible to all users. Only enter verified bank information. Changes are recorded in the audit log.
      </Alert>

      {!bankDetails ? (
        <EmptyState
          icon={Landmark}
          title="No bank details configured"
          description="Add Funda's official bank details to display payment instructions to learners."
          action={
            <button className="btn-primary" onClick={() => { setEditMode(false); reset({}); setModalOpen(true); }}>
              <Plus className="w-4 h-4 mr-1" /> Add bank details
            </button>
          }
        />
      ) : (
        <div className="card p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center">
              <Landmark className="w-6 h-6 text-[#0f2942]" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900">Active Bank Account</h2>
              <p className="text-xs text-gray-500">Displayed to users on payment pages</p>
            </div>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-gray-100 pb-2">
              <dt className="text-gray-500">Bank name</dt>
              <dd className="font-semibold text-gray-900">{bankDetails.bankName}</dd>
            </div>
            <div className="flex justify-between border-b border-gray-100 pb-2">
              <dt className="text-gray-500">Account holder</dt>
              <dd className="font-semibold text-gray-900">{bankDetails.accountHolder}</dd>
            </div>
            <div className="flex justify-between border-b border-gray-100 pb-2">
              <dt className="text-gray-500">Account number</dt>
              <dd className="font-mono font-semibold text-gray-900">{bankDetails.accountNumber}</dd>
            </div>
            <div className="flex justify-between border-b border-gray-100 pb-2">
              <dt className="text-gray-500">Account type</dt>
              <dd className="font-semibold text-gray-900">{bankDetails.accountType}</dd>
            </div>
            {bankDetails.branchCode && (
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <dt className="text-gray-500">Branch code</dt>
                <dd className="font-mono font-semibold text-gray-900">{bankDetails.branchCode}</dd>
              </div>
            )}
            {bankDetails.paymentReferenceFormat && (
              <div className="flex justify-between border-b border-gray-100 pb-2">
                <dt className="text-gray-500">Payment reference format</dt>
                <dd className="text-gray-900">{bankDetails.paymentReferenceFormat}</dd>
              </div>
            )}
            {bankDetails.additionalInstructions && (
              <div className="pt-2">
                <dt className="text-gray-500 mb-1">Additional instructions</dt>
                <dd className="text-gray-700">{bankDetails.additionalInstructions}</dd>
              </div>
            )}
          </dl>

          <div className="mt-5 pt-4 border-t border-gray-100 text-xs text-gray-400">
            <p>Last updated: {formatDate(bankDetails.updatedAt, 'd MMM yyyy, HH:mm')}</p>
            <p>Created: {formatDate(bankDetails.createdAt, 'd MMM yyyy')}</p>
          </div>
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editMode ? 'Edit Bank Details' : 'Add Bank Details'} size="md">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <FormInput label="Bank name" required placeholder="e.g. First National Bank" error={errors.bankName?.message} {...register('bankName')} />
          <FormInput label="Account holder" required placeholder="Legal entity or account holder name" error={errors.accountHolder?.message} {...register('accountHolder')} />
          <FormInput label="Account number" required placeholder="e.g. 1234567890" error={errors.accountNumber?.message} {...register('accountNumber')} />
          <FormInput label="Account type" required placeholder="e.g. Cheque, Savings" error={errors.accountType?.message} {...register('accountType')} />
          <FormInput label="Branch code" placeholder="e.g. 250655" error={errors.branchCode?.message} {...register('branchCode')} />
          <FormInput label="Payment reference format" placeholder="e.g. FUNDA-REF-NUMBER" error={errors.paymentReferenceFormat?.message} {...register('paymentReferenceFormat')} />
          <FormTextarea label="Additional instructions" placeholder="Any special instructions for payment…" error={errors.additionalInstructions?.message} {...register('additionalInstructions')} />

          <Alert variant="warning" className="text-xs">
            Double-check all details before saving. Incorrect bank details could result in lost payments.
          </Alert>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={isSubmitting} className="btn-primary">
              {isSubmitting ? <Spinner size="sm" className="text-white" /> : editMode ? 'Save changes' : 'Add bank details'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
