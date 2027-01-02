import React, { useEffect, useState } from 'react';
import {
  BellRing,
  Cake,
  Calendar,
  CalendarHeart,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  MessageCircle,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import {
  EmptyState,
  LoadingSpinner,
  Modal,
  Pagination,
  PastelMetricTile,
  StatusBadge,
  usePagination,
} from '../ui/Components';

const MONTHS = [
  { val: '1', label: 'January' },
  { val: '2', label: 'February' },
  { val: '3', label: 'March' },
  { val: '4', label: 'April' },
  { val: '5', label: 'May' },
  { val: '6', label: 'June' },
  { val: '7', label: 'July' },
  { val: '8', label: 'August' },
  { val: '9', label: 'September' },
  { val: '10', label: 'October' },
  { val: '11', label: 'November' },
  { val: '12', label: 'December' },
];

function formatDobDisplay(dob) {
  if (!dob) return 'Not Added';
  const [y, m, d] = String(dob).split('-').map(Number);
  if (!y || !m || !d) return dob;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function buildWhatsAppUrl(mobile, message) {
  const digits = String(mobile || '').replace(/\D/g, '');
  const intl = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message || '')}`;
}

function CountdownPill({ row }) {
  if (!row.has_dob) {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
        DOB Missing
      </span>
    );
  }
  if (row.is_today) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500 text-white shadow-xs">
        <Cake className="w-3 h-3" /> Today!
      </span>
    );
  }
  if (row.days_until === 1) {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        Tomorrow
      </span>
    );
  }
  if (row.days_until <= 7) {
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
        In {row.days_until} days
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EFF6FF] text-[#0062E6] border border-blue-600/15">
      In {row.days_until} days
    </span>
  );
}

export default function BirthdaysView({ role = 'admin', globalSearch = '' }) {
  const [data, setData] = useState({
    summary: {},
    batches: [],
    todayBirthdays: [],
    records: [],
    companyName: 'KairoEdge Technologies',
  });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all | with_dob | today | upcoming | this_month | missing_dob
  const [batchId, setBatchId] = useState('');
  const [month, setMonth] = useState('');
  const [searchText, setSearchText] = useState('');

  const [wishModal, setWishModal] = useState({ open: false, student: null, message: '', sending: false });
  const [dobModal, setDobModal] = useState({ open: false, student: null, dob: '', saving: false });

  const effectiveSearch = (searchText || globalSearch || '').trim();

  const loadBirthdays = async () => {
    try {
      const res = await api.get('/birthdays', {
        params: {
          filter,
          batch_id: batchId || undefined,
          month: month || undefined,
          search: effectiveSearch || undefined,
        },
      });
      setData(res.data);
    } catch {
      toast.error('Failed to load birthday directory');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBirthdays();
  }, [filter, batchId, month, effectiveSearch]);

  const pag = usePagination(data.records || [], 12);

  useEffect(() => {
    pag.setPage(1);
  }, [filter, batchId, month, effectiveSearch]);

  const openWhatsAppAndLog = async (student, customText = null) => {
    const msg = customText !== null ? customText : student.default_message;
    const url = buildWhatsAppUrl(student.mobile, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
    try {
      await api.post(`/birthdays/${student.id}/wish`, {
        channel: 'whatsapp',
        message_text: msg,
      });
      toast.success(`WhatsApp birthday wish opened & logged for ${student.name}`);
      loadBirthdays();
    } catch {
      toast.error('Opened WhatsApp, but failed to save wish log');
    }
  };

  const sendPortalWish = async (student) => {
    try {
      const res = await api.post(`/birthdays/${student.id}/wish`, {
        channel: 'portal',
        message_text: student.default_message,
      });
      toast.success(res.data.message || `Birthday notification sent to ${student.name}`);
      loadBirthdays();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not send portal birthday wish');
    }
  };

  const handleSaveDob = async (e) => {
    e.preventDefault();
    if (!dobModal.student) return;
    setDobModal((p) => ({ ...p, saving: true }));
    try {
      const endpoint =
        role === 'teacher'
          ? `/teacher/students/${dobModal.student.id}`
          : `/admin/students/${dobModal.student.id}`;
      await api.put(endpoint, { dob: dobModal.dob });
      toast.success(`Birth date updated for ${dobModal.student.name}`);
      setDobModal({ open: false, student: null, dob: '', saving: false });
      loadBirthdays();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update birth date');
      setDobModal((p) => ({ ...p, saving: false }));
    }
  };

  if (loading) return <LoadingSpinner label="Loading birthday calendar & wishes..." />;

  const { summary = {}, batches = [], todayBirthdays = [], records = [] } = data;

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <PastelMetricTile
          icon={Cake}
          value={summary.todayCount || 0}
          label="Today's Birthdays"
          sublabel={summary.todayCount ? `${summary.wishedTodayCount || 0} wished today` : 'No birthdays today'}
          tone="emerald"
          onClick={() => setFilter('today')}
        />
        <PastelMetricTile
          icon={CalendarHeart}
          value={summary.upcoming7Count || 0}
          label="Next 7 Days"
          sublabel="Upcoming celebrations"
          tone="cyan"
          onClick={() => setFilter('upcoming')}
        />
        <PastelMetricTile
          icon={Calendar}
          value={summary.thisMonthCount || 0}
          label="This Month"
          sublabel="Active birth month"
          tone="blue"
          onClick={() => setFilter('this_month')}
        />
        <PastelMetricTile
          icon={Users}
          value={`${summary.dobAddedCount || 0}/${summary.totalStudents || 0}`}
          label="Birth Dates Added"
          sublabel={`${summary.dobMissingCount || 0} pending in profile`}
          tone="amber"
          onClick={() => setFilter('missing_dob')}
        />
      </div>

      {/* Today's Birthday Spotlight */}
      {todayBirthdays.length > 0 && (
        <div
          className="rounded-3xl p-5 sm:p-6 text-white shadow-kairo-lg space-y-4"
          style={{
            background:
              'radial-gradient(500px 220px at 92% 10%, rgba(14, 197, 243, 0.35), transparent 65%), linear-gradient(135deg, #07152E 0%, #0A2463 55%, #0062E6 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Sparkles className="w-6 h-6 text-[#0EC5F3]" />
              </div>
              <div>
                <h2 className="text-lg font-display font-extrabold tracking-tight">
                  Today&apos;s Birthday Celebrations ({todayBirthdays.length})
                </h2>
                <p className="text-xs text-blue-100/85">
                  Send an official KairoEdge Technologies birthday wish on WhatsApp or Portal in 1 click
                </p>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-3.5">
            {todayBirthdays.map((st) => (
              <div
                key={st.id}
                className="p-4 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-white text-[#0062E6] font-display font-extrabold text-lg flex items-center justify-center shrink-0">
                    {st.name?.charAt(0)?.toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-white truncate">{st.name}</p>
                    <p className="text-xs text-cyan-200 truncate">
                      {st.domain_name} • {st.batch_name}
                    </p>
                    <p className="text-[11px] text-blue-100/80 mt-0.5">
                      {formatDobDisplay(st.dob)} {st.turning_age ? `• Turning ${st.turning_age}` : ''} • {st.mobile}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openWhatsAppAndLog(st)}
                    className="px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {st.wished_whatsapp ? 'WhatsApp Again' : 'Send WhatsApp'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWishModal({
                        open: true,
                        student: st,
                        message: st.default_message,
                        sending: false,
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-bold"
                  >
                    Edit Msg
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Separate Dedicated Birthdays Table Card */}
      <div className="kairo-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E] flex items-center gap-2">
              <Cake className="w-5 h-5 text-[#0062E6]" />
              Student Birthdays Directory &amp; WhatsApp Wishes ({records.length})
            </h2>
            <p className="text-xs text-[#475D7D] mt-0.5">
              Students can add their Date of Birth under My Profile; Mentors &amp; Admins can also update it here and send official WhatsApp greetings
            </p>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 space-y-3">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search name, mobile, college..."
                className="kairo-input pl-9 pr-8 py-2 text-xs bg-white w-full"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              className="kairo-input w-full sm:w-52 py-2 text-xs bg-white"
              value={batchId}
              onChange={(e) => setBatchId(e.target.value)}
            >
              <option value="">All Internships</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              className="kairo-input w-full sm:w-44 py-2 text-xs bg-white"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
            >
              <option value="">All Birth Months</option>
              {MONTHS.map((m) => (
                <option key={m.val} value={m.val}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { key: 'all', label: `All Students (${summary.totalStudents || 0})` },
              { key: 'with_dob', label: `DOB Added (${summary.dobAddedCount || 0})` },
              { key: 'today', label: `Today (${summary.todayCount || 0})` },
              { key: 'upcoming', label: `Next 7 Days (${summary.upcoming7Count || 0})` },
              { key: 'this_month', label: `This Month (${summary.thisMonthCount || 0})` },
              { key: 'missing_dob', label: `DOB Pending (${summary.dobMissingCount || 0})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  filter === tab.key
                    ? 'bg-[#0062E6] text-white border-[#0062E6]'
                    : 'bg-white text-[#475D7D] border-blue-600/15 hover:text-[#07152E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {records.length === 0 ? (
          <EmptyState
            icon={Cake}
            title="No birthday records match your filters"
            description="Students can add their Date of Birth inside My Profile, or you can set it using the Edit DOB button."
          />
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-3">
              {pag.pagedItems.map((row) => (
                <div
                  key={row.id}
                  className={`p-4 rounded-2xl border space-y-3 ${
                    row.is_today
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-[#F4F8FD] border-blue-600/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#07152E] truncate">{row.name}</p>
                      <p className="text-xs text-[#475D7D]">
                        {row.mobile} • {row.batch_name}
                      </p>
                      <p className="text-[11px] text-[#475D7D] truncate">{row.college}</p>
                    </div>
                    <CountdownPill row={row} />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-2 border-t border-blue-600/10">
                    <div>
                      <span className="text-[#475D7D]">Birth Date: </span>
                      <strong className="text-[#07152E]">{formatDobDisplay(row.dob)}</strong>
                      {row.turning_age ? (
                        <span className="text-[#0062E6] font-semibold"> ({row.turning_age} yrs)</span>
                      ) : null}
                    </div>
                    {row.wished_whatsapp && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" /> WhatsApp Sent
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setWishModal({
                          open: true,
                          student: row,
                          message: row.default_message,
                          sending: false,
                        })
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Wish
                    </button>
                    <button
                      type="button"
                      onClick={() => sendPortalWish(row)}
                      className="px-3 py-2 rounded-xl bg-white border border-blue-600/20 text-[#0062E6] text-xs font-bold inline-flex items-center gap-1"
                    >
                      <BellRing className="w-3.5 h-3.5" /> Portal
                    </button>
                    <button
                      type="button"
                      onClick={() => setDobModal({ open: true, student: row, dob: row.dob || '', saving: false })}
                      className="px-3 py-2 rounded-xl bg-white border border-blue-600/20 text-[#07152E] text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> DOB
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                    <th className="py-3 pr-3">#</th>
                    <th className="py-3 pr-4">Intern / Contact</th>
                    <th className="py-3 pr-4">Internship &amp; College</th>
                    <th className="py-3 pr-4">Birth Date</th>
                    <th className="py-3 pr-4">Countdown</th>
                    <th className="py-3 pr-4">Wish Status</th>
                    <th className="py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pag.pagedItems.map((row, idx) => (
                    <tr
                      key={row.id}
                      className={row.is_today ? 'bg-emerald-50/50 hover:bg-emerald-50/80' : 'hover:bg-[#F4F8FD]/70'}
                    >
                      <td className="py-3 pr-3 font-mono text-xs text-[#475D7D]">
                        {(pag.page - 1) * pag.pageSize + idx + 1}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-bold text-[#07152E]">{row.name}</p>
                        <p className="text-xs text-[#475D7D]">{row.mobile} • {row.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-semibold text-[#0062E6]">
                          {row.batch_name} ({row.domain_name})
                        </p>
                        <p className="text-[#475D7D] truncate max-w-xs" title={row.college}>
                          {row.college}
                        </p>
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <p className="font-bold text-xs text-[#07152E]">{formatDobDisplay(row.dob)}</p>
                        {row.turning_age ? (
                          <p className="text-[11px] text-[#475D7D]">Turning {row.turning_age} yrs</p>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setDobModal({ open: true, student: row, dob: '', saving: false })
                            }
                            className="text-[11px] font-bold text-[#0062E6] hover:underline"
                          >
                            + Add Birth Date
                          </button>
                        )}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <CountdownPill row={row} />
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-col gap-1">
                          {row.wished_whatsapp ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 w-fit">
                              <CheckCircle2 className="w-3 h-3" /> WhatsApp Sent
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#475D7D]">Not wished on WhatsApp</span>
                          )}
                          {row.wished_portal && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0062E6] border border-blue-200 w-fit">
                              <BellRing className="w-3 h-3" /> Portal Notified
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openWhatsAppAndLog(row)}
                            title={`Send WhatsApp Birthday Wish to ${row.mobile}`}
                            className="px-2.5 py-1.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1 shadow-xs"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setWishModal({
                                open: true,
                                student: row,
                                message: row.default_message,
                                sending: false,
                              })
                            }
                            title="Preview or customize Birthday message"
                            className="px-2.5 py-1.5 rounded-xl bg-white border border-blue-600/20 text-[#07152E] hover:bg-blue-50 text-xs font-bold"
                          >
                            Preview Msg
                          </button>
                          <button
                            type="button"
                            onClick={() => sendPortalWish(row)}
                            title="Send Portal Notification Birthday Wish"
                            className="px-2.5 py-1.5 rounded-xl bg-[#EFF6FF] text-[#0062E6] border border-blue-600/20 hover:bg-blue-100 text-xs font-bold inline-flex items-center gap-1"
                          >
                            <BellRing className="w-3.5 h-3.5" /> Portal
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDobModal({ open: true, student: row, dob: row.dob || '', saving: false })
                            }
                            title="Set or Edit Date of Birth"
                            className="p-1.5 rounded-xl bg-white border border-blue-600/15 text-[#475D7D] hover:text-[#0062E6]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={pag.page}
              totalPages={pag.totalPages}
              totalItems={pag.totalItems}
              pageSize={pag.pageSize}
              onPageChange={pag.setPage}
              onPageSizeChange={pag.setPageSize}
            />
          </>
        )}
      </div>

      {/* Preview / Customize WhatsApp Birthday Message Modal */}
      <Modal
        open={wishModal.open}
        onClose={() => setWishModal({ open: false, student: null, message: '', sending: false })}
        title={`WhatsApp Birthday Wish — ${wishModal.student?.name || ''}`}
        subtitle={
          wishModal.student
            ? `${wishModal.student.mobile} • ${wishModal.student.domain_name} • ${wishModal.student.batch_name}`
            : ''
        }
        maxWidth="max-w-lg"
      >
        {wishModal.student && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="kairo-label mb-0">Professional Birthday Message</label>
                <button
                  type="button"
                  onClick={() =>
                    setWishModal((p) => ({ ...p, message: p.student.default_message }))
                  }
                  className="text-[11px] font-bold text-[#0062E6] hover:underline"
                >
                  Reset to Default
                </button>
              </div>
              <textarea
                rows={10}
                className="kairo-input font-sans text-xs leading-relaxed bg-[#F8FBFF]"
                value={wishModal.message}
                onChange={(e) => setWishModal((p) => ({ ...p, message: e.target.value }))}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-600/10">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(wishModal.message);
                  toast.success('Birthday message copied!');
                }}
                className="kairo-btn-secondary text-xs"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Message
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await sendPortalWish(wishModal.student);
                  }}
                  className="kairo-btn-secondary text-xs"
                >
                  <Send className="w-3.5 h-3.5 text-[#0062E6]" /> Portal Wish
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await openWhatsAppAndLog(wishModal.student, wishModal.message);
                    setWishModal({ open: false, student: null, message: '', sending: false });
                  }}
                  className="px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow"
                >
                  <MessageCircle className="w-4 h-4" /> Send on WhatsApp <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Set / Edit Student DOB Modal */}
      <Modal
        open={dobModal.open}
        onClose={() => setDobModal({ open: false, student: null, dob: '', saving: false })}
        title={`Update Date of Birth — ${dobModal.student?.name || ''}`}
        subtitle={dobModal.student?.email || ''}
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleSaveDob} className="space-y-4">
          <div>
            <label className="kairo-label">Date of Birth *</label>
            <input
              type="date"
              required
              className="kairo-input"
              value={dobModal.dob}
              onChange={(e) => setDobModal((p) => ({ ...p, dob: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDobModal({ open: false, student: null, dob: '', saving: false })}
              className="kairo-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={dobModal.saving} className="kairo-btn-primary text-xs">
              {dobModal.saving ? 'Saving...' : 'Save Birth Date'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
