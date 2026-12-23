import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  CheckCheck,
  LogOut,
  Menu,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { Modal } from '../ui/Components';

export default function DashboardLayout({ navItems, title, subtitle, children, onGlobalSearch }) {
  const { user, logout, unreadNotifications, setUnreadNotifications } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [clearingNotifs, setClearingNotifs] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const notifRef = useRef(null);
  const searchContainerRef = useRef(null);

  useEffect(() => {
    const clean = searchValue.trim();
    if (clean.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/auth/search', { params: { q: clean } });
        if (!cancelled) setSearchResults(res.data.results || []);
      } catch {
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchValue]);

  useEffect(() => {
    if (!searchDropdownOpen) return;
    const handleOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setSearchDropdownOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setSearchDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [searchDropdownOpen]);

  const handleSearchResultClick = (item) => {
    setSearchDropdownOpen(false);
    setMobileSearchOpen(false);
    const nextFilter = item.filterValue || '';
    setSearchValue(nextFilter);
    onGlobalSearch?.(nextFilter);
    navigate(`${roleBase}/${item.path}`);
  };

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

  // Close notification dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notifOpen]);

  const handleMarkAllRead = async () => {
    try {
      await api.put('/auth/notifications/read');
      setUnreadNotifications(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // ignore
    }
  };

  const handleClearAllNotifications = async () => {
    if (!notifications.length || clearingNotifs) return;
    setClearingNotifs(true);
    try {
      await api.delete('/auth/notifications');
      setNotifications([]);
      setUnreadNotifications(0);
    } catch {
      // ignore
    } finally {
      setClearingNotifs(false);
    }
  };

  const handleDismissNotification = async (e, n) => {
    e.stopPropagation();
    try {
      const res = await api.delete(`/auth/notifications/${n.id}`);
      setNotifications((prev) => prev.filter((item) => item.id !== n.id));
      if (typeof res.data?.unreadCount === 'number') {
        setUnreadNotifications(res.data.unreadCount);
      } else if (!n.is_read) {
        setUnreadNotifications((c) => Math.max(0, Number(c || 0) - 1));
      }
    } catch {
      // ignore
    }
  };

  const resolveNotificationRoute = (n) => {
    const text = `${n.type || ''} ${n.title || ''} ${n.message || ''}`.toLowerCase();
    if (text.includes('approval') || text.includes('pending') || text.includes('student')) {
      if (user?.role === 'admin' || user?.role === 'super_admin') return `${roleBase}/students`;
    }
    if (text.includes('attendance') || text.includes('presenty') || text.includes('window')) {
      return `${roleBase}/attendance`;
    }
    if (text.includes('team') || text.includes('project')) {
      return `${roleBase}/projects`;
    }
    if (text.includes('task') || text.includes('submission') || text.includes('verify')) {
      return `${roleBase}/tasks`;
    }
    if (
      text.includes('letter') ||
      text.includes('offer') ||
      text.includes('joining') ||
      text.includes('completion') ||
      text.includes('certificate')
    ) {
      return `${roleBase}/letters`;
    }
    if (text.includes('fee') || text.includes('receipt') || text.includes('payment')) {
      return user?.role === 'student' ? roleBase : `${roleBase}/fees`;
    }
    if (text.includes('support') || text.includes('query') || text.includes('ticket')) {
      return `${roleBase}/support`;
    }
    if (text.includes('announcement')) {
      return `${roleBase}/announcements`;
    }
    return roleBase;
  };

  const handleNotificationClick = async (n) => {
    if (!n.is_read) {
      try {
        await api.put('/auth/notifications/read', { id: n.id });
        setNotifications((prev) =>
          prev.map((item) => (item.id === n.id ? { ...item, is_read: 1 } : item))
        );
        setUnreadNotifications((c) => Math.max(0, Number(c || 0) - 1));
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    navigate(resolveNotificationRoute(n));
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

  useEffect(() => {
    if (!mobileOpen) return;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    const containers = Array.from(document.querySelectorAll('[data-scroll-container]'));
    containers.forEach((el) => {
      el.style.overflow = 'hidden';
    });
    return () => {
      if (!window.__kairoModalCount) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        containers.forEach((el) => {
          el.style.overflow = '';
        });
      }
    };
  }, [mobileOpen]);

  const sidebarBody = (
    <div className="flex flex-col h-full min-h-0 overflow-hidden bg-white border-r border-blue-600/10">
      {/* Crisp Brand Logo Header */}
      <div className="px-4 sm:px-5 pt-4 sm:pt-5 pb-3.5 border-b border-blue-600/10 shrink-0">
        <Link to={roleBase} className="flex items-center gap-3 group">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white p-1 border border-blue-600/15 shadow-sm shrink-0 flex items-center justify-center">
            <img
              src="/images/kairoedge-logo-circle.jpg"
              alt="KairoEdge Logo"
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain rounded-xl"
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
        <div className="mt-2.5 flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E8F2FC] text-[#0062E6]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {roleLabel}
          </span>
        </div>
      </div>

      {/* Main Navigation Section (min-h-0 keeps Sign Out footer pinned at bottom on all viewports) */}
      <nav className="flex-1 min-h-0 px-3 sm:px-3.5 py-3.5 space-y-4 overflow-y-auto overscroll-contain">
        <div>
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-[#475D7D]/70">
            Workspace
          </p>
          <div className="space-y-1">{navItems.map(renderNavLink)}</div>
        </div>

        {/* Account & Verification Section */}
        <div className="pt-3 border-t border-blue-600/10">
          <p className="px-3 mb-2 text-[10px] font-bold uppercase tracking-widest text-[#475D7D]/70">
            Account &amp; Verification
          </p>
          <div className="space-y-1">{accountItems.map(renderNavLink)}</div>
        </div>
      </nav>

      {/* Polished Compact Sign Out Footer (Always Visible, Pinned Bottom) */}
      <div className="p-3 border-t border-blue-600/10 bg-[#F4F8FD]/90 shrink-0">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setSignOutConfirmOpen(true);
          }}
          className="group w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white hover:bg-gradient-to-r hover:from-red-500 hover:to-rose-600 text-[#07152E] hover:text-white border border-blue-600/15 hover:border-red-500 shadow-xs transition-all duration-200"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-red-50 group-hover:bg-white/20 text-red-600 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
              <LogOut className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-bold truncate">Sign Out</span>
          </span>
          <span className="text-[10px] font-semibold text-[#475D7D] group-hover:text-white/90 uppercase tracking-wider">
            Exit
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:max-h-[100dvh] w-full max-w-full lg:overflow-hidden flex bg-[#F4F8FD] text-[#07152E]">
      {/* Desktop Sidebar (Isolated Vertical Scroll) */}
      <aside className="hidden lg:block w-64 shrink-0 h-full overflow-hidden">
        {sidebarBody}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex overscroll-none">
          <div className="fixed inset-0 bg-[#07152E]/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] h-[100dvh] max-h-[100dvh] z-10 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3.5 right-3 z-20 p-1.5 rounded-lg bg-slate-100 text-slate-600"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarBody}
          </div>
        </div>
      )}

      {/* Main Column (Mobile uses native window scroll for pull-to-refresh; Desktop uses isolated panel scroll) */}
      <div
        data-scroll-container
        className="flex-1 flex flex-col min-w-0 lg:min-h-0 lg:h-full lg:overflow-y-auto overflow-x-clip lg:overscroll-contain"
      >
        {/* Top Header */}
        <header ref={searchContainerRef} className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-blue-600/10 px-3.5 sm:px-7 py-3 sm:py-3.5 shrink-0">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-xl border border-blue-600/15 bg-white text-[#07152E] shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-2xl font-display font-bold text-[#07152E] truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden sm:block text-xs text-[#475D7D] truncate">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              {onGlobalSearch && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSearchOpen((v) => !v);
                      setSearchDropdownOpen(true);
                    }}
                    aria-label="Toggle search"
                    className={`md:hidden p-2 rounded-xl border transition-colors ${
                      mobileSearchOpen
                        ? 'bg-[#EFF6FF] border-[#0062E6]/30 text-[#0062E6]'
                        : 'bg-[#F4F8FD] border-blue-600/10 text-[#475D7D]'
                    }`}
                  >
                    <Search className="w-5 h-5" />
                  </button>
                  <div className="relative hidden md:block">
                    <div className="flex items-center bg-[#F4F8FD] border border-blue-600/10 rounded-xl px-3 py-2 w-64 lg:w-72 focus-within:border-[#0062E6] focus-within:bg-white transition-all">
                      <Search className="w-4 h-4 text-[#475D7D] mr-2 shrink-0" />
                      <input
                        type="text"
                        value={searchValue}
                        onFocus={() => setSearchDropdownOpen(true)}
                        onChange={(e) => {
                          setSearchValue(e.target.value);
                          onGlobalSearch(e.target.value);
                          setSearchDropdownOpen(true);
                        }}
                        placeholder="Search students, internships, tasks..."
                        className="bg-transparent text-sm outline-none w-full text-[#07152E] placeholder:text-[#475D7D]/70"
                      />
                      {searchValue && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchValue('');
                            onGlobalSearch('');
                            setSearchResults([]);
                          }}
                          aria-label="Clear search"
                          className="text-[#475D7D] hover:text-[#07152E] p-0.5 shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {searchDropdownOpen && searchValue.trim().length >= 2 && (
                      <div className="absolute right-0 mt-2 w-96 bg-white rounded-2xl border border-blue-600/15 shadow-[0_20px_50px_-12px_rgba(7,21,46,0.22)] z-50 overflow-hidden">
                        <div className="px-4 py-2.5 border-b border-blue-600/10 bg-[#F4F8FD] flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#475D7D]">
                          <span>Quick Search Results</span>
                          {searchLoading ? (
                            <span className="text-[#0062E6]">Searching...</span>
                          ) : (
                            <span>{searchResults.length} found</span>
                          )}
                        </div>
                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                          {searchLoading && !searchResults.length ? (
                            <p className="text-xs text-[#475D7D] text-center py-6">Searching records...</p>
                          ) : searchResults.length === 0 ? (
                            <p className="text-xs text-[#475D7D] text-center py-6">
                              No matching records for &ldquo;{searchValue.trim()}&rdquo;
                            </p>
                          ) : (
                            searchResults.map((item) => (
                              <button
                                key={`${item.category}-${item.id}`}
                                type="button"
                                onClick={() => handleSearchResultClick(item)}
                                className="w-full text-left px-4 py-2.5 hover:bg-[#EFF6FF]/70 flex items-center justify-between gap-3 transition-colors"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-[#07152E] truncate">{item.title}</p>
                                  <p className="text-[11px] text-[#475D7D] truncate">{item.subtitle}</p>
                                </div>
                                <span className="px-2 py-0.5 rounded-full bg-[#E8F2FC] text-[#0062E6] text-[10px] font-bold shrink-0">
                                  {item.category}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Notifications (Click outside closes, click item navigates directly) */}
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((p) => !p)}
                  aria-label="Notifications"
                  className="relative p-2 sm:p-2.5 rounded-xl bg-[#F4F8FD] hover:bg-[#E8F2FC] text-[#07152E] border border-blue-600/10 transition-colors"
                >
                  <Bell className="w-5 h-5 text-[#0062E6]" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifications}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setNotifOpen(false)}
                      aria-hidden="true"
                    />
                    <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl border border-blue-600/15 shadow-[0_20px_50px_-12px_rgba(7,21,46,0.22)] z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-blue-600/10 flex items-center justify-between gap-2 bg-[#F4F8FD]">
                      <span className="font-display font-bold text-sm">Notifications</span>
                      <div className="flex items-center gap-2.5">
                        {notifications.length > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={handleMarkAllRead}
                              className="text-xs font-semibold text-[#0062E6] hover:underline flex items-center gap-1"
                            >
                              <CheckCheck className="w-3.5 h-3.5" /> Read all
                            </button>
                            <button
                              type="button"
                              onClick={handleClearAllNotifications}
                              disabled={clearingNotifs}
                              className="text-xs font-semibold text-red-600 hover:underline flex items-center gap-1 disabled:opacity-50"
                              title="Clear all notifications"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Clear all
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="p-1 rounded-lg text-[#475D7D] hover:bg-blue-100/60"
                          aria-label="Close notifications"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-[#475D7D] text-center py-8">No notifications yet</p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`flex items-start gap-1.5 transition-colors hover:bg-[#E8F2FC]/60 group ${
                              n.is_read ? 'bg-white' : 'bg-[#EFF6FF]/70'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleNotificationClick(n)}
                              className="flex-1 min-w-0 text-left pl-4 py-3 text-xs flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  {!n.is_read && (
                                    <span className="w-2 h-2 rounded-full bg-[#0062E6] shrink-0" />
                                  )}
                                  <p className="font-bold text-[#07152E] truncate">{n.title}</p>
                                </div>
                                <p className="text-[#475D7D] mt-0.5 leading-relaxed">{n.message}</p>
                                <p className="text-[10px] text-slate-400 mt-1">{n.created_at}</p>
                              </div>
                              <ArrowUpRight className="w-3.5 h-3.5 text-[#0062E6] opacity-40 group-hover:opacity-100 shrink-0 mt-0.5 transition-opacity" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDismissNotification(e, n)}
                              aria-label="Clear notification"
                              title="Clear notification"
                              className="mr-2.5 mt-2.5 p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  </>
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
              </div>
            </div>
          </div>

          {/* Mobile Expandable Search Input + Live Results */}
          {onGlobalSearch && mobileSearchOpen && (
            <div className="mt-2.5 md:hidden space-y-2">
              <div className="flex items-center bg-[#F4F8FD] border border-blue-600/20 rounded-xl px-3 py-2 focus-within:border-[#0062E6] focus-within:bg-white transition-all">
                <Search className="w-4 h-4 text-[#475D7D] mr-2 shrink-0" />
                <input
                  type="text"
                  value={searchValue}
                  onFocus={() => setSearchDropdownOpen(true)}
                  onChange={(e) => {
                    setSearchValue(e.target.value);
                    onGlobalSearch(e.target.value);
                    setSearchDropdownOpen(true);
                  }}
                  placeholder="Search students, internships, tasks..."
                  className="bg-transparent text-sm outline-none w-full text-[#07152E] placeholder:text-[#475D7D]/70"
                  autoFocus
                />
                {searchValue && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchValue('');
                      onGlobalSearch('');
                      setSearchResults([]);
                    }}
                    aria-label="Clear search"
                    className="text-[#475D7D] p-0.5"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              {searchDropdownOpen && searchValue.trim().length >= 2 && (
                <div className="bg-white rounded-2xl border border-blue-600/15 shadow-lg overflow-hidden max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {searchLoading && !searchResults.length ? (
                    <p className="text-xs text-[#475D7D] text-center py-4">Searching...</p>
                  ) : searchResults.length === 0 ? (
                    <p className="text-xs text-[#475D7D] text-center py-4">No matching records</p>
                  ) : (
                    searchResults.map((item) => (
                      <button
                        key={`mob-${item.category}-${item.id}`}
                        type="button"
                        onClick={() => handleSearchResultClick(item)}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[#EFF6FF] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-[#07152E] truncate">{item.title}</p>
                          <p className="text-[11px] text-[#475D7D] truncate">{item.subtitle}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-[#E8F2FC] text-[#0062E6] text-[10px] font-bold shrink-0">
                          {item.category}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Page Body */}
        <main className="flex-1 p-3.5 sm:p-7 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>

      {/* Sign Out Confirmation Popup */}
      <Modal
        open={signOutConfirmOpen}
        onClose={() => setSignOutConfirmOpen(false)}
        title="Sign Out"
        subtitle="Confirm before ending your active workspace session"
        maxWidth="max-w-md"
      >
        <div className="space-y-5 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-rose-50 to-red-100 border border-red-200/80 text-red-600 flex items-center justify-center shadow-xs">
            <LogOut className="w-6 h-6" />
          </div>

          <div className="rounded-2xl border border-blue-600/10 bg-[#F4F8FD]/90 px-4 py-3 flex items-center gap-3 text-left">
            {user?.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                className="w-10 h-10 rounded-xl object-cover border border-blue-600/20 shrink-0"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-xl text-white font-display font-bold text-sm flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
              >
                {user?.name?.charAt(0)?.toUpperCase() || 'K'}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#07152E] truncate">{user?.name}</p>
              <p className="text-xs text-[#475D7D] truncate">{user?.email || roleLabel}</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-blue-600/15 text-[10px] font-bold uppercase tracking-wider text-[#0062E6] shrink-0">
              {roleLabel}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[#475D7D] leading-relaxed px-1">
            All saved records stay safe. Are you sure you want to sign out of{' '}
            <strong className="text-[#07152E]">KairoEdge IMS</strong>?
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => setSignOutConfirmOpen(false)}
              className="kairo-btn-secondary w-full justify-center text-xs sm:text-sm py-2.5"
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
              className="w-full px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm hover:shadow-md transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Yes, Sign Out
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
