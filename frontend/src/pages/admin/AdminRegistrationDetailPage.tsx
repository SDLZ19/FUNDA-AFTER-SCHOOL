import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Download, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import { downloadResultsDocument, getRegistration, reviewResultsDocument, updateRegistrationStatus } from '../../api/registrations';
import { reviewProof, downloadProof } from '../../api/payments';
import type { Registration, RegistrationStatus } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Spinner from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import { RegistrationBadge, PaymentBadge } from '../../components/ui/StatusBadge';
import { formatDate, formatCurrency } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

const NEXT_STATUSES: Record<string, { value: RegistrationStatus; label: string }[]> = {
  SUBMITTED:    [{ value: 'UNDER_REVIEW', label: 'Mark as Under Review' }, { value: 'DECLINED', label: 'Decline' }],
  UNDER_REVIEW: [{ value: 'ACCEPTED', label: 'Accept' }, { value: 'DECLINED', label: 'Decline' }],
  ACCEPTED:     [{ value: 'CANCELLED', label: 'Cancel' }],
  DECLINED:     [],
  CANCELLED:    [],
  DRAFT:        [{ value: 'SUBMITTED', label: 'Submit' }],
};
const DEFAULT_RESULTS_REJECTION_MESSAGE = 'The learner may not meet the minimum requirements for this programme.';

