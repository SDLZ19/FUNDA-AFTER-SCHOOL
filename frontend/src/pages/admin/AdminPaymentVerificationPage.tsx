import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getPendingProofs,
  getPendingRegistrationFees,
  reviewProof,
  downloadProof,
  waiveRegistrationFee,
  type AdminPaymentProof,
  type PendingRegistrationFee,
} from '../../api/payments';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import Alert from '../../components/ui/Alert';
import { PaymentBadge } from '../../components/ui/StatusBadge';
import Pagination from '../../components/ui/Pagination';
import { formatDate, formatCurrency } from '../../utils/format';
import { getErrorMessage } from '../../api/client';
import ResponsiveTable, { type ResponsiveTableColumn } from '../../components/ui/ResponsiveTable';
import FilterSheet from '../../components/ui/FilterSheet';

const PAGE_SIZE = 20;

export default function AdminPaymentVerificationPage() {
  const [searchParams] = useSearchParams();
  const [proofs, setProofs] = useState<AdminPaymentProof[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'PROOF_SUBMITTED');
  const [typeFilter, setTypeFilter] = useState('');
  const [pendingFees, setPendingFees] = useState<PendingRegistrationFee[]>([]);
  const [feeLoading, setFeeLoading] = useState(true);
  const [waiverTarget, setWaiverTarget] = useState<PendingRegistrationFee | null>(null);
  const [waiverReason, setWaiverReason] = useState('');
  const [waiving, setWaiving] = useState(false);
  const [loading, setLoading] = useState(true);

  // Review modal
  const [modal, setModal] = useState(false);
  const [selected, setSelected] = useState<AdminPaymentProof | null>(null);
  const [decision, setDecision] = useState<'CONFIRM' | 'REJECT' | 'REQUEST_RESUBMIT'>('CONFIRM');
  const [reason, setReason] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const columns: ResponsiveTableColumn<AdminPaymentProof>[] = [
    { key: 'file', label: 'File / registration', primary: true, render: (proof) => <><span className="block break-all font-medium text-gray-900">{proof.originalName}</span><span className="mt-1 block text-xs text-gray-500">{proof.registration.learner.fullName} · <Link to={`/admin/registrations/${proof.registration.id}`} className="text-[#0f2942] hover:underline">{proof.registration.referenceNumber}</Link></span><span className="mt-1 block text-xs text-gray-500">{proof.registration.programmeNameSnapshot ?? proof.registration.programme.name} · {proof.registration.subjects.map(({ subject }) => subject.name).join(', ')}</span></> },
    { key: 'payer', label: 'Payer', render: (proof) => <>{proof.payerName}<span className="block text-xs text-gray-400">{proof.registration.learner.user.fullName}</span></> },
    { key: 'amount', label: 'Amount', primary: true, render: (proof) => formatCurrency(proof.amountClaimed) },
    { key: 'date', label: 'Transfer date', render: (proof) => formatDate(proof.transferDate) },
    { key: 'status', label: 'Status', hideOnMobile: true, render: (proof) => <PaymentBadge status={proof.status} /> },
    { key: 'type', label: 'Type', render: (proof) => proof.payment?.type === 'REGISTRATION_FEE' ? 'Registration Fee' : 'Package' },
    { key: 'reason', label: 'Rejection reason', render: (proof) => proof.status === 'PROOF_REJECTED' ? proof.rejectionReason || 'No rejection reason recorded.' : '—' },
  ];

  function filterControls() {
    return (
      <>
        <label className="block">
          <span className="label">Payment type</span>
          <select
            className="input w-full md:w-auto"
            value={typeFilter}
            onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }}
          >
            <option value="">All payment types</option>
            <option value="REGISTRATION_FEE">Registration Fee</option>
            <option value="PACKAGE">Package</option>
          </select>
        </label>
        <label className="block">
          <span className="label">Payment status</span>
          <select
            className="input w-full md:w-auto"
            value={statusFilter}
            onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}
          >
            <option value="PROOF_SUBMITTED">Proof Submitted</option>
            <option value="UNDER_VERIFICATION">Under Verification</option>
            <option value="PAYMENT_CONFIRMED">Confirmed</option>
            <option value="PROOF_REJECTED">Rejected</option>
          </select>
        </label>
      </>
    );
  }

  function load(p: number, status: string, type: string) {
    setLoading(true);
    getPendingProofs({
      page: p,
      limit: PAGE_SIZE,
      status: status || undefined,
      type: type === 'REGISTRATION_FEE' || type === 'PACKAGE' ? type : undefined,
    })
      .then((res) => {
        if (res.data) { setProofs(res.data.proofs); setTotal(res.data.total); }
      })
      .catch((error) => toast.error(getErrorMessage(error)))
      .finally(() => setLoading(false));
  }

  function loadFees() {
    setFeeLoading(true);
    getPendingRegistrationFees()
      .then((response) => setPendingFees(response.data ?? []))
      .catch((error) => toast.error(getErrorMessage(error)))
      .finally(() => setFeeLoading(false));
  }

  useEffect(() => { load(page, statusFilter, typeFilter); }, [page, statusFilter, typeFilter]);
  useEffect(() => { loadFees(); }, []);

  async function handleReview() {
    if (!selected) return;
    setReviewing(true);
    try {
      await reviewProof(selected.id, decision, decision !== 'CONFIRM' ? reason : undefined);
      toast.success('Decision recorded.');
      setModal(false);
      setReason('');
      load(page, statusFilter, typeFilter);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setReviewing(false);
    }
  }

  async function handleWaive() {
    if (!waiverTarget || waiverReason.trim().length < 5) return;
    setWaiving(true);
    try {
      await waiveRegistrationFee(waiverTarget.id, waiverReason.trim());
      toast.success('Registration fee waived.');
      setWaiverTarget(null);
      setWaiverReason('');
      loadFees();
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setWaiving(false);
    }
  }

  async function handleDownload(proof: AdminPaymentProof) {
    try {
      const blob = await downloadProof(proof.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = proof.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  }

  return (
    <div>
      <PageHeader title="Payment Verification" description="Review submitted proofs of payment." />

      <div className="mb-4">
        <div className="hidden flex-wrap gap-3 md:flex">{filterControls()}</div>
        <FilterSheet
          activeCount={(typeFilter ? 1 : 0) + (statusFilter !== 'PROOF_SUBMITTED' ? 1 : 0)}
          onApply={() => undefined}
          onReset={() => { setTypeFilter(''); setStatusFilter('PROOF_SUBMITTED'); setPage(1); }}
        >
          {filterControls()}
        </FilterSheet>
      </div>

      <section className="card mb-6 overflow-hidden">
        <div className="border-b border-gray-100 p-4">
          <h2 className="font-semibold text-gray-900">Registration fees awaiting payment</h2>
          <p className="text-sm text-gray-500">Waive a fee only when there is an approved reason.</p>
        </div>
        {feeLoading ? <div className="p-5 text-sm text-gray-500">Loading pending fees…</div> : pendingFees.length === 0 ? (
          <p className="p-5 text-sm text-gray-500">No registration fees are awaiting payment.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {pendingFees.map((fee) => (
              <li key={fee.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium text-gray-900">{fee.learner.fullName} · {fee.programme.name}</p>
                  <p className="text-xs text-gray-500">{fee.referenceNumber} · {formatCurrency((fee.registrationFeeCents ?? 0) / 100)}</p>
                </div>
                <button className="btn-secondary text-xs" onClick={() => setWaiverTarget(fee)}>Waive fee</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {loading ? <PageSpinner /> : (
        <>
          <ResponsiveTable
            rows={proofs}
            columns={columns}
            getRowKey={(proof) => proof.id}
            mobileTitle={(proof) => <span className="break-all font-semibold text-gray-900">{proof.originalName}</span>}
            mobileStatus={(proof) => <PaymentBadge status={proof.status} />}
            actions={(proof) => (
              <>
                <button type="button" onClick={() => void handleDownload(proof)} className="btn-secondary"><ExternalLink className="mr-1 h-4 w-4" />View</button>
                {['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(proof.status) && (
                  <button className="btn-primary" onClick={() => { setSelected(proof); setDecision('CONFIRM'); setModal(true); }}>Review</button>
                )}
              </>
            )}
            emptyState={<div className="card py-10 text-center text-sm text-gray-500">No proofs found for this status.</div>}
          />
          <Pagination page={page} total={total} limit={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title="Review Proof of Payment" size="md">
        <div className="space-y-4">
          <Alert variant="warning">
            Only confirm after verifying that funds have cleared in Funda's bank account.
          </Alert>
          {selected && (
            <div className="bg-gray-50 rounded-lg p-3 text-sm space-y-1">
              <p><span className="text-gray-500">File: </span><strong>{selected.originalName}</strong></p>
              <p><span className="text-gray-500">Account holder: </span>{selected.registration.learner.user.fullName}</p>
              <p><span className="text-gray-500">Registration: </span>{selected.registration.referenceNumber}</p>
              <p><span className="text-gray-500">Programme: </span>{selected.registration.programmeNameSnapshot ?? selected.registration.programme.name}</p>
              <p><span className="text-gray-500">Subjects: </span>{selected.registration.subjects.map(({ subject }) => subject.name).join(', ')}</p>
              <p><span className="text-gray-500">Expected amount: </span>{formatCurrency(selected.payment?.amountDue)}</p>
              <p><span className="text-gray-500">Payer: </span>{selected.payerName}</p>
              <p><span className="text-gray-500">Amount: </span>{formatCurrency(selected.amountClaimed)}</p>
              <p><span className="text-gray-500">Transfer date: </span>{formatDate(selected.transferDate)}</p>
            </div>
          )}
          <div>
            <label className="label">Decision <span className="text-red-500">*</span></label>
            <select className="input" value={decision} onChange={(e) => setDecision(e.target.value as typeof decision)}>
              <option value="CONFIRM">Confirm payment</option>
              <option value="REJECT">Reject proof</option>
              <option value="REQUEST_RESUBMIT">Request resubmission</option>
            </select>
          </div>
          {decision !== 'CONFIRM' && (
            <div>
              <label className="label">Reason <span className="text-red-500">*</span></label>
              <textarea className="input resize-none" rows={3}
                placeholder="Reason for rejection or resubmission request…"
                value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setModal(false)}>Cancel</button>
            <button
              className={decision === 'CONFIRM' ? 'btn-primary' : 'btn-danger'}
              disabled={reviewing || (decision !== 'CONFIRM' && !reason)}
              onClick={handleReview}
            >
              {reviewing ? <Spinner size="sm" className="text-white" /> : decision === 'CONFIRM' ? 'Confirm payment' : 'Submit decision'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(waiverTarget)} onClose={() => setWaiverTarget(null)} title="Waive Registration Fee" size="md">
        <div className="space-y-4">
          <Alert variant="warning">This will immediately unlock subject and package selection. Record the reason for the audit trail.</Alert>
          {waiverTarget && <p className="text-sm text-gray-700">{waiverTarget.learner.fullName} · {waiverTarget.referenceNumber}</p>}
          <div>
            <label className="label" htmlFor="waiver-reason">Reason <span className="text-red-500">*</span></label>
            <textarea id="waiver-reason" className="input resize-none" rows={3} value={waiverReason} onChange={(event) => setWaiverReason(event.target.value)} />
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setWaiverTarget(null)}>Cancel</button>
            <button className="btn-primary" disabled={waiving || waiverReason.trim().length < 5} onClick={handleWaive}>
              {waiving ? <Spinner size="sm" className="text-white" /> : 'Confirm waiver'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
