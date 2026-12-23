import React, { useEffect, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  Eye,
  FileArchive,
  FileText,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Upload,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile, fetchPdfBlobUrl } from '../../api/client';
import DashboardLayout from '../../components/layout/DashboardLayout';
import LetterPreviewModal from '../../components/shared/LetterPreviewModal';
import ProfileView from '../../components/shared/ProfileView';
import ProjectsView from '../../components/shared/ProjectsView';
import {
  AnnouncementsSection,
  SupportQueriesSection,
} from '../../components/shared/AnnouncementsAndSupport';
import {
  EmptyState,
  LoadingSpinner,
  Modal,
  Pagination,
  PastelMetricTile,
  StatusBadge,
  usePagination,
} from '../../components/ui/Components';

const NAV_ITEMS = [
  { path: '/student', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/student/projects', label: 'My Projects', icon: Briefcase },
  { path: '/student/tasks', label: 'My Tasks', icon: ClipboardList },
  { path: '/student/attendance', label: 'Attendance', icon: CalendarCheck },
  { path: '/student/letters', label: 'My Letters', icon: Award },
  { path: '/student/announcements', label: 'Announcements', icon: Megaphone },
  { path: '/student/support', label: 'Support / Query', icon: LifeBuoy },
];

function StudentOverview({ data, onMarkPresent, onRefresh, onNavigate }) {
  const { user, attendanceSummary, openSessions, taskStats, recentTasks, letters, announcements } = data;
  const prof = user?.profile || {};
  const [bannerMode, setBannerMode] = useState('Offline');
  const [activeAnn, setActiveAnn] = useState(null);

  return (
    <div className="space-y-6">
      {/* Live Attendance Check-In Banner (only visible when teacher opens a window) */}
      {openSessions.length > 0 && (
        <div
          className="rounded-2xl p-4 sm:p-5 text-white shadow-kairo-lg flex flex-col md:flex-row md:items-center justify-between gap-3.5 sm:gap-4"
          style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-white animate-pulse" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                Live Attendance Window Open
              </span>
              <h3 className="text-base sm:text-lg font-display font-bold mt-1 leading-snug">
                {openSessions[0].topic || 'Daily Internship Attendance'}
              </h3>
              <p className="text-xs text-blue-50 mt-0.5">
                Open until {openSessions[0].open_to?.slice(11, 16)} • Date: {openSessions[0].session_date}
              </p>
            </div>
          </div>

          {openSessions[0].already_marked ? (
            <div className="inline-flex items-center justify-center gap-2 bg-white text-emerald-600 font-bold text-sm px-5 py-2.5 rounded-xl shadow w-full md:w-auto">
              <CheckCircle2 className="w-5 h-5" /> Marked Present
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
              <div className="grid grid-cols-2 sm:inline-flex rounded-xl bg-white/15 p-1 border border-white/25">
                {['Offline', 'Online'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setBannerMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 transition-all ${
                      bannerMode === m ? 'bg-white text-[#0062E6] shadow' : 'text-white/90 hover:text-white'
                    }`}
                  >
                    {m === 'Online' ? <Globe className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onMarkPresent(openSessions[0].id, bannerMode)}
                className="bg-white text-[#0062E6] hover:bg-blue-50 font-bold text-sm px-5 py-2.5 rounded-xl shadow transition-all active:scale-95 w-full sm:w-auto"
              >
                Mark Present ({bannerMode})
              </button>
            </div>
          )}
        </div>
      )}

      {/* Top Row: Summary + Profile Card */}
      <div className="grid lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 kairo-card p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 sm:mb-5">
            <div>
              <h2 className="text-base sm:text-lg font-display font-bold text-[#07152E]">My Internship Summary</h2>
              <p className="text-xs text-[#475D7D]">Tap any card to open its full section</p>
            </div>
            <StatusBadge status={user.status} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5">
            <PastelMetricTile
              icon={CalendarCheck}
              value={`${attendanceSummary.percentage}%`}
              label="Attendance"
              sublabel={`${attendanceSummary.presentCount}/${attendanceSummary.totalSessions} sessions`}
              tone="blue"
              onClick={() => onNavigate?.('attendance')}
            />
            <PastelMetricTile
              icon={ClipboardList}
              value={taskStats.pending}
              label="Pending Tasks"
              sublabel={`${taskStats.total} total assigned`}
              tone="amber"
              onClick={() => onNavigate?.('tasks')}
            />
            <PastelMetricTile
              icon={CheckCircle2}
              value={taskStats.reviewed}
              label="Verified"
              sublabel={`${taskStats.submitted} awaiting check`}
              tone="emerald"
              onClick={() => onNavigate?.('tasks')}
            />
            <PastelMetricTile
              icon={Award}
              value={letters.length}
              label="Letters Issued"
              sublabel="Official PDF ready"
              tone="cyan"
              onClick={() => onNavigate?.('letters')}
            />
          </div>
        </div>

        {/* Student Profile Card */}
        <div className="lg:col-span-5 kairo-card p-4 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-3.5 sm:pb-4 border-b border-blue-600/10">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#E8F2FC] text-[#0062E6] flex items-center justify-center font-display font-bold text-lg shrink-0">
                <User className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-display font-bold text-[#07152E] truncate">{user.name}</h3>
                <p className="text-xs text-[#475D7D] break-words line-clamp-2">{prof.college}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-3.5 sm:mt-4 text-xs">
              <div className="min-w-0">
                <p className="text-[#475D7D] font-medium">Domain</p>
                <p className="font-bold text-[#07152E] mt-0.5 break-words">{prof.domain_name || 'Pending'}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[#475D7D] font-medium">Internship Cohort</p>
                <p className="font-bold text-[#07152E] mt-0.5 break-words">{prof.batch_name || 'Not Allocated'}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[#475D7D] font-medium">Type &amp; Duration</p>
                <p className="font-bold text-[#07152E] mt-0.5">
                  {prof.internship_type} • {prof.duration_label || `${prof.duration_months}M`}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[#475D7D] font-medium">Mentor</p>
                <p className="font-bold text-[#07152E] mt-0.5 truncate">{prof.mentor_name || 'TBD'}</p>
              </div>
              <div>
                <p className="text-[#475D7D] font-medium">Start Date</p>
                <p className="font-bold text-[#07152E] mt-0.5">{prof.start_date || '—'}</p>
              </div>
              <div>
                <p className="text-[#475D7D] font-medium">End Date</p>
                <p className="font-bold text-[#07152E] mt-0.5">{prof.end_date || '—'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Recent Tasks & Announcements */}
      <div className="grid lg:grid-cols-12 gap-4 sm:gap-6">
        <div className="lg:col-span-7 kairo-card p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-display font-bold text-[#07152E]">Upcoming &amp; Recent Tasks</h3>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onRefresh}
                className="text-xs font-semibold text-[#475D7D] hover:text-[#0062E6]"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={() => onNavigate?.('tasks')}
                className="text-xs font-bold text-[#0062E6] hover:underline"
              >
                Open All →
              </button>
            </div>
          </div>
          {recentTasks.length === 0 ? (
            <EmptyState icon={BookOpen} title="No tasks assigned yet" description="Tasks posted by your mentor will appear here." />
          ) : (
            <div className="space-y-3">
              {recentTasks.map((t) => (
                <div
                  key={t.id}
                  onClick={() => onNavigate?.('tasks')}
                  className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 hover:border-[#0062E6]/40 cursor-pointer flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#07152E] truncate">{t.title}</p>
                    <p className="text-xs text-[#475D7D] mt-0.5">
                      Due: {t.deadline} • Status: {t.computed_status}
                    </p>
                  </div>
                  <StatusBadge status={t.computed_status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 kairo-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#0062E6]" />
              <h3 className="text-base font-display font-bold text-[#07152E]">Announcements</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('announcements')}
              className="text-xs font-bold text-[#0062E6] hover:underline"
            >
              View All →
            </button>
          </div>
          {announcements.length === 0 ? (
            <p className="text-sm text-[#475D7D] py-6 text-center">No active announcements.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setActiveAnn(a)}
                  className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 hover:border-[#0062E6]/40 cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#07152E] truncate">{a.title}</p>
                    <span className="text-[11px] font-bold text-[#0062E6] shrink-0">Read →</span>
                  </div>
                  <p className="text-xs text-[#475D7D] mt-1 leading-relaxed line-clamp-2">{a.message}</p>
                  <p className="text-[10px] text-slate-400 mt-1.5">
                    By {a.author_name || 'Admin'} • {a.created_at}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(activeAnn)}
        onClose={() => setActiveAnn(null)}
        title={activeAnn?.title || 'Announcement'}
        subtitle={`Posted by ${activeAnn?.author_name || 'Admin'} • ${activeAnn?.created_at || ''}`}
      >
        {activeAnn && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 text-sm text-[#07152E] leading-relaxed whitespace-pre-line">
              {activeAnn.message}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setActiveAnn(null)} className="kairo-btn-primary text-xs">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function StudentTasksView({ search }) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTask, setSelectedTask] = useState(null);
  const [subForm, setSubForm] = useState({
    notes: '',
    file: null,
    screenshots: [],
  });
  const [saving, setSaving] = useState(false);

  const loadTasks = async () => {
    try {
      const res = await api.get('/student/tasks');
      setTasks(res.data.tasks || []);
    } catch {
      toast.error('Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      if (subForm.notes) fd.append('notes', subForm.notes);
      if (subForm.file) fd.append('file', subForm.file);
      for (const shot of subForm.screenshots) {
        fd.append('screenshots', shot);
      }

      await api.post(`/student/tasks/${selectedTask.id}/submit`, fd);
      toast.success('Work submitted successfully!');
      setSelectedTask(null);
      setSubForm({ notes: '', file: null, screenshots: [] });
      loadTasks();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Submission failed');
    } finally {
      setSaving(false);
    }
  };

  const filtered = tasks.filter(
    (t) =>
      !search ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(search.toLowerCase())
  );

  const taskPag = usePagination(filtered, 6);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-4">
      {filtered.length === 0 ? (
        <div className="kairo-card">
          <EmptyState
            icon={ClipboardList}
            title="No tasks found"
            description="Tasks assigned to your batch or domain will show up here."
          />
        </div>
      ) : (
        <>
          <div className="grid md:grid-cols-2 gap-5">
            {taskPag.pagedItems.map((t) => (
              <div key={t.id} className="kairo-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#0062E6] bg-[#E8F2FC] px-2.5 py-0.5 rounded-full">
                        {t.batch_name || t.domain_name}
                      </span>
                      <h3 className="text-lg font-display font-bold text-[#07152E] mt-2">{t.title}</h3>
                    </div>
                    <StatusBadge status={t.computed_status} />
                  </div>

                  <p className="text-sm text-[#475D7D] mt-2 leading-relaxed">{t.description}</p>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#475D7D]">
                    <span>
                      Deadline: <strong className="text-[#07152E]">{t.deadline}</strong>
                    </span>
                    {t.mentor_name && (
                      <span>
                        Mentor: <strong className="text-[#07152E]">{t.mentor_name}</strong>
                      </span>
                    )}
                  </div>

                  {t.attachment_path && (
                    <a
                      href={t.attachment_path}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#0062E6] bg-[#F4F8FD] px-3 py-1.5 rounded-lg border border-blue-600/15 hover:bg-[#E8F2FC]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t.attachment_name || 'Download Task Brief'}
                    </a>
                  )}

                  {t.screenshots?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {t.screenshots.map((sc, idx) => (
                        <a key={idx} href={sc.path} target="_blank" rel="noreferrer">
                          <img
                            src={sc.path}
                            alt={sc.name}
                            className="w-14 h-14 object-cover rounded-lg border border-blue-600/20 hover:scale-105 transition-transform"
                          />
                        </a>
                      ))}
                    </div>
                  )}

                  {t.computed_status === 'Reviewed' && (
                    <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                      <p className="font-bold text-emerald-800">
                        Verified by Mentor — Completed
                      </p>
                      {t.remark && <p className="text-emerald-700 mt-0.5">Remark: {t.remark}</p>}
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-3 border-t border-blue-600/10">
                  <div className="text-xs text-[#475D7D] truncate">
                    {t.submission_file_name ? (
                      <span>File: {t.submission_file_name}</span>
                    ) : t.screenshots?.length ? (
                      <span>{t.screenshots.length} screenshot(s) uploaded</span>
                    ) : (
                      <span>Not submitted yet</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTask(t);
                      setSubForm({
                        notes: t.submission_notes || '',
                        file: null,
                        screenshots: [],
                      });
                    }}
                    className="kairo-btn-primary text-xs px-4 py-2 w-full sm:w-auto"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {t.submission_id ? 'Update Work' : 'Submit Work'}
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="kairo-card px-5 py-2">
            <Pagination
              page={taskPag.page}
              totalPages={taskPag.totalPages}
              totalItems={taskPag.totalItems}
              pageSize={taskPag.pageSize}
              onPageChange={taskPag.setPage}
              onPageSizeChange={taskPag.setPageSize}
            />
          </div>
        </>
      )}

      <Modal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        title="Submit Task Deliverable"
        subtitle={selectedTask?.title}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSubmitWork} className="space-y-4">
          {/* Screenshots Upload */}
          <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5">
            <label className="kairo-label mb-0 flex items-center gap-1.5 text-[#0062E6]">
              <ImageIcon className="w-4 h-4" /> Upload Task Screenshots / Output Images (PNG, JPG, WEBP — Multiple Allowed)
            </label>
            <input
              type="file"
              multiple
              accept="image/*"
              className="kairo-input bg-white"
              onChange={(e) =>
                setSubForm({ ...subForm, screenshots: Array.from(e.target.files || []).slice(0, 6) })
              }
            />
            {subForm.screenshots.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {subForm.screenshots.map((f, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-[11px] font-semibold text-[#07152E]"
                  >
                    {f.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* PDF / ZIP / Doc Upload */}
          <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5">
            <label className="kairo-label mb-0 flex items-center gap-1.5">
              <FileArchive className="w-4 h-4 text-[#0062E6]" /> Upload Project File (PDF, ZIP, DOCX, PPTX)
            </label>
            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold text-[#475D7D]">
              {['PDF Report', 'ZIP Source Code', 'DOCX Doc', 'Image'].map((tag) => (
                <span key={tag} className="px-2 py-0.5 rounded-full bg-white border border-blue-600/15">
                  {tag}
                </span>
              ))}
            </div>
            <input
              type="file"
              accept=".pdf,.zip,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
              className="kairo-input bg-white"
              onChange={(e) => setSubForm({ ...subForm, file: e.target.files?.[0] || null })}
            />
          </div>

          <div>
            <label className="kairo-label">Notes for Mentor</label>
            <textarea
              rows={3}
              placeholder="Briefly describe what you implemented..."
              className="kairo-input"
              value={subForm.notes}
              onChange={(e) => setSubForm({ ...subForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSelectedTask(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="kairo-btn-primary">
              {saving ? 'Uploading...' : 'Submit Deliverable'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function StudentAttendanceView() {
  const [data, setData] = useState({ sessions: [], openSessions: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [attMode, setAttMode] = useState('Offline');

  const load = async () => {
    try {
      const res = await api.get('/student/attendance');
      setData(res.data);
    } catch {
      toast.error('Failed to load attendance');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markPresent = async (sessionId, chosenMode = attMode) => {
    try {
      await api.post(`/student/attendance/${sessionId}/mark`, { mode: chosenMode });
      toast.success(`Attendance marked Present (${chosenMode})!`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not mark attendance');
    }
  };

  const sessPag = usePagination(data.sessions || [], 10);

  if (loading) return <LoadingSpinner />;
  const { sessions, openSessions, summary } = data;

  return (
    <div className="space-y-6">
      {openSessions.map((os) => (
        <div
          key={os.id}
          className="rounded-2xl p-5 text-white shadow-kairo flex flex-col md:flex-row md:items-center justify-between gap-4"
          style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
        >
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
              Attendance Session Open Now
            </span>
            <h3 className="text-lg font-display font-bold mt-1">{os.topic || 'Daily Session'}</h3>
            <p className="text-xs text-blue-50">
              {os.session_date} • Window: {os.open_from?.slice(11, 16)} – {os.open_to?.slice(11, 16)}
            </p>
          </div>
          {os.already_marked ? (
            <span className="bg-white text-emerald-600 font-bold text-sm px-5 py-2.5 rounded-xl inline-flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5" /> Present ({os.attendance_mode || 'Offline'})
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-xl bg-white/15 p-1 border border-white/25">
                {['Offline', 'Online'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setAttMode(m)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all ${
                      attMode === m ? 'bg-white text-[#0062E6] shadow' : 'text-white/90 hover:text-white'
                    }`}
                  >
                    {m === 'Online' ? <Globe className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => markPresent(os.id, attMode)}
                className="bg-white text-[#0062E6] font-bold text-sm px-5 py-2.5 rounded-xl hover:bg-blue-50 transition-colors"
              >
                Mark Present ({attMode})
              </button>
            </div>
          )}
        </div>
      ))}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4">
        <PastelMetricTile icon={CalendarCheck} value={`${summary.percentage || 0}%`} label="Attendance Rate" tone="blue" />
        <PastelMetricTile icon={CheckCircle2} value={summary.presentCount || 0} label="Present Days" tone="emerald" />
        <PastelMetricTile icon={Clock} value={summary.leaveCount || 0} label="Approved Leave" tone="amber" />
        <PastelMetricTile icon={FileText} value={summary.absentCount || 0} label="Absent Days" tone="indigo" />
      </div>

      {/* Attendance Calendar / Session History */}
      <div className="kairo-card p-4 sm:p-6">
        <h3 className="text-base font-display font-bold text-[#07152E] mb-4">Attendance History</h3>
        {sessions.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="No attendance sessions yet" description="Sessions opened by your mentor will appear here." />
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {sessPag.pagedItems.map((s) => (
                <div key={s.id} className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-[#07152E] leading-snug">{s.topic || 'Daily Session'}</p>
                      <p className="text-xs text-[#475D7D] mt-0.5">{s.session_date} • {s.open_from?.slice(11, 16)} – {s.open_to?.slice(11, 16)}</p>
                    </div>
                    <StatusBadge status={s.effective_status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#475D7D] pt-1 border-t border-blue-600/10">
                    <span>Mentor: <strong className="text-[#07152E]">{s.teacher_name || 'Mentor'}</strong></span>
                    {s.effective_status === 'Present' && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          s.attendance_mode === 'Online'
                            ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                            : 'bg-white text-[#07152E] border border-slate-200'
                        }`}
                      >
                        {s.attendance_mode || 'Offline'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Topic</th>
                    <th className="py-3 pr-4">Window</th>
                    <th className="py-3 pr-4">Mentor</th>
                    <th className="py-3 pr-4">Mode</th>
                    <th className="py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessPag.pagedItems.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F4F8FD]/60">
                      <td className="py-3 pr-4 font-semibold text-[#07152E]">{s.session_date}</td>
                      <td className="py-3 pr-4 text-[#475D7D]">{s.topic || 'Daily Session'}</td>
                      <td className="py-3 pr-4 text-xs font-mono text-[#475D7D]">
                        {s.open_from?.slice(11, 16)} - {s.open_to?.slice(11, 16)}
                      </td>
                      <td className="py-3 pr-4 text-[#475D7D]">{s.teacher_name}</td>
                      <td className="py-3 pr-4">
                        {s.effective_status === 'Present' ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              s.attendance_mode === 'Online'
                                ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                                : 'bg-slate-100 text-[#07152E] border border-slate-200'
                            }`}
                          >
                            {s.attendance_mode === 'Online' ? 'Online' : 'Offline'}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={s.effective_status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              page={sessPag.page}
              totalPages={sessPag.totalPages}
              totalItems={sessPag.totalItems}
              pageSize={sessPag.pageSize}
              onPageChange={sessPag.setPage}
              onPageSizeChange={sessPag.setPageSize}
            />
          </>
        )}
      </div>
    </div>
  );
}

function StudentLettersView({ studentId }) {
  const [letters, setLetters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState({ open: false, title: '', url: '', loading: false, error: '', type: '' });

  useEffect(() => {
    api
      .get('/student/letters')
      .then((res) => setLetters(res.data.letters || []))
      .catch(() => toast.error('Failed to load letters'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const titleByType = {
    offer: 'Offer Letter',
    joining: 'Joining Letter',
    completion: 'Completion Certificate',
  };

  const openViewLetter = async (l) => {
    setPreview({
      open: true,
      title: `${titleByType[l.type] || 'Official Letter'} (${l.ref_no})`,
      url: '',
      loading: true,
      error: '',
      type: l.type,
    });
    try {
      const url = await fetchPdfBlobUrl(`/letters/${studentId}/${l.type}?format=pdf&preview=1`);
      setPreview((p) => ({ ...p, url, loading: false }));
    } catch (err) {
      setPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not load letter preview',
      }));
    }
  };

  return (
    <div className="kairo-card p-6">
      <div className="mb-5">
        <h2 className="text-lg font-display font-bold text-[#07152E]">Official Internship Letters</h2>
        <p className="text-xs text-[#475D7D]">
          Letters explicitly assigned to you by Admin or your Mentor appear here. Every PDF carries a scannable QR verification code.
        </p>
      </div>

      {letters.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No letters assigned yet"
          description="You can download your Offer, Joining, or Completion letter once Admin or your Mentor assigns it to you."
        />
      ) : (
        <div className="grid md:grid-cols-3 gap-4">
          {letters.map((l) => (
            <div key={l.id} className="p-5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between">
                  <StatusBadge status={l.type} label={titleByType[l.type]} />
                  <span className="font-mono text-xs font-bold text-[#0062E6]">{l.ref_no}</span>
                </div>
                <p className="text-xs text-[#475D7D] mt-3">Issued: {l.generated_at}</p>
                <p className="text-xs text-[#475D7D]">Issued by: {l.generated_by_name || 'Admin'}</p>
              </div>
              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => openViewLetter(l)}
                  className="kairo-btn-secondary flex-1 text-xs py-2.5"
                >
                  <Eye className="w-3.5 h-3.5 text-[#0062E6]" /> View
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(`/letters/${studentId}/${l.type}?format=pdf`, `${titleByType[l.type]}.pdf`)
                  }
                  className="kairo-btn-primary flex-1 text-xs py-2.5"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <LetterPreviewModal
        open={preview.open}
        title={preview.title}
        previewUrl={preview.url}
        loading={preview.loading}
        error={preview.error}
        onClose={() => setPreview((p) => ({ ...p, open: false, url: '' }))}
        onDownload={() =>
          downloadFile(`/letters/${studentId}/${preview.type}?format=pdf`, `${titleByType[preview.type] || 'Letter'}.pdf`)
        }
      />
    </div>
  );
}

export default function StudentPortal() {
  const [dashData, setDashData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [livePopup, setLivePopup] = useState(null);
  const [dismissedSessionId, setDismissedSessionId] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [popupMode, setPopupMode] = useState('Offline');
  const navigate = useNavigate();

  const loadDashboard = async () => {
    try {
      const res = await api.get('/student/dashboard');
      setDashData(res.data);
    } catch {
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  };

  const checkLiveAttendance = async () => {
    try {
      const res = await api.get('/student/attendance/live');
      const sess = res.data.activeSession;
      if (sess && sess.id !== dismissedSessionId) {
        setLivePopup(sess);
        setSecondsLeft(sess.seconds_remaining || 0);
      } else if (!sess) {
        setLivePopup(null);
      }
    } catch {
      // ignore background poll errors
    }
  };

  useEffect(() => {
    loadDashboard();
    checkLiveAttendance();
    const poll = setInterval(checkLiveAttendance, 10000);
    return () => clearInterval(poll);
  }, [dismissedSessionId]);

  useEffect(() => {
    if (!livePopup || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [livePopup]);

  const handleMarkPresent = async (sessionId, mode = 'Offline') => {
    try {
      await api.post(`/student/attendance/${sessionId}/mark`, { mode });
      toast.success(`Attendance marked Present (${mode})!`);
      setLivePopup(null);
      setDismissedSessionId(sessionId);
      loadDashboard();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not mark attendance');
    }
  };

  const fmtTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <DashboardLayout
      navItems={NAV_ITEMS}
      title="Student Workspace"
      subtitle="Track tasks, mark live attendance, and download your assigned KairoEdge letters"
      onGlobalSearch={setSearch}
    >
      {loading || !dashData ? (
        <LoadingSpinner />
      ) : (
        <Routes>
          <Route
            index
            element={
              <StudentOverview
                data={dashData}
                onMarkPresent={handleMarkPresent}
                onRefresh={loadDashboard}
                onNavigate={(sub) => navigate(`/student/${sub}`)}
              />
            }
          />
          <Route path="projects" element={<ProjectsView role="student" globalSearch={search} />} />
          <Route path="tasks" element={<StudentTasksView search={search} />} />
          <Route path="attendance" element={<StudentAttendanceView />} />
          <Route path="letters" element={<StudentLettersView studentId={dashData.user.id} />} />
          <Route path="announcements" element={<AnnouncementsSection />} />
          <Route path="support" element={<SupportQueriesSection />} />
          <Route path="profile" element={<ProfileView />} />
        </Routes>
      )}

      {/* Automatic Live Attendance Popup when Teacher/Admin starts Presenty */}
      <Modal
        open={Boolean(livePopup)}
        onClose={() => {
          setDismissedSessionId(livePopup?.id);
          setLivePopup(null);
        }}
        title="Live Attendance Open Now!"
        subtitle={`${livePopup?.batch_name || 'Your Internship'} • Opened by ${livePopup?.teacher_name || 'Mentor'}`}
        maxWidth="max-w-md"
      >
        {livePopup && (
          <div className="space-y-4 text-center">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
              Time Remaining: <span className="font-mono text-sm">{fmtTimer(secondsLeft)}</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 text-left">
              <p className="text-[11px] font-bold uppercase text-[#475D7D]">What Was Taught Today</p>
              <p className="text-base font-display font-bold text-[#07152E] mt-1">
                {livePopup.topic}
              </p>
            </div>

            <div className="text-left">
              <label className="kairo-label">Select Attendance Mode *</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { val: 'Offline', label: 'Offline (In Office)', icon: Building2 },
                  { val: 'Online', label: 'Online (Live Session)', icon: Globe },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = popupMode === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setPopupMode(opt.val)}
                      className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        active
                          ? 'bg-[#0062E6] text-white border-[#0062E6] shadow'
                          : 'bg-[#F4F8FD] text-[#07152E] border-blue-600/15 hover:bg-[#E8F2FC]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleMarkPresent(livePopup.id, popupMode)}
              className="kairo-btn-primary w-full py-3.5 text-sm"
            >
              <CheckCircle2 className="w-5 h-5" /> Mark Present ({popupMode})
            </button>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
