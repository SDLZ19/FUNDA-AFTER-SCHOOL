import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, ClipboardList,
  BookMarked, CheckSquare, Landmark, FileText, Bell, User, LogOut, Menu, X, Shield,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import NotificationBell from './NotificationBell';
import type { Permission } from '../../types';
import BrandLogo from '../brand/BrandLogo';

const navItems: Array<{
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  perm?: Permission;
}> = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true, perm: 'dashboard:read:all' },
  { to: '/admin/users', label: 'Users', icon: Users, perm: 'users:read:all' },
  { to: '/admin/registrations', label: 'Registrations', icon: ClipboardList, perm: 'registrations:read:all' },
  { to: '/admin/programmes', label: 'Programmes', icon: BookMarked, perm: 'programmes:manage' },
  { to: '/admin/payment-verification', label: 'Payment Verification', icon: CheckSquare, perm: 'payments:verify' },
  { to: '/admin/bank-details', label: 'Bank Details', icon: Landmark, perm: 'bank-details:manage' },
  { to: '/admin/audit-log', label: 'Audit Log', icon: FileText, perm: 'audit:read' },
  { to: '/notifications', label: 'Notifications', icon: Bell, perm: 'notifications:read' },
  { to: '/admin/account', label: 'My Account', icon: User, perm: 'users:manage:own' },
];

export default function AdminLayout() {
  const { user, clearAuth, can } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const drawerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = drawerRef.current?.querySelector<HTMLElement>('button, a[href]');
    window.requestAnimationFrame(() => focusable?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusable = Array.from(drawerRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'));
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      menuButtonRef.current?.focus();
    };
  }, [sidebarOpen]);

  function handleLogout() {
    clearAuth();
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        ref={drawerRef}
        id="admin-navigation"
        aria-label="Administrator navigation"
        className={`fixed inset-y-0 left-0 z-50 w-[min(18rem,calc(100vw-3rem))] max-w-full bg-gray-900 flex flex-col transform transition-transform duration-200 pb-[env(safe-area-inset-bottom)]
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:z-auto lg:translate-x-0`}
      >
        {/* Brand */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-700">
          <Link to="/admin" className="flex items-center">
            <BrandLogo className="h-10 w-auto" />
          </Link>
          <button className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-400 hover:text-white lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close navigation">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Admin badge + user */}
        <div className="px-4 py-4 border-b border-gray-700">
          <div className="flex items-center gap-2 mb-2">
            <Shield className="w-4 h-4 text-blue-400" />
            <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Administrator</span>
          </div>
          <p className="text-sm font-medium text-white truncate">{user?.fullName}</p>
          <p className="text-xs text-gray-400 truncate">{user?.email}</p>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {navItems.filter(({ perm }) => !perm || can(perm)).map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors
                ${isActive
                  ? 'bg-[#0f2942] text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-4 border-t border-gray-700">
          <button
            onClick={handleLogout}
            className="flex min-h-11 items-center gap-3 w-full px-3 py-2 rounded-lg text-sm font-medium text-gray-400 hover:bg-red-900/40 hover:text-red-400 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Log out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-16 bg-white border-b border-gray-200 flex items-center justify-between px-3 md:px-6 pt-[env(safe-area-inset-top)] sticky top-0 z-10">
          <button
            ref={menuButtonRef}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-gray-600 lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-expanded={sidebarOpen}
            aria-controls="admin-navigation"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0 flex items-center gap-2 text-sm">
            <Shield className="w-4 h-4 text-[#0f2942]" />
            <span className="truncate font-semibold text-[#0f2942]">Admin Panel</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-500 hidden sm:block">{user?.fullName}</span>
            {can('notifications:read') && <NotificationBell to="/notifications" />}
          </div>
        </header>

        <main className="min-w-0 flex-1 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
