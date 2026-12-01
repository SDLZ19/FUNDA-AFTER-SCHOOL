import { useEffect, useRef, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen, Users, ClipboardList,
  Bell, User, LogOut, Menu, X, ChevronRight,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import NotificationBell from './NotificationBell';
import type { Permission } from '../../types';
import BrandLogo from '../brand/BrandLogo';

const navItems: Array<{
  to: string;
  label: string;
  icon: typeof BookOpen;
  end?: boolean;
  perm?: Permission;
}> = [
  { to: '/my-learners', label: 'My Learners', icon: Users, perm: 'learners:read:own' },
  { to: '/my-registrations', label: 'Register', icon: ClipboardList, perm: 'registrations:read:own' },
  { to: '/notifications', label: 'Notifications', icon: Bell, perm: 'notifications:read' },
  { to: '/account', label: 'My Account', icon: User, perm: 'users:read:own' },
];

export default function DashboardLayout() {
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
    <div className="min-h-screen bg-[#0f2942] flex">
      {/* Sidebar overlay (mobile) */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        ref={drawerRef}
        id="learner-navigation"
        aria-label="Learner navigation"
        className={`fixed inset-y-0 left-0 z-50 w-[min(18rem,calc(100vw-3rem))] max-w-full bg-[#0f2942] border-r border-white/10 flex flex-col transform transition-transform duration-200 pb-[env(safe-area-inset-bottom)]
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} lg:relative lg:z-auto lg:translate-x-0`}
      >
        {/* Brand */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/10">
          <Link to="/" className="flex items-center">
            <BrandLogo className="h-10 w-auto" />
          </Link>
          <button className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close navigation">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {navItems
            .filter(({ perm }) => !perm || can(perm))
            .map(({ to, label, icon: Icon, end }) => {
              const profileItem = to === '/my-learners' && user?.accountType === 'LEARNER';
              return (
                <NavLink
                  key={profileItem ? '/my-profile' : to}
                  to={profileItem ? '/my-profile' : to}
                  end={end}
                  onClick={() => setSidebarOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors
                    ${isActive
                      ? 'bg-white/15 text-white'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  {profileItem ? 'My Profile' : label}
                </NavLink>
              );
            })}
        </nav>

        {/* User info and logout */}
        <div className="px-3 py-4 border-t border-white/10 flex items-center gap-2">
          <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
            <span className="text-[#0f2942] font-semibold text-sm">
              {user?.fullName?.charAt(0).toUpperCase()}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-white truncate">{user?.fullName}</p>
            <p className="text-xs text-slate-300 truncate">{user?.email}</p>
          </div>
          <button
            onClick={handleLogout}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-slate-200 hover:bg-red-900/40 hover:text-red-300 transition-colors"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="min-h-16 bg-[#0f2942] border-b border-white/10 flex items-center justify-between px-3 md:px-6 pt-[env(safe-area-inset-top)] sticky top-0 z-10">
          <button
            ref={menuButtonRef}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-slate-200 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-expanded={sidebarOpen}
            aria-controls="learner-navigation"
            aria-label="Open navigation"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex min-w-0 items-center justify-between gap-2 flex-1">
            <div className="hidden min-w-0 items-center gap-1 text-sm text-slate-300 sm:flex">
              <span className="font-medium text-white">My Account</span>
              <ChevronRight className="w-4 h-4" />
              <span className="max-w-32 truncate">{user?.fullName}</span>
            </div>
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
