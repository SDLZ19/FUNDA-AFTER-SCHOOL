import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CreditCard, AlertCircle, Copy, Check } from 'lucide-react';
import {
  getRegistrationFeeInstructions,
  type PaymentInstructions,
} from '../../api/payments';
import { getRegistrations } from '../../api/registrations';
import type { Registration } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Alert from '../../components/ui/Alert';
import { formatCurrency } from '../../utils/format';
import { getErrorMessage } from '../../api/client';

export default function PaymentInstructionsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [instructions, setInstructions] = useState<PaymentInstructions | null>(null);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [instructionsLoading, setInstructionsLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const registrationId = searchParams.get('registrationId') ?? '';
  const paymentType = 'REGISTRATION_FEE';

  useEffect(() => {
    getRegistrations({ limit: 50 })
      .then((response) => {
        const registrations = response.data?.registrations ?? [];
        setRegs(registrations);
        const preferred = registrationId || registrations.find((reg) => {
          if (reg.status === 'CANCELLED') return false;
          const payment = reg.payments?.find((item) => item.type === paymentType);
          return payment && ['NOT_PAID', 'PROOF_REJECTED'].includes(payment.status);
        })?.id;
        if (preferred && !registrationId) {
          setSearchParams({
            registrationId: preferred,
          }, { replace: true });
        }
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [paymentType]);

  useEffect(() => {
    if (!registrationId) {
      setInstructions(null);
      return;
    }
    setInstructionsLoading(true);
    setError('');
    getRegistrationFeeInstructions(registrationId)
      .then((response) => {
        if (response.data) setInstructions(response.data);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setInstructionsLoading(false));
  }, [registrationId, paymentType]);

  function copyToClipboard(text: string, key: string) {
    void (async () => {
      try {
        if (!navigator.clipboard) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(text);
        setCopied(key);
        setTimeout(() => setCopied(null), 2000);
      } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.className = 'fixed h-px w-px opacity-0';
      document.body.appendChild(textarea);
      textarea.select();
      const copiedSuccessfully = document.execCommand('copy');
      textarea.remove();
      if (copiedSuccessfully) {
        setCopied(key);
        setTimeout(() => setCopied(null), 2000);
      } else {
        setError('Could not copy automatically. Select the value and copy it manually.');
      }
      }
    })();
  }

  if (loading) return <PageSpinner />;

  const bankDetails = instructions?.bankDetails ?? null;
  const selectedRegistration = instructions?.registration;
  const payment = instructions?.payment;
  const payableRegistrations = regs.filter((reg) => {
    if (reg.status === 'CANCELLED') return false;
    const candidate = reg.payments?.find((item) => item.type === paymentType);
    return candidate && ['NOT_PAID', 'PROOF_REJECTED'].includes(candidate.status);
  });

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Registration Fee Payment"
        description="R1,000 non-refundable registration fee. This is a one-time fee for registration only."
        dark
      />

      {error && <Alert variant="error" className="mb-4">{error}</Alert>}

      {payableRegistrations.length > 0 && (
        <div className="mb-5">
          <label className="label" htmlFor="registration-select">Registration</label>
          <select
            id="registration-select"
            className="input"
            value={registrationId}
            onChange={(event) => setSearchParams({
              registrationId: event.target.value,
            })}
          >
            <option value="">Select a registration</option>
            {payableRegistrations.map((reg) => (
              <option key={reg.id} value={reg.id}>
                {reg.learner?.fullName} · {reg.referenceNumber} · {reg.status.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      )}

      {!registrationId ? (
        <div className="card p-10 text-center">
          <CreditCard className="w-7 h-7 text-gray-400 mx-auto mb-4" />
          <h3 className="font-semibold text-gray-900 mb-2">No registration selected</h3>
          <p className="text-sm text-gray-500">
            Start a programme registration to view its registration-fee instructions.
          </p>
        </div>
      ) : instructionsLoading ? <PageSpinner /> : !selectedRegistration ? null : !bankDetails ? (
        <div className="card p-10 text-center">
          <div className="w-14 h-14 rounded-full bg-yellow-50 flex items-center justify-center mx-auto mb-4">
            <CreditCard className="w-7 h-7 text-yellow-500" />
          </div>
          <h3 className="font-semibold text-gray-900 mb-2">Bank details not configured yet</h3>
          <p className="text-sm text-gray-500">
            Funda's official bank details have not been set up yet. Please check back later or contact Funda directly.
          </p>
        </div>
      ) : (
        <>
          {/* Step banner */}
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-5 mb-6">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#0f2942] flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-indigo-900">
                  Use the following details to make the payment, then upload the proof of payment.
                </p>
              </div>
            </div>
          </div>

          {/* Bank details card */}
          <div className="card p-6 mb-6">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
              Funda's Bank Details
            </h2>
            <div className="mb-4 grid sm:grid-cols-2 gap-3 text-sm">
              <p><span className="text-gray-500">Learner: </span><strong>{selectedRegistration.learner?.fullName}</strong></p>
              <p><span className="text-gray-500">Amount due: </span><strong>{formatCurrency(payment?.amountDue)}</strong></p>
              <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded-lg bg-blue-50 p-3">
                <div>
                  <p className="text-xs text-gray-500">Payment reference</p>
                  <p className="font-mono font-semibold text-[#0f2942]">{instructions?.paymentReference}</p>
                </div>
                <button
                  type="button"
                  onClick={() => instructions?.paymentReference && copyToClipboard(instructions.paymentReference, 'payment-reference')}
                  className="btn-secondary text-xs"
                >
                  {copied === 'payment-reference' ? <Check className="w-4 h-4 mr-1" /> : <Copy className="w-4 h-4 mr-1" />}
                  Copy reference
                </button>
              </div>
            </div>

            {[
              { label: 'Bank name', value: bankDetails.bankName, key: 'bank' },
              { label: 'Account holder', value: bankDetails.accountHolder, key: 'holder' },
              { label: 'Account number', value: bankDetails.accountNumber, key: 'account', mono: true },
              { label: 'Account type', value: bankDetails.accountType, key: 'type' },
              ...(bankDetails.branchCode ? [{ label: 'Branch code', value: bankDetails.branchCode, key: 'branch', mono: true }] : []),
              ...(bankDetails.paymentReferenceFormat ? [{ label: 'Payment reference format', value: bankDetails.paymentReferenceFormat, key: 'ref' }] : []),
            ].map(({ label, value, key, mono }) => (
              <div key={key} className="flex min-w-0 items-start justify-between gap-3 py-3 border-b border-gray-100 last:border-0">
                <div className="min-w-0">
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className={`font-semibold text-gray-900 ${mono ? 'font-mono' : ''}`}>{value}</p>
                </div>
                <button
                  onClick={() => copyToClipboard(value, key)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:text-[#0f2942] hover:bg-indigo-50"
                  aria-label={`Copy ${label}`}
                >
                  {copied === key ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            ))}

            {bankDetails.additionalInstructions && (
              <div className="mt-4 bg-yellow-50 border border-yellow-100 rounded-lg p-3">
                <p className="text-sm text-yellow-800">{bankDetails.additionalInstructions}</p>
              </div>
            )}
          </div>

          {/* Registrations awaiting payment */}
          {payableRegistrations.length > 1 && (
            <div className="card p-5">
              <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide mb-4">
                Registrations awaiting payment
              </h2>
              <ul className="space-y-3">
                {payableRegistrations.filter((reg) => reg.id !== registrationId).map((reg) => {
                  const payment = reg.payments?.find((item) => item.type === paymentType);
                  return (
                    <li key={reg.id} className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{reg.learner?.fullName}</p>
                        <p className="text-xs text-gray-500">{reg.programmeNameSnapshot ?? reg.programme?.name}</p>
                        <p className="text-xs font-mono text-[#0f2942]">{reg.referenceNumber}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-gray-900">{formatCurrency(payment?.amountDue)}</p>
                        {payment && (
                          <Link
                            to={`/upload-proof/${payment.id}`}
                            className="text-xs text-[#0f2942] hover:underline"
                          >
                            Upload proof →
                          </Link>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
