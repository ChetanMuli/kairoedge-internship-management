import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Archive,
  Award,
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  KeyRound,
  Layers,
  Megaphone,
  Plus,
  Power,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile, fetchPdfBlobUrl } from '../../api/client';
import { COURSE_OPTIONS } from '../../data/courses';
import StudentDetailModal from '../../components/shared/StudentDetailModal';
import BatchWorkspaceModal from '../../components/shared/BatchWorkspaceModal';
import StartPresentyModal from '../../components/shared/StartPresentyModal';
import LetterPreviewModal from '../../components/shared/LetterPreviewModal';
import {
  CustomSelect,
  EmptyState,
  LoadingSpinner,
  Modal,
  Pagination,
  PastelMetricTile,
  StatusBadge,
  usePagination,
} from '../../components/ui/Components';

const DURATIONS = ['120 Hours', '45 Days', '3 Months', '6 Months'];
const PERMISSION_LABELS = [
  ['can_create_batch', 'Create Batches'],
  ['can_assign_letters', 'Assign Letters'],
  ['can_manage_tasks', 'Manage Tasks'],
  ['can_manage_attendance', 'Manage Attendance'],
  ['can_manage_demos', 'Manage Demos'],
  ['can_export_reports', 'Export Reports'],
  ['can_manage_fees', 'Manage Fees & Receipts'],
];

