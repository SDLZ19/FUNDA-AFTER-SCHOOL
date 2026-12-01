import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Users, GraduationCap, ClipboardList, ArrowRight } from 'lucide-react';
import { getStats } from '../../api/admin';
import { getNotifications } from '../../api/notifications';
import type { AdminStats, Notification } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { formatDate } from '../../utils/format';

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsError, setNotificationsError] = useState('');

  useEffect(() => {
    getStats()
      .then((res) => { if (res.data) setStats(res.data); })
      .catch(() => setError('Could not load dashboard statistics.'))
      .finally(() => setLoading(false));
    getNotifications(true)
      .then((res) => {
        if (res.data) {
          setNotifications(res.data.notifications.slice(0, 5));
          setUnreadCount(res.data.unreadCount);
        }
      })
      .catch((err: unknown) => {
        console.error('Could not load dashboard notifications:', err);
        setNotificationsError('Could not load recent notifications.');
      });
  }, []);

  if (loading) return <PageSpinner />;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Admin Overview</h1>
        <p className="text-sm text-gray-500 mt-0.5">Summary of registrations, learners, and payments.</p>
      </div>

      {error && <Alert variant="error" className="mb-4">{error}</Alert>}

      {stats && (
        <>
          <div className="mb-6 flex items-end gap-3">
            <label className="label">Academic year
              <input className="input mt-1" value={stats.academicYear} readOnly />
            </label>
          </div>
          <div className="grid sm:grid-cols-3 gap-4 mb-8">
            {[
              { label: 'Applied learners', value: stats.applied, secondary: `${stats.inProgress} in progress`, icon: Users },
              { label: 'Enrolled learners', value: stats.enrolled, secondary: 'Confirmed registrations', icon: GraduationCap },
              { label: 'Rejected learners', value: stats.rejected, secondary: 'Rejected registrations', icon: ClipboardList },
            ].map(({ label, value, secondary, icon: Icon }) => (
              <Link key={label} to="/admin/registrations" className="card p-5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-700">{label}</p><Icon className="h-5 w-5 text-[#0f2942]" />
                </div>
                <p className="mt-2 text-3xl font-bold text-gray-900">{value}</p>
                <p className="mt-1 text-xs text-gray-500">{secondary}</p>
              </Link>
            ))}
          </div>

          <div className="card mb-6">
            <h2 className="border-b p-5 font-semibold text-gray-900">Programme applied for</h2>
            {stats.programmes.map((programme) => (
              <div key={programme.id} className="border-b px-5 py-4 last:border-0">
                <Link to={`/admin/registrations?programmeId=${programme.id}`} className="flex items-center justify-between text-sm font-semibold text-gray-900 hover:underline">
                  {programme.name}<span>{programme.applied} applied · {programme.enrolled} enrolled · {programme.rejected} rejected</span>
                </Link>
                {programme.boardingRequired && (
                  <div className="mt-2 space-y-1 pl-4 text-sm text-gray-600">
                    <p>Boys' Boarding: {programme.boys.applied} applied · {programme.boys.enrolled} enrolled</p>
                    <p>Girls' Boarding: {programme.girls.applied} applied · {programme.girls.enrolled} enrolled</p>
                    {programme.unassigned > 0 && <p>Unassigned: {programme.unassigned} applied</p>}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="card">
            <h2 className="border-b p-5 font-semibold text-gray-900">Gender</h2>
            {(['Male', 'Female'] as const).map((gender) => (
              <Link key={gender} to={`/admin/registrations?gender=${gender}`} className="flex items-center justify-between border-b px-5 py-4 text-sm last:border-0">
                <span className="font-medium text-gray-900">{gender}</span>
                <span className="text-gray-600">{stats.gender[gender].applied} applied · {stats.gender[gender].enrolled} enrolled · {stats.gender[gender].rejected} rejected</span>
              </Link>
            ))}
          </div>

          <div className="card mt-6">
            <div className="flex items-center justify-between border-b border-gray-100 p-5">
              <div>
                <h2 className="font-semibold text-gray-900">Unread Notifications</h2>
                <p className="text-xs text-gray-500">{unreadCount} unread</p>
              </div>
              <Link to="/notifications" className="text-xs text-[#0f2942] hover:underline">View all</Link>
            </div>
            {notificationsError ? (
              <p className="p-5 text-sm text-red-600">{notificationsError}</p>
            ) : notifications.length === 0 ? (
              <p className="p-5 text-sm text-gray-500">You are all caught up.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {notifications.map((notification) => (
                  <li key={notification.id} className="px-5 py-3">
                    <p className="text-sm font-medium text-gray-900">{notification.title}</p>
                    <p className="text-sm text-gray-600">{notification.message}</p>
                    <p className="mt-1 text-xs text-gray-400">{formatDate(notification.createdAt, 'd MMM yyyy, HH:mm')}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
