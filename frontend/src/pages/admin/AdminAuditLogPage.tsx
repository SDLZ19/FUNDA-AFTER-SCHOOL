import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { getAuditLogs } from '../../api/admin';
import type { AuditLog } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { formatDate, userRoleLabel } from '../../utils/format';
import ResponsiveTable, { type ResponsiveTableColumn } from '../../components/ui/ResponsiveTable';

const PAGE_SIZE = 50;

export default function AdminAuditLogPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const columns: ResponsiveTableColumn<AuditLog>[] = [
    { key: 'timestamp', label: 'Timestamp', primary: true, render: (log) => <span className="whitespace-nowrap text-gray-600">{formatDate(log.createdAt, 'd MMM yy HH:mm')}</span> },
    { key: 'action', label: 'Action', primary: true, render: (log) => <span className="break-all rounded bg-gray-100 px-2 py-0.5 font-mono text-xs text-gray-800">{log.action}</span> },
    { key: 'entity', label: 'Entity', render: (log) => log.entityType ? <span className="text-xs">{log.entityType}{log.entityId && <span className="ml-1 text-gray-400">· {log.entityId.substring(0, 8)}</span>}</span> : '—' },
    { key: 'user', label: 'Performed by / role', render: (log) => log.performedBy ? <><span className="block font-medium">{log.performedBy.fullName}</span><span className="block break-all text-xs text-gray-500">{log.performedBy.email}</span><span className="mt-1 block text-xs font-medium text-[#0f2942]">{userRoleLabel(log.performedBy.role, log.performedBy.accountType)}</span></> : '—' },
    { key: 'ip', label: 'IP', render: (log) => <span className="font-mono text-xs text-gray-500">{log.ipAddress ?? '—'}</span> },
  ];

  function load(p: number, action: string) {
    setLoading(true);
    getAuditLogs({ page: p, limit: PAGE_SIZE, action: action || undefined })
      .then((res) => {
        if (res.data) { setLogs(res.data.logs); setTotal(res.data.total); }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(page, actionFilter); }, [page]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    load(1, actionFilter);
  }

  return (
    <div>
      <PageHeader title="Audit Log" description="All administrative actions and important events." />

      <form onSubmit={handleSearch} className="flex gap-2 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by action…"
            className="input pl-9"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
          />
        </div>
        <button type="submit" className="btn-secondary">Search</button>
      </form>

      {loading ? <PageSpinner /> : (
        <>
          <ResponsiveTable
            rows={logs}
            columns={columns}
            getRowKey={(log) => log.id}
            mobileTitle={(log) => <><span className="block text-xs text-gray-500">{formatDate(log.createdAt, 'd MMM yy HH:mm')}</span><span className="mt-1 block break-all font-mono text-sm font-semibold text-gray-900">{log.action}</span></>}
            scrollableDenseTable
            emptyState={<div className="card py-10 text-center text-sm text-gray-500">No audit logs found.</div>}
          />
          <Pagination page={page} total={total} limit={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