export default function AdminRegistrationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [reg, setReg] = useState<Registration | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Status update modal
  const [statusModal, setStatusModal] = useState(false);
  const [targetStatus, setTargetStatus] = useState<RegistrationStatus | ''>('');
  const [feedback, setFeedback] = useState('');
  const [updating, setUpdating] = useState(false);

  // Proof review modal
  const [proofModal, setProofModal] = useState(false);
  const [proofId, setProofId] = useState('');
  const [decision, setDecision] = useState<'CONFIRM' | 'REJECT' | 'REQUEST_RESUBMIT'>('CONFIRM');
  const [rejectionReason, setRejectionReason] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const [resultsModal, setResultsModal] = useState(false);
  const [resultsDecision, setResultsDecision] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [resultsFeedback, setResultsFeedback] = useState('');
  const [reviewingResults, setReviewingResults] = useState(false);

  function load() {
    if (!id) return;
    setLoading(true);
    getRegistration(id)
      .then((res) => { if (res.data) setReg(res.data as Registration); })
      .catch(() => setError('Could not load registration.'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [id]);

  async function handleStatusUpdate() {
    if (!id || !targetStatus) return;
    setUpdating(true);
    try {
      await updateRegistrationStatus(id, targetStatus, feedback || undefined);
      toast.success('Registration status updated.');
      setStatusModal(false);
      setFeedback('');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdating(false);
    }
  }

  async function handleProofReview() {
    if (!proofId) return;
    setReviewing(true);
    try {
      await reviewProof(proofId, decision, decision !== 'CONFIRM' ? rejectionReason : undefined);
      toast.success('Proof reviewed successfully.');
      setProofModal(false);
      setRejectionReason('');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setReviewing(false);
    }
  }

  async function handleProofDownload(id: string, fileName: string) {
    try {
      const file = await downloadProof(id);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.addEventListener('click', () => URL.revokeObjectURL(url), { once: true });
      link.click();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function handleResultsDownload() {
    if (!reg?.resultsDocument) return;
    try {
      const file = await downloadResultsDocument(reg.resultsDocument.id);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = reg.resultsDocument.originalName;
      link.addEventListener('click', () => URL.revokeObjectURL(url), { once: true });
      link.click();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function handleResultsReview() {
    if (!id) return;
    setReviewingResults(true);
    try {
      await reviewResultsDocument(id, resultsDecision, resultsFeedback.trim() || undefined);
      toast.success(`Results document ${resultsDecision.toLowerCase()}.`);
      setResultsModal(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setReviewingResults(false);
    }
  }

  if (loading) return <PageSpinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!reg) return null;

  const payment = reg.payments?.[0];
  const nextStatuses = NEXT_STATUSES[reg.status] ?? [];
  const boardingAccommodation = reg.accommodation ?? (
    reg.learner?.gender === 'Male'
      ? 'BOYS_BOARDING'
      : reg.learner?.gender === 'Female'
        ? 'GIRLS_BOARDING'
        : null
  );

  return (
    <div className="max-w-3xl">
      <Link to="/admin/registrations" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[#0f2942] mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to registrations
      </Link>

      <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{reg.programmeNameSnapshot ?? reg.programme?.name}</h1>
          <p className="font-mono text-sm text-gray-500">{reg.referenceNumber}</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          <RegistrationBadge status={reg.status} />
          {payment && <PaymentBadge status={payment.status} />}
          {nextStatuses.length > 0 && (
            <button className="btn-primary text-xs" onClick={() => setStatusModal(true)}>
              Update status
            </button>
          )}
        </div>
      </div>

      {reg.resultsDocument && (
        <section className="card p-5 mb-6">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Results document</h2>
              <p className="text-sm font-medium text-gray-900">{reg.resultsDocument.originalName}</p>
              <p className="text-xs text-gray-500 mt-1">
                Uploaded {formatDate(reg.resultsDocument.createdAt, 'd MMM yyyy, HH:mm')} · {reg.resultsDocument.reviewStatus.replace('_', ' ').toLowerCase()}
              </p>
              {reg.resultsDocument.reviewFeedback && (
                <p className="text-sm text-gray-600 mt-2">Admin message: {reg.resultsDocument.reviewFeedback}</p>
              )}
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={handleResultsDownload}>
                <Download className="w-3.5 h-3.5 mr-1" /> Download
              </button>
              {reg.resultsDocument.reviewStatus === 'PENDING_REVIEW' && (
                <button
                  type="button"
                  className="btn-primary text-xs"
                  onClick={() => {
                    setResultsDecision('ACCEPTED');
                    setResultsFeedback('');
                    setResultsModal(true);
                  }}
                >
                  Review results
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {/* Learner info */}
        <div className="card p-5">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Learner</h2>
          <dl className="space-y-2 text-sm">
            <div><dt className="text-gray-500">Name</dt><dd className="font-medium">{reg.learner?.fullName}</dd></div>
            <div><dt className="text-gray-500">Grade</dt><dd className="font-medium">{reg.learner?.grade?.name ?? '—'}</dd></div>
            <div><dt className="text-gray-500">Gender</dt><dd className="font-medium">{reg.learner?.gender ?? 'Not set'}</dd></div>
            <div><dt className="text-gray-500">School</dt><dd className="font-medium">{reg.learner?.schoolName ?? '—'}</dd></div>
            {reg.learner?.dateOfBirth && <div><dt className="text-gray-500">Date of birth</dt><dd className="font-medium">{formatDate(reg.learner.dateOfBirth)}</dd></div>}
            {reg.learner?.contactNumber && <div><dt className="text-gray-500">Learner contact</dt><dd className="font-medium">{reg.learner.contactNumber}</dd></div>}
            {reg.learner?.residentialAddress && <div><dt className="text-gray-500">Learner address</dt><dd className="font-medium">{reg.learner.residentialAddress}</dd></div>}
            <div><dt className="text-gray-500">Monthly programme fee</dt><dd className="font-medium">{formatCurrency(reg.programmeFeeSnapshot ?? reg.programme?.fee)}</dd></div>
            {reg.accountHolderRoleSnapshot && <div><dt className="text-gray-500">Account holder role</dt><dd className="font-medium">{reg.accountHolderRoleSnapshot === 'LEARNER' ? 'Learner' : 'Parent / guardian'}</dd></div>}
            {reg.learner?.relationship && <div><dt className="text-gray-500">Relationship</dt><dd className="font-medium capitalize">{reg.learner.relationship}</dd></div>}
            {reg.learner?.parentName && <div><dt className="text-gray-500">Parent/Guardian</dt><dd className="font-medium">{reg.learner.parentName}</dd></div>}
            {reg.learner?.parentPhone && <div><dt className="text-gray-500">Parent/Guardian contact</dt><dd className="font-medium">{reg.learner.parentPhone}</dd></div>}
            {reg.learner?.parentAlternativePhone && <div><dt className="text-gray-500">Parent/guardian WhatsApp number</dt><dd className="font-medium">{reg.learner.parentAlternativePhone}</dd></div>}
            {reg.learner?.parentEmail && <div><dt className="text-gray-500">Parent/Guardian email</dt><dd className="font-medium">{reg.learner.parentEmail}</dd></div>}
            {reg.learner?.parentAddress && <div><dt className="text-gray-500">Parent/Guardian address</dt><dd className="font-medium">{reg.learner.parentAddress}</dd></div>}
          </dl>
        </div>

        {/* Registration info */}
        <div className="card p-5">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Registration</h2>
          <dl className="space-y-2 text-sm">
            <div><dt className="text-gray-500">Submitted</dt><dd className="font-medium">{formatDate(reg.submittedAt)}</dd></div>
            {reg.reviewedAt && <div><dt className="text-gray-500">Reviewed</dt><dd className="font-medium">{formatDate(reg.reviewedAt)}</dd></div>}
            {reg.decidedAt && <div><dt className="text-gray-500">Decided</dt><dd className="font-medium">{formatDate(reg.decidedAt)}</dd></div>}
            {reg.intakeName && <div><dt className="text-gray-500">Intake</dt><dd className="font-medium">{reg.intakeName}</dd></div>}
            {reg.academicYear && <div><dt className="text-gray-500">Academic year</dt><dd className="font-medium">{reg.academicYear}</dd></div>}
            {reg.programme?.boardingRequired && (
              <div>
                <dt className="text-gray-500">Boarding allocation</dt>
                <dd className="font-medium">
                  {boardingAccommodation === 'BOYS_BOARDING'
                    ? "Boys' Boarding"
                    : boardingAccommodation === 'GIRLS_BOARDING'
                      ? "Girls' Boarding"
                      : 'Unassigned'}
                </dd>
              </div>
            )}
            {reg.adminFeedback && <div><dt className="text-gray-500">Admin feedback</dt><dd className="text-gray-700">{reg.adminFeedback}</dd></div>}
          </dl>
          {reg.subjects?.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-gray-500 mb-1.5">Subjects</p>
              <div className="flex flex-wrap gap-1">
                {reg.subjects.map(({ subject }) => (
                  <span key={subject.id} className="text-xs bg-indigo-50 text-[#0f2942] rounded-full px-2.5 py-0.5">{subject.name}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Payment & proofs */}
      {payment && (
        <div className="card p-5 mb-6">
          <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-4">Payment</h2>
          <div className="flex flex-wrap gap-6 text-sm mb-4">
            <div><p className="text-gray-500">Amount due</p><p className="font-semibold">{formatCurrency(payment.amountDue)}</p></div>
            {payment.amountClaimed && <div><p className="text-gray-500">Amount claimed</p><p className="font-semibold">{formatCurrency(payment.amountClaimed)}</p></div>}
            <div><p className="text-gray-500">Status</p><PaymentBadge status={payment.status} /></div>
            {payment.confirmedAt && <div><p className="text-gray-500">Confirmed</p><p className="font-medium">{formatDate(payment.confirmedAt)}</p></div>}
          </div>

          {payment.proofs && payment.proofs.length > 0 && (
            <>
              <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Proof of Payment Submissions</h3>
              <ul className="space-y-3">
                {payment.proofs.map((proof) => (
                  <li key={proof.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="text-sm">
                        <p className="font-medium text-gray-900">{proof.originalName}</p>
                        <p className="text-gray-500">Amount: {formatCurrency(proof.amountClaimed)} · Transfer date: {formatDate(proof.transferDate)}</p>
                        <p className="text-gray-500">Payer: {proof.payerName}</p>
                        <p className="text-xs text-gray-400">Uploaded {formatDate(proof.createdAt, 'd MMM yyyy, HH:mm')}</p>
                        {proof.rejectionReason && <p className="text-red-600 text-xs mt-1">Rejection: {proof.rejectionReason}</p>}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <PaymentBadge status={proof.status} />
                        <button
                          type="button"
                          onClick={() => handleProofDownload(proof.id, proof.originalName)}
                          className="btn-secondary text-xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5 mr-1" /> Download file
                        </button>
                        {['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(proof.status) && (
                          <button
                            className="btn-primary text-xs"
                            onClick={() => { setProofId(proof.id); setDecision('CONFIRM'); setProofModal(true); }}
                          >
                            Review
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {/* Status update modal */}
      <Modal open={statusModal} onClose={() => setStatusModal(false)} title="Update Registration Status" size="md">
        <div className="space-y-4">
          <div>
            <label className="label">New status <span className="text-red-500">*</span></label>
            <select className="input" value={targetStatus} onChange={(e) => setTargetStatus(e.target.value as RegistrationStatus)}>
              <option value="">Select…</option>
              {nextStatuses.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Feedback / note <span className="text-gray-500 font-normal">(optional)</span></label>
            <textarea
              className="input resize-none"
              rows={3}
              placeholder="Add a note for the learner/parent…"
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setStatusModal(false)}>Cancel</button>
            <button className="btn-primary" disabled={!targetStatus || updating} onClick={handleStatusUpdate}>
              {updating ? <Spinner size="sm" className="text-white" /> : 'Update status'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={resultsModal} onClose={() => setResultsModal(false)} title="Review Results Document" size="md">
        <div className="space-y-4">
          <div>
            <label className="label">Decision <span className="text-red-500">*</span></label>
            <select
              className="input"
              value={resultsDecision}
              onChange={(event) => {
                const nextDecision = event.target.value as typeof resultsDecision;
                setResultsDecision(nextDecision);
                if (nextDecision === 'REJECTED' && !resultsFeedback.trim()) {
                  setResultsFeedback(DEFAULT_RESULTS_REJECTION_MESSAGE);
                }
              }}
            >
              <option value="ACCEPTED">Accept results</option>
              <option value="REJECTED">Reject results</option>
            </select>
          </div>
          {resultsDecision === 'REJECTED' && (
            <div>
              <label className="label">Message to learner <span className="text-red-500">*</span></label>
              <textarea
                className="input resize-none"
                rows={4}
                value={resultsFeedback}
                onChange={(event) => setResultsFeedback(event.target.value)}
              />
            </div>
          )}
          {resultsDecision === 'ACCEPTED' && (
            <div>
              <label className="label">Message to learner <span className="text-gray-500 font-normal">(optional)</span></label>
              <textarea
                className="input resize-none"
                rows={3}
                value={resultsFeedback}
                onChange={(event) => setResultsFeedback(event.target.value)}
              />
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button type="button" className="btn-secondary" onClick={() => setResultsModal(false)}>Cancel</button>
            <button
              type="button"
              className={resultsDecision === 'ACCEPTED' ? 'btn-primary' : 'btn-danger'}
              disabled={reviewingResults || (resultsDecision === 'REJECTED' && !resultsFeedback.trim())}
              onClick={handleResultsReview}
            >
              {reviewingResults ? <Spinner size="sm" className="text-white" /> : resultsDecision === 'ACCEPTED' ? 'Accept results' : 'Reject results'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Proof review modal */}
      <Modal open={proofModal} onClose={() => setProofModal(false)} title="Review Proof of Payment" size="md">
        <div className="space-y-4">
          <Alert variant="warning">
            Only confirm payment after verifying that funds have cleared in Funda's bank account. A receipt alone is not conclusive evidence.
          </Alert>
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
              <textarea
                className="input resize-none"
                rows={3}
                placeholder="Explain why the proof was rejected or needs resubmission…"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
              />
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button className="btn-secondary" onClick={() => setProofModal(false)}>Cancel</button>
            <button
              className={decision === 'CONFIRM' ? 'btn-primary' : 'btn-danger'}
              disabled={reviewing || (decision !== 'CONFIRM' && !rejectionReason)}
              onClick={handleProofReview}
            >
              {reviewing ? <Spinner size="sm" className="text-white" /> : decision === 'CONFIRM' ? 'Confirm payment' : 'Submit decision'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
