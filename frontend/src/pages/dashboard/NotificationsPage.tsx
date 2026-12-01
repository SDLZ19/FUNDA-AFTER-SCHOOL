import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { getNotifications, markRead, markAllRead } from '../../api/notifications';
import type { Notification } from '../../types';
import { PageSpinner } from '../../components/ui/Spinner';
import PageHeader from '../../components/ui/PageHeader';
import EmptyState from '../../components/ui/EmptyState';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../api/client';
import { useAuthStore } from '../../store/authStore';

export default function NotificationsPage() {
  const can = useAuthStore((state) => state.can);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  function load() {
    setLoading(true);
    setError('');
    getNotifications(filter === 'unread')
      .then((res) => {
        if (res.data) {
          setNotifications(res.data.notifications);
          setUnreadCount(res.data.unreadCount);
        }
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    const intervalId = window.setInterval(load, 30_000);
    window.addEventListener('focus', load);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', load);
    };
  }, [filter]);

  async function handleMarkRead(id: string) {
    try {
      await markRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      window.dispatchEvent(new Event('notifications:updated'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
      window.dispatchEvent(new Event('notifications:updated'));
      toast.success('All notifications marked as read.');
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  if (loading) return <PageSpinner />;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Notifications"
        description={`You have ${unreadCount} unread notification${unreadCount !== 1 ? 's' : ''}.`}
        dark
        action={
          unreadCount > 0 && (
            <button className="btn-secondary text-sm" onClick={handleMarkAllRead}>
              <CheckCheck className="w-4 h-4 mr-1" /> Mark all as read
            </button>
          )
        }
      />

      {/* Filter tabs */}
      <div className="flex gap-2 mb-4">
        <button
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'all'
              ? 'bg-[#0f2942] text-white'
              : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
          }`}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <button
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            filter === 'unread'
              ? 'bg-[#0f2942] text-white'
              : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
          }`}
          onClick={() => setFilter('unread')}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Bell}
            title="No notifications"
            description={filter === 'unread' ? 'All caught up! No unread notifications.' : "You don't have any notifications yet."}
          />
        </div>
      ) : (
        <div className="card divide-y divide-gray-100">
          {notifications.map((notif) => (
            <div
              key={notif.id}
              className={`p-5 flex gap-4 ${notif.isRead ? 'bg-white' : 'bg-blue-50'}`}
            >
              <div className="flex-shrink-0 mt-1">
                {notif.isRead ? (
                  <div className="w-2 h-2 rounded-full bg-gray-300" />
                ) : (
                  <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3 mb-1">
                  <h3 className={`font-semibold ${notif.isRead ? 'text-gray-700' : 'text-gray-900'}`}>
                    {notif.title}
                  </h3>
                  {!notif.isRead && (
                    <button
                      className="text-xs text-[#0f2942] hover:underline flex items-center gap-1 whitespace-nowrap"
                      onClick={() => handleMarkRead(notif.id)}
                    >
                      <Check className="w-3 h-3" /> Mark read
                    </button>
                  )}
                </div>

                <p className={`text-sm ${notif.isRead ? 'text-gray-500' : 'text-gray-700'}`}>
                  {notif.message}
                </p>

                <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                  <span>{formatDate(notif.createdAt, 'd MMM yyyy, HH:mm')}</span>
                  {notif.relatedId && (
                    <Link
                      to={notif.link || (can('registrations:read:all')
                        ? `/admin/registrations/${notif.relatedId}`
                        : `/my-registrations/${notif.relatedId}`)}
                      onClick={() => {
                        if (!notif.isRead) void markRead(notif.id).finally(() => window.dispatchEvent(new Event('notifications:updated')));
                      }}
                      className="text-[#0f2942] hover:underline"
                    >
                      View related registration →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
