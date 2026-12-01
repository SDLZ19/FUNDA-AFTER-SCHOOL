import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRegistrations } from '../../api/registrations';
import type { Registration } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { RegistrationBadge } from '../../components/ui/StatusBadge';
import { formatDate, formatCurrency } from '../../utils/format';
import ResponsiveTable, { type ResponsiveTableColumn } from '../../components/ui/ResponsiveTable';
import FilterSheet from '../../components/ui/FilterSheet';

const PAGE_SIZE = 20;

export default function AdminRegistrationsPage() {
  const [regs, setRegs] = useState<Registration[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const columns: ResponsiveTableColumn<Registration>[] = [
    { key: 'learner', label: 'Learner', primary: true, render: (reg) => <><span className="font-medium text-gray-900">{reg.learner?.fullName}</span><span className="block text-xs text-gray-500">{reg.learner?.grade?.name} · {reg.learner?.gender ?? 'Gender not set'}</span></> },
    { key: 'programme', label: 'Programme', primary: true, render: (reg) => reg.programmeNameSnapshot ?? reg.programme?.name ?? '—' },
    { key: 'whatsapp', label: 'WhatsApp number', render: (reg) => reg.learner?.contactNumber || '—' },
    { key: 'status', label: 'Status', hideOnMobile: true, render: (reg) => <RegistrationBadge status={reg.status} /> },
    { key: 'parent', label: "Parent's WhatsApp", render: (reg) => reg.learner?.parentAlternativePhone || reg.learner?.parentPhone || '—' },
    { key: 'fee', label: 'Fee', render: (reg) => reg.payments?.[0] ? formatCurrency(reg.payments[0].amountDue) : '—' },
    { key: 'date', label: 'Date', render: (reg) => formatDate(reg.createdAt) },
  ];

  function filterControl() {
    return (
      <label className="block">
        <span className="label">Registration status</span>
        <select
          aria-label="Filter registrations by status"
          className="input w-full md:w-auto"
          value={statusFilter}
          onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }}
        >
          <option value="">All statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="DECLINED">Declined</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </label>
    );
  }

  function load(p: number, status: string) {
    setLoading(true);
    getRegistrations({ page: p, limit: PAGE_SIZE, status: status || undefined })
      .then((res) => {
        if (res.data) { setRegs(res.data.registrations); setTotal(res.data.total); }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(page, statusFilter); }, [page, statusFilter]);

  return (
    <div>
      <PageHeader title="Registrations" description="All learner registrations across all programmes." />

      <div className="mb-4">
        <div className="hidden md:block">{filterControl()}</div>
        <FilterSheet
          activeCount={statusFilter ? 1 : 0}
          onApply={() => undefined}
          onReset={() => { setStatusFilter(''); setPage(1); }}
        >
          {filterControl()}
        </FilterSheet>
      </div>

      {loading ? <PageSpinner /> : (
        <>
          <ResponsiveTable
            rows={regs}
            columns={columns}
            getRowKey={(reg) => reg.id}
            mobileTitle={(reg) => <span className="font-semibold text-gray-900">{reg.learner?.fullName}</span>}
            mobileStatus={(reg) => <RegistrationBadge status={reg.status} />}
            actions={(reg) => <Link to={`/admin/registrations/${reg.id}`} className="btn-primary">Review</Link>}
            emptyState={<div className="card py-10 text-center text-sm text-gray-500">No registrations found.</div>}
          />
          <Pagination page={page} total={total} limit={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
