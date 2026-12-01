import { Outlet, Link, NavLink } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Menu, MessageCircle, Phone, X } from 'lucide-react';
import { useState } from 'react';
import BrandLogo from '../brand/BrandLogo';

export default function PublicLayout() {
  const { user, can } = useAuthStore();
  const [menuOpen, setMenuOpen] = useState(false);

  const isAdmin = can('dashboard:read:all');
  const accountLink = isAdmin
    ? '/admin'
    : user?.accountType === 'LEARNER' ? '/my-profile' : '/my-learners';
  const accountLinkLabel = isAdmin
    ? 'Admin Dashboard'
    : user?.accountType === 'LEARNER' ? 'My Profile' : 'My Learners';

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Nav */}
      <header className="sticky top-0 z-40 bg-[#061d2d] border-b border-white/10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex h-20 items-center justify-between gap-6">
            {/* Logo */}
            <Link to="/" className="flex items-center">
              <BrandLogo className="h-12 w-auto" />
            </Link>

            {/* Desktop nav */}
            <nav className="hidden md:flex items-center justify-center flex-1 gap-10">
              <NavLink to="/" end className={({ isActive }) => `nav-underline text-lg font-medium ${isActive ? 'text-white is-active' : 'text-slate-300 hover:text-white'}`}>
                Home
              </NavLink>
              <NavLink to="/programmes" className={({ isActive }) => `nav-underline text-lg font-medium ${isActive ? 'text-white is-active' : 'text-slate-300 hover:text-white'}`}>
                Programmes
              </NavLink>
              <Link to="/#about" className="nav-underline text-lg font-medium text-slate-300 hover:text-white">
                About us
              </Link>
            </nav>

            {/* Desktop auth buttons */}
            <div className="hidden md:flex items-center gap-3">
              {user ? (
                <Link to={accountLink} className="btn-primary">
                  {accountLinkLabel}
                </Link>
              ) : (
                <>
                  <Link to="/login" className="inline-flex items-center justify-center rounded-lg border border-white/30 bg-transparent px-5 py-2.5 text-base font-medium text-white hover:bg-white/5 transition-colors">Log in</Link>
                  <Link to="/register" className="inline-flex items-center justify-center rounded-lg bg-[#102f49] px-5 py-2.5 text-base font-medium text-white shadow-sm ring-1 ring-white/10 hover:bg-[#153b5d] transition-colors">Register</Link>
                </>
              )}
            </div>

            {/* Mobile hamburger */}
            <button
              className="md:hidden p-2 rounded-md text-white hover:text-white/80"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#061d2d] px-4 py-4 space-y-3">
            <NavLink to="/" end onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-underline block w-fit text-sm font-medium ${isActive ? 'is-active text-white' : 'text-slate-200 hover:text-white'}`}>Home</NavLink>
            <NavLink to="/programmes" onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-underline block w-fit text-sm font-medium ${isActive ? 'is-active text-white' : 'text-slate-200 hover:text-white'}`}>Programmes</NavLink>
            <Link to="/#about" onClick={() => setMenuOpen(false)} className="nav-underline block w-fit text-sm font-medium text-slate-200 hover:text-white">About us</Link>
            {user ? (
              <Link to={accountLink} onClick={() => setMenuOpen(false)} className="btn-primary w-full">{accountLinkLabel}</Link>
            ) : (
              <div className="flex flex-col gap-2 pt-2">
                <Link to="/login" onClick={() => setMenuOpen(false)} className="inline-flex items-center justify-center rounded-lg border border-white/30 bg-transparent px-4 py-2.5 text-sm font-medium text-white w-full">Log in</Link>
                <Link to="/register" onClick={() => setMenuOpen(false)} className="inline-flex items-center justify-center rounded-lg bg-[#102f49] px-4 py-2.5 text-sm font-medium text-white w-full">Register</Link>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="bg-gray-900 text-gray-400 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
            <BrandLogo className="h-12 w-auto" />
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
              <a
                href="https://wa.me/27814304487"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-gray-300 transition-colors hover:text-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              >
                <MessageCircle className="h-5 w-5 text-emerald-400" />
                <span>WhatsApp 081 430 4487</span>
              </a>
              <a href="tel:0608611119" className="inline-flex items-center gap-2 text-sm transition-colors hover:text-white">
                <Phone className="h-4 w-4" />
                <span>060 861 1119</span>
              </a>
              <a href="tel:0680200125" className="inline-flex items-center gap-2 text-sm transition-colors hover:text-white">
                <Phone className="h-4 w-4" />
                <span>068 0200125</span>
              </a>
            </div>
            <div className="flex items-center gap-4">
              <p className="text-sm">&copy; {new Date().getFullYear()} Funda. All rights reserved.</p>
              <a
                href="https://www.facebook.com/share/1JVBbHt56P/?mibextid=wwXIfr"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Visit Funda on Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-blue-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                  className="h-5 w-5"
                >
                  <path d="M13.8 21v-8h2.7l.4-3.1h-3.1V8c0-.9.3-1.5 1.6-1.5h1.7V3.7c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.9H7.7V14h2.7v7H13.8z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
