import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Upload, FileText, CheckCircle, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { getRegistration, cancelRegistration } from '../../api/registrations';
import { getRegistrationFeeInstructions } from '../../api/payments';
import type { BankDetails, Registration } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { RegistrationBadge, PaymentBadge } from '../../components/ui/StatusBadge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, formatCurrency } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

export default function RegistrationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [reg, setReg] = useState<Registration | null>(null);
  const [bankDetails, setBankDetails] = useState<BankDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bankDetailsError, setBankDetailsError] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!id) return;
    const registrationId = id;
    let active = true;

    async function loadRegistration() {
      setLoading(true);
      setError('');
      setBankDetailsError('');
      setBankDetails(null);
      try {
        const response = await getRegistration(registrationId);
        const registration = response.data;
        if (!active) return;
        if (!registration) {
          setReg(null);
          return;
        }

        setReg(registration);
        const hasPayableRegistrationFee = registration.status !== 'CANCELLED' &&
          registration.payments.some((payment) =>
            payment.type === 'REGISTRATION_FEE' &&
            ['NOT_PAID', 'PROOF_REJECTED'].includes(payment.status),
          );
        if (hasPayableRegistrationFee) {
          try {
            const instructions = await getRegistrationFeeInstructions(registrationId);
            if (active) setBankDetails(instructions.data?.bankDetails ?? null);
          } catch (err) {
            if (active) setBankDetailsError(getErrorMessage(err));
          }
        }
      } catch {
        if (active) setError('Could not load registration.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRegistration();
    return () => { active = false; };
  }, [id]);

  async function handleCancel() {
    if (!id) return;
    setCancelling(true);
    try {
      await cancelRegistration(id);
      toast.success('Registration cancelled.');
      navigate('/my-registrations');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCancelling(false);
      setCancelOpen(false);
    }
  }

  if (loading) return <PageSpinner />;
  if (error) return <Alert variant="error">{error}</Alert>;
  if (!reg) return null;

  const visiblePayments = reg.payments.filter((payment) =>
    payment.type === 'REGISTRATION_FEE' &&
    (reg.status !== 'CANCELLED' || payment.status === 'PAYMENT_CONFIRMED'),
  );
  const visibleProofs = reg.payments
    .flatMap((payment) => payment.proofs ?? [])
    .filter((proof) => proof.status !== 'PROOF_REJECTED');
  const paymentBadges = visiblePayments.filter(
    (payment) => !(reg.status === 'CONFIRMED' && payment.status === 'PAYMENT_CONFIRMED'),
  );
  const canCancel = ['DRAFT', 'REGISTRATION_FEE_PENDING', 'REGISTRATION_FEE_SUBMITTED', 'REGISTERED', 'PACKAGE_PAYMENT_PENDING', 'PENDING_PAYMENT', 'PAYMENT_REJECTED', 'SUBMITTED'].includes(reg.status);
  const feeAwaitingReview = ['REGISTRATION_FEE_SUBMITTED', 'UNDER_REVIEW'].includes(reg.status) ||
    reg.payments.some((payment) =>
      payment.type === 'REGISTRATION_FEE' && ['PROOF_SUBMITTED', 'UNDER_VERIFICATION'].includes(payment.status),
    );
  const journey = ['Profile', 'Registration Fee', 'Registration Status'];
  const journeyNumbers = [1, 2, 3];
  const journeyStep = reg.status === 'CONFIRMED' ? journey.length
    : reg.status === 'REJECTED' ? 2
      : feeAwaitingReview ? 2
        : 1;
  const statusLabel = reg.status === 'CONFIRMED' ? 'Confirmed'
    : reg.status === 'REJECTED' ? 'Rejected'
      : feeAwaitingReview ? 'Under review'
        : 'Pending';

  return (
    <div className="max-w-3xl">
      <Link to="/my-registrations" className="inline-flex items-center gap-1 text-sm text-white hover:text-white mb-4">
        <ArrowLeft className="w-4 h-4" /> Back to registrations
      </Link>

      <div className="flex items-start justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">{reg.programmeNameSnapshot ?? reg.programme?.name}</h1>
          <p className="text-sm font-mono text-slate-300 mt-0.5">{reg.referenceNumber}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <RegistrationBadge status={reg.status} />
          {paymentBadges.map((payment) => <PaymentBadge key={payment.id} status={payment.status} />)}
        </div>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-6" aria-label="Registration journey">
        {journey.map((label, index) => (
          <li key={label} className={`rounded-lg px-2 py-3 text-center text-xs font-medium ${
            index < journeyStep ? 'bg-green-100 text-green-800'
              : index === journeyStep ? 'bg-white text-[#0f2942]'
                : 'bg-white/10 text-blue-100'
          }`}>
            <span className="block opacity-70">Step {journeyNumbers[index]}</span>
            {label === 'Registration Status' ? `${label}: ${statusLabel}` : label}
          </li>
        ))}
      </ol>

      {feeAwaitingReview ? (
        <div className="card mb-6 p-8 text-center">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
            <CheckCircle className="h-12 w-12 text-green-600" strokeWidth={2.5} aria-hidden="true" />
          </div>
          <h2 className="mb-3 text-xl font-bold text-gray-900">
            Thank you for registering for {reg.programmeNameSnapshot ?? reg.programme?.name} and submitting your proof of payment.
          </h2>
          <p className="text-gray-600">
            Your payment is under review. You will be added to the WhatsApp group after your payment is confirmed.
          </p>
        </div>
      ) : (
        <>
          {/* Admin feedback */}
          {reg.adminFeedback && (
            <Alert variant="info" title="Administrator note" className="mb-4">
              {reg.adminFeedback}
            </Alert>
          )}
          {reg.status === 'CANCELLED' && (
            <Alert variant="info" className="mb-4">
              This registration has been cancelled. Any outstanding payment request has been cleared and cannot be paid.
            </Alert>
          )}
          {reg.status === 'CONFIRMED' && (
            <Alert variant="success" className="mb-4">
              Your registration has been confirmed. You will be added to the WhatsApp Group for further communication.
            </Alert>
          )}
          {reg.status === 'REJECTED' && (
            <Alert variant="error" title="Registration rejected" className="mb-4">
              {reg.rejectionReason ? `Reason: ${reg.rejectionReason}. ` : ''}
              Contact the programme office for assistance.
            </Alert>
          )}

          {/* Payment rejected callout */}
          {reg.payments?.some((payment) => payment.status === 'PROOF_REJECTED') && (
            <Alert variant="error" title="Proof of payment rejected" className="mb-4">
              Your proof of payment was rejected. Please upload a new, clear proof.
              {reg.payments.find((payment) => payment.status === 'PROOF_REJECTED')?.rejectionReason && (
                <> Reason: <strong>{reg.payments.find((payment) => payment.status === 'PROOF_REJECTED')?.rejectionReason}</strong></>
              )}
            </Alert>
          )}

          <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {/* Registration info */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">Registration</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-gray-500">Learner</dt><dd className="font-medium">{reg.learner?.fullName}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Grade</dt><dd className="font-medium">{reg.learner?.grade?.name ?? '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">School</dt><dd className="font-medium">{reg.learner?.schoolName ?? '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Monthly programme fee (paid separately)</dt><dd className="font-medium">{formatCurrency(reg.programmeFeeSnapshot ?? reg.programme?.fee)}</dd></div>
            {reg.accountHolderRoleSnapshot && <div className="flex justify-between"><dt className="text-gray-500">Account holder role</dt><dd className="font-medium">{reg.accountHolderRoleSnapshot === 'LEARNER' ? 'Learner' : 'Parent / guardian'}</dd></div>}
            <div className="flex justify-between"><dt className="text-gray-500">Submitted</dt><dd className="font-medium">{formatDate(reg.submittedAt)}</dd></div>
            {reg.intakeName && <div className="flex justify-between"><dt className="text-gray-500">Intake</dt><dd className="font-medium">{reg.intakeName}</dd></div>}
            {reg.academicYear && <div className="flex justify-between"><dt className="text-gray-500">Academic year</dt><dd className="font-medium">{reg.academicYear}</dd></div>}
            {reg.accommodation && (
              <div className="flex justify-between"><dt className="text-gray-500">Accommodation</dt><dd className="font-medium">{reg.accommodation === 'BOYS_BOARDING' ? "Boys' Boarding (compulsory)" : "Girls' Boarding (compulsory)"}</dd></div>
            )}
          </dl>
        </div>

        {/* Payment info */}
        <div className="card p-5">
          <h2 className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">Payment</h2>
          {visiblePayments.length ? visiblePayments.map((payment) => {
            const canUpload = ['NOT_PAID', 'PROOF_REJECTED'].includes(payment.status);
            const label = payment.type === 'REGISTRATION_FEE' ? 'Non-refundable registration fee' : 'Programme/package payment';
            return (
              <div key={payment.id} className="border-t border-gray-100 py-3 first:border-0">
                <p className="mb-2 text-sm font-semibold text-gray-800">{label}</p>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-gray-500">Amount due</dt><dd className="font-semibold text-gray-900">{formatCurrency(payment.amountDue)}</dd></div>
                  {payment.amountClaimed && <div className="flex justify-between"><dt className="text-gray-500">Amount claimed</dt><dd className="font-medium">{formatCurrency(payment.amountClaimed)}</dd></div>}
                  <div className="flex justify-between"><dt className="text-gray-500">Status</dt><dd><PaymentBadge status={payment.status} /></dd></div>
                  {payment.confirmedAt && <div className="flex justify-between"><dt className="text-gray-500">Verified</dt><dd className="font-medium">{formatDate(payment.confirmedAt)}</dd></div>}
                </dl>
                {canUpload && (
                  <div className="mt-3">
                    <p className="mb-3 text-sm text-gray-600">
                      Use the following details to make the payment, then upload the proof of payment.
                    </p>
                    {bankDetailsError ? (
                      <Alert variant="error" className="mb-4">{bankDetailsError}</Alert>
                    ) : bankDetails ? (
                      <dl className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
                        <div className="flex justify-between gap-4 py-1">
                          <dt className="text-gray-500">Bank name</dt>
                          <dd className="font-semibold text-gray-900">{bankDetails.bankName}</dd>
                        </div>
                        <div className="flex justify-between gap-4 py-1">
                          <dt className="text-gray-500">Account holder</dt>
                          <dd className="font-semibold text-gray-900">{bankDetails.accountHolder}</dd>
                        </div>
                        <div className="flex justify-between gap-4 py-1">
                          <dt className="text-gray-500">Account number</dt>
                          <dd className="font-mono font-semibold text-gray-900">{bankDetails.accountNumber}</dd>
                        </div>
                        <div className="flex justify-between gap-4 py-1">
                          <dt className="text-gray-500">Account type</dt>
                          <dd className="font-semibold text-gray-900">{bankDetails.accountType}</dd>
                        </div>
                        {bankDetails.branchCode && (
                          <div className="flex justify-between gap-4 py-1">
                            <dt className="text-gray-500">Branch code</dt>
                            <dd className="font-mono font-semibold text-gray-900">{bankDetails.branchCode}</dd>
                          </div>
                        )}
                        <div className="flex justify-between gap-4 border-t border-gray-200 py-2 mt-1">
                          <dt className="text-gray-500">Payment reference</dt>
                          <dd className="font-mono font-semibold text-[#0f2942]">{reg.referenceNumber}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="mb-4 rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">
                        Funda&apos;s bank details are not configured yet. Please contact the programme office.
                      </p>
                    )}
                    <Link to={`/upload-proof/${payment.id}`} className="btn-primary text-sm">
                      <Upload className="w-4 h-4 mr-1" /> Upload proof
                    </Link>
                  </div>
                )}
                {payment.status === 'PAYMENT_CONFIRMED' && (
                  <div className="flex items-center gap-2 mt-3 text-green-700 text-sm font-medium">
                    <CheckCircle className="w-4 h-4" /> Payment verified
                  </div>
                )}
              </div>
            );
          }) : <p className="text-sm text-gray-500">
            {reg.status === 'CANCELLED' ? 'No payment is due for this cancelled registration.' : 'No payment record yet.'}
          </p>}
        </div>
          </div>

          {reg.status === 'REGISTRATION_FEE_PENDING' && (
            <Alert variant="info" className="mb-6">
              Pay and upload proof for the non-refundable registration fee to continue.
            </Alert>
          )}

          {/* Proof history */}
          {reg.status !== 'CANCELLED' && visibleProofs.length > 0 && (
            <div className="card p-5 mb-6">
              <h2 className="text-sm font-semibold text-gray-700 mb-3 uppercase tracking-wide">Proof of Payment History</h2>
              <ul className="space-y-3">
                {visibleProofs.map((proof) => (
                  <li key={proof.id} className="flex items-start justify-between gap-3 text-sm">
                    <div className="flex items-start gap-2">
                      <FileText className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="font-medium text-gray-900">{proof.originalName}</p>
                        <p className="text-gray-500">
                          {formatCurrency(proof.amountClaimed)} · {formatDate(proof.transferDate)} · by {proof.payerName}
                        </p>
                        <p className="text-gray-400 text-xs">Uploaded {formatDate(proof.createdAt, 'd MMM yyyy, HH:mm')}</p>
                        {proof.rejectionReason && (
                          <p className="text-red-600 text-xs mt-0.5">Rejection reason: {proof.rejectionReason}</p>
                        )}
                      </div>
                    </div>
                    <PaymentBadge status={proof.status} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Cancel */}
          {canCancel && (
            <div className="flex justify-start">
              <button className="btn-danger text-sm" onClick={() => setCancelOpen(true)}>
                <XCircle className="w-4 h-4 mr-1" /> Cancel registration
              </button>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        loading={cancelling}
        title="Cancel registration?"
        description="This action cannot be undone. Your registration will be marked as cancelled. Any registration fee already paid is non-refundable."
        confirmLabel="Yes, cancel"
      />
    </div>
  );
}