export function AdminOverview({ onNavigate }) {
  const [dash, setDash] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.get('/admin/dashboard');
      setDash(res.data);
    } catch {
      toast.error('Failed to load dashboard overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !dash) return <LoadingSpinner />;

  const { cards, domainStats, attendanceTrend, topBatches, pendingList } = dash;
  const maxBatchStudents = Math.max(...topBatches.map((b) => Number(b.student_count || 0)), 1);

  return (
    <div className="space-y-6">
      {/* Row 1: Dabang-Style Summary Card + Smooth Attendance Trend */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 kairo-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-display font-bold text-[#07152E]">Internship Overview</h2>
              <p className="text-xs text-[#475D7D]">Real-time enrollment &amp; program summary</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('reports')}
              className="kairo-btn-secondary text-xs py-2 px-3"
            >
              Reports Center →
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <PastelMetricTile
              icon={Users}
              value={cards.totalStudents}
              label="Total Students"
              sublabel={`${cards.batchAssignedStudents ?? (cards.approvedStudents + cards.activeStudents)} in batches`}
              tone="blue"
              onClick={() => onNavigate?.('students')}
            />
            <PastelMetricTile
              icon={UserCheck}
              value={cards.activeBatches}
              label="Active Internships"
              sublabel={`${cards.batchAssignedStudents ?? (cards.approvedStudents + cards.activeStudents)} enrolled interns`}
              tone="cyan"
              onClick={() => onNavigate?.('batches')}
            />
            <PastelMetricTile
              icon={Award}
              value={cards.completedStudents}
              label="Completed Interns"
              sublabel={`${cards.totalLetters} letters issued`}
              tone="emerald"
              onClick={() => onNavigate?.('letters')}
            />
            <PastelMetricTile
              icon={CheckCircle2}
              value={cards.pendingApprovals}
              label="Pending Approvals"
              sublabel={cards.pendingApprovals > 0 ? 'Needs review' : 'All caught up'}
              tone="amber"
              onClick={() => onNavigate?.('students')}
            />
          </div>
        </div>

        <div
          onClick={() => onNavigate?.('attendance')}
          className="lg:col-span-5 kairo-card p-6 flex flex-col cursor-pointer hover:border-[#0062E6]/40 transition-colors"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-base font-display font-bold text-[#07152E]">Attendance Insights</h3>
              <p className="text-xs text-[#475D7D]">
                Today&apos;s Attendance: <strong className="text-[#0062E6]">{cards.todayAttendancePct}%</strong>
              </p>
            </div>
            <span className="text-xs font-bold text-[#0062E6]">Open →</span>
          </div>
          <div className="flex-1 min-h-[180px]">
            <ResponsiveContainer width="100%" height={190}>
              <AreaChart data={attendanceTrend}>
                <defs>
                  <linearGradient id="kairoArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0062E6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#0EC5F3" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#475D7D' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475D7D' }} allowDecimals={false} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="present"
                  name="Present"
                  stroke="#0062E6"
                  strokeWidth={2.5}
                  fill="url(#kairoArea)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Domain Bar Chart + Pending Approvals Queue */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div
          onClick={() => onNavigate?.('domains')}
          className="lg:col-span-7 kairo-card p-6 cursor-pointer hover:border-[#0062E6]/40 transition-colors flex flex-col"
        >
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-base font-display font-bold text-[#07152E]">
              Interns by Domain
            </h3>
            <span className="text-xs font-bold text-[#0062E6]">Manage Domains →</span>
          </div>
          <p className="text-xs text-[#475D7D] mb-4">
            Distribution across {domainStats.length} active tracks · Total{' '}
            <strong className="text-[#07152E]">
              {domainStats.reduce((s, d) => s + Number(d.student_count || 0), 0)}
            </strong>{' '}
            students
          </p>
          {(() => {
            const chartData = [...domainStats]
              .sort((a, b) => Number(b.student_count || 0) - Number(a.student_count || 0))
              .slice(0, 12);
            const totalChartInterns = chartData.reduce((s, d) => s + Number(d.student_count || 0), 0);
            if (!chartData.length) {
              return (
                <EmptyState
                  icon={Layers}
                  title="No domain enrollments yet"
                  description="Approved and active interns will appear here grouped by track."
                />
              );
            }
            return (
              <div className="flex-1 min-h-[245px]">
                <ResponsiveContainer width="100%" height={Math.max(230, chartData.length * 36)}>
                  <BarChart
                    data={chartData}
                    layout="vertical"
                    margin={{ top: 4, right: 34, left: 6, bottom: 4 }}
                    barSize={18}
                  >
                    <defs>
                      <linearGradient id="kairoDomainBar" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#0EC5F3" />
                        <stop offset="100%" stopColor="#0062E6" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#475D7D' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={typeof window !== 'undefined' && window.innerWidth < 640 ? 115 : 195}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11.5, fontWeight: 600, fill: '#07152E' }}
                      tickFormatter={(v) => (v.length > 29 ? `${v.slice(0, 27)}…` : v)}
                    />
                    <Tooltip
                      cursor={{ fill: '#EFF6FF', opacity: 0.7 }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const row = payload[0].payload;
                        const cnt = Number(row.student_count || 0);
                        const share = totalChartInterns ? Math.round((cnt / totalChartInterns) * 100) : 0;
                        return (
                          <div className="rounded-xl bg-[#07152E] text-white px-3.5 py-2 shadow-lg text-xs">
                            <p className="font-bold">{row.name}</p>
                            <p className="text-cyan-300 mt-0.5 font-semibold">
                              {cnt} Intern{cnt === 1 ? '' : 's'} ({share}%)
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="student_count"
                      fill="url(#kairoDomainBar)"
                      radius={[0, 8, 8, 0]}
                    >
                      <LabelList
                        dataKey="student_count"
                        position="right"
                        style={{ fontSize: 11, fontWeight: 700, fill: '#07152E' }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            );
          })()}
        </div>

        <div className="lg:col-span-5 kairo-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-display font-bold text-[#07152E]">Pending Approvals</h3>
              <p className="text-xs text-[#475D7D]">Recent student applications awaiting batch allocation</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('students')}
              className="text-xs font-bold text-[#0062E6] hover:underline"
            >
              View All
            </button>
          </div>

          {pendingList.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="All caught up!" description="No pending student approvals." />
          ) : (
            <div className="space-y-2.5">
              {pendingList.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#07152E] truncate">{p.name}</p>
                    <p className="text-xs text-[#475D7D] truncate">
                      {p.preferred_domain_name} • {p.internship_type} ({p.duration_months}M)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate?.('students')}
                    className="kairo-btn-primary text-xs px-3 py-1.5 shrink-0"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Top Active Internships (Clickable to open section) */}
      <div className="kairo-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-display font-bold text-[#07152E]">Active Internships Overview</h3>
          <button
            type="button"
            onClick={() => onNavigate?.('batches')}
            className="text-xs font-bold text-[#0062E6] hover:underline"
          >
            View All Internships →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                <th className="py-3 pr-4">#</th>
                <th className="py-3 pr-4">Internship</th>
                <th className="py-3 pr-4">Domain</th>
                <th className="py-3 pr-4">Mentor</th>
                <th className="py-3 pr-4">Capacity Fill</th>
                <th className="py-3">Interns</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topBatches.map((b, idx) => {
                const pct = Math.round((Number(b.student_count || 0) / maxBatchStudents) * 100);
                return (
                  <tr
                    key={b.id}
                    onClick={() => onNavigate?.('batches')}
                    className="hover:bg-[#F4F8FD] cursor-pointer"
                  >
                    <td className="py-3 pr-4 font-mono text-xs text-[#475D7D]">0{idx + 1}</td>
                    <td className="py-3 pr-4 font-bold text-[#07152E]">{b.name}</td>
                    <td className="py-3 pr-4 text-xs text-[#475D7D]">{b.domain_name}</td>
                    <td className="py-3 pr-4 text-xs text-[#07152E]">{b.teacher_name || 'Unassigned'}</td>
                    <td className="py-3 pr-4 w-48">
                      <div className="h-2 rounded-full bg-[#E8F2FC] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: 'linear-gradient(90deg, #00B4D8, #0062E6)',
                          }}
                        />
                      </div>
                    </td>
                    <td className="py-3">
                      <span className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#0062E6] text-xs font-bold">
                        {b.student_count}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminStudentsView({ globalSearch }) {
  const [students, setStudents] = useState([]);
  const [domains, setDomains] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    batch_id: '',
    domain_id: '',
    internship_type: '',
    duration_label: '',
    status: '',
    college: '',
    course: '',
  });

  const [detailStudentId, setDetailStudentId] = useState(null);
  const [approveModal, setApproveModal] = useState(null);
  const [approveForm, setApproveForm] = useState({
    domain_id: '',
    batch_id: '',
    start_date: '',
    status: 'approved',
    auto_assign_offer: true,
  });
  const [editModal, setEditModal] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [pwdModal, setPwdModal] = useState(null);
  const [pwdValue, setPwdValue] = useState('');
  const [pwdShow, setPwdShow] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [searchText, setSearchText] = useState('');

  const loadAll = async () => {
    try {
      const [sRes, dRes, bRes] = await Promise.all([
        api.get('/admin/students'),
        api.get('/admin/domains?active_only=1'),
        api.get('/admin/batches'),
      ]);
      setStudents(sRes.data.students || []);
      setDomains(dRes.data.domains || []);
      setBatches(bRes.data.batches || []);
    } catch {
      toast.error('Failed to load students');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openApprove = (s) => {
    const targetBatchId = String(s.batch_id || s.requested_batch_id || '');
    const matchedBatch = batches.find((b) => String(b.id) === targetBatchId);
    setApproveModal(s);
    setApproveForm({
      domain_id: String(s.preferred_domain_id || s.domain_id || ''),
      batch_id: targetBatchId,
      start_date: matchedBatch?.start_date || s.start_date || '',
      status: 'approved',
      auto_assign_offer: true,
    });
  };

  const handleApprove = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/students/${approveModal.id}/approve`, approveForm);
      toast.success(`${approveModal.name} approved!`);
      setApproveModal(null);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Approval failed');
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/admin/students/${rejectModal.id}/reject`, { reason: rejectReason });
      toast.success('Application rejected');
      setRejectModal(null);
      setRejectReason('');
      loadAll();
    } catch {
      toast.error('Failed to reject');
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/admin/students/${editModal.id}`, editForm);
      toast.success('Student record updated');
      setEditModal(null);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    const cleanPwd = pwdValue.trim();
    if (cleanPwd.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setPwdSaving(true);
    try {
      await api.put(`/admin/students/${pwdModal.id}/password`, { newPassword: cleanPwd });
      toast.success(`Password updated for ${pwdModal.name}`);
      setPwdModal(null);
      setPwdValue('');
      setPwdShow(false);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update password');
    } finally {
      setPwdSaving(false);
    }
  };

  const collegeStats = useMemo(() => {
    const counts = new Map();
    students.forEach((s) => {
      const name = String(s.college || '').trim() || 'Unspecified College';
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [students]);

  const courseStats = useMemo(() => {
    const counts = new Map();
    students.forEach((s) => {
      const c = String(s.course || '').trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    });
    COURSE_OPTIONS.forEach((c) => {
      if (!counts.has(c)) counts.set(c, 0);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [students]);

  const combinedSearch = (searchText || globalSearch || '').trim().toLowerCase();
  const filteredStudents = useMemo(() => {
    const digitsOnly = combinedSearch.replace(/\D/g, '');
    const norm = (v) => String(v || '').trim().toLowerCase();
    return students.filter((s) => {
      if (filters.batch_id) {
        const stuBatch = String(s.batch_id || s.requested_batch_id || '');
        if (stuBatch !== String(filters.batch_id)) return false;
      }
      if (filters.domain_id) {
        const stuDom = String(s.domain_id || s.preferred_domain_id || '');
        if (stuDom !== String(filters.domain_id)) return false;
      }
      if (filters.internship_type && norm(s.internship_type) !== norm(filters.internship_type)) return false;
      if (filters.duration_label) {
        const effDur = s.duration_label || (s.duration_months ? `${s.duration_months} Months` : '');
        if (norm(effDur) !== norm(filters.duration_label)) return false;
      }
      if (filters.status && norm(s.status) !== norm(filters.status)) return false;
      if (filters.course && norm(s.course) !== norm(filters.course)) return false;
      if (filters.college) {
        const stuCollege = String(s.college || '').trim() || 'Unspecified College';
        if (stuCollege.toLowerCase() !== filters.college.trim().toLowerCase()) return false;
      }
      if (combinedSearch) {
        const haystack = [
          s.name,
          s.email,
          s.mobile,
          s.college,
          s.course,
          s.domain_name,
          s.preferred_domain_name,
          s.batch_name,
          s.requested_batch_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (haystack.includes(combinedSearch)) return true;
        if (digitsOnly && String(s.mobile || '').includes(digitsOnly)) return true;
        return false;
      }
      return true;
    });
  }, [students, filters, combinedSearch]);

  const hasActiveStudentFilters = Object.values(filters).some(Boolean) || Boolean(searchText) || Boolean(globalSearch);

  const filterResetKey = `${combinedSearch}|${JSON.stringify(filters)}`;
  const stuPag = usePagination(filteredStudents, 10, filterResetKey);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-5">
      <div className="kairo-card p-4 space-y-3 relative z-20">
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, mobile, email..."
              className="kairo-input pl-9 pr-8 w-full"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D] hover:text-[#07152E]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="w-full sm:w-60">
            <CustomSelect
              compact
              searchable
              value={filters.college}
              onChange={(val) => setFilters({ ...filters, college: val })}
              options={[
                { value: '', label: `All Colleges (${students.length})` },
                ...collegeStats.map((c) => ({
                  value: c.name,
                  label: `${c.name} (${c.count})`,
                })),
              ]}
            />
          </div>
          <div className="w-full sm:w-48">
            <CustomSelect
              compact
              searchable={batches.length > 6}
              value={filters.batch_id}
              onChange={(val) => setFilters({ ...filters, batch_id: val })}
              options={[
                { value: '', label: 'All Internships' },
                ...batches.map((b) => ({ value: String(b.id), label: b.name })),
              ]}
            />
          </div>
          <div className="w-full sm:w-44">
            <CustomSelect
              compact
              searchable={domains.length > 6}
              value={filters.domain_id}
              onChange={(val) => setFilters({ ...filters, domain_id: val })}
              options={[
                { value: '', label: 'All Domains' },
                ...domains.map((d) => ({ value: String(d.id), label: d.name })),
              ]}
            />
          </div>
          <div className="w-full sm:w-40">
            <CustomSelect
              compact
              searchable
              value={filters.course}
              onChange={(val) => setFilters({ ...filters, course: val })}
              options={[
                { value: '', label: 'All Courses' },
                ...courseStats.map((c) => ({
                  value: c.name,
                  label: c.count > 0 ? `${c.name} (${c.count})` : c.name,
                })),
              ]}
            />
          </div>
          <div className="w-full sm:w-40">
            <CustomSelect
              compact
              value={filters.internship_type}
              onChange={(val) => setFilters({ ...filters, internship_type: val })}
              options={[
                { value: '', label: 'All Types' },
                { value: 'OJT', label: 'OJT' },
                { value: 'College Internship', label: 'College Internship' },
              ]}
            />
          </div>
          <div className="w-full sm:w-36">
            <CustomSelect
              compact
              value={filters.duration_label}
              onChange={(val) => setFilters({ ...filters, duration_label: val })}
              options={[
                { value: '', label: 'All Durations' },
                ...DURATIONS.map((d) => ({ value: d, label: d })),
              ]}
            />
          </div>
          <div className="w-full sm:w-36">
            <CustomSelect
              compact
              value={filters.status}
              onChange={(val) => setFilters({ ...filters, status: val })}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'active', label: 'Active' },
                { value: 'completed', label: 'Completed' },
                { value: 'disabled', label: 'Disabled' },
                { value: 'rejected', label: 'Rejected' },
              ]}
            />
          </div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#0062E6] border border-blue-600/15 text-xs font-bold">
            Showing {filteredStudents.length} of {students.length}
          </span>
          {hasActiveStudentFilters && (
            <button
              type="button"
              onClick={() => {
                setFilters({
                  batch_id: '',
                  domain_id: '',
                  internship_type: '',
                  duration_label: '',
                  status: '',
                  college: '',
                  course: '',
                });
                setSearchText('');
              }}
              className="text-xs font-bold text-[#0062E6] hover:underline px-2 py-1"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      <div className="kairo-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-blue-600/10">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              { key: '', label: 'All Students', count: students.length, cls: 'bg-[#EFF6FF] text-[#0062E6] border-blue-200' },
              { key: 'pending', label: 'Pending', count: students.filter((x) => x.status === 'pending').length, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
              { key: 'approved', label: 'Approved', count: students.filter((x) => x.status === 'approved').length, cls: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
              { key: 'active', label: 'Active', count: students.filter((x) => x.status === 'active').length, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
              { key: 'completed', label: 'Completed', count: students.filter((x) => x.status === 'completed').length, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
              { key: 'disabled', label: 'Disabled', count: students.filter((x) => x.status === 'disabled').length, cls: 'bg-slate-100 text-slate-600 border-slate-200' },
            ].map((pill) => (
              <button
                key={pill.key || 'all'}
                type="button"
                onClick={() => setFilters({ ...filters, status: pill.key })}
                className={`px-3 py-1 rounded-full font-bold border transition-all ${pill.cls} ${
                  filters.status === pill.key ? 'ring-2 ring-[#0062E6]/35' : 'opacity-85 hover:opacity-100'
                }`}
              >
                {pill.label}: {pill.count}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#475D7D]">Click any student row to open full profile &amp; documents</p>
        </div>
        {/* Mobile Responsive Student Cards */}
        <div className="md:hidden space-y-3">
          {stuPag.pagedItems.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#475D7D]">
              No students match your search or selected filters.
            </p>
          ) : (
            stuPag.pagedItems.map((s) => (
              <div
                key={s.id}
                onClick={() => setDetailStudentId(s.id)}
                className="p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#0062E6] truncate">{s.name}</p>
                    <p className="text-[11px] text-[#475D7D] truncate">{s.mobile} • {s.email}</p>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
                <div className="text-xs space-y-1 text-[#475D7D]">
                  <p className="text-[#07152E] font-medium break-words">
                    {s.college} <span className="text-[#475D7D]">({s.course})</span>
                  </p>
                  <p>
                    <strong className="text-[#0062E6]">{s.domain_name || s.preferred_domain_name}</strong> •{' '}
                    {s.batch_name || (s.requested_batch_name ? `Req: ${s.requested_batch_name}` : 'Unassigned')} •{' '}
                    Att: <strong className="text-[#07152E]">{s.attendance_percent}%</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                  {s.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => openApprove(s)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectModal(s)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-bold"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailStudentId(s.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-600/15 text-[#0062E6] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditModal(s);
                      setEditForm({
                        name: s.name || '',
                        email: s.email || '',
                        mobile: s.mobile || '',
                        status: s.status || 'approved',
                        college: s.college || '',
                        course: s.course || 'B.Tech',
                        year: s.year || 'Final Year',
                        internship_type: s.internship_type || 'College Internship',
                        duration_label: s.duration_label || `${s.duration_months || 6} Months`,
                        domain_id: s.domain_id || s.preferred_domain_id || '',
                        batch_id: s.batch_id || '',
                        start_date: s.start_date || '',
                        end_date: s.end_date || '',
                      });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-600/15 text-[#07152E] text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPwdModal(s);
                      setPwdValue('');
                      setPwdShow(false);
                    }}
                    className="p-1.5 rounded-lg bg-cyan-50 text-[#0062E6]"
                    title="Change Password"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
              <th className="py-3 pr-3 w-10">#</th>
              <th className="py-3 pr-4">Student</th>
              <th className="py-3 pr-4">College / Course</th>
              <th className="py-3 pr-4">Program</th>
              <th className="py-3 pr-4">Domain / Batch</th>
              <th className="py-3 pr-4">Att %</th>
              <th className="py-3 pr-4">Status</th>
              <th className="py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stuPag.pagedItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-10 text-center text-sm text-[#475D7D]">
                  No students match your search or selected filters.
                </td>
              </tr>
            ) : stuPag.pagedItems.map((s, idx) => (
              <tr
                key={s.id}
                onClick={() => setDetailStudentId(s.id)}
                className="hover:bg-[#F4F8FD] cursor-pointer"
              >
                <td className="py-3 pr-3 font-bold text-[#475D7D]">
                  {(stuPag.page - 1) * stuPag.pageSize + idx + 1}
                </td>
                <td className="py-3 pr-4">
                  <p className="font-bold text-[#0062E6] hover:underline">{s.name}</p>
                  <p className="text-xs text-[#475D7D]">{s.email} • {s.mobile}</p>
                </td>
                <td className="py-3 pr-4 text-xs">
                  <p className="font-medium text-[#07152E]">{s.college}</p>
                  <p className="text-[#475D7D]">{s.course} • {s.year}</p>
                </td>
                <td className="py-3 pr-4 text-xs">
                  <p className="font-semibold text-[#07152E]">{s.internship_type}</p>
                  <p className="text-[#475D7D]">{s.duration_label || `${s.duration_months} Months`}</p>
                </td>
                <td className="py-3 pr-4 text-xs">
                  <p className="font-semibold text-[#0062E6]">{s.domain_name || s.preferred_domain_name}</p>
                  <p className="text-[#475D7D]">
                    {s.batch_name || (s.requested_batch_name ? `Req: ${s.requested_batch_name}` : 'Unassigned')}
                  </p>
                </td>
                <td className="py-3 pr-4 font-bold text-[#07152E]">{s.attendance_percent}%</td>
                <td className="py-3 pr-4">
                  <StatusBadge status={s.status} />
                </td>
                <td className="py-3" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDetailStudentId(s.id)}
                      className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                      title="View Full Profile & Documents"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {s.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openApprove(s)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectModal(s)}
                          className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-bold hover:bg-red-100"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditModal(s);
                        setEditForm({
                          name: s.name || '',
                          email: s.email || '',
                          mobile: s.mobile || '',
                          status: s.status || 'approved',
                          college: s.college || '',
                          course: s.course || 'B.Tech',
                          year: s.year || 'Final Year',
                          internship_type: s.internship_type || 'College Internship',
                          duration_label: s.duration_label || `${s.duration_months || 6} Months`,
                          domain_id: s.domain_id || s.preferred_domain_id || '',
                          batch_id: s.batch_id || '',
                          start_date: s.start_date || '',
                          end_date: s.end_date || '',
                        });
                      }}
                      className="p-1.5 rounded-lg bg-[#F4F8FD] text-[#0062E6] hover:bg-[#E8F2FC]"
                      title="Edit Student"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPwdModal(s);
                        setPwdValue('');
                        setPwdShow(false);
                      }}
                      className="p-1.5 rounded-lg bg-cyan-50 text-[#0062E6] hover:bg-cyan-100"
                      title="Change Student Password"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                    {s.status !== 'pending' && s.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const target = s.status === 'disabled' ? 'active' : 'disabled';
                          try {
                            await api.put(`/admin/students/${s.id}/status`, { status: target });
                            toast.success(`${s.name} panel ${target === 'disabled' ? 'disabled' : 'enabled'}`);
                            loadAll();
                          } catch {
                            toast.error('Failed to change panel access');
                          }
                        }}
                        className={`p-1.5 rounded-lg ${
                          s.status === 'disabled'
                            ? 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100'
                            : 'bg-amber-50 text-amber-600 hover:bg-amber-100'
                        }`}
                        title={s.status === 'disabled' ? 'Enable Student Panel' : 'Disable Student Panel'}
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.delete(`/admin/students/${s.id}`);
                          toast.success(`${s.name} moved to Recycle Bin`);
                          loadAll();
                        } catch {
                          toast.error('Failed to delete student');
                        }
                      }}
                      className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                      title="Move to Recycle Bin"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <Pagination
          page={stuPag.page}
          totalPages={stuPag.totalPages}
          totalItems={stuPag.totalItems}
          pageSize={stuPag.pageSize}
          onPageChange={stuPag.setPage}
          onPageSizeChange={stuPag.setPageSize}
        />
      </div>

      {/* Approve Modal */}
      <Modal
        open={Boolean(approveModal)}
        onClose={() => setApproveModal(null)}
        title={`Approve & Allocate Batch: ${approveModal?.name || ''}`}
      >
        <form onSubmit={handleApprove} className="space-y-4">
          <div>
            <label className="kairo-label">Assigned Domain</label>
            <select
              className="kairo-input"
              value={approveForm.domain_id}
              onChange={(e) => setApproveForm({ ...approveForm, domain_id: e.target.value })}
            >
              {domains.filter((d) => d.active).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Allocate Batch</label>
            <select
              className="kairo-input"
              value={approveForm.batch_id}
              onChange={(e) => {
                const nextBatchId = e.target.value;
                const chosen = batches.find((b) => String(b.id) === String(nextBatchId));
                setApproveForm((prev) => ({
                  ...prev,
                  batch_id: nextBatchId,
                  start_date: chosen?.start_date || prev.start_date,
                }));
              }}
            >
              <option value="">— Allocate Later —</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.domain_name} • {b.type})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Start Date</label>
              <input
                type="date"
                className="kairo-input"
                value={approveForm.start_date}
                onChange={(e) => setApproveForm({ ...approveForm, start_date: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Initial Status</label>
              <select
                className="kairo-input"
                value={approveForm.status}
                onChange={(e) => setApproveForm({ ...approveForm, status: e.target.value })}
              >
                <option value="approved">Approved</option>
                <option value="active">Active</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[#07152E]">
            <input
              type="checkbox"
              checked={Boolean(approveForm.auto_assign_offer)}
              onChange={(e) => setApproveForm({ ...approveForm, auto_assign_offer: e.target.checked })}
            />
            Auto-create &amp; assign Offer Letter upon approval
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setApproveModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Approve Student
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectModal)}
        onClose={() => setRejectModal(null)}
        title={`Reject Application: ${rejectModal?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleReject} className="space-y-4">
          <div>
            <label className="kairo-label">Reason (Optional)</label>
            <textarea
              rows={3}
              className="kairo-input"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setRejectModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold">
              Confirm Reject
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Student Modal */}
      <Modal
        open={Boolean(editModal)}
        onClose={() => setEditModal(null)}
        title={`Edit Student: ${editModal?.name || ''}`}
        subtitle="Update personal, academic, internship batch, active domain, and timeline details"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleEditSave} className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="kairo-label">Full Name *</label>
            <input
              type="text"
              required
              className="kairo-input"
              value={editForm.name || ''}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Email Address *</label>
            <input
              type="email"
              required
              className="kairo-input"
              value={editForm.email || ''}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Mobile Number *</label>
            <input
              type="tel"
              required
              maxLength={10}
              className="kairo-input"
              value={editForm.mobile || ''}
              onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value.replace(/\D/g, '') })}
            />
          </div>
          <div>
            <label className="kairo-label">Status</label>
            <select
              className="kairo-input"
              value={editForm.status || 'approved'}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
            >
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="kairo-label">College / Institute</label>
            <input
              type="text"
              className="kairo-input"
              value={editForm.college || ''}
              onChange={(e) => setEditForm({ ...editForm, college: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Course</label>
            <select
              className="kairo-input"
              value={editForm.course || 'B.Tech'}
              onChange={(e) => setEditForm({ ...editForm, course: e.target.value })}
            >
              {editForm.course && !COURSE_OPTIONS.includes(editForm.course) && (
                <option value={editForm.course}>{editForm.course}</option>
              )}
              {COURSE_OPTIONS.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Academic Year</label>
            <select
              className="kairo-input"
              value={editForm.year || 'Final Year'}
              onChange={(e) => setEditForm({ ...editForm, year: e.target.value })}
            >
              {['FY', 'SY', 'TY', 'Final Year', 'Passed out'].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Active Domain</label>
            <select
              className="kairo-input"
              value={editForm.domain_id || ''}
              onChange={(e) => setEditForm({ ...editForm, domain_id: e.target.value })}
            >
              <option value="">Select active domain...</option>
              {domains.filter((d) => Number(d.active) !== 0).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Assigned Internship / Batch</label>
            <select
              className="kairo-input"
              value={editForm.batch_id || ''}
              onChange={(e) => {
                const nextBId = e.target.value;
                const chosen = batches.find((b) => String(b.id) === String(nextBId));
                setEditForm((prev) => ({
                  ...prev,
                  batch_id: nextBId,
                  start_date: chosen?.start_date || prev.start_date,
                  end_date: chosen?.end_date || prev.end_date,
                  internship_type: chosen?.type || prev.internship_type,
                  duration_label: chosen?.duration_label || prev.duration_label,
                }));
              }}
            >
              <option value="">Unassigned</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Internship Type</label>
            <select
              className="kairo-input"
              value={editForm.internship_type || 'College Internship'}
              onChange={(e) => setEditForm({ ...editForm, internship_type: e.target.value })}
            >
              <option value="OJT">OJT</option>
              <option value="College Internship">College Internship</option>
            </select>
          </div>
          <div>
            <label className="kairo-label">Duration</label>
            <select
              className="kairo-input"
              value={editForm.duration_label || '6 Months'}
              onChange={(e) => setEditForm({ ...editForm, duration_label: e.target.value })}
            >
              {['120 Hours', '45 Days', '3 Months', '6 Months'].map((dl) => (
                <option key={dl} value={dl}>{dl}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Start Date</label>
            <input
              type="date"
              className="kairo-input"
              value={editForm.start_date || ''}
              onChange={(e) => setEditForm({ ...editForm, start_date: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">End Date</label>
            <input
              type="date"
              className="kairo-input"
              value={editForm.end_date || ''}
              onChange={(e) => setEditForm({ ...editForm, end_date: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="kairo-label">New Password (Optional — Leave blank to keep unchanged)</label>
            <input
              type="text"
              placeholder="Enter new password (min 6 chars) if resetting"
              className="kairo-input"
              value={editForm.new_password || ''}
              onChange={(e) => setEditForm({ ...editForm, new_password: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Change Student Password Modal */}
      <Modal
        open={Boolean(pwdModal)}
        onClose={() => {
          setPwdModal(null);
          setPwdValue('');
        }}
        title={`Change Student Password: ${pwdModal?.name || ''}`}
        subtitle={pwdModal ? `${pwdModal.email} • ${pwdModal.mobile}` : ''}
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/15 text-xs text-[#475D7D]">
            Set a new portal login password for <strong className="text-[#07152E]">{pwdModal?.name}</strong>.
            The student can immediately sign in using their email or mobile number and this password.
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="kairo-label mb-0">New Password (Min 6 Characters) *</label>
              <button
                type="button"
                onClick={() => {
                  setPwdValue('Student@2026');
                  setPwdShow(true);
                }}
                className="text-[11px] font-bold text-[#0062E6] hover:underline"
              >
                Use Default (Student@2026)
              </button>
            </div>
            <div className="relative">
              <input
                type={pwdShow ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Enter new password"
                className="kairo-input pr-10"
                value={pwdValue}
                onChange={(e) => setPwdValue(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setPwdShow((v) => !v)}
                aria-label={pwdShow ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475D7D]"
              >
                {pwdShow ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setPwdModal(null);
                setPwdValue('');
              }}
              className="kairo-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={pwdSaving} className="kairo-btn-primary">
              <KeyRound className="w-4 h-4" /> {pwdSaving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </Modal>

      <StudentDetailModal
        studentId={detailStudentId}
        mode="admin"
        onClose={() => setDetailStudentId(null)}
        onUpdated={loadAll}
      />
    </div>
  );
}

export function AdminBatchesView() {
  const [batches, setBatches] = useState([]);
  const [domains, setDomains] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [moveOpen, setMoveOpen] = useState(false);
  const [moveForm, setMoveForm] = useState({ student_id: '', batch_id: '' });
  const [openBatchId, setOpenBatchId] = useState(null);
  const [presentyBatch, setPresentyBatch] = useState(null);

  const [form, setForm] = useState({
    name: '',
    domain_id: '',
    domain_ids: [],
    type: 'OJT',
    duration_label: '6 Months',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    teacher_id: '',
    teacher_ids: [],
    registration_open: true,
    default_fee: '',
    description: '',
    status: 'active',
  });

  const loadAll = async () => {
    try {
      const [bRes, dRes, tRes, sRes] = await Promise.all([
        api.get('/admin/batches'),
        api.get('/admin/domains?active_only=1'),
        api.get('/admin/teachers'),
        api.get('/admin/students'),
      ]);
      setBatches(bRes.data.batches || []);
      const dList = dRes.data.domains || [];
      setDomains(dList);
      setTeachers(tRes.data.teachers || []);
      setStudents(sRes.data.students || []);
      if (dList.length && (!form.domain_ids || form.domain_ids.length === 0)) {
        setForm((p) => ({
          ...p,
          domain_id: String(dList[0].id),
          domain_ids: [dList[0].id],
        }));
      }
    } catch {
      toast.error('Failed to load batches');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.domain_ids?.length && !form.domain_id) {
      return toast.error('Please select at least 1 domain for this internship');
    }
    try {
      const payload = {
        ...form,
        domain_ids: form.domain_ids?.length ? form.domain_ids : [Number(form.domain_id)],
        domain_id: form.domain_ids?.[0] || Number(form.domain_id),
      };
      if (editing) {
        await api.put(`/admin/batches/${editing.id}`, payload);
        toast.success('Internship updated!');
      } else {
        await api.post('/admin/batches', payload);
        toast.success('Internship created!');
      }
      setModalOpen(false);
      setEditing(null);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save internship');
    }
  };

  const handleMove = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/batches/move-student', moveForm);
      toast.success('Student moved to batch!');
      setMoveOpen(false);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Move failed');
    }
  };

  const batchPag = usePagination(batches, 9);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">Internships Management</h2>
          <p className="text-xs text-[#475D7D]">
            Open any internship to view its students &amp; teaching calendar, or click Start Presenty directly
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMoveOpen(true)} className="kairo-btn-secondary text-xs sm:text-sm">
            Move Student
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              const firstDom = domains.find((d) => d.active) || domains[0];
              setForm({
                name: '',
                domain_id: firstDom ? String(firstDom.id) : '',
                domain_ids: firstDom ? [firstDom.id] : [],
                type: 'OJT',
                duration_label: '6 Months',
                start_date: new Date().toISOString().slice(0, 10),
                end_date: '',
                teacher_id: '',
                teacher_ids: [],
                registration_open: true,
                description: '',
                status: 'active',
              });
              setModalOpen(true);
            }}
            className="kairo-btn-primary text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" /> Create Internship
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {batchPag.pagedItems.map((b) => (
          <div key={b.id} className="kairo-card p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setOpenBatchId(b.id)}
                  className="font-display font-bold text-base text-[#0062E6] hover:underline text-left"
                >
                  {b.name}
                </button>
                <div className="flex items-center gap-1.5">
                  {b.live_session_id && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" /> LIVE
                    </span>
                  )}
                  <StatusBadge status={b.status} />
                </div>
              </div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {(b.domains?.length ? b.domains : b.domain_name ? [{ id: b.domain_id, name: b.domain_name }] : []).map((d) => (
                  <span
                    key={d.id}
                    className="inline-block px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#0062E6] border border-[#0062E6]/15 text-[11px] font-semibold"
                  >
                    {d.name}
                  </span>
                ))}
              </div>
              <div className="mt-3 space-y-1 text-xs text-[#475D7D]">
                <p>Type: <strong className="text-[#07152E]">{b.type} ({b.duration_label || `${b.duration_months} Months`})</strong></p>
                <p>Dates: <strong className="text-[#07152E]">{b.start_date} → {b.end_date}</strong></p>
                <p>Mentors: <strong className="text-[#07152E]">{b.teacher_names || b.teacher_name || 'Unassigned'}</strong></p>
                <p>
                  Internship Fee:{' '}
                  {Number(b.original_fee || 0) > Number(b.default_fee || 0) && (
                    <span className="line-through text-slate-400 mr-1.5">
                      ₹{Number(b.original_fee || 0).toLocaleString('en-IN')}
                    </span>
                  )}
                  <strong className="text-[#0062E6]">
                    ₹{Number(b.default_fee || 0).toLocaleString('en-IN')}
                  </strong>
                </p>
                <p>
                  Students: <strong className="text-[#07152E]">{b.student_count}</strong> •{' '}
                  <span
                    className={`font-bold px-2 py-0.5 rounded-full text-[10px] ${
                      b.registration_open ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Reg: {b.registration_open ? 'Open' : 'Closed'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-blue-600/10">
              <button
                type="button"
                onClick={() => setPresentyBatch(b)}
                className="kairo-btn-primary text-xs py-1.5 px-3 flex-1"
              >
                <Power className="w-3.5 h-3.5" /> Start Presenty
              </button>
              <button
                type="button"
                onClick={() => setOpenBatchId(b.id)}
                className="kairo-btn-secondary text-xs py-1.5 px-3"
              >
                <Eye className="w-3.5 h-3.5 text-[#0062E6]" /> Open
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(b);
                  const dIds = b.domain_ids?.length ? b.domain_ids : b.domain_id ? [b.domain_id] : [];
                  const tIds = b.teacher_ids?.length ? b.teacher_ids : b.teacher_id ? [b.teacher_id] : [];
                  setForm({
                    name: b.name,
                    domain_id: String(dIds[0] || b.domain_id || ''),
                    domain_ids: dIds,
                    type: b.type,
                    duration_label: b.duration_label || `${b.duration_months} Months`,
                    start_date: b.start_date,
                    end_date: b.end_date || '',
                    teacher_id: tIds[0] ? String(tIds[0]) : '',
                    teacher_ids: tIds,
                    registration_open: Boolean(b.registration_open),
                    original_fee: b.original_fee !== undefined && b.original_fee !== null ? String(b.original_fee) : '',
                    default_fee: b.default_fee !== undefined && b.default_fee !== null ? String(b.default_fee) : '',
                    description: b.description || '',
                    status: b.status,
                  });
                  setModalOpen(true);
                }}
                className="kairo-btn-secondary text-xs py-1.5 px-3"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.delete(`/admin/batches/${b.id}`);
                    toast.success(`${b.name} moved to Recycle Bin`);
                    loadAll();
                  } catch {
                    toast.error('Failed to delete internship');
                  }
                }}
                className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                title="Move Internship to Recycle Bin"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="kairo-card px-5 py-2">
        <Pagination
          page={batchPag.page}
          totalPages={batchPag.totalPages}
          totalItems={batchPag.totalItems}
          pageSize={batchPag.pageSize}
          onPageChange={batchPag.setPage}
          onPageSizeChange={batchPag.setPageSize}
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Internship: ${editing.name}` : 'Create New Internship'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="kairo-label">Internship / Cohort Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. FSD-2026-B3"
              className="kairo-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">
              Allowed Domains * ({form.domain_ids?.length || 0} selected — students pick 1 during registration)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              {domains.filter((d) => d.active).map((d) => {
                const checked = (form.domain_ids || []).includes(d.id);
                return (
                  <label
                    key={d.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer border transition-all ${
                      checked
                        ? 'bg-[#EFF6FF] border-[#0062E6] text-[#07152E] font-semibold'
                        : 'bg-white border-transparent text-[#475D7D]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const nextIds = e.target.checked
                          ? [...(form.domain_ids || []), d.id]
                          : (form.domain_ids || []).filter((id) => id !== d.id);
                        setForm({
                          ...form,
                          domain_ids: nextIds,
                          domain_id: nextIds[0] ? String(nextIds[0]) : '',
                        });
                      }}
                    />
                    <span className="truncate">{d.name}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div>
            <label className="kairo-label">
              Assign Mentors / Teachers ({form.teacher_ids?.length || 0} selected — multiple mentors supported)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-32 overflow-y-auto p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              {teachers.filter((t) => t.status === 'active').length === 0 ? (
                <p className="text-xs text-[#475D7D] col-span-2 py-1">No active teachers yet.</p>
              ) : (
                teachers.filter((t) => t.status === 'active').map((t) => {
                  const checked = (form.teacher_ids || []).includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer border transition-all ${
                        checked
                          ? 'bg-[#EFF6FF] border-[#0062E6] text-[#07152E] font-semibold'
                          : 'bg-white border-transparent text-[#475D7D]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const nextIds = e.target.checked
                            ? [...(form.teacher_ids || []), t.id]
                            : (form.teacher_ids || []).filter((id) => id !== t.id);
                          setForm({
                            ...form,
                            teacher_ids: nextIds,
                            teacher_id: nextIds[0] ? String(nextIds[0]) : '',
                          });
                        }}
                      />
                      <span className="truncate">{t.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Program Fee MRP (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 4999"
                className="kairo-input"
                value={form.original_fee ?? ''}
                onChange={(e) => setForm({ ...form, original_fee: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Offer / Payable Fee (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 2999"
                className="kairo-input"
                value={form.default_fee ?? ''}
                onChange={(e) => setForm({ ...form, default_fee: e.target.value })}
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Type *</label>
              <select
                className="kairo-input"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
              >
                <option value="OJT">OJT</option>
                <option value="College Internship">College Internship</option>
              </select>
            </div>
            <div>
              <label className="kairo-label">Duration *</label>
              <select
                className="kairo-input"
                value={form.duration_label}
                onChange={(e) => setForm({ ...form, duration_label: e.target.value })}
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="kairo-label">Start Date *</label>
              <input
                type="date"
                required
                className="kairo-input"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">End Date (Auto or Custom)</label>
              <input
                type="date"
                className="kairo-input"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Status</label>
              <select
                className="kairo-input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="upcoming">Upcoming</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[#07152E]">
            <input
              type="checkbox"
              checked={Boolean(form.registration_open)}
              onChange={(e) => setForm({ ...form, registration_open: e.target.checked })}
            />
            Open this batch in Student Registration dropdown
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              {editing ? 'Update Batch' : 'Create Batch'}
            </button>
          </div>
        </form>
      </Modal>

      <BatchWorkspaceModal
        batchId={openBatchId}
        mode="admin"
        onClose={() => setOpenBatchId(null)}
        onUpdated={loadAll}
      />

      <StartPresentyModal
        batch={presentyBatch}
        onClose={() => setPresentyBatch(null)}
        onStarted={loadAll}
      />

      <Modal open={moveOpen} onClose={() => setMoveOpen(false)} title="Move Student to Another Batch">
        <form onSubmit={handleMove} className="space-y-4">
          <div>
            <label className="kairo-label">Select Student *</label>
            <select
              required
              className="kairo-input"
              value={moveForm.student_id}
              onChange={(e) => setMoveForm({ ...moveForm, student_id: e.target.value })}
            >
              <option value="">— Select Student —</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.batch_name || 'Unassigned'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="kairo-label">Target Batch *</label>
            <select
              required
              className="kairo-input"
              value={moveForm.batch_id}
              onChange={(e) => setMoveForm({ ...moveForm, batch_id: e.target.value })}
            >
              <option value="">— Select Batch —</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.domain_name})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMoveOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Move Student
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminDomainsAndMentorsView() {
  const [domains, setDomains] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [domForm, setDomForm] = useState({ name: '', description: '' });
  const [tForm, setTForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    designation: 'Technical Mentor',
    department: 'Engineering & Training',
    batch_ids: [],
    permissions: {
      can_create_batch: true,
      can_assign_letters: true,
      can_manage_tasks: true,
      can_manage_attendance: true,
      can_manage_demos: true,
      can_export_reports: true,
      can_manage_fees: false,
    },
  });
  const [permModal, setPermModal] = useState(null);
  const [permEdit, setPermEdit] = useState({});
  const [batchEdit, setBatchEdit] = useState([]);

  const loadAll = async () => {
    try {
      const [dRes, tRes, bRes] = await Promise.all([
        api.get('/admin/domains'),
        api.get('/admin/teachers'),
        api.get('/admin/batches'),
      ]);
      setDomains(dRes.data.domains || []);
      setTeachers(tRes.data.teachers || []);
      setBatches(bRes.data.batches || []);
    } catch {
      toast.error('Failed to load master data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const addDomain = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/domains', domForm);
      toast.success('Domain added');
      setDomForm({ name: '', description: '' });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add domain');
    }
  };

  const toggleDomain = async (d) => {
    try {
      await api.put(`/admin/domains/${d.id}`, { active: !d.active });
      toast.success(`Domain ${d.active ? 'disabled' : 'enabled'}`);
      loadAll();
    } catch {
      toast.error('Failed to update domain');
    }
  };

  const addTeacher = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/teachers', tForm);
      toast.success('Teacher account created & assigned to internships');
      setTForm({
        name: '',
        email: '',
        mobile: '',
        password: '',
        designation: 'Technical Mentor',
        department: 'Engineering & Training',
        batch_ids: [],
        permissions: {
          can_create_batch: true,
          can_assign_letters: true,
          can_manage_tasks: true,
          can_manage_attendance: true,
          can_manage_demos: true,
          can_export_reports: true,
          can_manage_fees: false,
        },
      });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to add teacher');
    }
  };

  const savePermissions = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/admin/teachers/${permModal.id}/permissions`, {
        permissions: permEdit,
        batch_ids: batchEdit,
      });
      toast.success('Teacher permissions & internship assignments updated!');
      setPermModal(null);
      loadAll();
    } catch {
      toast.error('Failed to update permissions');
    }
  };

  const toggleTeacher = async (t) => {
    const next = t.status === 'active' ? 'disabled' : 'active';
    try {
      await api.put(`/admin/teachers/${t.id}/status`, { status: next });
      toast.success(`Mentor ${next}`);
      loadAll();
    } catch {
      toast.error('Failed to update mentor');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Domains Master */}
      <div className="kairo-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">Internship Domains Master</h2>
            <p className="text-xs text-[#475D7D]">Add or toggle active tracks available during registration</p>
          </div>
          <form onSubmit={addDomain} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              placeholder="New domain name..."
              className="kairo-input w-56"
              value={domForm.name}
              onChange={(e) => setDomForm({ ...domForm, name: e.target.value })}
            />
            <button type="submit" className="kairo-btn-primary text-xs">
              <Plus className="w-4 h-4" /> Add Domain
            </button>
          </form>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {domains.map((d) => (
            <div
              key={d.id}
              className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="font-bold text-sm text-[#07152E] truncate">{d.name}</p>
                <p className="text-xs text-[#475D7D]">
                  {d.student_count} students • {d.batch_count} batches
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleDomain(d)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                  d.active
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {d.active ? 'Active' : 'Disabled'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api.delete(`/admin/domains/${d.id}`);
                    toast.success('Domain moved to Recycle Bin');
                    loadAll();
                  } catch {
                    toast.error('Failed to delete domain');
                  }
                }}
                className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 shrink-0"
                title="Move Domain to Recycle Bin"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Teachers & Granular Permissions */}
      <div className="kairo-card p-6 space-y-5">
        <div>
          <h3 className="text-lg font-display font-bold text-[#07152E]">Teachers / Mentors &amp; Permissions</h3>
          <p className="text-xs text-[#475D7D]">
            Create teacher accounts and configure exactly what actions they can perform (creating batches, assigning letters, etc.)
          </p>
        </div>

        <form onSubmit={addTeacher} className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              required
              placeholder="Full Name"
              className="kairo-input"
              value={tForm.name}
              onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
            />
            <input
              type="email"
              required
              placeholder="Email"
              className="kairo-input"
              value={tForm.email}
              onChange={(e) => setTForm({ ...tForm, email: e.target.value })}
            />
            <input
              type="tel"
              required
              maxLength={10}
              placeholder="10-digit Mobile"
              className="kairo-input"
              value={tForm.mobile}
              onChange={(e) => setTForm({ ...tForm, mobile: e.target.value.replace(/\D/g, '') })}
            />
            <input
              type="text"
              placeholder="Designation"
              className="kairo-input"
              value={tForm.designation}
              onChange={(e) => setTForm({ ...tForm, designation: e.target.value })}
            />
            <input
              type="text"
              placeholder="Department"
              className="kairo-input"
              value={tForm.department}
              onChange={(e) => setTForm({ ...tForm, department: e.target.value })}
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8)"
              className="kairo-input"
              value={tForm.password}
              onChange={(e) => setTForm({ ...tForm, password: e.target.value })}
            />
          </div>

          {batches.length > 0 && (
            <div className="pt-2 border-t border-blue-600/10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <p className="text-[11px] font-bold uppercase text-[#475D7D]">
                  Internship Access — Select which internship(s) this teacher can manage ({tForm.batch_ids?.length || 0} selected)
                </p>
                <div className="flex gap-2 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setTForm({ ...tForm, batch_ids: batches.map((b) => b.id) })}
                    className="text-[#0062E6] hover:underline"
                  >
                    Select All ({batches.length})
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setTForm({ ...tForm, batch_ids: [] })}
                    className="text-[#475D7D] hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {batches.map((b) => {
                  const checked = (tForm.batch_ids || []).includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border transition-all ${
                        checked
                          ? 'bg-[#0062E6] text-white border-[#0062E6] shadow-xs'
                          : 'bg-white text-[#07152E] border-blue-600/15 hover:bg-blue-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...(tForm.batch_ids || []), b.id]
                            : (tForm.batch_ids || []).filter((id) => id !== b.id);
                          setTForm({ ...tForm, batch_ids: next });
                        }}
                      />
                      <span>{b.name}</span>
                      <span className={`text-[10px] ${checked ? 'text-blue-100' : 'text-[#475D7D]'}`}>
                        ({b.student_count || 0})
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-blue-600/10">
            <div className="flex flex-wrap gap-3">
              {PERMISSION_LABELS.map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07152E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(tForm.permissions[key])}
                    onChange={(e) =>
                      setTForm({
                        ...tForm,
                        permissions: { ...tForm.permissions, [key]: e.target.checked },
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
            <button type="submit" className="kairo-btn-primary text-xs">
              <UserPlus className="w-4 h-4" /> Create Teacher
            </button>
          </div>
        </form>

        <div className="grid md:grid-cols-2 gap-3">
          {teachers.map((t) => (
            <div
              key={t.id}
              className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-sm text-[#07152E]">{t.name}</p>
                  <p className="text-xs text-[#475D7D]">
                    {t.designation || 'Mentor'} • {t.email} • {t.batch_count} internship{t.batch_count === 1 ? '' : 's'}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {t.assigned_batches?.length ? (
                      t.assigned_batches.map((b) => (
                        <span
                          key={b.id}
                          className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#0062E6] border border-blue-600/15"
                        >
                          {b.name}
                        </span>
                      ))
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        No internship assigned yet — click Edit to assign
                      </span>
                    )}
                  </div>
                </div>
                <StatusBadge status={t.status} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PERMISSION_LABELS.map(([key, label]) => (
                  <span
                    key={key}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      t.permissions?.[key]
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-400 line-through'
                    }`}
                  >
                    {label}
                  </span>
                ))}
              </div>
              <div className="flex gap-2 pt-2 border-t border-blue-600/10">
                <button
                  type="button"
                  onClick={() => {
                    setPermModal(t);
                    setPermEdit(t.permissions || {});
                    setBatchEdit(t.batch_ids || []);
                  }}
                  className="kairo-btn-secondary text-xs py-1.5 px-3"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#0062E6]" /> Internships &amp; Permissions
                </button>
                <button
                  type="button"
                  onClick={() => toggleTeacher(t)}
                  className="kairo-btn-secondary text-xs py-1.5 px-3"
                >
                  {t.status === 'active' ? 'Disable' : 'Enable'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.delete(`/admin/teachers/${t.id}`);
                      toast.success(`${t.name} moved to Recycle Bin`);
                      loadAll();
                    } catch {
                      toast.error('Failed to delete teacher');
                    }
                  }}
                  className="ml-auto p-1.5 rounded-xl bg-red-50 text-red-500 hover:bg-red-100"
                  title="Move Teacher to Recycle Bin"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={Boolean(permModal)}
        onClose={() => setPermModal(null)}
        title={`Configure Internships & Permissions: ${permModal?.name || ''}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={savePermissions} className="space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <p className="kairo-label mb-0">Assigned Internships ({batchEdit.length} of {batches.length} selected)</p>
              {batches.length > 0 && (
                <div className="flex gap-2 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setBatchEdit(batches.map((b) => b.id))}
                    className="text-[#0062E6] hover:underline"
                  >
                    Select All
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => setBatchEdit([])}
                    className="text-[#475D7D] hover:underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
            {batches.length === 0 ? (
              <p className="text-xs text-[#475D7D]">No internships created yet.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
                {batches.map((b) => {
                  const checked = batchEdit.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer border transition-all ${
                        checked
                          ? 'bg-[#EFF6FF] border-[#0062E6] text-[#07152E] font-bold'
                          : 'bg-white border-transparent text-[#475D7D]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setBatchEdit((prev) =>
                            e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                          )
                        }
                      />
                      <span className="truncate">{b.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <div className="space-y-2">
            <p className="kairo-label">Portal Permissions</p>
            {PERMISSION_LABELS.map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 text-xs font-semibold text-[#07152E] cursor-pointer"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(permEdit[key])}
                  onChange={(e) => setPermEdit({ ...permEdit, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPermModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Save Assignments &amp; Permissions
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminLettersView({ globalSearch = '' }) {
  const [students, setStudents] = useState([]);
  const [register, setRegister] = useState([]);
  const [batches, setBatches] = useState([]);
  const [domains, setDomains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkType, setBulkType] = useState('offer');
  const [filterBatch, setFilterBatch] = useState('');
  const [filterDomain, setFilterDomain] = useState('');
  const [stuStatusFilter, setStuStatusFilter] = useState('');
  const [stuSearch, setStuSearch] = useState('');
  const [regSearch, setRegSearch] = useState('');
  const [regFilterType, setRegFilterType] = useState('');
  const [singleAssignModal, setSingleAssignModal] = useState(null);
  const [singleLetterType, setSingleLetterType] = useState('offer');
  const [manualPrintMode, setManualPrintMode] = useState(false);
  const [assignAlert, setAssignAlert] = useState(null);
  const [letterPreview, setLetterPreview] = useState({ open: false, title: '', subtitle: '', url: '', loading: false, error: '', studentId: null, type: '' });

  const openViewLetter = async (studentId, lType, studentName, subtitle = '', overrideManual = null) => {
    const useManual = overrideManual !== null ? overrideManual : manualPrintMode;
    const labelMap = { offer: 'Offer Letter', joining: 'Joining Letter', completion: 'Completion Certificate' };
    setLetterPreview({
      open: true,
      title: `${labelMap[lType] || 'Official Letter'} — ${studentName || ''}`,
      subtitle,
      url: '',
      loading: true,
      error: '',
      studentId,
      type: lType,
    });
    try {
      const url = await fetchPdfBlobUrl(`/letters/${studentId}/${lType}?format=pdf&preview=1${useManual ? '&manual=1' : ''}`);
      setLetterPreview((p) => ({ ...p, url, loading: false }));
    } catch (err) {
      setLetterPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not load letter preview',
      }));
    }
  };

  const loadAll = async () => {
    try {
      const [sRes, rRes, bRes, dRes] = await Promise.all([
        api.get('/admin/students', {
          params: { batch_id: filterBatch || undefined, domain_id: filterDomain || undefined },
        }),
        api.get('/letters/register', { params: { type: regFilterType || undefined } }),
        api.get('/admin/batches'),
        api.get('/admin/domains?active_only=1'),
      ]);
      setStudents(sRes.data.students || []);
      setRegister(rRes.data.letters || []);
      setBatches(bRes.data.batches || []);
      setDomains(dRes.data.domains || []);
    } catch {
      toast.error('Failed to load letter engine');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterBatch, filterDomain, regFilterType]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkAssign = async (singleStudentId = null, singleType = null) => {
    setAssignAlert(null);
    try {
      const targetType = singleType || bulkType;
      const res = await api.post('/letters/assign', {
        student_id: singleStudentId || undefined,
        student_ids: singleStudentId ? undefined : selectedIds,
        batch_id: singleStudentId ? undefined : filterBatch || undefined,
        domain_id: singleStudentId ? undefined : filterDomain || undefined,
        type: targetType,
      });
      const skipNote = res.data.skipped?.length
        ? ` (${res.data.skipped.length} skipped: ${res.data.skipped[0].reason})`
        : '';
      setAssignAlert({ type: 'success', text: `${res.data.message}${skipNote}` });
      toast.success(res.data.message);
      if (res.data.skipped?.length) {
        toast(`${res.data.skipped.length} student(s) skipped: ${res.data.skipped[0].reason}`, {
          icon: 'ℹ️',
        });
      }
      if (!singleStudentId) setSelectedIds([]);
      loadAll();
    } catch (err) {
      const errMsg = err.response?.data?.error || 'Could not assign letters';
      setAssignAlert({ type: 'error', text: errMsg });
      toast.error(errMsg);
    }
  };

  const toggleStudentAccess = async (letter) => {
    try {
      await api.put(`/letters/${letter.id}/assignment`, {
        assigned_to_student: !letter.assigned_to_student,
      });
      toast.success(letter.assigned_to_student ? 'Hidden from student' : 'Assigned to student');
      loadAll();
    } catch {
      toast.error('Failed to update access');
    }
  };

  const handleRemoveLetter = async (letter, studentName = '') => {
    const label = (letter.type || 'letter').toUpperCase();
    const ok = window.confirm(
      `Remove assigned ${label} (${letter.ref_no})${studentName ? ` for ${studentName}` : ''}? It will be hidden from the student and moved to Recycle Bin.`
    );
    if (!ok) return;
    try {
      const res = await api.delete(`/letters/${letter.id}`);
      const msg = res.data?.message || `${label} removed and moved to Recycle Bin`;
      setAssignAlert({ type: 'success', text: msg });
      toast.success(msg);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not remove assigned letter');
    }
  };

  const handleBulkZip = async (forceManual = null) => {
    const useManual = forceManual !== null ? forceManual : manualPrintMode;
    try {
      await downloadFile(
        '/letters/bulk-zip',
        `KairoEdge_${bulkType}${useManual ? '_NoStampSign' : '_WithStampSign'}_Bulk.zip`,
        'POST',
        {
          student_ids: selectedIds,
          batch_id: filterBatch || undefined,
          domain_id: filterDomain || undefined,
          type: bulkType,
          manual: useManual,
        }
      );
      toast.success(
        `Bulk ZIP (${useManual ? 'Without Stamp & Sign' : 'With Stamp & Sign'}) generated!`
      );
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Bulk ZIP generation failed');
    }
  };

  const handleSingleDownload = async (student, type, format, forceManual = null) => {
    const useManual = forceManual !== null ? forceManual : manualPrintMode;
    try {
      await downloadFile(
        `/letters/${student.id}/${type}?format=${format}${useManual ? '&manual=1' : ''}`,
        `${student.name.replace(/\s+/g, '_')}_${type}${useManual ? '_Manual' : ''}.${format}`
      );
      toast.success(`Generated ${type.toUpperCase()} (${useManual ? 'Manual Print' : 'With Stamp & Sign'})`);
      loadAll();
    } catch (err) {
      // blob error decoding
      if (err.response?.data instanceof Blob) {
        const text = await err.response.data.text();
        try {
          const parsed = JSON.parse(text);
          toast.error(parsed.error || 'Could not generate letter');
          return;
        } catch {
          // ignore
        }
      }
      toast.error(err.response?.data?.error || 'Could not generate letter');
    }
  };

  const handleQuickApproveOrComplete = async (student, targetStatus) => {
    try {
      await api.put(`/admin/students/${student.id}`, { status: targetStatus });
      toast.success(`${student.name} marked ${targetStatus}`);
      await loadAll();
      setSingleAssignModal((prev) => (prev ? { ...prev, status: targetStatus } : null));
    } catch {
      toast.error('Could not update student status');
    }
  };

  const effectiveStuSearch = (stuSearch || globalSearch || '').trim().toLowerCase();
  const effectiveStuDigits = effectiveStuSearch.replace(/\D/g, '');
  const filteredLetterStudents = useMemo(() => {
    return students.filter((s) => {
      if (stuStatusFilter && s.status !== stuStatusFilter) return false;
      if (!effectiveStuSearch) return true;
      const hay = [
        s.name,
        s.email,
        s.mobile,
        s.college,
        s.domain_name,
        s.batch_name,
        s.letters?.offer?.ref_no,
        s.letters?.joining?.ref_no,
        s.letters?.completion?.ref_no,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(effectiveStuSearch) || (effectiveStuDigits && String(s.mobile || '').includes(effectiveStuDigits));
    });
  }, [students, stuStatusFilter, effectiveStuSearch, effectiveStuDigits]);

  const effectiveRegSearch = (regSearch || globalSearch || '').trim().toLowerCase();
  const effectiveRegDigits = effectiveRegSearch.replace(/\D/g, '');
  const filteredRegister = useMemo(() => {
    if (!effectiveRegSearch) return register;
    return register.filter((l) => {
      const hay = [l.ref_no, l.type, l.student_name, l.student_email, l.student_mobile, l.domain_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(effectiveRegSearch) || (effectiveRegDigits && String(l.student_mobile || '').includes(effectiveRegDigits));
    });
  }, [register, effectiveRegSearch, effectiveRegDigits]);

  const stuPag = usePagination(filteredLetterStudents, 10, `${filterBatch}|${filterDomain}|${stuStatusFilter}|${effectiveStuSearch}`);
  const regPag = usePagination(filteredRegister, 10, `${regFilterType}|${effectiveRegSearch}`);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {/* Batch / Filter Letter Engine */}
      <div className="kairo-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">
              Letter Assignment &amp; Bulk Generator
            </h2>
            <p className="text-xs text-[#475D7D]">
              Assign letters individually, to selected students, or to an entire batch on official KairoEdge letterhead
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              className="kairo-input w-full sm:w-auto"
              value={bulkType}
              onChange={(e) => setBulkType(e.target.value)}
            >
              <option value="offer">Offer Letter</option>
              <option value="joining">Joining Letter</option>
              <option value="completion">Completion Certificate</option>
            </select>
            <button
              type="button"
              onClick={() => handleBulkAssign()}
              disabled={!filterBatch && !filterDomain && selectedIds.length === 0}
              title="Select a Batch/Domain filter or tick students below"
              className="kairo-btn-primary text-xs"
            >
              <Send className="w-4 h-4" />
              {filterBatch ? 'Assign to Entire Batch' : filterDomain ? 'Assign to Domain' : 'Assign All'}
            </button>
            <button
              type="button"
              onClick={() => handleBulkZip(false)}
              className="kairo-btn-secondary text-xs"
              title="Download Bulk ZIP with KairoEdge stamp & director signatures"
            >
              <Archive className="w-4 h-4 text-[#0062E6]" />
              ZIP (With Stamp &amp; Sign)
            </button>
            <button
              type="button"
              onClick={() => handleBulkZip(true)}
              className="kairo-btn-secondary text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
              title="Download clean Bulk ZIP without stamp & signatures for manual signing"
            >
              <Archive className="w-4 h-4 text-amber-600" />
              ZIP (Without Stamp/Sign)
            </button>
          </div>
        </div>

        {assignAlert && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-3 border ${
              assignAlert.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span>{assignAlert.text}</span>
            <button type="button" onClick={() => setAssignAlert(null)} className="underline shrink-0">
              Dismiss
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search student name, mobile, college..."
                className="kairo-input pl-9 pr-8 w-full"
                value={stuSearch}
                onChange={(e) => setStuSearch(e.target.value)}
              />
              {stuSearch && (
                <button
                  type="button"
                  onClick={() => setStuSearch('')}
                  aria-label="Clear student search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D] hover:text-[#07152E]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              className="kairo-input w-full sm:w-auto"
              value={filterBatch}
              onChange={(e) => setFilterBatch(e.target.value)}
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.type})
                </option>
              ))}
            </select>
            <select
              className="kairo-input w-full sm:w-auto"
              value={filterDomain}
              onChange={(e) => setFilterDomain(e.target.value)}
            >
              <option value="">All Domains</option>
              {domains.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              className="kairo-input w-full sm:w-auto"
              value={stuStatusFilter}
              onChange={(e) => setStuStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
            </select>
          </div>
          <div className="inline-flex rounded-xl bg-[#F4F8FD] p-1 border border-blue-600/10">
            <button
              type="button"
              onClick={() => setManualPrintMode(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                !manualPrintMode ? 'bg-[#0062E6] text-white shadow-xs' : 'text-[#475D7D] hover:text-[#07152E]'
              }`}
            >
              With Stamp &amp; Sign
            </button>
            <button
              type="button"
              onClick={() => setManualPrintMode(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                manualPrintMode ? 'bg-amber-600 text-white shadow-xs' : 'text-[#475D7D] hover:text-[#07152E]'
              }`}
            >
              Manual (No Stamp/Sign)
            </button>
          </div>
        </div>

        {/* Dedicated Selected-Students Action Bar (appears when students are selected) */}
        {selectedIds.length > 0 && (
          <div className="p-3.5 rounded-2xl bg-[#EFF6FF] border-2 border-[#0062E6]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#0062E6] text-white text-xs font-bold">
                {selectedIds.length} Selected
              </span>
              <span className="text-xs font-semibold text-[#07152E]">
                Assign or download letters for the selected student(s):
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="kairo-input w-auto bg-white py-1.5 text-xs"
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value)}
              >
                <option value="offer">Offer Letter</option>
                <option value="joining">Joining Letter</option>
                <option value="completion">Completion Certificate</option>
              </select>
              <button
                type="button"
                onClick={() => handleBulkAssign()}
                className="kairo-btn-primary text-xs py-2"
              >
                <Send className="w-3.5 h-3.5" /> Assign to Selected ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => handleBulkZip(false)}
                className="kairo-btn-secondary text-xs py-2"
              >
                <Archive className="w-3.5 h-3.5 text-[#0062E6]" /> ZIP (With Stamp &amp; Sign)
              </button>
              <button
                type="button"
                onClick={() => handleBulkZip(true)}
                className="kairo-btn-secondary text-xs py-2 border-amber-300 text-amber-800 hover:bg-amber-50"
              >
                <Archive className="w-3.5 h-3.5 text-amber-600" /> ZIP (Without Stamp/Sign)
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-bold text-[#475D7D] hover:text-[#07152E] px-2"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                <th className="py-2.5 pr-3">
                  <input
                    type="checkbox"
                    checked={
                      filteredLetterStudents.length > 0 &&
                      filteredLetterStudents.every((s) => selectedIds.includes(s.id))
                    }
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filteredLetterStudents.map((s) => s.id) : [])
                    }
                  />
                </th>
                <th className="py-2.5 pr-4">Student</th>
                <th className="py-2.5 pr-4">Batch / Domain</th>
                <th
                  className="py-2.5 pr-4 whitespace-nowrap"
                  title="Student enrollment status and cumulative attendance % (75%+ needed for Completion Certificate)"
                >
                  Student Status / Att %
                </th>
                <th className="py-2.5 pr-4">Assigned Letters</th>
                <th className="py-2.5">Single Assign</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stuPag.pagedItems.map((s) => (
                <tr key={s.id} className="hover:bg-[#F4F8FD]/60">
                  <td className="py-3 pr-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggleSelect(s.id)}
                    />
                  </td>
                  <td className="py-3 pr-4">
                    <p className="font-bold text-[#07152E]">{s.name}</p>
                    <p className="text-xs text-[#475D7D]">{s.college}</p>
                  </td>
                  <td className="py-3 pr-4 text-xs">
                    <p className="font-semibold text-[#0062E6]">{s.batch_name || '—'}</p>
                    <p className="text-[#475D7D]">{s.domain_name}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={s.status} />
                      <span className="text-xs font-bold text-[#07152E]">{s.attendance_percent}%</span>
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex flex-wrap gap-1.5">
                      {['offer', 'joining', 'completion'].map((lType) => {
                        const letter = s.letters?.[lType];
                        if (!letter?.assigned_to_student) return null;
                        return (
                          <span
                            key={lType}
                            className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                openViewLetter(
                                  s.id,
                                  lType,
                                  s.name,
                                  `${s.domain_name || ''} • ${letter.ref_no}`
                                )
                              }
                              title={`View ${lType} PDF (${letter.ref_no})`}
                              className="inline-flex items-center gap-1 pl-2 pr-1.5 py-0.5 hover:bg-emerald-100"
                            >
                              <Eye className="w-3 h-3" /> {lType.toUpperCase()}
                            </button>
                            {letter.id && (
                              <button
                                type="button"
                                onClick={() => handleRemoveLetter(letter, s.name)}
                                title={`Remove assigned ${lType.toUpperCase()} (${letter.ref_no})`}
                                aria-label={`Remove ${lType} letter for ${s.name}`}
                                className="px-1.5 py-0.5 text-red-500 hover:bg-red-100 hover:text-red-700 border-l border-emerald-200 transition-colors"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        );
                      })}
                      {!s.letters?.offer?.assigned_to_student &&
                        !s.letters?.joining?.assigned_to_student &&
                        !s.letters?.completion?.assigned_to_student && (
                          <span className="text-xs text-slate-400">None assigned</span>
                        )}
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openViewLetter(
                            s.id,
                            bulkType,
                            s.name,
                            `${s.domain_name || ''} • ${s.batch_name || 'No Batch'}`
                          )
                        }
                        className="kairo-btn-secondary text-xs py-1.5 px-2.5 whitespace-nowrap"
                        title={`View ${bulkType.toUpperCase()} Letter`}
                      >
                        <Eye className="w-3.5 h-3.5 text-[#0062E6] shrink-0" /> View
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSingleAssignModal(s);
                          setSingleLetterType('offer');
                        }}
                        className="kairo-btn-primary text-xs py-1.5 px-3 whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5 shrink-0" /> Assign Letter
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={stuPag.page}
          totalPages={stuPag.totalPages}
          totalItems={stuPag.totalItems}
          pageSize={stuPag.pageSize}
          onPageChange={stuPag.setPage}
          onPageSizeChange={stuPag.setPageSize}
        />
      </div>

      {/* Single Student Create & Assign Letter Modal */}
      <Modal
        open={Boolean(singleAssignModal)}
        onClose={() => setSingleAssignModal(null)}
        title={`Create & Assign Letter: ${singleAssignModal?.name || ''}`}
        subtitle={`${singleAssignModal?.domain_name || ''} • ${singleAssignModal?.batch_name || 'No Batch'} • Attendance: ${singleAssignModal?.attendance_percent || 0}%`}
      >
        {singleAssignModal && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span>
                Student Status: <StatusBadge status={singleAssignModal.status} />
              </span>
              <div className="flex gap-2">
                {singleAssignModal.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => handleQuickApproveOrComplete(singleAssignModal, 'approved')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                  >
                    Approve Student First
                  </button>
                )}
                {singleAssignModal.status !== 'completed' && singleAssignModal.status !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => handleQuickApproveOrComplete(singleAssignModal, 'completed')}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 text-white font-bold"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="kairo-label">Choose Letter Type *</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ['offer', 'Offer Letter'],
                  ['joining', 'Joining Letter'],
                  ['completion', 'Completion'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSingleLetterType(val)}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                      singleLetterType === val
                        ? 'bg-[#0062E6] text-white border-[#0062E6]'
                        : 'bg-white text-[#07152E] border-blue-600/15 hover:bg-blue-50'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-600/10">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openViewLetter(
                      singleAssignModal.id,
                      singleLetterType,
                      singleAssignModal.name,
                      `${singleAssignModal.domain_name || ''} • ${singleAssignModal.batch_name || 'No Batch'}`
                    )
                  }
                  className="kairo-btn-secondary text-xs py-2"
                >
                  <Eye className="w-3.5 h-3.5 text-[#0062E6]" /> View
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleDownload(singleAssignModal, singleLetterType, 'pdf', false)}
                  className="kairo-btn-secondary text-xs py-2"
                >
                  <Download className="w-3.5 h-3.5 text-[#0062E6]" /> Download (Stamp &amp; Sign)
                </button>
                <button
                  type="button"
                  onClick={() => handleSingleDownload(singleAssignModal, singleLetterType, 'pdf', true)}
                  className="kairo-btn-secondary text-xs py-2"
                >
                  <Download className="w-3.5 h-3.5 text-amber-600" /> Download Blank (Manual)
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await handleBulkAssign(singleAssignModal.id, singleLetterType);
                  setSingleAssignModal(null);
                }}
                className="kairo-btn-primary text-xs py-2.5"
              >
                <Send className="w-3.5 h-3.5" /> Create &amp; Assign to Student
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Certificate / Letter Register */}
      <div className="kairo-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-[#07152E]">
              Certificate &amp; Letter Register
            </h3>
            <p className="text-xs text-[#475D7D]">Audit-ready serial registry; re-downloads preserve original Ref No.</p>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search Ref No., student, domain..."
                className="kairo-input pl-9 pr-8 w-full"
                value={regSearch}
                onChange={(e) => setRegSearch(e.target.value)}
              />
              {regSearch && (
                <button
                  type="button"
                  onClick={() => setRegSearch('')}
                  aria-label="Clear register search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D] hover:text-[#07152E]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              className="kairo-input w-full sm:w-auto"
              value={regFilterType}
              onChange={(e) => setRegFilterType(e.target.value)}
            >
              <option value="">All Letter Types</option>
              <option value="offer">Offer Letters</option>
              <option value="joining">Joining Letters</option>
              <option value="completion">Completion Certificates</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                <th className="py-2.5 pr-4">Ref No.</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4">Student</th>
                <th className="py-2.5 pr-4">Domain</th>
                <th className="py-2.5 pr-4">Generated At</th>
                <th className="py-2.5 pr-4">Student Download</th>
                <th className="py-2.5 pr-4">Downloads</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {regPag.pagedItems.map((l) => (
                <tr key={l.id} className="hover:bg-[#F4F8FD]/60">
                  <td className="py-2.5 pr-4 font-mono font-bold text-[#0062E6]">{l.ref_no}</td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge status={l.type} />
                  </td>
                  <td className="py-2.5 pr-4 font-semibold text-[#07152E]">{l.student_name}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#475D7D]">{l.domain_name}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#475D7D]">{l.generated_at}</td>
                  <td className="py-2.5 pr-4">
                    <button
                      type="button"
                      onClick={() => toggleStudentAccess(l)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        l.assigned_to_student
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {l.assigned_to_student ? 'Assigned' : 'Hidden'}
                    </button>
                  </td>
                  <td className="py-2.5 pr-4 text-xs font-bold text-[#07152E]">{l.download_count}</td>
                  <td className="py-2.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openViewLetter(
                            l.student_id,
                            l.type,
                            l.student_name,
                            `${l.domain_name || ''} • ${l.ref_no}`
                          )
                        }
                        className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                        title="View Letter PDF"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `/letters/${l.student_id}/${l.type}?format=pdf${manualPrintMode ? '&manual=1' : ''}`,
                            `${l.student_name}_${l.type}${manualPrintMode ? '_Manual' : ''}.pdf`
                          )
                        }
                        className="p-1.5 rounded-lg bg-[#F4F8FD] text-[#07152E] hover:bg-blue-100"
                        title={manualPrintMode ? 'Download Blank PDF (Manual Sign/Stamp)' : 'Download PDF'}
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.delete(`/letters/${l.id}`);
                            toast.success(`${l.ref_no} moved to Recycle Bin`);
                            loadAll();
                          } catch {
                            toast.error('Failed to delete letter');
                          }
                        }}
                        className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                        title="Move Letter to Recycle Bin"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination
          page={regPag.page}
          totalPages={regPag.totalPages}
          totalItems={regPag.totalItems}
          pageSize={regPag.pageSize}
          onPageChange={regPag.setPage}
          onPageSizeChange={regPag.setPageSize}
        />
      </div>

      <LetterPreviewModal
        open={letterPreview.open}
        title={letterPreview.title}
        subtitle={letterPreview.subtitle}
        previewUrl={letterPreview.url}
        loading={letterPreview.loading}
        error={letterPreview.error}
        manualMode={manualPrintMode}
        onToggleManualMode={(nextManual) => {
          setManualPrintMode(nextManual);
          if (letterPreview.studentId && letterPreview.type) {
            const namePart = (letterPreview.title || '').split('—')[1]?.trim() || '';
            openViewLetter(letterPreview.studentId, letterPreview.type, namePart, letterPreview.subtitle, nextManual);
          }
        }}
        onClose={() => setLetterPreview((p) => ({ ...p, open: false, url: '' }))}
        onDownload={() =>
          downloadFile(
            `/letters/${letterPreview.studentId}/${letterPreview.type}?format=pdf${manualPrintMode ? '&manual=1' : ''}`,
            `${letterPreview.title || 'KairoEdge_Letter'}${manualPrintMode ? '_Manual' : ''}.pdf`
          )
        }
        onDownloadManual={() =>
          downloadFile(
            `/letters/${letterPreview.studentId}/${letterPreview.type}?format=pdf&manual=1`,
            `${letterPreview.title || 'KairoEdge_Letter'}_Manual.pdf`
          )
        }
      />
    </div>
  );
}

export function AdminReportsView() {
  const [reportType, setReportType] = useState('attendance');
  const [batches, setBatches] = useState([]);
  const [domains, setDomains] = useState([]);
  const [studentsMeta, setStudentsMeta] = useState([]);
  const [filters, setFilters] = useState({
    batch_id: '',
    domain_id: '',
    college: '',
    course: '',
    status: '',
    task_status: '',
    fee_status: '',
    fee_group_id: '',
    payment_mode: '',
    type: '',
    att_mode: 'student-wise',
    present_mode: '',
    slot_label: '',
    task_mode: 'detailed',
    from_date: '',
    to_date: '',
  });
  const [preview, setPreview] = useState({ columns: [], rows: [], title: '' });
  const [loading, setLoading] = useState(false);

  const repPag = usePagination(preview.rows || [], 12, `${preview.title}|${preview.rows?.length || 0}`);

  useEffect(() => {
    Promise.all([
      api.get('/admin/batches'),
      api.get('/admin/domains?active_only=1'),
      api.get('/admin/students'),
    ]).then(([bRes, dRes, sRes]) => {
      setBatches(bRes.data.batches || []);
      setDomains(dRes.data.domains || []);
      setStudentsMeta(sRes.data.students || []);
    });
  }, []);

  const collegeOptions = useMemo(() => {
    const counts = new Map();
    studentsMeta.forEach((s) => {
      const c = String(s.college || '').trim();
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [studentsMeta]);

  const buildReportParams = (extra = {}) => {
    const params = { ...extra };
    Object.entries(filters).forEach(([k, v]) => {
      if (!v) return;
      if (['att_mode', 'task_mode', 'task_status'].includes(k)) return;
      if (k === 'status' && reportType !== 'students') return;
      params[k] = v;
    });
    if (reportType === 'attendance' && filters.att_mode) params.mode = filters.att_mode;
    if (reportType === 'tasks') {
      if (filters.task_mode) params.mode = filters.task_mode;
      if (filters.task_status) params.status = filters.task_status;
    }
    return params;
  };

  const loadPreview = async () => {
    setLoading(true);
    try {
      const params = buildReportParams({ format: 'json' });
      const res = await api.get(`/reports/${reportType}`, { params });
      setPreview(res.data);
    } catch {
      toast.error('Failed to load report preview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    repPag.setPage(1);
    loadPreview();
  }, [reportType, filters]);

  const exportFormat = (fmt) => {
    const q = new URLSearchParams(buildReportParams({ format: fmt }));
    downloadFile(`/reports/${reportType}?${q.toString()}`, `KairoEdge_${reportType}.${fmt}`);
  };

  const resetReportFilters = () =>
    setFilters({
      batch_id: '',
      domain_id: '',
      college: '',
      course: '',
      status: '',
      task_status: '',
      fee_status: '',
      fee_group_id: '',
      payment_mode: '',
      type: '',
      att_mode: 'student-wise',
      present_mode: '',
      slot_label: '',
      task_mode: 'detailed',
      from_date: '',
      to_date: '',
    });

  const formatOptions = {
    attendance: ['xlsx', 'csv', 'pdf'],
    tasks: ['xlsx', 'csv', 'pdf'],
    projects: ['xlsx', 'csv', 'pdf'],
    students: ['xlsx', 'csv', 'pdf'],
    letters: ['xlsx', 'csv', 'pdf'],
    fees: ['xlsx', 'csv', 'pdf'],
  }[reportType];

  const hasFilterApplied = Object.entries(filters).some(
    ([k, v]) =>
      v &&
      !(k === 'att_mode' && v === 'student-wise') &&
      !(k === 'task_mode' && v === 'detailed')
  );

  return (
    <div className="space-y-5">
      <div className="kairo-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">Report Center &amp; Exports</h2>
            <p className="text-xs text-[#475D7D]">Filter operational, student, letter &amp; fee records and export to Excel, CSV, or PDF</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {formatOptions.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => exportFormat(fmt)}
                className="kairo-btn-primary text-xs uppercase"
              >
                <Download className="w-3.5 h-3.5" /> Export {fmt}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'attendance', label: 'Attendance Report' },
            { id: 'tasks', label: 'Tasks & Submissions' },
            { id: 'projects', label: 'Projects & Teams' },
            { id: 'students', label: 'Student Master List' },
            { id: 'letters', label: 'Letter Register' },
            { id: 'fees', label: 'Fees & Collection' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                reportType === tab.id
                  ? 'bg-[#0062E6] text-white shadow'
                  : 'bg-[#F4F8FD] text-[#475D7D] hover:text-[#07152E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3 pt-2">
          {['attendance', 'tasks', 'projects', 'students', 'letters', 'fees'].includes(reportType) && (
            <div className="w-full sm:w-52">
              <CustomSelect
                compact
                searchable={batches.length > 6}
                value={filters.batch_id}
                onChange={(val) => setFilters({ ...filters, batch_id: val })}
                options={[
                  { value: '', label: 'All Internships' },
                  ...batches.map((b) => ({ value: String(b.id), label: b.name })),
                ]}
              />
            </div>
          )}
          {['attendance', 'tasks', 'projects', 'students', 'letters', 'fees'].includes(reportType) && (
            <div className="w-full sm:w-48">
              <CustomSelect
                compact
                searchable={domains.length > 6}
                value={filters.domain_id}
                onChange={(val) => setFilters({ ...filters, domain_id: val })}
                options={[
                  { value: '', label: 'All Domains' },
                  ...domains.map((d) => ({ value: String(d.id), label: d.name })),
                ]}
              />
            </div>
          )}
          {['attendance', 'tasks', 'students', 'letters', 'fees'].includes(reportType) && (
            <div className="w-full sm:w-56">
              <CustomSelect
                compact
                searchable
                value={filters.college}
                onChange={(val) => setFilters({ ...filters, college: val })}
                options={[
                  { value: '', label: `All Colleges (${collegeOptions.length})` },
                  ...collegeOptions.map((c) => ({
                    value: c.name,
                    label: `${c.name} (${c.count})`,
                  })),
                ]}
              />
            </div>
          )}
          {reportType === 'students' && (
            <>
              <div className="w-full sm:w-40">
                <CustomSelect
                  compact
                  searchable
                  value={filters.course}
                  onChange={(val) => setFilters({ ...filters, course: val })}
                  options={[
                    { value: '', label: 'All Courses' },
                    ...COURSE_OPTIONS.map((c) => ({ value: c, label: c })),
                  ]}
                />
              </div>
              <div className="w-full sm:w-40">
                <CustomSelect
                  compact
                  value={filters.status}
                  onChange={(val) => setFilters({ ...filters, status: val })}
                  options={[
                    { value: '', label: 'All Statuses' },
                    { value: 'pending', label: 'Pending' },
                    { value: 'approved', label: 'Approved' },
                    { value: 'active', label: 'Active' },
                    { value: 'completed', label: 'Completed' },
                    { value: 'disabled', label: 'Disabled' },
                    { value: 'rejected', label: 'Rejected' },
                  ]}
                />
              </div>
            </>
          )}
          {reportType === 'fees' && (
            <>
              <div className="w-full sm:w-40">
                <CustomSelect
                  compact
                  value={filters.fee_status}
                  onChange={(val) => setFilters({ ...filters, fee_status: val })}
                  options={[
                    { value: '', label: 'All Fee Statuses' },
                    { value: 'Free', label: 'Free / Exempt' },
                    { value: 'Paid', label: 'Paid' },
                    { value: 'Partial', label: 'Partial / Advance' },
                    { value: 'Unpaid', label: 'Unpaid' },
                    { value: 'Not Set', label: 'Fee Not Set' },
                  ]}
                />
              </div>
              <div className="w-full sm:w-44">
                <CustomSelect
                  compact
                  value={filters.fee_group_id}
                  onChange={(val) => setFilters({ ...filters, fee_group_id: val })}
                  options={[
                    { value: '', label: 'All Groups / Individual' },
                    { value: 'INGROUP', label: 'Only Group Offer Students' },
                    { value: 'NOGROUP', label: 'Only Individual Students' },
                  ]}
                />
              </div>
              <div className="w-full sm:w-36">
                <CustomSelect
                  compact
                  value={filters.payment_mode}
                  onChange={(val) => setFilters({ ...filters, payment_mode: val })}
                  options={[
                    { value: '', label: 'All Modes' },
                    ...['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Online'].map((pm) => ({
                      value: pm,
                      label: pm,
                    })),
                  ]}
                />
              </div>
            </>
          )}
          {reportType === 'letters' && (
            <div className="w-full sm:w-44">
              <CustomSelect
                compact
                value={filters.type}
                onChange={(val) => setFilters({ ...filters, type: val })}
                options={[
                  { value: '', label: 'All Letter Types' },
                  { value: 'offer', label: 'Offer Letter' },
                  { value: 'joining', label: 'Joining Letter' },
                  { value: 'completion', label: 'Completion Certificate' },
                ]}
              />
            </div>
          )}
          {reportType === 'attendance' && (
            <>
              <div className="w-full sm:w-56">
                <CustomSelect
                  compact
                  value={filters.att_mode}
                  onChange={(val) => setFilters({ ...filters, att_mode: val })}
                  options={[
                    { value: 'student-wise', label: 'Student-Wise Summary' },
                    { value: 'daily', label: 'Daily Attendance (1 Row / Date)' },
                    { value: 'weekly', label: 'Weekly Attendance Report' },
                    { value: 'monthly', label: 'Monthly Attendance Report' },
                    { value: 'college-wise', label: 'College-Wise Summary' },
                  ]}
                />
              </div>
              <div className="w-full sm:w-44">
                <CustomSelect
                  compact
                  value={filters.present_mode}
                  onChange={(val) => setFilters({ ...filters, present_mode: val })}
                  options={[
                    { value: '', label: 'All Modes (On + Off)' },
                    { value: 'Offline', label: 'Offline Only' },
                    { value: 'Online', label: 'Online Only' },
                  ]}
                />
              </div>
              <div className="w-full sm:w-36">
                <CustomSelect
                  compact
                  value={filters.slot_label}
                  onChange={(val) => setFilters({ ...filters, slot_label: val })}
                  options={[
                    { value: '', label: 'All Slots' },
                    { value: 'Slot 1', label: 'Slot 1' },
                    { value: 'Slot 2', label: 'Slot 2' },
                  ]}
                />
              </div>
            </>
          )}
          {reportType === 'tasks' && (
            <>
              <div className="w-full sm:w-52">
                <CustomSelect
                  compact
                  value={filters.task_mode}
                  onChange={(val) => setFilters({ ...filters, task_mode: val })}
                  options={[
                    { value: 'detailed', label: 'Detailed Task Report' },
                    { value: 'college-wise', label: 'College-Wise Work Summary' },
                  ]}
                />
              </div>
              <div className="w-full sm:w-40">
                <CustomSelect
                  compact
                  value={filters.task_status}
                  onChange={(val) => setFilters({ ...filters, task_status: val })}
                  options={[
                    { value: '', label: 'All Task Statuses' },
                    { value: 'Pending', label: 'Pending' },
                    { value: 'Submitted', label: 'Submitted' },
                    { value: 'Reviewed', label: 'Verified / Reviewed' },
                  ]}
                />
              </div>
            </>
          )}
          {['attendance', 'tasks', 'letters', 'fees'].includes(reportType) && (
            <>
              <input
                type="date"
                className="kairo-input w-full sm:w-auto text-xs"
                title="From Date"
                value={filters.from_date}
                onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
              />
              <input
                type="date"
                className="kairo-input w-full sm:w-auto text-xs"
                title="To Date"
                value={filters.to_date}
                onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
              />
            </>
          )}
          {hasFilterApplied && (
            <button
              type="button"
              onClick={resetReportFilters}
              className="text-xs font-bold text-[#0062E6] hover:underline px-2 py-1"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      <div className="kairo-card p-5 overflow-x-auto">
        {loading ? (
          <LoadingSpinner />
        ) : (
          <>
            <p className="text-xs font-bold text-[#475D7D] mb-3">
              {preview.title} — {preview.rows.length} records
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                    {preview.columns.map((c) => (
                    <th key={c.key} className="py-2.5 pr-4">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {repPag.pagedItems.map((r, idx) => {
                  const isTot = [r.name, r.student_name, r.college, r.period].some(
                    (v) => typeof v === 'string' && v.toUpperCase().startsWith('TOTAL')
                  );
                  return (
                    <tr
                      key={idx}
                      className={isTot ? 'bg-[#EFF6FF] font-extrabold border-t-2 border-[#0062E6]/30' : 'hover:bg-[#F4F8FD]/60'}
                    >
                      {preview.columns.map((c) => (
                        <td
                          key={c.key}
                          className={`py-2.5 pr-4 text-xs ${isTot ? 'text-[#07152E] font-extrabold' : 'text-[#07152E]'}`}
                        >
                          {r[c.key] ?? '—'}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <Pagination
              page={repPag.page}
              totalPages={repPag.totalPages}
              totalItems={repPag.totalItems}
              pageSize={repPag.pageSize}
              onPageChange={repPag.setPage}
              onPageSizeChange={repPag.setPageSize}
            />
          </>
        )}
      </div>
    </div>
  );
}
