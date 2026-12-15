import React, { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Upload,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile } from '../../api/client';
import DashboardLayout from '../../components/layout/DashboardLayout';
import ProfileView from '../../components/shared/ProfileView';
import {
  AnnouncementsSection,
  SupportQueriesSection,
} from '../../components/shared/AnnouncementsAndSupport';
import {
  EmptyState,
  LoadingSpinner,
  Modal,
  PastelMetricTile,
  StatusBadge,
} from '../../components/ui/Components';

const NAV_ITEMS = [
  { path: '/student', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/student/tasks', label: 'My Tasks', icon: ClipboardList },
  { path: '/student/attendance', label: 'Attendance', icon: CalendarCheck },
  { path: '/student/letters', label: 'My Letters', icon: Award },
  { path: '/student/announcements', label: 'Announcements', icon: Megaphone },
  { path: '/student/support', label: 'Support / Query', icon: LifeBuoy },
];

function StudentOverview({ data, onMarkPresent, onRefresh }) {
  const { user, attendanceSummary, openSessions, taskStats, recentTasks, letters, announcements } = data;
  const prof = user?.profile || {};

  return (
    <div className="space-y-6">
      {/* Live Attendance Check-In Banner (only visible when teacher opens a window) */}
      {openSessions.length > 0 && (
        <div
          className="rounded-2xl p-5 text-white shadow-kairo-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6 text-white animate-pulse" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                Live Attendance Window Open
              </span>
              <h3 className="text-lg font-display font-bold mt-1">
                {openSessions[0].topic || 'Daily Internship Attendance'}
              </h3>
              <p className="text-xs text-blue-50 mt-0.5">
                Open until {openSessions[0].open_to?.slice(11, 16)} • Date: {openSessions[0].session_date}
              </p>
            </div>
          </div>

          {openSessions[0].already_marked ? (
            <div className="inline-flex items-center gap-2 bg-white text-emerald-600 font-bold text-sm px-5 py-2.5 rounded-xl shadow">
              <CheckCircle2 className="w-5 h-5" /> Marked Present
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onMarkPresent(openSessions[0].id)}
              className="bg-white text-[#0062E6] hover:bg-blue-50 font-bold text-sm px-6 py-3 rounded-xl shadow transition-all active:scale-95 shrink-0"
            >
              Mark Present Now
            </button>
          )}
        </div>
      )}

      {/* Top Row: Dabang-Style Summary + Profile Card */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 kairo-card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-lg font-display font-bold text-[#07152E]">My Internship Summary</h2>
              <p className="text-xs text-[#475D7D]">Live progress across attendance, tasks &amp; documents</p>
            </div>
            <StatusBadge status={user.status} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <PastelMetricTile
              icon={CalendarCheck}
              value={`${attendanceSummary.percentage}%`}
              label="Attendance"
              sublabel={`${attendanceSummary.presentCount}/${attendanceSummary.totalSessions} sessions`}
              tone="blue"
            />
            <PastelMetricTile
              icon={ClipboardList}
              value={taskStats.pending}
              label="Pending Tasks"
              sublabel={`${taskStats.total} total assigned`}
              tone="amber"
            />
            <PastelMetricTile
              icon={CheckCircle2}
              value={taskStats.reviewed}
              label="Reviewed"
              sublabel={`${taskStats.submitted} awaiting review`}
              tone="emerald"
            />
            <PastelMetricTile
              icon={Award}
              value={letters.length}
              label="Letters Issued"
              sublabel="PDF & Word ready"
              tone="cyan"
            />
          </div>
        </div>

        {/* Student Profile Card */}
        <div className="lg:col-span-5 kairo-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 pb-4 border-b border-blue-600/10">
              <div className="w-12 h-12 rounded-2xl bg-[#E8F2FC] text-[#0062E6] flex items-center justify-center font-display font-bold text-lg">
                <User className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-display font-bold text-[#07152E] truncate">{user.name}</h3>
                <p className="text-xs text-[#475D7D] truncate">{prof.college}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
              <div>
                <p className="text-[#475D7D] font-medium">Domain</p>
                <p className="font-bold text-[#07152E] mt-0.5">{prof.domain_name || 'Pending'}</p>
              </div>
              <div>
                <p className="text-[#475D7D] font-medium">Assigned Batch</p>
                <p className="font-bold text-[#07152E] mt-0.5">{prof.batch_name || 'Not Allocated'}</p>
              </div>
              <div>
                <p className="text-[#475D7D] font-medium">Type &amp; Duration</p>
                <p className="font-bold text-[#07152E] mt-0.5">
                  {prof.internship_type} • {prof.duration_label || `${prof.duration_months}M`}
                </p>
              </div>
              <div>
                <p className="text-[#475D7D] font-medium">Mentor</p>
                <p className="font-bold text-[#07152E] mt-0.5">{prof.mentor_name || 'TBD'}</p>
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
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 kairo-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-display font-bold text-[#07152E]">Upcoming &amp; Recent Tasks</h3>
            <button
              type="button"
              onClick={onRefresh}
              className="text-xs font-semibold text-[#0062E6] hover:underline"
            >
              Refresh
            </button>
          </div>
          {recentTasks.length === 0 ? (
            <EmptyState icon={BookOpen} title="No tasks assigned yet" description="Tasks posted by your mentor will appear here." />
          ) : (
            <div className="space-y-3">
              {recentTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#07152E] truncate">{t.title}</p>
                    <p className="text-xs text-[#475D7D] mt-0.5">
                      Due: {t.deadline} • Max Marks: {t.max_marks}
                      {t.marks !== null && t.marks !== undefined ? ` • Scored: ${t.marks}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={t.computed_status} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 kairo-card p-6">
          <div className="flex items-center gap-2 mb-4">
            <Megaphone className="w-5 h-5 text-[#0062E6]" />
            <h3 className="text-base font-display font-bold text-[#07152E]">Announcements</h3>
          </div>
          {announcements.length === 0 ? (
            <p className="text-sm text-[#475D7D] py-6 text-center">No active announcements.</p>
          ) : (
            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
                  <p className="text-sm font-bold text-[#07152E]">{a.title}</p>
                  <p className="text-xs text-[#475D7D] mt-1 leading-relaxed">{a.message}</p>
                  <p className="text-[10px] text-slate-400 mt-1.5">
                    By {a.author_name || 'Admin'} • {a.created_at}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StudentTasksView({ search }) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTask, setSelectedTask] = useState(null);
  const [subForm, setSubForm] = useState({
    submission_link: '',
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
      if (subForm.submission_link) fd.append('submission_link', subForm.submission_link);
      if (subForm.notes) fd.append('notes', subForm.notes);
      if (subForm.file) fd.append('file', subForm.file);
      for (const shot of subForm.screenshots) {
        fd.append('screenshots', shot);
      }

      await api.post(`/student/tasks/${selectedTask.id}/submit`, fd);
      toast.success('Work submitted successfully!');
      setSelectedTask(null);
      setSubForm({ submission_link: '', notes: '', file: null, screenshots: [] });
      loadTasks();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Submission failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const filtered = tasks.filter(
    (t) =>
      !search ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(search.toLowerCase())
  );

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
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((t) => (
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
                  <span>
                    Max Marks: <strong className="text-[#07152E]">{t.max_marks}</strong>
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
                      Verified Score: {t.marks} / {t.max_marks}
                    </p>
                    {t.remark && <p className="text-emerald-700 mt-0.5">Remark: {t.remark}</p>}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-blue-600/10">
                <div className="text-xs text-[#475D7D] truncate max-w-[60%]">
                  {t.submission_link ? (
                    <a
                      href={t.submission_link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#0062E6] hover:underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Submitted Link
                    </a>
                  ) : t.submission_file_name ? (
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
                      submission_link: t.submission_link || '',
                      notes: t.submission_notes || '',
                      file: null,
                      screenshots: [],
                    });
                  }}
                  className="kairo-btn-primary text-xs px-4 py-2"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {t.submission_id ? 'Update Work' : 'Submit Work'}
                </button>
              </div>
            </div>
          ))}
        </div>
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
            <label className="kairo-label">Project / GitHub / Drive URL</label>
            <input
              type="url"
              placeholder="https://github.com/..."
              className="kairo-input"
              value={subForm.submission_link}
              onChange={(e) => setSubForm({ ...subForm, submission_link: e.target.value })}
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

  const markPresent = async (sessionId) => {
    try {
      await api.post(`/student/attendance/${sessionId}/mark`);
      toast.success('Attendance marked Present!');
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not mark attendance');
    }
  };

  if (loading) return <LoadingSpinner />;
  const { sessions, openSessions, summary } = data;

  return (
    <div className="space-y-6">
      {openSessions.map((os) => (
        <div
          key={os.id}
          className="rounded-2xl p-5 text-white shadow-kairo flex flex-col sm:flex-row sm:items-center justify-between gap-4"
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
              <CheckCircle2 className="w-5 h-5" /> Present Marked
            </span>
          ) : (
            <button
              type="button"
              onClick={() => markPresent(os.id)}
              className="bg-white text-[#0062E6] font-bold text-sm px-6 py-2.5 rounded-xl hover:bg-blue-50 transition-colors"
            >
              Mark Present
            </button>
          )}
        </div>
      ))}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <PastelMetricTile icon={CalendarCheck} value={`${summary.percentage || 0}%`} label="Attendance Rate" tone="blue" />
        <PastelMetricTile icon={CheckCircle2} value={summary.presentCount || 0} label="Present Days" tone="emerald" />
        <PastelMetricTile icon={Clock} value={summary.leaveCount || 0} label="Approved Leave" tone="amber" />
        <PastelMetricTile icon={FileText} value={summary.absentCount || 0} label="Absent Days" tone="indigo" />
      </div>

      {/* Attendance Calendar / Session History */}
      <div className="kairo-card p-6">
        <h3 className="text-base font-display font-bold text-[#07152E] mb-4">Attendance History</h3>
        {sessions.length === 0 ? (
          <EmptyState icon={CalendarCheck} title="No attendance sessions yet" description="Sessions opened by your mentor will appear here." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                  <th className="py-3 pr-4">Date</th>
                  <th className="py-3 pr-4">Topic</th>
                  <th className="py-3 pr-4">Window</th>
                  <th className="py-3 pr-4">Mentor</th>
                  <th className="py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F4F8FD]/60">
                    <td className="py-3 pr-4 font-semibold text-[#07152E]">{s.session_date}</td>
                    <td className="py-3 pr-4 text-[#475D7D]">{s.topic || 'Daily Session'}</td>
                    <td className="py-3 pr-4 text-xs font-mono text-[#475D7D]">
                      {s.open_from?.slice(11, 16)} - {s.open_to?.slice(11, 16)}
                    </td>
                    <td className="py-3 pr-4 text-[#475D7D]">{s.teacher_name}</td>
                    <td className="py-3">
                      <StatusBadge status={s.effective_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function StudentLettersView({ studentId }) {
  const [letters, setLetters] = useState([]);
  const [loading, setLoading] = useState(true);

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
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(`/letters/${studentId}/${l.type}?format=pdf`, `${titleByType[l.type]}.pdf`)
                  }
                  className="kairo-btn-primary flex-1 text-xs py-2"
                >
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(`/letters/${studentId}/${l.type}?format=docx`, `${titleByType[l.type]}.docx`)
                  }
                  className="kairo-btn-secondary flex-1 text-xs py-2"
                >
                  <FileText className="w-3.5 h-3.5" /> Word
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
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

  const handleMarkPresent = async (sessionId) => {
    try {
      await api.post(`/student/attendance/${sessionId}/mark`);
      toast.success('Attendance marked Present!');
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
              />
            }
          />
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
        subtitle={`${livePopup?.batch_name || 'Your Batch'} • Opened by ${livePopup?.teacher_name || 'Mentor'}`}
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

            <button
              type="button"
              onClick={() => handleMarkPresent(livePopup.id)}
              className="kairo-btn-primary w-full py-3.5 text-sm"
            >
              <CheckCircle2 className="w-5 h-5" /> Mark Present Now
            </button>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
