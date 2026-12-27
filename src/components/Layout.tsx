import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Radio,
  ShieldCheck,
  User,
  LogOut,
  LogIn,
  Home,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/match/demo', label: 'Live Match', icon: Radio },
  { to: '/profile', label: 'Profile', icon: User },
];

export function AppLayout({
  title,
  children,
  rightSlot,
}: {
  title: string;
  children: React.ReactNode;
  rightSlot?: React.ReactNode;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const toast = useToast();

  const items =
    user?.role === 'admin'
      ? [...NAV_ITEMS, { to: '/admin', label: 'Admin', icon: ShieldCheck }]
      : [...NAV_ITEMS, { to: '/admin', label: 'Admin', icon: ShieldCheck }];

  const isActive = (to: string) => {
    if (to === '/match/demo') return location.pathname.startsWith('/match/');
    return location.pathname === to;
  };

  const handleLogout = async () => {
    await logout();
    toast.push('Signed out successfully.', 'info');
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#060b14] text-[#f1f5f9] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#1a2840] bg-[#080f1b]">
        <div className="flex h-16 items-center px-6 border-b border-[#1a2840]">
          <Link
            to="/"
            className="font-display text-2xl font-bold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            KRIKBUZZ <span className="text-[#10e87e]">LIVE</span>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          <Link
            to="/"
            className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400 hover:bg-[#111c2e] hover:text-white transition-colors"
          >
            <Home className="h-4 w-4 shrink-0" />
            <span>Home</span>
          </Link>
          {items.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#10e87e]/12 text-[#10e87e]'
                    : 'text-slate-300 hover:bg-[#111c2e] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#1a2840] p-4">
          {user ? (
            <div className="space-y-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                <p className="truncate text-xs text-slate-400">
                  {user.email} · {user.role === 'admin' ? 'Admin' : 'Fan'}
                </p>
              </div>
              <button
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#24344d] bg-[#0e1726] px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Link
                to="/login"
                className="flex items-center justify-center gap-2 rounded-lg bg-[#10e87e] px-3 py-2 text-xs font-semibold text-[#04130b] hover:bg-[#22f08c] transition-colors"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </Link>
              <Link
                to="/signup"
                className="flex items-center justify-center rounded-lg border border-[#24344d] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#111c2e] transition-colors"
              >
                Create Account
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Sticky Top Bar (56px compact for mobile <= 15% cap) */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#1a2840] bg-[#080f1b]/92 px-4 lg:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="lg:hidden font-display text-xl font-bold tracking-wider text-white whitespace-nowrap shrink-0"
            >
              KB<span className="text-[#10e87e]">L</span>
            </Link>
            <h1 className="truncate text-sm lg:text-base font-semibold text-white">{title}</h1>
          </div>
          <div className="flex items-center gap-3 shrink-0">{rightSlot}</div>
        </header>

        <main className="flex-1 px-4 py-5 pb-20 lg:px-8 lg:py-6 lg:pb-10 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (56px compact: 56+56=112px <= 15% of 844px viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-4 border-t border-[#1a2840] bg-[#080f1b]/95 backdrop-blur-md lg:hidden"
      >
        {items.slice(0, 4).map(({ to, label, icon: Icon }) => {
          const active = isActive(to);
          return (
            <Link
              key={to}
              to={to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors min-h-[44px] ${
                active ? 'text-[#10e87e]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-full px-1">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
