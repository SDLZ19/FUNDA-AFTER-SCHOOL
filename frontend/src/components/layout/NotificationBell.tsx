import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { getNotifications, markRead } from '../../api/notifications';
import type { Notification } from '../../types';
import { formatDate } from '../../utils/format';

interface NotificationBellProps {
  to?: string;
  darkBackground?: boolean;
}

export default function NotificationBell({
  to = '/notifications',
  darkBackground = false,
}: NotificationBellProps) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    async function refreshUnreadCount() {
      try {
        const response = await getNotifications(false);
        if (!response.data) {
          throw new Error('Notification count was missing from the response.');
        }
        if (active) {
          setUnreadCount(response.data.unreadCount);
          setNotifications(response.data.notifications.slice(0, 5));
        }
      } catch (error) {
        console.error('Failed to refresh notification count:', error);
      }
    }

    function handleNotificationsUpdated() {
      void refreshUnreadCount();
    }

    void refreshUnreadCount();
    const intervalId = window.setInterval(refreshUnreadCount, 30_000);
    window.addEventListener('focus', refreshUnreadCount);
    window.addEventListener('notifications:updated', handleNotificationsUpdated);
    function closeOnOutsideClick(event: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshUnreadCount);
      window.removeEventListener('notifications:updated', handleNotificationsUpdated);
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  const hasUnread = unreadCount > 0;
  const ariaLabel = hasUnread
    ? `Notifications, ${unreadCount} unread`
    : 'Notifications';
  const inactiveColor = darkBackground
    ? 'text-slate-200 hover:text-white'
    : 'text-gray-500 hover:text-gray-700';

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`relative flex h-11 w-11 items-center justify-center rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-amber-300 ${
          hasUnread ? 'text-amber-600' : inactiveColor
        }`}
        aria-label={ariaLabel}
        title={ariaLabel}
      >
        <Bell className={`h-5 w-5 ${hasUnread ? 'notification-bell--active' : ''}`} />
        {hasUnread && (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-[70] max-h-[70dvh] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl md:absolute md:bottom-auto md:left-auto md:right-0 md:mt-2 md:w-[min(22rem,calc(100vw-2rem))]">
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-gray-900">Notifications</p>
              <p className="text-xs text-gray-500">{unreadCount} unread</p>
            </div>
            <Link to={to} onClick={() => setOpen(false)} className="text-xs font-medium text-[#0f2942] hover:underline">
              View all
            </Link>
          </div>
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Bell className="mx-auto mb-2 h-6 w-6 text-gray-300" />
              <p className="text-sm text-gray-500">You don&apos;t have any notifications yet.</p>
            </div>
          ) : (
            <div className="max-h-[55dvh] divide-y divide-gray-100 overflow-y-auto md:max-h-96">
              {notifications.map((notification) => (
                <Link
                  key={notification.id}
                  to={notification.link || (notification.relatedId ? `/admin/registrations/${notification.relatedId}` : to)}
                  onClick={async () => {
                    if (!notification.isRead) {
                      await markRead(notification.id).catch(() => undefined);
                      window.dispatchEvent(new Event('notifications:updated'));
                    }
                    setOpen(false);
                  }}
                  className={`block px-4 py-3 hover:bg-gray-50 ${notification.isRead ? 'bg-white' : 'bg-blue-50'}`}
                >
                  <p className="text-sm font-semibold text-gray-900">{notification.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-gray-600">{notification.message}</p>
                  <p className="mt-1 text-[11px] text-gray-400">{formatDate(notification.createdAt, 'd MMM yyyy, HH:mm')}</p>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
