import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  LogOut,
  Menu,
  QrCode,
  Search,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import toast from 'react-hot-toast';
import { Modal } from '../ui/Components';

export default function DashboardLayout({ navItems, title, subtitle, children, onGlobalSearch }) {
  const { user, logout, unreadNotifications, setUnreadNotifications } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [searchValue, setSearchValue] = useState('');
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);

  const roleBase =
    user?.role === 'super_admin'
      ? '/superadmin'
      : user?.role === 'admin'
      ? '/admin'
      : user?.role === 'teacher'
      ? '/teacher'
      : '/student';

  const loadNotifications = async () => {
    try {
      const res = await api.get('/auth/notifications');
      setNotifications(res.data.notifications || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (notifOpen) {
      loadNotifications();
    }
  }, [notifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.put('/auth/notifications/read');
      setUnreadNotifications(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      toast.error('Failed to mark notifications read');
    }
  };

  const roleLabel =
    user?.role === 'super_admin'
      ? 'Super Admin'
      : user?.role === 'admin'
      ? 'Administrator'
      : user?.role === 'teacher'
      ? 'Teacher / Mentor'
      : 'Intern / Student';

  const accountItems = [
    { path: `${roleBase}/profile`, label: 'My Profile', icon: UserCircle2 },
    ...(user?.role !== 'student' ? [{ path: '/verify', label: 'Verify Letter (QR)', icon: QrCode }] : []),
  ];

  const renderNavLink = (item) => {
    const Icon = item.icon;
    const active = location.pathname === item.path;
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={() => setMobileOpen(false)}
        className={`flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
          active
            ? 'text-white font-semibold shadow-kairo-btn'
            : 'text-[#475D7D] hover:bg-[#F4F8FD] hover:text-[#07152E]'
        }`}
        style={active ? { background: 'linear-gradient(135deg, #00B4D8, #0062E6)' } : undefined}
      >
        <Icon className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-white' : 'text-[#475D7D]'}`} />
        <span className="truncate">{item.label}</span>
        {item.badge > 0 && (
          <span
            className={`ml-auto text-[11px] font-bold px-2 py-0.5 rounded-full ${
              active ? 'bg-white/25 text-white' : 'bg-[#E8F2FC] text-[#0062E6]'
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  const sidebarBody = (
    <div className="flex flex-col h-full bg-white border-r border-blue-600/10">
      {/* Crisp Brand Logo Header */}
      <div className="px-5 pt-5 pb-4 border-b border-blue-600/10">
        <Link to={roleBase} className="flex items-center gap-3 group">
          <div className="w-11 h-11 rounded-2xl bg-white p-1 border border-blue-600/15 shadow-sm shrink-0 flex items-center justify-center">
            <img
              src="/images/kairoedge-logo-circle.jpg"
              alt="KairoEdge Logo"
              className="w-9 h-9 object-contain rounded-xl"
            />
          </div>
          <div className="min-w-0">
            <p className="font-display font-extrabold text-lg tracking-tight text-[#07152E] leading-none">
              Kairo<span className="text-[#0062E6]">Edge</span>
            </p>
            <p className="text-[10px] uppercase tracking-widest text-[#475D7D] font-bold mt-1 truncate">
              Technologies Pvt. Ltd.
            </p>
          </div>
        </Link>
        <div className="mt-3 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E8F2FC] text-[#0062E6]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {roleLabel}
          </span>
        </div>
      </div>

      {/* Main Navigation Section */}
      <nav className="flex-1 px-3.5 py-4 space-y-5 overflow-y-auto">
        <div>
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-[#475D7D]/70">
            Workspace
          </p>
          <div className="space-y-1">{navItems.map(renderNavLink)}</div>
        </div>

        {/* Account & Verification Section (Replaces bottom card cleanly) */}
        <div className="pt-3 border-t border-blue-600/10">
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-[#475D7D]/70">
            Account &amp; Verification
          </p>
          <div className="space-y-1">{accountItems.map(renderNavLink)}</div>
        </div>
      </nav>

      {/* Clean Footer User & Prominent Sign Out */}
      <div className="p-3.5 border-t border-blue-600/10 bg-[#F4F8FD]/70">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setSignOutConfirmOpen(true);
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-red-600 bg-red-50/90 hover:bg-red-100 border border-red-200 transition-colors shadow-xs"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F8FD] text-[#07152E]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#07152E]/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 z-20 p-1.5 rounded-lg bg-slate-100 text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarBody}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-blue-600/10 px-4 sm:px-7 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-blue-600/15 bg-white text-[#07152E]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-display font-bold text-[#07152E] truncate">
                  {title}
                </h1>
                {subtitle && <p className="text-xs text-[#475D7D] truncate">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-3">
              {onGlobalSearch && (
                <div className="hidden md:flex items-center bg-[#F4F8FD] border border-blue-600/10 rounded-xl px-3 py-2 w-64 focus-within:border-[#0062E6] focus-within:bg-white transition-all">
                  <Search className="w-4 h-4 text-[#475D7D] mr-2 shrink-0" />
                  <input
                    type="text"
                    value={searchValue}
                    onChange={(e) => {
                      setSearchValue(e.target.value);
                      onGlobalSearch(e.target.value);
                    }}
                    placeholder="Search here..."
                    className="bg-transparent text-sm outline-none w-full text-[#07152E] placeholder:text-[#475D7D]/70"
                  />
                </div>
              )}

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((p) => !p)}
                  className="relative p-2.5 rounded-xl bg-[#F4F8FD] hover:bg-[#E8F2FC] text-[#07152E] border border-blue-600/10 transition-colors"
                >
                  <Bell className="w-5 h-5 text-[#0062E6]" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifications}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-blue-600/15 shadow-kairo-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-blue-600/10 flex items-center justify-between bg-[#F4F8FD]">
                      <span className="font-display font-bold text-sm">Notifications</span>
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-semibold text-[#0062E6] hover:underline flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                      </button>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#475D7D] text-center py-8">No notifications yet</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`px-4 py-3 text-xs ${n.is_read ? 'bg-white' : 'bg-[#EFF6FF]/60'}`}
                          >
                            <p className="font-bold text-[#07152E]">{n.title}</p>
                            <p className="text-[#475D7D] mt-0.5">{n.message}</p>
                            <p className="text-[10px] text-slate-400 mt-1">{n.created_at}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile Link */}
              <div className="flex items-center gap-2.5 pl-2 border-l border-blue-600/10">
                <Link
                  to={`${roleBase}/profile`}
                  title="Open My Profile"
                  className="flex items-center gap-2.5 hover:bg-[#F4F8FD] px-2.5 py-1.5 rounded-xl transition-colors"
                >
                  {user?.avatar_url ? (
                    <img
                      src={user.avatar_url}
                      alt={user.name}
                      className="w-9 h-9 rounded-xl object-cover border border-blue-600/20"
                    />
                  ) : (
                    <div
                      className="w-9 h-9 rounded-xl text-white font-display font-bold text-sm flex items-center justify-center shadow-sm"
                      style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
                    >
                      {user?.name?.charAt(0)?.toUpperCase() || 'K'}
                    </div>
                  )}
                  <div className="hidden sm:block text-left">
                    <p className="text-sm font-bold text-[#07152E] leading-tight whitespace-nowrap">{user?.name}</p>
                    <p className="text-[11px] font-medium text-[#475D7D] flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#0062E6]" />
                      {user?.designation || roleLabel}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setSignOutConfirmOpen(true)}
                  title="Sign Out"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline whitespace-nowrap">Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-3.5 sm:p-7 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Sign Out Confirmation Popup */}
      <Modal
        open={signOutConfirmOpen}
        onClose={() => setSignOutConfirmOpen(false)}
        title="Confirm Sign Out"
        subtitle="Are you sure you want to end your current session?"
        maxWidth="max-w-sm"
      >
        <div className="space-y-5">
          <p className="text-sm text-[#475D7D]">
            You are currently signed in as <strong className="text-[#07152E]">{user?.name}</strong>.
          </p>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setSignOutConfirmOpen(false)}
              className="kairo-btn-secondary text-xs"
            >
              Stay Signed In
            </button>
            <button
              type="button"
              onClick={() => {
                setSignOutConfirmOpen(false);
                logout();
                navigate('/login');
              }}
              className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Yes, Sign Out
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
