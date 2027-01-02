import React, { useEffect, useMemo, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import {
  Archive,
  Award,
  Briefcase,
  Cake,
  CalendarCheck,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Plus,
  Radio,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile, fetchPdfBlobUrl } from '../../api/client';
import DashboardLayout from '../../components/layout/DashboardLayout';
import BatchWorkspaceModal from '../../components/shared/BatchWorkspaceModal';
import BirthdaysView from '../../components/shared/BirthdaysView';
import LetterPreviewModal from '../../components/shared/LetterPreviewModal';
import ProfileView from '../../components/shared/ProfileView';
import ProjectsView from '../../components/shared/ProjectsView';
import RecycleBinView from '../../components/shared/RecycleBinView';
import StartPresentyModal from '../../components/shared/StartPresentyModal';
import StudentDetailModal from '../../components/shared/StudentDetailModal';
import { FeesManagementView } from '../../components/shared/FeesView';
import { LiveAttendanceView, TasksAndVerifyView } from '../../components/shared/OpsViews';
import {
  AnnouncementsSection,
  SupportQueriesSection,
} from '../../components/shared/AnnouncementsAndSupport';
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

function TeacherOverview({ data, onNavigate }) {
  const { stats, batches, recentSubmissions, announcements } = data;
  const [selectedAnn, setSelectedAnn] = useState(null);
  return (
    <div className="space-y-6">
      <div className="kairo-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">Mentor Operations Summary</h2>
            <p className="text-xs text-[#475D7D]">Click any summary card below to jump directly to that section</p>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <PastelMetricTile
            icon={FolderKanban}
            value={stats.batchCount}
            label="My Internships"
            tone="blue"
            onClick={() => onNavigate?.('batches')}
          />
          <PastelMetricTile
            icon={Users}
            value={stats.totalStudents}
            label="Assigned Interns"
            tone="cyan"
            onClick={() => onNavigate?.('students')}
          />
          <PastelMetricTile
            icon={ClipboardList}
            value={stats.pendingReviews}
            label="Pending Verifications"
            tone="amber"
            onClick={() => onNavigate?.('tasks')}
          />
          <PastelMetricTile
            icon={CalendarCheck}
            value={stats.openSessionsCount}
            label="Live Attendance Windows"
            tone="emerald"
            onClick={() => onNavigate?.('attendance')}
          />
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 kairo-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-display font-bold text-[#07152E]">Recent Student Submissions</h3>
            <button
              type="button"
              onClick={() => onNavigate?.('tasks')}
              className="text-xs font-bold text-[#0062E6] hover:underline"
            >
              Open Tasks &amp; Verify →
            </button>
          </div>
          {recentSubmissions.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No submissions yet" />
          ) : (
            <div className="space-y-3">
              {recentSubmissions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => onNavigate?.('tasks')}
                  className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 hover:border-[#0062E6]/40 cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#07152E] truncate">
                      {s.student_name} — {s.task_title}
                    </p>
                    <p className="text-xs text-[#475D7D]">
                      Internship: {s.batch_name || 'Domain'} • Submitted: {s.submitted_at}
                    </p>
                  </div>
                  <StatusBadge status={s.status} label={s.status === 'Reviewed' ? 'Verified' : 'Submitted'} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 kairo-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-display font-bold text-[#07152E]">Assigned Internships</h3>
            <button
              type="button"
              onClick={() => onNavigate?.('batches')}
              className="text-xs font-bold text-[#0062E6] hover:underline"
            >
              View All →
            </button>
          </div>
          {batches.length === 0 ? (
            <p className="text-sm text-[#475D7D]">No internships assigned yet.</p>
          ) : (
            <div className="space-y-3">
              {batches.map((b) => (
                <div
                  key={b.id}
                  onClick={() => onNavigate?.('batches')}
                  className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 hover:border-[#0062E6]/40 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-sm text-[#07152E]">{b.name}</p>
                    <StatusBadge status={b.status} />
                  </div>
                  <p className="text-xs text-[#475D7D] mt-1">
                    {b.domain_name} • {b.type} ({b.duration_label || `${b.duration_months}M`}) • {b.student_count} interns
                  </p>
                </div>
              ))}
            </div>
          )}
          {announcements.length > 0 && (
            <div
              onClick={() => setSelectedAnn(announcements[0])}
              className="mt-5 pt-4 border-t border-blue-600/10 cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-bold uppercase text-[#475D7D]">Latest Announcement</p>
                <span className="text-[11px] font-bold text-[#0062E6] group-hover:underline">Read Full →</span>
              </div>
              <p className="text-sm font-bold text-[#07152E]">{announcements[0].title}</p>
              <p className="text-xs text-[#475D7D] mt-1 line-clamp-2">{announcements[0].message}</p>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(selectedAnn)}
        onClose={() => setSelectedAnn(null)}
        title={selectedAnn?.title || 'Announcement'}
        subtitle={`By ${selectedAnn?.author_name || 'Admin'} • ${selectedAnn?.created_at || ''}`}
      >
        {selectedAnn && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 text-sm text-[#07152E] leading-relaxed whitespace-pre-line">
              {selectedAnn.message}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setSelectedAnn(null)} className="kairo-btn-primary text-xs">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function TeacherBatchesOnlyView({ globalSearch }) {
  const [data, setData] = useState({ batches: [], domains: [], permissions: {} });
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [workspaceBatchId, setWorkspaceBatchId] = useState(null);
  const [presentyBatch, setPresentyBatch] = useState(null);
  const [batchForm, setBatchForm] = useState({
    name: '',
    domain_id: '',
    domain_ids: [],
    type: 'OJT',
    duration_label: '6 Months',
    start_date: new Date().toISOString().slice(0, 10),
    registration_open: true,
    default_fee: '',
    description: '',
  });

  const load = async () => {
    try {
      const res = await api.get('/teacher/batches', {
        params: { search: globalSearch || undefined },
      });
      setData(res.data);
      const dList = res.data.domains || [];
      if (dList.length && (!batchForm.domain_ids || batchForm.domain_ids.length === 0)) {
        setBatchForm((p) => ({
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
    load();
  }, [globalSearch]);

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    if (!batchForm.domain_ids?.length && !batchForm.domain_id) {
      return toast.error('Please select at least 1 domain');
    }
    try {
      const payload = {
        ...batchForm,
        domain_ids: batchForm.domain_ids?.length ? batchForm.domain_ids : [Number(batchForm.domain_id)],
        domain_id: batchForm.domain_ids?.[0] || Number(batchForm.domain_id),
      };
      await api.post('/teacher/batches', payload);
      toast.success('Internship created successfully!');
      setCreateOpen(false);
      setBatchForm((p) => ({ ...p, name: '', description: '' }));
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not create internship');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingBatch) return;
    try {
      await api.put(`/teacher/batches/${editingBatch.id}`, editingBatch);
      toast.success('Internship schedule updated!');
      setEditingBatch(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update internship');
    }
  };

  const canCreateBatch = data.permissions?.can_create_batch;
  const searchLower = (globalSearch || '').trim().toLowerCase();
  const visibleBatches = searchLower
    ? (data.batches || []).filter(
        (b) =>
          b.name.toLowerCase().includes(searchLower) ||
          (b.domain_names || b.domain_name || '').toLowerCase().includes(searchLower)
      )
    : data.batches || [];

  const batchPag = usePagination(visibleBatches, 9);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">My Assigned Internships</h2>
          <p className="text-xs text-[#475D7D]">
            Open any internship to view enrolled students &amp; topic calendar, or start live presenty directly
          </p>
        </div>
        {canCreateBatch && (
          <button type="button" onClick={() => setCreateOpen(true)} className="kairo-btn-primary text-xs">
            <Plus className="w-4 h-4" /> Create Internship
          </button>
        )}
      </div>

      {visibleBatches.length === 0 ? (
        <div className="kairo-card p-6">
          <EmptyState icon={FolderKanban} title="No assigned batches found" />
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {batchPag.pagedItems.map((b) => (
              <div key={b.id} className="kairo-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setWorkspaceBatchId(b.id)}
                      className="font-display font-bold text-base text-[#07152E] hover:text-[#0062E6] text-left"
                    >
                      {b.name}
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {b.live_session_id && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          LIVE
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
                  <p className="text-xs text-[#475D7D] mt-2">
                    {b.type} • {b.duration_label || `${b.duration_months} Months`}
                  </p>
                  <p className="text-xs text-[#475D7D] mt-0.5">
                    {b.start_date} → {b.end_date}
                  </p>
                  <div className="flex items-center justify-between mt-3">
                    <p className="text-sm font-bold text-[#07152E]">{b.student_count} Students</p>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        b.registration_open ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      Reg: {b.registration_open ? 'Open' : 'Closed'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-blue-600/10">
                  <button
                    type="button"
                    onClick={() => setWorkspaceBatchId(b.id)}
                    className="kairo-btn-secondary text-xs py-1.5 px-3"
                  >
                    <Eye className="w-3.5 h-3.5" /> Open
                  </button>
                  <button
                    type="button"
                    onClick={() => setPresentyBatch(b)}
                    className="kairo-btn-primary text-xs py-1.5 px-3"
                  >
                    <Radio className="w-3.5 h-3.5" /> Start Presenty
                  </button>
                  {canCreateBatch && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const dIds = b.domain_ids?.length ? b.domain_ids : b.domain_id ? [b.domain_id] : [];
                          setEditingBatch({
                            id: b.id,
                            name: b.name,
                            domain_id: String(dIds[0] || b.domain_id || ''),
                            domain_ids: dIds,
                            type: b.type || 'OJT',
                            duration_label: b.duration_label || '6 Months',
                            start_date: b.start_date ? String(b.start_date).slice(0, 10) : '',
                            end_date: b.end_date ? String(b.end_date).slice(0, 10) : '',
                            status: b.status || 'active',
                            registration_open: Boolean(b.registration_open),
                          });
                        }}
                        className="kairo-btn-secondary text-xs py-1.5 px-2.5 ml-auto"
                        title="Edit Dates / Domains / Reactivate"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.delete(`/teacher/batches/${b.id}`);
                            toast.success(`${b.name} moved to Recycle Bin`);
                            load();
                          } catch {
                            toast.error('Failed to delete internship');
                          }
                        }}
                        className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                        title="Move to Recycle Bin"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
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
        </>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create New Internship">
        <form onSubmit={handleCreateBatch} className="space-y-4">
          <div>
            <label className="kairo-label">Internship Name / Code *</label>
            <input
              type="text"
              required
              placeholder="e.g. FSD-2026-M1"
              className="kairo-input"
              value={batchForm.name}
              onChange={(e) => setBatchForm({ ...batchForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">
              Allowed Domains * ({batchForm.domain_ids?.length || 0} selected — students pick 1)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              {data.domains.map((d) => {
                const checked = (batchForm.domain_ids || []).includes(d.id);
                return (
                  <label
                    key={d.id}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer border ${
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
                          ? [...(batchForm.domain_ids || []), d.id]
                          : (batchForm.domain_ids || []).filter((id) => id !== d.id);
                        setBatchForm({
                          ...batchForm,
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
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Internship Type *</label>
              <select
                className="kairo-input"
                value={batchForm.type}
                onChange={(e) => setBatchForm({ ...batchForm, type: e.target.value })}
              >
                <option value="OJT">OJT</option>
                <option value="College Internship">College Internship</option>
              </select>
            </div>
            <div>
              <label className="kairo-label">Default Fee (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 5000"
                className="kairo-input"
                value={batchForm.default_fee ?? ''}
                onChange={(e) => setBatchForm({ ...batchForm, default_fee: e.target.value })}
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Duration *</label>
              <select
                className="kairo-input"
                value={batchForm.duration_label}
                onChange={(e) => setBatchForm({ ...batchForm, duration_label: e.target.value })}
              >
                {DURATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="kairo-label">Start Date *</label>
              <input
                type="date"
                required
                className="kairo-input"
                value={batchForm.start_date}
                onChange={(e) => setBatchForm({ ...batchForm, start_date: e.target.value })}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-[#07152E]">
            <input
              type="checkbox"
              checked={batchForm.registration_open}
              onChange={(e) => setBatchForm({ ...batchForm, registration_open: e.target.checked })}
            />
            Open this batch for public student registration
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Create Batch
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editingBatch)} onClose={() => setEditingBatch(null)} title="Edit Batch Schedule & Status">
        {editingBatch && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label className="kairo-label">Internship Name *</label>
              <input
                type="text"
                required
                className="kairo-input"
                value={editingBatch.name}
                onChange={(e) => setEditingBatch({ ...editingBatch, name: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">
                Allowed Domains * ({editingBatch.domain_ids?.length || 0} selected)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-2.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
                {data.domains.map((d) => {
                  const checked = (editingBatch.domain_ids || []).includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer border ${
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
                            ? [...(editingBatch.domain_ids || []), d.id]
                            : (editingBatch.domain_ids || []).filter((id) => id !== d.id);
                          setEditingBatch({
                            ...editingBatch,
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
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="kairo-label">Start Date *</label>
                <input
                  type="date"
                  required
                  className="kairo-input"
                  value={editingBatch.start_date}
                  onChange={(e) => setEditingBatch({ ...editingBatch, start_date: e.target.value })}
                />
              </div>
              <div>
                <label className="kairo-label">End Date *</label>
                <input
                  type="date"
                  required
                  className="kairo-input"
                  value={editingBatch.end_date}
                  onChange={(e) => setEditingBatch({ ...editingBatch, end_date: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="kairo-label">Status</label>
              <select
                className="kairo-input"
                value={editingBatch.status}
                onChange={(e) => setEditingBatch({ ...editingBatch, status: e.target.value })}
              >
                <option value="upcoming">Upcoming</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-[#07152E]">
              <input
                type="checkbox"
                checked={Boolean(editingBatch.registration_open)}
                onChange={(e) => setEditingBatch({ ...editingBatch, registration_open: e.target.checked })}
              />
              Open for public registration
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingBatch(null)} className="kairo-btn-secondary">
                Cancel
              </button>
              <button type="submit" className="kairo-btn-primary">
                Save Changes
              </button>
            </div>
          </form>
        )}
      </Modal>

      <BatchWorkspaceModal
        batchId={workspaceBatchId}
        mode="teacher"
        onClose={() => setWorkspaceBatchId(null)}
        onUpdated={load}
      />

      <StartPresentyModal
        batch={presentyBatch}
        onClose={() => setPresentyBatch(null)}
        onStarted={() => load()}
      />
    </div>
  );
}

function TeacherStudentsOnlyView({ globalSearch }) {
  const [data, setData] = useState({ batches: [], students: [], domains: [] });
  const [filters, setFilters] = useState({
    batch_id: '',
    domain_id: '',
    college: '',
    course: '',
    status: '',
  });
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [openInEditMode, setOpenInEditMode] = useState(false);

  const load = async () => {
    try {
      const res = await api.get('/teacher/batches');
      setData(res.data);
    } catch {
      toast.error('Failed to load students');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const allStudents = data.students || [];

  const collegeStats = useMemo(() => {
    const map = new Map();
    allStudents.forEach((s) => {
      const c = String(s.college || '').trim() || 'Unspecified College';
      map.set(c, (map.get(c) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [allStudents]);

  const courseStats = useMemo(() => {
    const map = new Map();
    allStudents.forEach((s) => {
      const c = String(s.course || '').trim();
      if (c) map.set(c, (map.get(c) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [allStudents]);

  const combinedSearch = (searchText || globalSearch || '').trim().toLowerCase();
  const filteredStudents = useMemo(() => {
    const digitsOnly = combinedSearch.replace(/\D/g, '');
    const norm = (v) => String(v || '').trim().toLowerCase();
    return allStudents.filter((s) => {
      if (filters.batch_id && String(s.batch_id || '') !== String(filters.batch_id)) return false;
      if (filters.domain_id && String(s.domain_id || '') !== String(filters.domain_id)) return false;
      if (filters.status && norm(s.status) !== norm(filters.status)) return false;
      if (filters.course && norm(s.course) !== norm(filters.course)) return false;
      if (filters.college) {
        const stuCollege = String(s.college || '').trim() || 'Unspecified College';
        if (stuCollege.toLowerCase() !== filters.college.trim().toLowerCase()) return false;
      }
      if (!combinedSearch) return true;
      const haystack = [s.name, s.email, s.mobile, s.college, s.course, s.domain_name, s.batch_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (haystack.includes(combinedSearch)) return true;
      if (digitsOnly && String(s.mobile || '').includes(digitsOnly)) return true;
      return false;
    });
  }, [allStudents, filters, combinedSearch]);

  const hasActiveFilters = Object.values(filters).some(Boolean) || Boolean(searchText) || Boolean(globalSearch);
  const stuPag = usePagination(filteredStudents, 10, `${combinedSearch}|${JSON.stringify(filters)}`);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="kairo-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">Assigned Students</h2>
            <p className="text-xs text-[#475D7D]">
              Click any student row to inspect their complete profile and uploaded documents
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#0062E6] border border-blue-600/15 text-xs font-bold">
              Showing {filteredStudents.length} of {allStudents.length}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilters({ batch_id: '', domain_id: '', college: '', course: '', status: '' });
                  setSearchText('');
                }}
                className="text-xs font-bold text-[#0062E6] hover:underline px-2 py-1"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2.5 relative z-20 p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/10">
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search name, mobile, email..."
              className="kairo-input pl-9 pr-8 w-full bg-white py-2 text-xs"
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
          <div className="w-full sm:w-56">
            <CustomSelect
              compact
              searchable
              value={filters.college}
              onChange={(val) => setFilters({ ...filters, college: val })}
              options={[
                { value: '', label: `All Colleges (${allStudents.length})` },
                ...collegeStats.map((c) => ({ value: c.name, label: `${c.name} (${c.count})` })),
              ]}
            />
          </div>
          <div className="w-full sm:w-48">
            <CustomSelect
              compact
              value={filters.batch_id}
              onChange={(val) => setFilters({ ...filters, batch_id: val })}
              options={[
                { value: '', label: 'All My Internships' },
                ...data.batches.map((b) => ({ value: String(b.id), label: b.name })),
              ]}
            />
          </div>
          <div className="w-full sm:w-44">
            <CustomSelect
              compact
              searchable={data.domains.length > 6}
              value={filters.domain_id}
              onChange={(val) => setFilters({ ...filters, domain_id: val })}
              options={[
                { value: '', label: 'All Domains' },
                ...data.domains.map((d) => ({ value: String(d.id), label: d.name })),
              ]}
            />
          </div>
          <div className="w-full sm:w-36">
            <CustomSelect
              compact
              searchable={courseStats.length > 6}
              value={filters.course}
              onChange={(val) => setFilters({ ...filters, course: val })}
              options={[
                { value: '', label: 'All Courses' },
                ...courseStats.map((c) => ({ value: c.name, label: `${c.name} (${c.count})` })),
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
                { value: 'approved', label: 'Approved' },
                { value: 'active', label: 'Active' },
                { value: 'completed', label: 'Completed' },
                { value: 'disabled', label: 'Disabled' },
              ]}
            />
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <EmptyState icon={Users} title="No students match the selected filters" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                  <th className="py-3 pr-3 w-10">#</th>
                  <th className="py-3 pr-4">Student</th>
                  <th className="py-3 pr-4">College</th>
                  <th className="py-3 pr-4">Internship / Domain</th>
                  <th className="py-3 pr-4">Attendance</th>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stuPag.pagedItems.map((s, idx) => {
                  const pct =
                    s.total_sessions > 0
                      ? Math.min(100, Math.round((s.present_count / s.total_sessions) * 100))
                      : 0;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => {
                        setOpenInEditMode(false);
                        setSelectedStudentId(s.id);
                      }}
                      className="hover:bg-[#F4F8FD] cursor-pointer"
                    >
                      <td className="py-3 pr-3 font-bold text-[#475D7D]">
                        {(stuPag.page - 1) * stuPag.pageSize + idx + 1}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-bold text-[#0062E6] hover:underline">{s.name}</p>
                        <p className="text-xs text-[#475D7D]">{s.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#475D7D]">{s.college}</td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-semibold text-[#07152E]">{s.batch_name}</p>
                        <p className="text-[#475D7D]">{s.domain_name}</p>
                      </td>
                      <td className="py-3 pr-4 font-bold text-[#0062E6]">{pct}%</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenInEditMode(false);
                              setSelectedStudentId(s.id);
                            }}
                            className="kairo-btn-secondary text-xs py-1 px-2.5"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenInEditMode(true);
                              setSelectedStudentId(s.id);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE] text-xs font-bold inline-flex items-center gap-1"
                            title="Edit Student Information"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination
              page={stuPag.page}
              totalPages={stuPag.totalPages}
              totalItems={stuPag.totalItems}
              pageSize={stuPag.pageSize}
              onPageChange={stuPag.setPage}
              onPageSizeChange={stuPag.setPageSize}
            />
          </div>
        )}
      </div>

      <StudentDetailModal
        studentId={selectedStudentId}
        mode="teacher"
        initialEdit={openInEditMode}
        onClose={() => {
          setSelectedStudentId(null);
          setOpenInEditMode(false);
        }}
        onUpdated={load}
      />
    </div>
  );
}

function TeacherLettersView({ globalSearch = '' }) {
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [register, setRegister] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [filterBatch, setFilterBatch] = useState('');
  const [stuSearch, setStuSearch] = useState('');
  const [stuStatus, setStuStatus] = useState('');
  const [regSearch, setRegSearch] = useState('');
  const [regFilterType, setRegFilterType] = useState('');
  const [letterType, setLetterType] = useState('offer');
  const [manualPrintMode, setManualPrintMode] = useState(false);
  const [assignAlert, setAssignAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState({ open: false, title: '', url: '', loading: false, error: '', studentId: null, type: '' });

  const openViewLetter = async (studentId, lType, studentName, overrideManual = null) => {
    const useManual = overrideManual !== null ? overrideManual : manualPrintMode;
    const labelMap = { offer: 'Offer Letter', joining: 'Joining Letter', completion: 'Completion Certificate' };
    setPreview({
      open: true,
      title: `${labelMap[lType] || 'Official Letter'} — ${studentName || ''}`,
      url: '',
      loading: true,
      error: '',
      studentId,
      type: lType,
    });
    try {
      const url = await fetchPdfBlobUrl(`/letters/${studentId}/${lType}?format=pdf&preview=1${useManual ? '&manual=1' : ''}`);
      setPreview((p) => ({ ...p, url, loading: false }));
    } catch (err) {
      setPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not load letter preview',
      }));
    }
  };

  const loadAll = async () => {
    try {
      const [bRes, rRes] = await Promise.all([
        api.get('/teacher/batches', { params: { batch_id: filterBatch || undefined } }),
        api.get('/letters/register'),
      ]);
      setBatches(bRes.data.batches || []);
      setStudents(bRes.data.students || []);
      setRegister(rRes.data.letters || []);
    } catch {
      toast.error('Failed to load batch letters');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterBatch]);

  const handleBulkAssign = async (explicitStudentId = null, explicitBatchId = null) => {
    setAssignAlert(null);
    try {
      const res = await api.post('/letters/assign', {
        student_id: explicitStudentId || undefined,
        student_ids: explicitStudentId ? undefined : selectedIds,
        batch_id: explicitBatchId || filterBatch || undefined,
        type: letterType,
      });
      const skipNote = res.data.skipped?.length
        ? ` (${res.data.skipped.length} skipped: ${res.data.skipped[0].reason})`
        : '';
      setAssignAlert({ type: 'success', text: `${res.data.message}${skipNote}` });
      toast.success(res.data.message);
      setSelectedIds([]);
      loadAll();
    } catch (err) {
      const errMsg = err.response?.data?.error || 'Could not assign letters';
      setAssignAlert({ type: 'error', text: errMsg });
      toast.error(errMsg);
    }
  };

  const handleRemoveLetter = async (letter) => {
    const label = (letter.type || 'letter').toUpperCase();
    const ok = window.confirm(
      `Remove assigned ${label} (${letter.ref_no}) for ${letter.student_name}? It will be hidden from the student and moved to Recycle Bin.`
    );
    if (!ok) return;
    try {
      const res = await api.delete(`/letters/${letter.id}`);
      const msg = res.data?.message || `${label} removed and moved to Recycle Bin`;
      setAssignAlert({ type: 'success', text: msg });
      toast.success(msg);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not remove letter');
    }
  };

  const effStuQ = (stuSearch || globalSearch || '').trim().toLowerCase();
  const effStuDigits = effStuQ.replace(/\D/g, '');
  const filteredLetterStudents = useMemo(() => {
    return students.filter((s) => {
      if (stuStatus && s.status !== stuStatus) return false;
      if (!effStuQ) return true;
      const hay = [s.name, s.email, s.mobile, s.college, s.batch_name, s.domain_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(effStuQ) || (effStuDigits && String(s.mobile || '').includes(effStuDigits));
    });
  }, [students, stuStatus, effStuQ, effStuDigits]);

  const effRegQ = (regSearch || globalSearch || '').trim().toLowerCase();
  const effRegDigits = effRegQ.replace(/\D/g, '');
  const filteredRegister = useMemo(() => {
    return register.filter((l) => {
      if (regFilterType && l.type !== regFilterType) return false;
      if (!effRegQ) return true;
      const hay = [l.ref_no, l.type, l.student_name, l.student_email, l.student_mobile, l.domain_name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(effRegQ) || (effRegDigits && String(l.student_mobile || '').includes(effRegDigits));
    });
  }, [register, regFilterType, effRegQ, effRegDigits]);

  const stuPag = usePagination(filteredLetterStudents, 10, `${filterBatch}|${stuStatus}|${effStuQ}`);
  const regPag = usePagination(filteredRegister, 10, `${regFilterType}|${effRegQ}`);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="kairo-card p-6 space-y-4">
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
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">Create &amp; Assign Letters (Single, Selected, or Batch)</h2>
            <p className="text-xs text-[#475D7D]">
              Students can download letters only after assignment. All PDFs use your KairoEdge letterhead &amp; QR code.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search student name, mobile..."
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
              className="kairo-input w-auto"
              value={stuStatus}
              onChange={(e) => setStuStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
            </select>
            <select
              className="kairo-input w-auto"
              value={filterBatch}
              onChange={(e) => setFilterBatch(e.target.value)}
            >
              <option value="">All My Internships</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              className="kairo-input w-auto"
              value={letterType}
              onChange={(e) => setLetterType(e.target.value)}
            >
              <option value="offer">Offer Letter</option>
              <option value="joining">Joining Letter</option>
              <option value="completion">Completion Certificate</option>
            </select>
            <button type="button" onClick={() => handleBulkAssign()} className="kairo-btn-primary text-xs">
              <Send className="w-3.5 h-3.5" />
              {selectedIds.length > 0 ? `Assign Selected (${selectedIds.length})` : 'Assign to Internship'}
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  '/letters/bulk-zip',
                  `Batch_${letterType}_WithStampSign_Letters.zip`,
                  'POST',
                  {
                    student_ids: selectedIds,
                    batch_id: filterBatch || undefined,
                    type: letterType,
                    manual: false,
                  }
                )
              }
              className="kairo-btn-secondary text-xs"
            >
              <Archive className="w-3.5 h-3.5 text-[#0062E6]" /> ZIP (With Stamp &amp; Sign)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  '/letters/bulk-zip',
                  `Batch_${letterType}_NoStampSign_Letters.zip`,
                  'POST',
                  {
                    student_ids: selectedIds,
                    batch_id: filterBatch || undefined,
                    type: letterType,
                    manual: true,
                  }
                )
              }
              className="kairo-btn-secondary text-xs border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              <Archive className="w-3.5 h-3.5 text-amber-600" /> ZIP (Without Stamp/Sign)
            </button>
            <div className="inline-flex rounded-xl bg-[#F4F8FD] p-1 border border-blue-600/10">
              <button
                type="button"
                onClick={() => setManualPrintMode(false)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  !manualPrintMode ? 'bg-[#0062E6] text-white shadow-xs' : 'text-[#475D7D] hover:text-[#07152E]'
                }`}
              >
                Stamp &amp; Sign
              </button>
              <button
                type="button"
                onClick={() => setManualPrintMode(true)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                  manualPrintMode ? 'bg-amber-600 text-white shadow-xs' : 'text-[#475D7D] hover:text-[#07152E]'
                }`}
              >
                Manual
              </button>
            </div>
          </div>
        </div>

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
                <th className="py-2.5 pr-4">Internship</th>
                <th className="py-2.5 pr-4">Student Status</th>
                <th className="py-2.5">Single Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stuPag.pagedItems.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() =>
                        setSelectedIds((prev) =>
                          prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                        )
                      }
                    />
                  </td>
                  <td className="py-2.5 pr-4 font-bold text-[#07152E]">{s.name}</td>
                  <td className="py-2.5 pr-4 text-xs text-[#475D7D]">{s.batch_name}</td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="py-2.5">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleBulkAssign(s.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#0062E6] text-white text-xs font-bold"
                      >
                        Create &amp; Assign
                      </button>
                      <button
                        type="button"
                        onClick={() => openViewLetter(s.id, letterType, s.name)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-blue-600/20 text-[#07152E] hover:text-[#0062E6] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" /> View
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `/letters/${s.id}/${letterType}?format=pdf${manualPrintMode ? '&manual=1' : ''}`,
                            `${s.name}_${letterType}${manualPrintMode ? '_Manual' : ''}.pdf`
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#0062E6] text-xs font-bold"
                      >
                        PDF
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

      <div className="kairo-card p-6 space-y-4 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-display font-bold text-[#07152E]">Assigned Letters in My Internships</h3>
          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search Ref No. or student..."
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
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left uppercase text-[#475D7D] border-b border-blue-600/10">
              <th className="py-2 pr-4">Ref No.</th>
              <th className="py-2 pr-4">Student</th>
              <th className="py-2 pr-4">Type</th>
              <th className="py-2 pr-4">Student Access</th>
              <th className="py-2">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {regPag.pagedItems.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 pr-4 font-mono font-bold text-[#0062E6]">{l.ref_no}</td>
                <td className="py-2.5 pr-4 font-semibold text-[#07152E]">{l.student_name}</td>
                <td className="py-2.5 pr-4">
                  <StatusBadge status={l.type} />
                </td>
                <td className="py-2.5 pr-4">
                  <span
                    className={`font-bold px-2 py-0.5 rounded-full ${
                      l.assigned_to_student ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {l.assigned_to_student ? 'Assigned' : 'Hidden'}
                  </span>
                </td>
                <td className="py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => openViewLetter(l.student_id, l.type, l.student_name)}
                      className="px-2 py-1 rounded-lg bg-white border border-blue-600/20 text-[#07152E] font-bold inline-flex items-center gap-1"
                    >
                      <Eye className="w-3 h-3" /> View
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          `/letters/${l.student_id}/${l.type}?format=pdf${manualPrintMode ? '&manual=1' : ''}`,
                          `${l.student_name}_${l.type}${manualPrintMode ? '_Manual' : ''}.pdf`
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-[#EFF6FF] text-[#0062E6] font-bold inline-flex items-center gap-1"
                    >
                      <Download className="w-3 h-3" /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveLetter(l)}
                      title={`Remove assigned ${l.type.toUpperCase()} (${l.ref_no})`}
                      className="px-2 py-1 rounded-lg bg-red-50 text-red-600 border border-red-200 font-bold inline-flex items-center gap-1 hover:bg-red-100"
                    >
                      <Trash2 className="w-3 h-3" /> Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
        open={preview.open}
        title={preview.title}
        previewUrl={preview.url}
        loading={preview.loading}
        error={preview.error}
        manualMode={manualPrintMode}
        onToggleManualMode={(nextManual) => {
          setManualPrintMode(nextManual);
          if (preview.studentId && preview.type) {
            const namePart = (preview.title || '').split('—')[1]?.trim() || '';
            openViewLetter(preview.studentId, preview.type, namePart, nextManual);
          }
        }}
        onClose={() => setPreview((p) => ({ ...p, open: false, url: '' }))}
        onDownload={() =>
          downloadFile(
            `/letters/${preview.studentId}/${preview.type}?format=pdf${manualPrintMode ? '&manual=1' : ''}`,
            `${preview.title || 'Letter'}${manualPrintMode ? '_Manual' : ''}.pdf`
          )
        }
        onDownloadManual={() =>
          downloadFile(
            `/letters/${preview.studentId}/${preview.type}?format=pdf&manual=1`,
            `${preview.title || 'Letter'}_Manual.pdf`
          )
        }
      />
    </div>
  );
}

function TeacherReportsView() {
  const [batches, setBatches] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [batchId, setBatchId] = useState('');
  const [college, setCollege] = useState('');
  const [attMode, setAttMode] = useState('student-wise');
  const [presentMode, setPresentMode] = useState('');
  const [slotLabel, setSlotLabel] = useState('');
  const [taskMode, setTaskMode] = useState('detailed');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    Promise.all([api.get('/teacher/batches'), api.get('/teacher/students')]).then(([bRes, sRes]) => {
      setBatches(bRes.data.batches || []);
      const map = new Map();
      (sRes.data.students || []).forEach((s) => {
        const c = String(s.college || '').trim();
        if (c) map.set(c, (map.get(c) || 0) + 1);
      });
      setColleges(Array.from(map.entries()).map(([name, count]) => ({ name, count })));
    });
  }, []);

  const exportDoc = (type, format) => {
    const q = new URLSearchParams({ format });
    if (batchId) q.set('batch_id', batchId);
    if (college && ['attendance', 'tasks'].includes(type)) q.set('college', college);
    if (type === 'attendance') {
      q.set('mode', attMode);
      if (presentMode) q.set('present_mode', presentMode);
      if (slotLabel) q.set('slot_label', slotLabel);
    }
    if (type === 'tasks') q.set('mode', taskMode);
    if (fromDate) q.set('from_date', fromDate);
    if (toDate) q.set('to_date', toDate);
    downloadFile(`/reports/${type}?${q.toString()}`, `KairoEdge_${type}_report.${format}`);
  };

  return (
    <div className="kairo-card p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">Internship Reports &amp; Exports</h2>
          <p className="text-xs text-[#475D7D]">
            Download Daily / Weekly / Monthly / College-Wise Attendance and College-Wise Work Task reports in Excel, CSV, or PDF
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3">
        <select className="kairo-input w-full sm:w-auto" value={batchId} onChange={(e) => setBatchId(e.target.value)}>
          <option value="">All My Internships</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select className="kairo-input w-full sm:w-56" value={college} onChange={(e) => setCollege(e.target.value)}>
          <option value="">All Colleges ({colleges.length})</option>
          {colleges.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name} ({c.count})
            </option>
          ))}
        </select>
        <input
          type="date"
          className="kairo-input w-full sm:w-auto text-xs"
          title="From Date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
        />
        <input
          type="date"
          className="kairo-input w-full sm:w-auto text-xs"
          title="To Date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
        />
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        {[
          { key: 'attendance', title: 'Attendance Report', formats: ['xlsx', 'csv', 'pdf'] },
          { key: 'tasks', title: 'Work Tasks & Submissions', formats: ['xlsx', 'csv', 'pdf'] },
          { key: 'projects', title: 'Projects & Teams', formats: ['xlsx', 'csv', 'pdf'] },
        ].map((rep) => (
          <div key={rep.key} className="p-5 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 space-y-4">
            <h3 className="font-display font-bold text-base text-[#07152E]">{rep.title}</h3>
            {rep.key === 'attendance' && (
              <div className="space-y-2">
                <select
                  className="kairo-input text-xs py-2 bg-white"
                  value={attMode}
                  onChange={(e) => setAttMode(e.target.value)}
                >
                  <option value="student-wise">Student-Wise Summary</option>
                  <option value="daily">Daily Attendance</option>
                  <option value="weekly">Weekly Attendance</option>
                  <option value="monthly">Monthly Attendance</option>
                  <option value="college-wise">College-Wise Summary</option>
                </select>
                <select
                  className="kairo-input text-xs py-2 bg-white"
                  value={presentMode}
                  onChange={(e) => setPresentMode(e.target.value)}
                >
                  <option value="">All Modes (Online + Offline)</option>
                  <option value="Offline">Offline Only</option>
                  <option value="Online">Online Only</option>
                </select>
                <select
                  className="kairo-input text-xs py-2 bg-white"
                  value={slotLabel}
                  onChange={(e) => setSlotLabel(e.target.value)}
                >
                  <option value="">All Slots (Slot 1 + Slot 2)</option>
                  <option value="Slot 1">Slot 1 Only</option>
                  <option value="Slot 2">Slot 2 Only</option>
                </select>
              </div>
            )}
            {rep.key === 'tasks' && (
              <select
                className="kairo-input text-xs py-2 bg-white"
                value={taskMode}
                onChange={(e) => setTaskMode(e.target.value)}
              >
                <option value="detailed">Detailed Student Tasks</option>
                <option value="college-wise">College-Wise Work Summary</option>
              </select>
            )}
            <div className="flex flex-wrap gap-2">
              {rep.formats.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => exportDoc(rep.key, fmt)}
                  className="kairo-btn-secondary text-xs py-2 px-3 uppercase font-bold"
                >
                  <Download className="w-3.5 h-3.5 text-[#0062E6]" /> {fmt}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TeacherPortal() {
  const [dash, setDash] = useState(null);
  const [loading, setLoading] = useState(true);
  const [globalSearch, setGlobalSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get('/teacher/dashboard')
      .then((res) => setDash(res.data))
      .catch(() => toast.error('Failed to load teacher dashboard'))
      .finally(() => setLoading(false));
  }, []);

  const perms = dash?.permissions || {};
  const navItems = [
    { path: '/teacher', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/teacher/batches', label: 'Internships', icon: FolderKanban },
    { path: '/teacher/projects', label: 'Projects & Teams', icon: Briefcase },
    { path: '/teacher/students', label: 'Students', icon: Users },
    { path: '/teacher/tasks', label: 'Tasks & Verify', icon: ClipboardList },
    { path: '/teacher/attendance', label: 'Live Attendance', icon: CalendarCheck },
    ...(perms.can_assign_letters ? [{ path: '/teacher/letters', label: 'Assign Letters', icon: Award }] : []),
    ...(perms.can_manage_fees ? [{ path: '/teacher/fees', label: 'Fees & Receipts', icon: IndianRupee }] : []),
    { path: '/teacher/birthdays', label: 'Birthdays', icon: Cake },
    { path: '/teacher/reports', label: 'Exports', icon: FileSpreadsheet },
    { path: '/teacher/announcements', label: 'Announcements', icon: Megaphone },
    { path: '/teacher/support', label: 'Support / Query', icon: LifeBuoy },
    { path: '/teacher/recycle-bin', label: 'Recycle Bin', icon: Trash2 },
  ];

  return (
    <DashboardLayout
      navItems={navItems}
      title="Mentor / Teacher Workspace"
      subtitle="Manage internships, projects, live presenty, task verification, and letters"
      onGlobalSearch={setGlobalSearch}
    >
      {loading || !dash ? (
        <LoadingSpinner />
      ) : (
        <Routes>
          <Route index element={<TeacherOverview data={dash} onNavigate={(sub) => navigate(`/teacher/${sub}`)} />} />
          <Route path="batches" element={<TeacherBatchesOnlyView globalSearch={globalSearch} />} />
          <Route path="projects" element={<ProjectsView role="teacher" globalSearch={globalSearch} />} />
          <Route path="students" element={<TeacherStudentsOnlyView globalSearch={globalSearch} />} />
          <Route path="tasks" element={<TasksAndVerifyView />} />
          <Route path="attendance" element={<LiveAttendanceView />} />
          <Route path="letters" element={<TeacherLettersView globalSearch={globalSearch} />} />
          <Route
            path="fees"
            element={
              perms.can_manage_fees ? (
                <FeesManagementView globalSearch={globalSearch} />
              ) : (
                <EmptyState
                  icon={IndianRupee}
                  title="Fee management access not enabled"
                  subtitle="Contact Admin or Super Admin to enable Manage Fees & Receipts permission for your account."
                />
              )
            }
          />
          <Route path="birthdays" element={<BirthdaysView role="teacher" globalSearch={globalSearch} />} />
          <Route path="reports" element={<TeacherReportsView />} />
          <Route path="announcements" element={<AnnouncementsSection />} />
          <Route path="support" element={<SupportQueriesSection />} />
          <Route path="recycle-bin" element={<RecycleBinView />} />
          <Route path="profile" element={<ProfileView />} />
        </Routes>
      )}
    </DashboardLayout>
  );
}
