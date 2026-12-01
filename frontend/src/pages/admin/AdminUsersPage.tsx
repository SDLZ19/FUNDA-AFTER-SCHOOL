import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { getUsers, updateUserStatus } from '../../api/admin';
import type { User } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { formatDate, accountStatusLabel, userRoleLabel } from '../../utils/format';
import { getErrorMessage } from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import type { AccountStatus } from '../../types';
import ResponsiveTable, { type ResponsiveTableColumn } from '../../components/ui/ResponsiveTable';

const PAGE_SIZE = 20;

function StatusBadge({ status }: { status: AccountStatus }) {
  const map: Record<AccountStatus, string> = {
    ACTIVE: 'bg-green-100 text-green-700',
    INACTIVE: 'bg-gray-100 text-gray-600',
    SUSPENDED: 'bg-red-100 text-red-700',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${map[status] ?? 'bg-gray-100 text-gray-600'}`}>
      {accountStatusLabel(status)}
    </span>
  );
}

export default function AdminUsersPage() {
  const currentUserId = useAuthStore((state) => state.user?.id);
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionUser, setActionUser] = useState<User | null>(null);
  const [newStatus, setNewStatus] = useState<AccountStatus | null>(null);
  const [updating, setUpdating] = useState(false);

  const columns: ResponsiveTableColumn<User>[] = [
    { key: 'name', label: 'Name', primary: true, render: (user) => <span className="font-medium text-gray-900">{user.fullName}</span> },
    { key: 'email', label: 'Email', render: (user) => <span className="break-all text-gray-600">{user.email}</span> },
    { key: 'mobile', label: 'Mobile', render: (user) => user.mobileNumber ?? '—' },
    { key: 'role', label: 'Role', render: (user) => userRoleLabel(user.role, user.accountType) },
    { key: 'status', label: 'Status', hideOnMobile: true, render: (user) => <StatusBadge status={user.accountStatus} /> },
    { key: 'joined', label: 'Joined', render: (user) => formatDate(user.createdAt) },
  ];

  function userActions(user: User) {
    if (user.id === currentUserId) return <span className="text-xs text-gray-500">Current account</span>;
    return (
      <select
        aria-label={`Change status for ${user.fullName}`}
        className="input w-full sm:w-auto"
        value=""
        onChange={(event) => {
          const status = event.target.value;
          if (status === 'ACTIVE' || status === 'INACTIVE' || status === 'SUSPENDED') {
            setActionUser(user);
            setNewStatus(status);
          }
        }}
      >
        <option value="">Change status…</option>
        {user.accountStatus !== 'ACTIVE' && <option value="ACTIVE">Activate</option>}
        {user.accountStatus !== 'INACTIVE' && <option value="INACTIVE">Deactivate</option>}
        {user.accountStatus !== 'SUSPENDED' && <option value="SUSPENDED">Suspend</option>}
      </select>
    );
  }

  function load(p: number, q: string) {
    setLoading(true);
    getUsers({ page: p, limit: PAGE_SIZE, search: q || undefined })
      .then((res) => {
        if (res.data) { setUsers(res.data.users); setTotal(res.data.total); }
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(page, search); }, [page]);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    load(1, search);
  }

  async function confirmStatusChange() {
    if (!actionUser || !newStatus || actionUser.id === currentUserId) return;
    setUpdating(true);
    try {
      await updateUserStatus(actionUser.id, newStatus);
      toast.success(`Account ${accountStatusLabel(newStatus).toLowerCase()}.`);
      load(page, search);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdating(false);
      setActionUser(null);
      setNewStatus(null);
    }
  }

  return (
    <div>
      <PageHeader title="Users" description="All registered user accounts." />

      {/* Search */}
      <form onSubmit={handleSearch} className="mb-4 flex gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name or email…"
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
            rows={users}
            columns={columns}
            getRowKey={(user) => user.id}
            mobileTitle={(user) => <span className="font-semibold text-gray-900">{user.fullName}</span>}
            mobileStatus={(user) => <StatusBadge status={user.accountStatus} />}
            actions={userActions}
            emptyState={<div className="card py-10 text-center text-sm text-gray-500">No users found.</div>}
          />
          <Pagination page={page} total={total} limit={PAGE_SIZE} onPageChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={!!actionUser}
        onClose={() => {
          setActionUser(null);
          setNewStatus(null);
        }}
        onConfirm={confirmStatusChange}
        loading={updating}
        title="Update account status?"
        description={actionUser && newStatus
          ? `Set ${actionUser.fullName}'s account to "${accountStatusLabel(newStatus)}".`
          : ''}
        confirmLabel="Update"
        variant="primary"
      />
    </div>
  );
}
