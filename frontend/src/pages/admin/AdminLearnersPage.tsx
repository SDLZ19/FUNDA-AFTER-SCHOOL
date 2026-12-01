import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { getAdminLearners, type AdminLearner } from '../../api/learners';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { formatDate } from '../../utils/format';
import ResponsiveTable, { type ResponsiveTableColumn } from '../../components/ui/ResponsiveTable';

const PAGE_SIZE = 20;

export default function AdminLearnersPage() {
  const [learners, setLearners] = useState<AdminLearner[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const columns: ResponsiveTableColumn<AdminLearner>[] = [
    { key: 'learner', label: 'Learner', primary: true, render: (learner) => <span className="font-medium text-gray-900">{learner.fullName}</span> },
    { key: 'grade', label: 'Grade', primary: true, render: (learner) => learner.grade?.name ?? '—' },
    { key: 'school', label: 'School', render: (learner) => learner.schoolName ?? '—' },
    { key: 'relationship', label: 'Parent / Guardian', render: (learner) => <span className="capitalize">{learner.relationship ?? '—'}</span> },
    { key: 'email', label: 'Account email', render: (learner) => <span className="break-all">{learner.user?.email ?? '—'}</span> },
    { key: 'added', label: 'Added', render: (learner) => formatDate(learner.createdAt) },
  ];

  function load(p: number, q: string) {
    setLoading(true);
    getAdminLearners({ page: p, limit: PAGE_SIZE, search: q || undefined })
      .then((res) => {
        if (res.data) { setLearners(res.data.learners); setTotal(res.data.total); }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(page, search); }, [page]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    load(1, search);
  }

  return (
    <div>
      <PageHeader title="Learners" description="All learner profiles across all accounts." />

      <form onSubmit={handleSearch} className="flex gap-2 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by learner or school…"
            className="input pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button type="submit" className="btn-secondary">Search</button>
      </form>

      {loading ? <PageSpinner /> : (
        <>
          <ResponsiveTable
            rows={learners}
            columns={columns}
            getRowKey={(learner) => learner.id}
            mobileTitle={(learner) => <span className="font-semibold text-gray-900">{learner.fullName}</span>}
            emptyState={<div className="card py-10 text-center text-sm text-gray-500">No learners found.</div>}
          />
          <Pagination page={page} total={total} limit={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
