import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ClipboardList, MessageCircle } from 'lucide-react';
import { getRegistrations } from '../../api/registrations';
import type { Registration } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import { RegistrationBadge, PaymentBadge } from '../../components/ui/StatusBadge';
import Pagination from '../../components/ui/Pagination';
import { formatDate } from '../../utils/format';
import ResponsiveTable, { type ResponsiveTableColumn } from '../../components/ui/ResponsiveTable';

const PAGE_SIZE = 10;

function currentPayment(registration: Registration) {
  if (registration.status === 'CANCELLED') return undefined;
  return registration.payments?.find((payment) => payment.type === 'REGISTRATION_FEE');
}

export default function RegistrationsPage() {
  const [regs, setRegs] = useState<Registration[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const columns: ResponsiveTableColumn<Registration>[] = [
    { key: 'learner', label: 'Learner', primary: true, render: (reg) => <span className="font-medium text-gray-900">{reg.learner?.fullName}</span> },
    { key: 'programme', label: 'Programme', primary: true, render: (reg) => reg.programmeNameSnapshot ?? reg.programme?.name ?? '—' },
    { key: 'reference', label: 'Reference', render: (reg) => <span className="break-all font-mono text-xs">{reg.referenceNumber}</span> },
    { key: 'status', label: 'Status', hideOnMobile: true, render: (reg) => <RegistrationBadge status={reg.status} /> },
    { key: 'payment', label: 'Payment', render: (reg) => { const payment = currentPayment(reg); return payment ? <PaymentBadge status={payment.status} /> : '—'; } },
    { key: 'date', label: 'Date', render: (reg) => formatDate(reg.createdAt) },
  ];

  function load(p: number, status: string, searchTerm: string) {
    setLoading(true);
    getRegistrations({ page: p, limit: PAGE_SIZE, status: status || undefined, search: searchTerm || undefined })
      .then((res) => {
        if (res.data) { setRegs(res.data.registrations); setTotal(res.data.total); }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(page, statusFilter, search); }, [page, statusFilter, search]);

  return (
    <div>
      <PageHeader
        title="My Registrations"
        description="Active and completed registrations linked to your learner profiles."
        dark
        action={
          <Link to="/my-registrations/new" className="btn-primary">
            <Plus className="w-4 h-4 mr-1" /> New registration
          </Link>
        }
      />

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <input
          className="input w-full sm:w-72 text-sm"
          value={search}
          onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          placeholder="Search learner or reference"
          aria-label="Search registrations"
        />
        <select
          className="input w-auto text-sm"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
        >
          <option value="">All statuses</option>
          <option value="REGISTRATION_FEE_PENDING">Registration Fee Pending</option>
          <option value="REGISTRATION_FEE_SUBMITTED">Registration Fee Under Review</option>
          <option value="DRAFT">Draft</option>
          <option value="PENDING_PAYMENT">Pending Payment</option>
          <option value="PAYMENT_UNDER_VERIFICATION">Payment Under Verification</option>
          <option value="PAYMENT_REJECTED">Payment Rejected</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="SUBMITTED">Submitted (legacy)</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="DECLINED">Declined</option>
        </select>
      </div>

      {loading ? (
        <PageSpinner />
      ) : regs.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No registrations found"
          description="Register one of your learners for an available programme."
          dark
          action={<Link to="/my-registrations/new" className="btn-primary"><Plus className="w-4 h-4 mr-1" /> New registration</Link>}
        />
      ) : (
        <>
          <ResponsiveTable
            rows={regs}
            columns={columns}
            getRowKey={(reg) => reg.id}
            mobileTitle={(reg) => <span className="font-semibold text-gray-900">{reg.learner?.fullName}</span>}
            mobileStatus={(reg) => <RegistrationBadge status={reg.status} />}
            actions={(reg) => <Link to={`/my-registrations/${reg.id}`} className="btn-primary">View registration</Link>}
          />
          <Pagination page={page} total={total} limit={PAGE_SIZE} onPageChange={setPage} />
          {regs.some((registration) => registration.status === 'CONFIRMED') && (
            <section className="card mt-5 flex items-start gap-4 border border-emerald-200 bg-emerald-50 p-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-semibold text-gray-900">What&apos;s next?</h2>
                <p className="mt-1 text-sm leading-relaxed text-gray-600">
                  You&apos;ll be added to the WhatsApp group for further communication and arrangements.
                </p>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
