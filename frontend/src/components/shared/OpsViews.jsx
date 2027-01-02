import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileText,
  Globe,
  Image as ImageIcon,
  Plus,
  Power,
  Radio,
  RefreshCw,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { EmptyState, LoadingSpinner, Modal, Pagination, StatusBadge, usePagination } from '../ui/Components';

export function TasksAndVerifyView() {
  const [tab, setTab] = useState('tasks'); // 'tasks' | 'verify'
  const [tasks, setTasks] = useState([]);
  const [queue, setQueue] = useState([]);
  const [ctx, setCtx] = useState({ batches: [], domains: [], students: [] });
  const [loading, setLoading] = useState(true);
  const [taskFilters, setTaskFilters] = useState({
    batch_id: '',
    domain_id: '',
    status: '',
    search: '',
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    targetType: 'batch',
    batch_id: '',
    domain_id: '',
    student_id: '',
    deadline: '',
    max_marks: 100,
    attachment: null,
    assign_now: false,
  });
  const [assignModal, setAssignModal] = useState({
    open: false,
    task: null,
    targetType: 'batch',
    batch_id: '',
    domain_id: '',
    student_id: '',
    deadline: '',
    saving: false,
  });

  const [taskSubsModal, setTaskSubsModal] = useState(null);
  const [taskSubs, setTaskSubs] = useState([]);
  const [gradeTarget, setGradeTarget] = useState(null);
  const [gradeForm, setGradeForm] = useState({ marks: '', remark: '' });
  const [zipEntries, setZipEntries] = useState([]);
  const [zipLoading, setZipLoading] = useState(false);
  const [zoomImg, setZoomImg] = useState(null);

  const openInspectAndVerify = async (subObj) => {
    setGradeTarget(subObj);
    setGradeForm({ marks: subObj.marks ?? '', remark: subObj.remark || '' });
    setZipEntries([]);
    setZoomImg(null);
    const subId = subObj.submission_id || subObj.id;
    if (subId && subObj.file_path && subObj.file_path.toLowerCase().endsWith('.zip')) {
      setZipLoading(true);
      try {
        const res = await api.get(`/ops/submissions/${subId}/zip-contents`);
        setZipEntries(res.data.entries || []);
      } catch {
        setZipEntries([]);
      } finally {
        setZipLoading(false);
      }
    }
  };

  const loadAll = async () => {
    try {
      const [tRes, qRes, cRes] = await Promise.all([
        api.get('/ops/tasks'),
        api.get('/ops/submissions'),
        api.get('/ops/context'),
      ]);
      setTasks(tRes.data.tasks || []);
      setQueue(qRes.data.submissions || []);
      setCtx(cRes.data);
    } catch {
      toast.error('Failed to load tasks & submissions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('description', form.description);
      if (form.targetType === 'batch' && form.batch_id) fd.append('batch_id', form.batch_id);
      if (form.targetType === 'domain' && form.domain_id) fd.append('domain_id', form.domain_id);
      if (form.targetType === 'student' && form.student_id) fd.append('student_id', form.student_id);
      if (form.deadline) fd.append('deadline', form.deadline);
      fd.append('max_marks', String(form.max_marks));
      fd.append('assign_now', form.assign_now ? '1' : '0');
      if (form.attachment) fd.append('attachment', form.attachment);

      const res = await api.post('/ops/tasks', fd);
      toast.success(res.data?.message || (form.assign_now ? 'Task assigned!' : 'Task PDF saved as Draft!'));
      setCreateOpen(false);
      setForm({
        title: '',
        description: '',
        targetType: 'batch',
        batch_id: '',
        domain_id: '',
        student_id: '',
        deadline: '',
        max_marks: 100,
        attachment: null,
        assign_now: false,
      });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save task');
    }
  };

  const openAssignDraftModal = (t) => {
    const inferredType = t.student_id ? 'student' : t.domain_id && !t.batch_id ? 'domain' : 'batch';
    const rawDeadline = t.deadline ? String(t.deadline).replace(' ', 'T').slice(0, 16) : '';
    setAssignModal({
      open: true,
      task: t,
      targetType: inferredType,
      batch_id: t.batch_id ? String(t.batch_id) : '',
      domain_id: t.domain_id ? String(t.domain_id) : '',
      student_id: t.student_id ? String(t.student_id) : '',
      deadline: rawDeadline,
      saving: false,
    });
  };

  const handleAssignDraftSubmit = async (e) => {
    e.preventDefault();
    if (!assignModal.task) return;
    setAssignModal((p) => ({ ...p, saving: true }));
    try {
      const payload = {
        is_assigned: true,
        targetType: assignModal.targetType,
        batch_id: assignModal.targetType === 'batch' ? assignModal.batch_id || null : null,
        domain_id: assignModal.targetType === 'domain' ? assignModal.domain_id || null : null,
        student_id: assignModal.targetType === 'student' ? assignModal.student_id || null : null,
        deadline: assignModal.deadline || null,
      };
      const res = await api.put(`/ops/tasks/${assignModal.task.id}/assign`, payload);
      toast.success(res.data?.message || 'Task assigned to students!');
      setAssignModal({
        open: false,
        task: null,
        targetType: 'batch',
        batch_id: '',
        domain_id: '',
        student_id: '',
        deadline: '',
        saving: false,
      });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to assign task');
      setAssignModal((p) => ({ ...p, saving: false }));
    }
  };

  const handleUnassignToDraft = async (taskId) => {
    try {
      const res = await api.put(`/ops/tasks/${taskId}/assign`, { is_assigned: false });
      toast.success(res.data?.message || 'Moved back to Draft');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update task status');
    }
  };

  const openTaskSubmissions = async (task) => {
    try {
      const res = await api.get(`/ops/tasks/${task.id}/submissions`);
      setTaskSubs(res.data.submissions || []);
      setTaskSubsModal(task);
    } catch {
      toast.error('Failed to load task submissions');
    }
  };

  const handleVerifySave = async (e) => {
    e.preventDefault();
    try {
      const subId = gradeTarget.submission_id || gradeTarget.id;
      await api.put(`/ops/submissions/${subId}/review`, {
        remark: gradeForm.remark,
      });
      toast.success('Submission verified & marked completed!');
      setGradeTarget(null);
      if (taskSubsModal) openTaskSubmissions(taskSubsModal);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Verification failed');
    }
  };

  const handleDeleteTask = async (id) => {
    if (!window.confirm('Move this task to Recycle Bin?')) return;
    try {
      await api.delete(`/ops/tasks/${id}`);
      toast.success('Task moved to Recycle Bin');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete task');
    }
  };

  const qLower = taskFilters.search.trim().toLowerCase();

  const filteredTasks = tasks.filter((t) => {
    const isDraft = Number(t.is_assigned) === 0;
    if (taskFilters.batch_id && String(t.batch_id || '') !== String(taskFilters.batch_id)) return false;
    if (taskFilters.domain_id && String(t.domain_id || '') !== String(taskFilters.domain_id)) return false;
    if (taskFilters.status === 'Draft' && !isDraft) return false;
    if (taskFilters.status === 'AssignedLive' && isDraft) return false;
    if (taskFilters.status === 'Submitted' && Number(t.submission_count || 0) <= Number(t.reviewed_count || 0)) return false;
    if (taskFilters.status === 'Reviewed' && Number(t.reviewed_count || 0) === 0) return false;
    if (qLower) {
      const hay = `${t.title} ${t.description || ''} ${t.batch_name || ''} ${t.domain_name || ''} ${t.student_name || ''}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const filteredQueue = queue.filter((q) => {
    if (taskFilters.status && q.status !== taskFilters.status) return false;
    if (taskFilters.batch_id) {
      const targetBatch = ctx.batches.find((b) => String(b.id) === String(taskFilters.batch_id));
      if (targetBatch && q.batch_name !== targetBatch.name) return false;
    }
    if (taskFilters.domain_id) {
      const targetDom = ctx.domains.find((d) => String(d.id) === String(taskFilters.domain_id));
      if (targetDom && q.domain_name !== targetDom.name) return false;
    }
    if (qLower) {
      const hay = `${q.student_name} ${q.task_title} ${q.batch_name || ''} ${q.domain_name || ''}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const taskResetKey = `${taskFilters.batch_id}|${taskFilters.domain_id}|${taskFilters.status}|${qLower}`;
  const tasksPag = usePagination(filteredTasks, 8, taskResetKey);
  const queuePag = usePagination(filteredQueue, 10, taskResetKey);

  if (loading) return <LoadingSpinner />;

  const unverifiedCount = queue.filter((q) => q.status === 'Submitted').length;
  const assignedTasksList = tasks.filter((t) => Number(t.is_assigned) !== 0);
  const draftTasksCount = tasks.filter((t) => Number(t.is_assigned) === 0).length;
  const totalAssignedTargets = assignedTasksList.reduce((sum, t) => sum + Number(t.assigned_count || 0), 0);
  const totalSubmittedCount = assignedTasksList.reduce((sum, t) => sum + Number(t.submission_count || 0), 0);
  const totalVerifiedCount = assignedTasksList.reduce((sum, t) => sum + Number(t.reviewed_count || 0), 0);
  const totalPendingCount = Math.max(0, totalAssignedTargets - totalSubmittedCount);

  return (
    <div className="space-y-6">
      {/* Task Completion Counts Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="kairo-card p-4 border-l-4 border-l-[#0062E6]">
          <p className="text-[11px] font-bold uppercase text-[#475D7D]">Tasks Live / Drafts</p>
          <p className="text-2xl font-display font-extrabold text-[#07152E] mt-1">
            {assignedTasksList.length}{' '}
            {draftTasksCount > 0 && (
              <span className="text-xs font-bold text-amber-600 align-middle">
                (+{draftTasksCount} Draft)
              </span>
            )}
          </p>
        </div>
        <div className="kairo-card p-4 border-l-4 border-l-[#0EC5F3]">
          <p className="text-[11px] font-bold uppercase text-[#475D7D]">Completed / Submitted</p>
          <p className="text-2xl font-display font-extrabold text-[#0062E6] mt-1">{totalSubmittedCount}</p>
        </div>
        <div className="kairo-card p-4 border-l-4 border-l-emerald-500">
          <p className="text-[11px] font-bold uppercase text-[#475D7D]">Verified</p>
          <p className="text-2xl font-display font-extrabold text-emerald-600 mt-1">{totalVerifiedCount}</p>
        </div>
        <div className="kairo-card p-4 border-l-4 border-l-amber-500">
          <p className="text-[11px] font-bold uppercase text-[#475D7D]">Pending Across Interns</p>
          <p className="text-2xl font-display font-extrabold text-amber-600 mt-1">{totalPendingCount}</p>
        </div>
      </div>
      {/* Header, Tabs & Filters */}
      <div className="kairo-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('tasks')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
                tab === 'tasks' ? 'bg-[#0062E6] text-white shadow' : 'bg-[#F4F8FD] text-[#475D7D]'
              }`}
            >
              <ClipboardList className="w-4 h-4" /> Tasks &amp; Draft PDFs ({filteredTasks.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('verify')}
              className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all ${
                tab === 'verify' ? 'bg-[#0062E6] text-white shadow' : 'bg-[#F4F8FD] text-[#475D7D]'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" /> Verify Submissions ({filteredQueue.length})
              {unverifiedCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#07152E] text-[10px] font-extrabold">
                  {unverifiedCount} Pending
                </span>
              )}
            </button>
          </div>

          <button type="button" onClick={() => setCreateOpen(true)} className="kairo-btn-primary text-xs">
            <Plus className="w-4 h-4" /> Add Task / Upload PDF
          </button>
        </div>

        {/* Clean Filters Row */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-3 border-t border-blue-600/10">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search task or student..."
              className="kairo-input pl-9 text-xs py-2"
              value={taskFilters.search}
              onChange={(e) => setTaskFilters({ ...taskFilters, search: e.target.value })}
            />
          </div>
          <select
            className="kairo-input text-xs py-2"
            value={taskFilters.batch_id}
            onChange={(e) => setTaskFilters({ ...taskFilters, batch_id: e.target.value })}
          >
            <option value="">All Internships</option>
            {ctx.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            className="kairo-input text-xs py-2"
            value={taskFilters.domain_id}
            onChange={(e) => setTaskFilters({ ...taskFilters, domain_id: e.target.value })}
          >
            <option value="">All Domains</option>
            {ctx.domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            className="kairo-input text-xs py-2"
            value={taskFilters.status}
            onChange={(e) => setTaskFilters({ ...taskFilters, status: e.target.value })}
          >
            <option value="">All Tasks (Assigned + Drafts)</option>
            <option value="Draft">Draft PDFs Only (Not Assigned)</option>
            <option value="AssignedLive">Assigned Live Only</option>
            <option value="Submitted">Awaiting Verification</option>
            <option value="Reviewed">Verified</option>
          </select>
        </div>
      </div>

      {tab === 'tasks' ? (
        filteredTasks.length === 0 ? (
          <div className="kairo-card">
            <EmptyState
              icon={ClipboardList}
              title="No matching tasks found"
              description="Try clearing filters or click 'Add Task / Upload PDF' to save task PDFs and assign them when ready."
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              {tasksPag.pagedItems.map((t) => {
                const isDraft = Number(t.is_assigned) === 0;
                const assigned = Number(t.assigned_count || 0);
                const submitted = Number(t.submission_count || 0);
                const verified = Number(t.reviewed_count || 0);
                const pending = Math.max(0, assigned - submitted);
                return (
                  <div
                    key={t.id}
                    className={`kairo-card p-5 flex flex-col justify-between gap-4 ${
                      isDraft ? 'border-amber-300/70 bg-amber-50/20' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold uppercase text-[#0062E6] bg-[#E8F2FC] px-2.5 py-0.5 rounded-full">
                            {t.student_name
                              ? `Student: ${t.student_name}`
                              : t.batch_name
                              ? `Internship: ${t.batch_name}`
                              : t.domain_name
                              ? `Domain: ${t.domain_name}`
                              : 'General Draft PDF'}
                          </span>
                          <span
                            className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full border ${
                              isDraft
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isDraft ? 'Draft · Hidden from Students' : 'Assigned Live'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(t.id)}
                          className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg shrink-0"
                          title="Move Task to Recycle Bin"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <h3 className="text-base font-display font-bold text-[#07152E] mt-2">{t.title}</h3>
                      {t.description && <p className="text-xs text-[#475D7D] mt-1">{t.description}</p>}
                      <p className="text-xs text-[#475D7D] mt-2">
                        Deadline: <strong>{t.deadline || 'Set when assigning'}</strong>
                        {t.creator_name && <> • By {t.creator_name}</>}
                      </p>
                      {t.attachment_path && (
                        <a
                          href={t.attachment_path}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#0062E6] bg-[#EFF6FF] border border-blue-600/15 px-3 py-1.5 rounded-lg hover:bg-[#DBEAFE]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {t.attachment_name || 'View Task PDF'}
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-blue-600/10">
                      {isDraft ? (
                        <>
                          <span className="text-[11px] font-semibold text-amber-800">
                            Saved in PDF library · Not visible to students yet
                          </span>
                          <button
                            type="button"
                            onClick={() => openAssignDraftModal(t)}
                            className="kairo-btn-primary text-xs py-1.5 px-3.5"
                          >
                            <Send className="w-3.5 h-3.5" /> Assign to Students
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[#07152E]">
                              Assigned: {assigned}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0062E6]">
                              Done: {submitted}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                              Verified: {verified}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
                              Pending: {pending}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUnassignToDraft(t.id)}
                              title="Hide from students (move back to Draft)"
                              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-[#475D7D] hover:text-[#07152E] hover:bg-slate-50 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <EyeOff className="w-3 h-3" /> Unassign
                            </button>
                            <button
                              type="button"
                              onClick={() => openTaskSubmissions(t)}
                              className="kairo-btn-secondary text-xs py-1.5 px-3"
                            >
                              Check &amp; Verify
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="kairo-card px-5 pb-4">
              <Pagination
                page={tasksPag.page}
                totalPages={tasksPag.totalPages}
                totalItems={tasksPag.totalItems}
                pageSize={tasksPag.pageSize}
                onPageChange={tasksPag.setPage}
                onPageSizeChange={tasksPag.setPageSize}
              />
            </div>
          </div>
        )
      ) : (
        <div className="kairo-card p-6 overflow-x-auto">
          <h3 className="text-base font-display font-bold text-[#07152E] mb-4">
            Student Task Verification Queue
          </h3>
          {filteredQueue.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No matching student submissions" />
          ) : (
            <>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                    <th className="py-2.5 pr-4">Student</th>
                    <th className="py-2.5 pr-4">Task</th>
                    <th className="py-2.5 pr-4">Work Submitted</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {queuePag.pagedItems.map((q) => (
                    <tr key={q.id} className="hover:bg-[#F4F8FD]/60">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-[#07152E]">{q.student_name}</p>
                        <p className="text-xs text-[#475D7D]">{q.batch_name || q.domain_name}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-[#07152E]">{q.task_title}</td>
                      <td className="py-3 pr-4 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          {q.screenshots?.length > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 font-bold">
                              <ImageIcon className="w-3 h-3" /> {q.screenshots.length} Screenshot(s)
                            </span>
                          )}
                          {q.file_name && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-[#0062E6] font-bold">
                              <FileText className="w-3 h-3" /> {q.file_name}
                            </span>
                          )}
                        </div>
                        {q.notes && <p className="text-[#475D7D] mt-1 truncate max-w-xs">{q.notes}</p>}
                      </td>
                      <td className="py-3 pr-4">
                        <StatusBadge
                          status={q.status}
                          label={q.status === 'Reviewed' ? 'Verified' : 'Awaiting Verification'}
                        />
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => openInspectAndVerify(q)}
                          className="kairo-btn-primary text-xs py-1.5 px-3"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {q.status === 'Reviewed' ? 'Inspect / Edit' : 'Check & Verify'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Pagination
                page={queuePag.page}
                totalPages={queuePag.totalPages}
                totalItems={queuePag.totalItems}
                pageSize={queuePag.pageSize}
                onPageChange={queuePag.setPage}
                onPageSizeChange={queuePag.setPageSize}
              />
            </>
          )}
        </div>
      )}

      {/* Add / Draft / Assign Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Task PDF (Save Draft or Assign Now)"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/15 space-y-2">
            <label className="kairo-label mb-0">When should students see this task?</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setForm({ ...form, assign_now: false })}
                className={`py-2 px-3 rounded-xl text-xs font-bold border text-left transition-all ${
                  !form.assign_now
                    ? 'bg-amber-500 text-white border-amber-500 shadow'
                    : 'bg-white text-[#475D7D] border-blue-600/15'
                }`}
              >
                Save as Draft PDF
                <span className="block text-[10px] font-normal opacity-90">
                  Hidden from students until you click Assign
                </span>
              </button>
              <button
                type="button"
                onClick={() => setForm({ ...form, assign_now: true })}
                className={`py-2 px-3 rounded-xl text-xs font-bold border text-left transition-all ${
                  form.assign_now
                    ? 'bg-[#0062E6] text-white border-[#0062E6] shadow'
                    : 'bg-white text-[#475D7D] border-blue-600/15'
                }`}
              >
                Assign Immediately
                <span className="block text-[10px] font-normal opacity-90">
                  Published &amp; notified to students right away
                </span>
              </button>
            </div>
          </div>

          <div>
            <label className="kairo-label">Task Title *</label>
            <input
              type="text"
              required
              className="kairo-input"
              placeholder="e.g. Week 2 REST API Assignment"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Instructions / Description</label>
            <textarea
              rows={2}
              className="kairo-input"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 space-y-3">
            <label className="kairo-label mb-0">
              Target Audience {form.assign_now ? '*' : '(Optional for Draft)'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                ['batch', 'Batch'],
                ['domain', 'Domain'],
                ['student', 'Single Student'],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm({ ...form, targetType: k })}
                  className={`py-2 rounded-xl text-xs font-bold ${
                    form.targetType === k
                      ? 'bg-[#0062E6] text-white'
                      : 'bg-white text-[#475D7D] border border-blue-600/15'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {form.targetType === 'batch' && (
              <select
                required={form.assign_now}
                className="kairo-input"
                value={form.batch_id}
                onChange={(e) => setForm({ ...form, batch_id: e.target.value })}
              >
                <option value="">— Select Batch {form.assign_now ? '' : '(Optional)'} —</option>
                {ctx.batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.domain_name})
                  </option>
                ))}
              </select>
            )}
            {form.targetType === 'domain' && (
              <select
                required={form.assign_now}
                className="kairo-input"
                value={form.domain_id}
                onChange={(e) => setForm({ ...form, domain_id: e.target.value })}
              >
                <option value="">— Select Domain {form.assign_now ? '' : '(Optional)'} —</option>
                {ctx.domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            {form.targetType === 'student' && (
              <select
                required={form.assign_now}
                className="kairo-input"
                value={form.student_id}
                onChange={(e) => setForm({ ...form, student_id: e.target.value })}
              >
                <option value="">— Select Student {form.assign_now ? '' : '(Optional)'} —</option>
                {ctx.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.batch_name || 'No Batch'})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="kairo-label">
              Deadline {form.assign_now ? '*' : '(Optional for Draft — can set when assigning)'}
            </label>
            <input
              type="datetime-local"
              required={form.assign_now}
              className="kairo-input"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Task Brief PDF / Reference File (PDF recommended)</label>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.zip"
              className="kairo-input"
              onChange={(e) => setForm({ ...form, attachment: e.target.files?.[0] || null })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              {form.assign_now ? 'Assign Task Now' : 'Save Draft PDF'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Saved Draft Task Modal */}
      <Modal
        open={assignModal.open}
        onClose={() =>
          setAssignModal({
            open: false,
            task: null,
            targetType: 'batch',
            batch_id: '',
            domain_id: '',
            student_id: '',
            deadline: '',
            saving: false,
          })
        }
        title={`Assign Task to Students: ${assignModal.task?.title || ''}`}
      >
        <form onSubmit={handleAssignDraftSubmit} className="space-y-4">
          <p className="text-xs text-[#475D7D]">
            Select target internship/domain/student and submission deadline. Students will receive this task and its PDF immediately once assigned.
          </p>
          <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 space-y-3">
            <label className="kairo-label mb-0">Assign Target *</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                ['batch', 'Batch'],
                ['domain', 'Domain'],
                ['student', 'Single Student'],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setAssignModal((p) => ({ ...p, targetType: k }))}
                  className={`py-2 rounded-xl text-xs font-bold ${
                    assignModal.targetType === k
                      ? 'bg-[#0062E6] text-white'
                      : 'bg-white text-[#475D7D] border border-blue-600/15'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            {assignModal.targetType === 'batch' && (
              <select
                required
                className="kairo-input"
                value={assignModal.batch_id}
                onChange={(e) => setAssignModal((p) => ({ ...p, batch_id: e.target.value }))}
              >
                <option value="">— Select Batch —</option>
                {ctx.batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.domain_name})
                  </option>
                ))}
              </select>
            )}
            {assignModal.targetType === 'domain' && (
              <select
                required
                className="kairo-input"
                value={assignModal.domain_id}
                onChange={(e) => setAssignModal((p) => ({ ...p, domain_id: e.target.value }))}
              >
                <option value="">— Select Domain —</option>
                {ctx.domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
            {assignModal.targetType === 'student' && (
              <select
                required
                className="kairo-input"
                value={assignModal.student_id}
                onChange={(e) => setAssignModal((p) => ({ ...p, student_id: e.target.value }))}
              >
                <option value="">— Select Student —</option>
                {ctx.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.batch_name || 'No Batch'})
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="kairo-label">Submission Deadline *</label>
            <input
              type="datetime-local"
              required
              className="kairo-input"
              value={assignModal.deadline}
              onChange={(e) => setAssignModal((p) => ({ ...p, deadline: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAssignModal((p) => ({ ...p, open: false }))}
              className="kairo-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={assignModal.saving} className="kairo-btn-primary">
              <Send className="w-3.5 h-3.5" />
              {assignModal.saving ? 'Assigning...' : 'Assign Task to Students'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Task Submissions Modal */}
      <Modal
        open={Boolean(taskSubsModal)}
        onClose={() => setTaskSubsModal(null)}
        title={`Submissions: ${taskSubsModal?.title || ''}`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-3">
          {taskSubs.map((s) => (
            <div
              key={s.student_id}
              className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-sm text-[#07152E]">{s.student_name}</p>
                  <StatusBadge
                    status={s.status || 'Pending'}
                    label={s.status === 'Reviewed' ? 'Verified' : s.status || 'Pending'}
                  />
                </div>
                <p className="text-xs text-[#475D7D]">{s.student_email}</p>
                {s.file_path && (
                  <a
                    href={s.file_path}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-[#0062E6] hover:underline inline-flex items-center gap-1 mt-1"
                  >
                    <Download className="w-3 h-3" /> {s.file_name}
                  </a>
                )}
                {s.status === 'Reviewed' && (
                  <p className="text-xs font-bold text-emerald-700 mt-1">
                    Verified — {s.remark || 'Completed'}
                  </p>
                )}
              </div>

              {s.submission_id && (
                <button
                  type="button"
                  onClick={() => openInspectAndVerify(s)}
                  className="kairo-btn-primary text-xs shrink-0"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {s.status === 'Reviewed' ? 'Inspect / Update' : 'Check & Verify'}
                </button>
              )}
            </div>
          ))}
        </div>
      </Modal>

      {/* Inline Submission Inspector & Verification Modal (Preview Without Download) */}
      <Modal
        open={Boolean(gradeTarget)}
        onClose={() => setGradeTarget(null)}
        title={`Inspect & Verify: ${gradeTarget?.student_name || ''}`}
        subtitle={gradeTarget?.task_title || taskSubsModal?.title || ''}
        maxWidth="max-w-4xl"
      >
        {gradeTarget && (
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Inline Preview Pane (Screenshots, PDF iframe, Image, ZIP tree, Link) */}
            <div className="lg:col-span-7 space-y-4">
              {gradeTarget.screenshots?.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5">
                  <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-[#0062E6]" />
                    Submitted Screenshots ({gradeTarget.screenshots.length}) — Click to Zoom
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {gradeTarget.screenshots.map((sc, i) => (
                      <img
                        key={i}
                        src={sc.path}
                        alt={sc.name}
                        onClick={() => setZoomImg(zoomImg === sc.path ? null : sc.path)}
                        className="h-28 w-full object-cover rounded-xl border border-blue-600/20 cursor-pointer hover:opacity-90"
                      />
                    ))}
                  </div>
                  {zoomImg && (
                    <div className="pt-2">
                      <img
                        src={zoomImg}
                        alt="Preview Zoom"
                        className="w-full max-h-[360px] object-contain rounded-xl bg-white border border-blue-600/20"
                      />
                    </div>
                  )}
                </div>
              )}

              {gradeTarget.file_path && (
                <div className="p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5">
                      <FileArchive className="w-4 h-4 text-[#0062E6]" />
                      Inline File Preview: {gradeTarget.file_name}
                    </p>
                    <a
                      href={gradeTarget.file_path}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-bold text-[#0062E6] hover:underline inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" /> Open Full Tab
                    </a>
                  </div>

                  {/\.pdf$/i.test(gradeTarget.file_path) ? (
                    <iframe
                      src={gradeTarget.file_path}
                      title="PDF Inline Preview"
                      className="w-full h-[360px] rounded-xl border border-blue-600/15 bg-white"
                    />
                  ) : /\.(png|jpe?g|webp)$/i.test(gradeTarget.file_path) ? (
                    <img
                      src={gradeTarget.file_path}
                      alt={gradeTarget.file_name}
                      className="w-full max-h-[360px] object-contain rounded-xl bg-white border"
                    />
                  ) : /\.zip$/i.test(gradeTarget.file_path) ? (
                    <div className="rounded-xl bg-white border border-blue-600/15 p-3 max-h-64 overflow-y-auto">
                      {zipLoading ? (
                        <p className="text-xs text-[#475D7D]">Inspecting ZIP contents...</p>
                      ) : zipEntries.length === 0 ? (
                        <p className="text-xs text-[#475D7D]">No readable file entries inside ZIP.</p>
                      ) : (
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-[#475D7D] border-b">
                              <th className="py-1">File Inside Archive</th>
                              <th className="py-1 text-right">Size</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {zipEntries.map((ent, idx) => (
                              <tr key={idx}>
                                <td className="py-1 font-mono text-[#07152E] break-all">{ent.name}</td>
                                <td className="py-1 text-right text-[#475D7D] whitespace-nowrap">
                                  {(ent.uncompressedSize / 1024).toFixed(1)} KB
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[#475D7D]">
                      Use &quot;Open Full Tab&quot; above to inspect this file format.
                    </p>
                  )}
                </div>
              )}

              {gradeTarget.notes && (
                <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/15 text-xs">
                  <p className="font-bold text-[#07152E] mb-1">Student Notes</p>
                  <p className="text-[#475D7D]">{gradeTarget.notes}</p>
                </div>
              )}
            </div>

            {/* Task Verification Form (Count-based, No Marks) */}
            <form onSubmit={handleVerifySave} className="lg:col-span-5 space-y-4 p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 h-fit">
              <h4 className="font-display font-bold text-base text-[#07152E]">
                Task Verification
              </h4>
              <div>
                <label className="kairo-label">Verification Remarks / Feedback</label>
                <textarea
                  rows={4}
                  placeholder="e.g. Screenshots & code verified — clean implementation!"
                  className="kairo-input bg-white"
                  value={gradeForm.remark}
                  onChange={(e) => setGradeForm({ ...gradeForm, remark: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setGradeTarget(null)} className="kairo-btn-secondary">
                  Close
                </button>
                <button type="submit" className="kairo-btn-primary">
                  <CheckCircle2 className="w-4 h-4" /> Confirm &amp; Verify
                </button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function LiveAttendanceView() {
  const [sessions, setSessions] = useState([]);
  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [selectedDateFilter, setSelectedDateFilter] = useState('');
  const [viewScope, setViewScope] = useState('day'); // 'day' | 'slot'
  const [showCalendar, setShowCalendar] = useState(false);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [calPickedDate, setCalPickedDate] = useState('');
  const [liveState, setLiveState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [rosterModal, setRosterModal] = useState(null);
  const [roster, setRoster] = useState([]);
  const [rosterFilter, setRosterFilter] = useState('All');
  const [rosterSearch, setRosterSearch] = useState('');
  const [modalSearch, setModalSearch] = useState('');
  const [reasonModal, setReasonModal] = useState({ open: false, student: null, sessionId: null, status: 'Absent', reason: '' });
  const [lastSyncAt, setLastSyncAt] = useState('');

  const [form, setForm] = useState({
    topic: '',
    duration_mins: 10,
    slot_label: 'Slot 1',
  });

  const loadBatchLive = async (
    bId,
    { sessId = selectedSessionId, dateStr = selectedDateFilter, scope = viewScope } = {}
  ) => {
    if (!bId) return;
    try {
      const params = {};
      if (sessId) params.session_id = sessId;
      if (dateStr) params.date = dateStr;
      if (scope) params.scope = scope;
      const res = await api.get(`/ops/attendance/batch-live/${bId}`, { params });
      setLiveState(res.data);
      setLastSyncAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch {
      // keep existing liveState silently on background poll
    }
  };

  const loadAll = async (targetBatchId, opts = {}) => {
    try {
      const [sRes, cRes] = await Promise.all([
        api.get('/ops/attendance/sessions'),
        api.get('/ops/context'),
      ]);
      setSessions(sRes.data.sessions || []);
      const bList = cRes.data.batches || [];
      setBatches(bList);
      const chosenId = targetBatchId || selectedBatchId || (bList[0] ? String(bList[0].id) : '');
      if (chosenId) {
        if (!selectedBatchId) setSelectedBatchId(chosenId);
        await loadBatchLive(chosenId, opts);
      }
    } catch {
      toast.error('Failed to load attendance data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!selectedBatchId) return undefined;
    const opts = { sessId: selectedSessionId, dateStr: selectedDateFilter, scope: viewScope };
    loadBatchLive(selectedBatchId, opts);
    const timer = setInterval(() => {
      loadBatchLive(selectedBatchId, opts);
    }, 4000);
    return () => clearInterval(timer);
  }, [selectedBatchId, selectedSessionId, selectedDateFilter, viewScope]);

  const handleStartLive = async (e) => {
    e.preventDefault();
    if (!selectedBatchId) {
      toast.error('Please select an Internship first');
      return;
    }
    try {
      const res = await api.post('/ops/attendance/sessions', {
        batch_id: selectedBatchId,
        topic: form.topic,
        duration_mins: form.duration_mins,
        slot_label: form.slot_label,
      });
      toast.success(res.data.message);
      setForm((p) => ({ ...p, topic: '' }));
      setSelectedSessionId('');
      setSelectedDateFilter('');
      setViewScope('day');
      loadAll(selectedBatchId, { sessId: '', dateStr: '', scope: 'day' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not start attendance');
    }
  };

  const handleToggle = async (sess) => {
    const nextState = !sess.is_currently_live;
    try {
      const res = await api.put(`/ops/attendance/sessions/${sess.id}/toggle`, {
        is_active: nextState,
        duration_mins: 10,
      });
      toast.success(res.data.message);
      loadAll(selectedBatchId);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Toggle failed');
    }
  };

  const inlineOverrideStatus = async (sessionId, studentId, status, mode = 'Offline', reason = undefined) => {
    try {
      await api.put(`/ops/attendance/sessions/${sessionId}/override`, {
        student_id: studentId,
        status,
        mode,
        reason,
      });
      toast.success(status === 'Present' ? `Marked Present (${mode})` : `Updated to ${status}`);
      loadBatchLive(selectedBatchId);
      loadAll(selectedBatchId);
    } catch {
      toast.error('Failed to update attendance');
    }
  };

  const saveReasonOverride = async (e) => {
    e.preventDefault();
    if (!reasonModal.sessionId || !reasonModal.student) return;
    await inlineOverrideStatus(
      reasonModal.sessionId,
      reasonModal.student.student_id,
      reasonModal.status,
      'Offline',
      reasonModal.reason
    );
    setReasonModal({ open: false, student: null, sessionId: null, status: 'Absent', reason: '' });
  };

  const openRoster = async (sess) => {
    try {
      const res = await api.get(`/ops/attendance/sessions/${sess.id}/roster`);
      setRoster(res.data.roster || []);
      setModalSearch('');
      setRosterModal(sess);
    } catch {
      toast.error('Failed to load session roster');
    }
  };

  const overrideStatus = async (studentId, status, mode = 'Offline') => {
    try {
      await api.put(`/ops/attendance/sessions/${rosterModal.id}/override`, {
        student_id: studentId,
        status,
        mode,
      });
      toast.success(status === 'Present' ? `Marked Present (${mode})` : `Marked ${status}`);
      openRoster(rosterModal);
      loadAll(selectedBatchId, selectedSessionId);
    } catch {
      toast.error('Failed to update attendance');
    }
  };

  const liveStudents = liveState?.students || [];
  const presentCount = liveStudents.filter((st) => st.attendance_status === 'Present').length;
  const slot1Count = liveStudents.filter((st) => st.attendance_status === 'Present' && (st.attended_slot || 'Slot 1') === 'Slot 1').length;
  const slot2Count = liveStudents.filter((st) => st.attendance_status === 'Present' && st.attended_slot === 'Slot 2').length;
  const offlineCount = liveStudents.filter((st) => st.attendance_status === 'Present' && st.attendance_mode !== 'Online').length;
  const onlineCount = liveStudents.filter((st) => st.attendance_status === 'Present' && st.attendance_mode === 'Online').length;
  const pendingCount = liveStudents.filter((st) => st.attendance_status !== 'Present' && st.attendance_status !== 'OtherSlot').length;
  const reasonCount = liveStudents.filter((st) => Boolean(st.absence_reason && st.absence_reason.trim())).length;
  const rosterSearchTrim = rosterSearch.trim().toLowerCase();
  const rosterSearchDigits = rosterSearchTrim.replace(/\D/g, '');
  const filteredLiveStudents = liveStudents.filter((st) => {
    if (rosterFilter === 'Slot1' && !(st.attendance_status === 'Present' && (st.attended_slot || 'Slot 1') === 'Slot 1')) return false;
    if (rosterFilter === 'Slot2' && !(st.attendance_status === 'Present' && st.attended_slot === 'Slot 2')) return false;
    if (rosterFilter === 'Online' && !(st.attendance_status === 'Present' && st.attendance_mode === 'Online')) return false;
    if (rosterFilter === 'Offline' && !(st.attendance_status === 'Present' && st.attendance_mode !== 'Online')) return false;
    if (rosterFilter === 'Pending' && (st.attendance_status === 'Present' || st.attendance_status === 'OtherSlot')) return false;
    if (rosterFilter === 'WithReason' && !Boolean(st.absence_reason && st.absence_reason.trim())) return false;
    if (rosterSearchTrim) {
      const hay = [st.name, st.mobile, st.email, st.college].filter(Boolean).join(' ').toLowerCase();
      const digitHit = rosterSearchDigits && String(st.mobile || '').includes(rosterSearchDigits);
      if (!hay.includes(rosterSearchTrim) && !digitHit) return false;
    }
    return true;
  });
  const liveRosterPag = usePagination(
    filteredLiveStudents,
    10,
    `${selectedBatchId}|${selectedDateFilter}|${selectedSessionId}|${rosterFilter}|${rosterSearchTrim}`
  );
  const sessionsPag = usePagination(sessions, 10, selectedBatchId);

  const modalSearchTrim = modalSearch.trim().toLowerCase();
  const modalSearchDigits = modalSearchTrim.replace(/\D/g, '');
  const filteredModalRoster = roster.filter((r) => {
    if (!modalSearchTrim) return true;
    const hay = [r.name, r.mobile, r.email].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(modalSearchTrim) || (modalSearchDigits && String(r.mobile || '').includes(modalSearchDigits));
  });

  if (loading) return <LoadingSpinner />;

  const activeSession = liveState?.activeSession;
  const trackSession = liveState?.trackSession;
  const recentSessions = liveState?.recentSessions || [];
  const daySessions = liveState?.daySessions || [];
  const todayStr = liveState?.todayStr || new Date().toISOString().slice(0, 10);
  const yesterdayStr = liveState?.yesterdayStr || (() => {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return dt.toISOString().slice(0, 10);
  })();
  const activeTrackDate = liveState?.trackDate || selectedDateFilter || todayStr;
  const activeViewScope = liveState?.viewScope || viewScope;
  const formatSessionChipDate = (s) => {
    const d = s.session_date_str || String(s.session_date).slice(0, 10);
    if (d === todayStr) return `Today (${d.slice(5)})`;
    if (d === yesterdayStr) return `Yesterday (${d.slice(5)})`;
    return d;
  };
  const visibleChips = selectedDateFilter
    ? recentSessions.filter((rs) => (rs.session_date_str || String(rs.session_date).slice(0, 10)) === selectedDateFilter)
    : recentSessions.slice(0, 10);

  // Topics Calendar helpers
  const sessionsByCalDate = {};
  for (const rs of recentSessions) {
    const dk = rs.session_date_str || String(rs.session_date).slice(0, 10);
    if (!sessionsByCalDate[dk]) sessionsByCalDate[dk] = [];
    sessionsByCalDate[dk].push(rs);
  }
  const calYear = calMonth.getFullYear();
  const calMonIdx = calMonth.getMonth();
  const daysInCalMonth = new Date(calYear, calMonIdx + 1, 0).getDate();
  const startCalDay = new Date(calYear, calMonIdx, 1).getDay();
  const calCells = [];
  for (let i = 0; i < startCalDay; i++) calCells.push(null);
  for (let d = 1; d <= daysInCalMonth; d++) {
    const dateStr = `${calYear}-${String(calMonIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    calCells.push({ day: d, dateStr, list: sessionsByCalDate[dateStr] || [] });
  }
  const inspectedCalDate = calPickedDate || activeTrackDate;
  const inspectedCalTopics = sessionsByCalDate[inspectedCalDate] || [];

  return (
    <div className="space-y-6">
      {/* Step 1: Select Internship First */}
      <div className="kairo-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#EFF6FF] text-[#0062E6] flex items-center justify-center shrink-0">
              <CalendarCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-display font-bold text-[#07152E]">
                Live Internship Presenty Console
              </h2>
              <p className="text-xs text-[#475D7D]">
                Step 1: Select an Internship to inspect enrolled students • Step 2: Turn Presenty ON to watch check-ins appear live
              </p>
            </div>
          </div>

          <div className="w-full sm:w-72">
            <label className="kairo-label">Select Internship *</label>
            <select
              className="kairo-input"
              value={selectedBatchId}
              onChange={(e) => {
                setSelectedBatchId(e.target.value);
                setSelectedSessionId('');
                setSelectedDateFilter('');
                setViewScope('day');
                setRosterFilter('All');
                setRosterSearch('');
              }}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Quick Internship Switcher Pills */}
        {batches.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {batches.map((b) => {
              const selected = String(b.id) === String(selectedBatchId);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSelectedBatchId(String(b.id));
                    setSelectedSessionId('');
                    setSelectedDateFilter('');
                    setViewScope('day');
                    setRosterFilter('All');
                    setRosterSearch('');
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all border ${
                    selected
                      ? 'text-white border-transparent shadow-kairo-btn'
                      : 'bg-[#F4F8FD] text-[#07152E] border-blue-600/15 hover:bg-[#E8F2FC]'
                  }`}
                  style={
                    selected
                      ? { background: 'linear-gradient(135deg, #0EC5F3, #0062E6)' }
                      : undefined
                  }
                >
                  {b.name}
                </button>
              );
            })}
          </div>
        )}

        {/* Step 2: Live Presenty Status / Starter for Selected Internship */}
        {activeSession ? (
          <div className="p-4 sm:p-5 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                Presenty LIVE NOW — {liveState?.batch?.name}
                <span className="px-2 py-0.5 rounded-full bg-[#07152E] text-white text-[10px]">
                  {activeSession.slot_label || 'Slot 1'}
                </span>
              </div>
              <p className="text-sm font-bold text-[#07152E]">
                Topic: {activeSession.topic}
              </p>
              <p className="text-xs text-[#475D7D] flex flex-wrap items-center gap-2">
                <span>Window ends at <span className="font-mono font-bold">{String(activeSession.open_to).slice(11, 16)}</span></span>
                <span>• Today Present: <strong className="text-emerald-700">{presentCount} / {liveStudents.length}</strong></span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0062E6] font-bold">Slot 1: {slot1Count}</span>
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 font-bold">Slot 2: {slot2Count}</span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[#07152E] font-bold">Offline: {offlineCount}</span>
                <span className="px-2 py-0.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-800 font-bold">Online: {onlineCount}</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold">Pending: {pendingCount}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleToggle(activeSession)}
              className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-2 shadow-sm"
            >
              <Power className="w-4 h-4" /> Turn {activeSession.slot_label || 'Presenty'} OFF
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleStartLive}
            className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 grid sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-3">
              <label className="kairo-label">Timing Slot *</label>
              <div className="grid grid-cols-2 gap-1.5 bg-white p-1 rounded-xl border border-blue-600/15">
                {['Slot 1', 'Slot 2'].map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, slot_label: slot }))}
                    className={`py-2 rounded-lg text-xs font-bold transition-all ${
                      form.slot_label === slot
                        ? 'bg-[#0062E6] text-white shadow-xs'
                        : 'text-[#475D7D] hover:bg-[#F4F8FD]'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-4">
              <label className="kairo-label">
                What was taught in {form.slot_label}? *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. JWT Authentication & React Hooks"
                className="kairo-input bg-white"
                value={form.topic}
                onChange={(e) => setForm({ ...form, topic: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="kairo-label">Window (Mins)</label>
              <input
                type="number"
                min={1}
                max={120}
                className="kairo-input bg-white"
                value={form.duration_mins}
                onChange={(e) => setForm({ ...form, duration_mins: Number(e.target.value) })}
              />
            </div>
            <div className="sm:col-span-3 flex flex-wrap gap-2">
              <button type="submit" className="kairo-btn-primary flex-1 text-xs py-2.5">
                <Radio className="w-4 h-4" /> Start {form.slot_label} ON
              </button>
              {liveState?.latestSession && (
                <button
                  type="button"
                  onClick={() => handleToggle(liveState.latestSession)}
                  className="kairo-btn-secondary text-xs py-2.5 px-3"
                  title={`Re-open ${liveState.latestSession.slot_label || 'last'} session for 10 mins`}
                >
                  Re-open ({liveState.latestSession.slot_label || 'Last'})
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      {/* Step 3: Real-Time Enrolled Students Roster for Selected Internship */}
      <div className="kairo-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-display font-bold text-[#07152E] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0062E6]" />
              Enrolled Interns — {liveState?.batch?.name || 'Select Internship'} ({liveStudents.length})
            </h3>
            <p className="text-xs text-[#475D7D] mt-0.5">
              {trackSession
                ? `Date Record (${String(trackSession.session_date_str || trackSession.session_date).slice(0, 10)} • Active/Selected: ${trackSession.slot_label || 'Slot 1'}): "${trackSession.topic}" • Combined Day Present: ${presentCount}/${liveStudents.length} (Slot 1: ${slot1Count} | Slot 2: ${slot2Count})`
                : 'No attendance session started yet for this internship. Select Slot 1 or Slot 2 above to turn Presenty ON.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Sync {lastSyncAt ? `(${lastSyncAt})` : ''}
            </span>
            <button
              type="button"
              onClick={() => loadBatchLive(selectedBatchId)}
              className="kairo-btn-secondary text-xs py-1.5 px-3"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search name or mobile no. to mark..."
                className="kairo-input pl-9 pr-8 py-1.5 text-xs w-full bg-white"
                value={rosterSearch}
                onChange={(e) => {
                  setRosterSearch(e.target.value);
                  liveRosterPag.setPage(1);
                }}
              />
              {rosterSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setRosterSearch('');
                    liveRosterPag.setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D] hover:text-[#07152E]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {[
              { key: 'All', label: `All (${liveStudents.length})` },
              { key: 'Slot1', label: `Slot 1 (${slot1Count})` },
              { key: 'Slot2', label: `Slot 2 (${slot2Count})` },
              { key: 'Offline', label: `Offline (${offlineCount})` },
              { key: 'Online', label: `Online (${onlineCount})` },
              { key: 'Pending', label: `Pending / Absent (${pendingCount})` },
              { key: 'WithReason', label: `With Reason (${reasonCount})` },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setRosterFilter(tab.key);
                  liveRosterPag.setPage(1);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  rosterFilter === tab.key
                    ? 'bg-[#0062E6] text-white border-[#0062E6]'
                    : 'bg-[#F4F8FD] text-[#475D7D] border-blue-600/15 hover:text-[#07152E]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Date Quick Filters (Today / Yesterday / Custom Date / Topics Calendar) + Slot Filter Chips */}
        <div className="mb-4 p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase text-[#475D7D] mr-1">Date Filter:</span>
              {[
                { label: 'Latest', val: '' },
                { label: `Today (${todayStr.slice(5)})`, val: todayStr },
                { label: `Yesterday (${yesterdayStr.slice(5)})`, val: yesterdayStr },
              ].map((df) => {
                const isActive = selectedDateFilter === df.val;
                return (
                  <button
                    key={df.label}
                    type="button"
                    onClick={() => {
                      setSelectedDateFilter(df.val);
                      setSelectedSessionId('');
                      setViewScope('day');
                      setRosterFilter('All');
                      liveRosterPag.setPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                      isActive
                        ? 'bg-[#0062E6] text-white border-[#0062E6] shadow-xs'
                        : 'bg-white text-[#07152E] border-blue-600/15 hover:bg-blue-50'
                    }`}
                  >
                    {df.label}
                  </button>
                );
              })}
              <input
                type="date"
                className="kairo-input py-1 px-2.5 text-xs bg-white w-auto"
                title="Jump to specific date"
                value={selectedDateFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedDateFilter(val);
                  setSelectedSessionId('');
                  setViewScope('day');
                  setRosterFilter('All');
                  liveRosterPag.setPage(1);
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowCalendar((p) => !p)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-all ${
                showCalendar
                  ? 'bg-[#07152E] text-white border-[#07152E]'
                  : 'bg-white text-[#0062E6] border-blue-600/20 hover:bg-blue-50'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {showCalendar ? 'Hide Topics Calendar' : 'Topics Calendar'}
            </button>
          </div>

          {/* Topics Calendar View */}
          {showCalendar && (
            <div className="p-4 rounded-2xl bg-white border border-blue-600/15 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display font-bold text-sm text-[#07152E]">
                    {calMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} — Teaching Topics Calendar
                  </h4>
                  <p className="text-[11px] text-[#475D7D]">
                    Click any highlighted date to see all taught topics and load that date&apos;s attendance
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCalMonth(new Date(calYear, calMonIdx - 1, 1))}
                    className="p-1.5 rounded-lg border border-blue-600/15 hover:bg-[#F4F8FD]"
                    title="Previous Month"
                  >
                    <ChevronLeft className="w-4 h-4 text-[#07152E]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const n = new Date();
                      setCalMonth(new Date(n.getFullYear(), n.getMonth(), 1));
                    }}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#F4F8FD] text-[#0062E6] hover:bg-blue-100"
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalMonth(new Date(calYear, calMonIdx + 1, 1))}
                    className="p-1.5 rounded-lg border border-blue-600/15 hover:bg-[#F4F8FD]"
                    title="Next Month"
                  >
                    <ChevronRight className="w-4 h-4 text-[#07152E]" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold uppercase text-[#475D7D]">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d} className="py-1">{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {calCells.map((cell, idx) =>
                  !cell ? (
                    <div key={`empty-${idx}`} className="min-h-[64px] rounded-xl bg-slate-50/60" />
                  ) : (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => {
                        setCalPickedDate(cell.dateStr);
                        setSelectedDateFilter(cell.dateStr);
                        setSelectedSessionId('');
                        setViewScope('day');
                        setRosterFilter('All');
                        liveRosterPag.setPage(1);
                      }}
                      className={`min-h-[64px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-all ${
                        inspectedCalDate === cell.dateStr
                          ? 'bg-[#EFF6FF] border-[#0062E6] ring-2 ring-[#0062E6]/25'
                          : cell.list.length > 0
                          ? 'bg-[#F4F8FD] border-blue-600/20 hover:border-[#0062E6]/60'
                          : 'bg-white border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span
                          className={`text-[11px] font-bold ${
                            cell.dateStr === todayStr ? 'text-[#0062E6]' : 'text-[#07152E]'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {cell.list.length > 0 && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700">
                            {cell.list.reduce((s, r) => s + Number(r.present_count || 0), 0)} P
                          </span>
                        )}
                      </div>
                      <div className="space-y-0.5 w-full mt-1">
                        {cell.list.slice(0, 2).map((sess) => (
                          <p
                            key={sess.id}
                            className="text-[9px] leading-tight font-semibold text-[#0062E6] truncate"
                            title={`${sess.slot_label || 'Slot 1'}: ${sess.topic || 'Session'}`}
                          >
                            {sess.slot_label === 'Slot 2' ? 'S2' : 'S1'}: {sess.topic || 'Session'}
                          </p>
                        ))}
                        {cell.list.length > 2 && (
                          <p className="text-[8px] font-bold text-[#475D7D]">+{cell.list.length - 2} more</p>
                        )}
                      </div>
                    </button>
                  )
                )}
              </div>

              <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
                <p className="text-[11px] font-bold uppercase text-[#0062E6] mb-1.5">
                  Topics Taught on {inspectedCalDate}
                </p>
                {inspectedCalTopics.length === 0 ? (
                  <p className="text-xs text-[#475D7D]">No attendance/teaching topic logged on this date.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2">
                    {inspectedCalTopics.map((sess) => (
                      <div
                        key={sess.id}
                        onClick={() => {
                          setSelectedDateFilter(inspectedCalDate);
                          setSelectedSessionId(String(sess.id));
                          setViewScope('slot');
                          setRosterFilter('All');
                          liveRosterPag.setPage(1);
                        }}
                        className="p-2.5 rounded-xl bg-white border border-blue-600/15 hover:border-[#0062E6] cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EFF6FF] text-[#0062E6]">
                              {sess.slot_label || 'Slot 1'}
                            </span>
                            <span className="text-[10px] font-mono text-[#475D7D]">
                              {sess.open_from?.slice(11, 16)} – {sess.open_to?.slice(11, 16)}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[#07152E] mt-1 truncate">
                            {sess.topic || 'Daily Session'}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-emerald-700 shrink-0">
                          {sess.present_count} Present →
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Slot / Date Chips Bar */}
          {(visibleChips.length > 0 || selectedDateFilter) && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-blue-600/10">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase text-[#475D7D] mr-1">
                  View Date / Slot:
                </span>
                {daySessions.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSessionId('');
                      setSelectedDateFilter(activeTrackDate);
                      setViewScope('day');
                      setRosterFilter('All');
                      liveRosterPag.setPage(1);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                      activeViewScope === 'day'
                        ? 'bg-[#0062E6] text-white border-[#0062E6] shadow-xs'
                        : 'bg-white text-[#0062E6] border-blue-600/20 hover:bg-blue-50'
                    }`}
                  >
                    Combined {activeTrackDate === todayStr ? 'Today' : activeTrackDate === yesterdayStr ? 'Yesterday' : activeTrackDate} ({daySessions.reduce((sum, s) => sum + Number(s.present_count || 0), 0)})
                  </button>
                )}
                {visibleChips.length === 0 ? (
                  <span className="text-xs text-[#475D7D] italic">
                    No attendance sessions logged on {selectedDateFilter}
                  </span>
                ) : (
                  visibleChips.map((rs) => {
                    const active = activeViewScope === 'slot' && trackSession && rs.id === trackSession.id;
                    return (
                      <button
                        key={rs.id}
                        type="button"
                        onClick={() => {
                          setSelectedDateFilter(rs.session_date_str || String(rs.session_date).slice(0, 10));
                          setSelectedSessionId(String(rs.id));
                          setViewScope('slot');
                          setRosterFilter('All');
                          liveRosterPag.setPage(1);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#07152E] text-white border-[#07152E] shadow-xs'
                            : 'bg-white text-[#07152E] border-blue-600/15 hover:bg-blue-50'
                        }`}
                        title={`${rs.slot_label || 'Slot 1'} — ${rs.topic || 'Session'} (${rs.present_count} Present, ${rs.reason_count || 0} Reasons)`}
                      >
                        {Boolean(rs.is_currently_live) && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        )}
                        <span>{formatSessionChipDate(rs)} • {rs.slot_label || 'Slot 1'}</span>
                        <span className={`text-[10px] ${active ? 'text-cyan-300' : 'text-[#475D7D]'}`}>
                          ({rs.present_count})
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
              {recentSessions.length > 1 && (
                <select
                  className="kairo-input w-full sm:w-64 text-xs py-1.5 bg-white"
                  value={trackSession?.id || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const match = recentSessions.find((r) => String(r.id) === val);
                    if (match) setSelectedDateFilter(match.session_date_str || '');
                    setSelectedSessionId(val);
                    setViewScope('slot');
                    setRosterFilter('All');
                    liveRosterPag.setPage(1);
                  }}
                >
                  {recentSessions.map((rs) => (
                    <option key={rs.id} value={rs.id}>
                      {formatSessionChipDate(rs)} [{rs.slot_label || 'Slot 1'}] — {rs.topic?.slice(0, 22) || 'Session'} ({rs.present_count} P)
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-[11px] text-[#475D7D]">
            Students mark once per day (either Slot 1 or Slot 2) — Slot 1 Present students won&apos;t receive the Slot 2 popup or be marked Absent.
          </p>
        </div>

        {filteredLiveStudents.length === 0 ? (
          <EmptyState
            icon={Users}
            title={
              liveStudents.length > 0
                ? 'No interns match your search or selected filter'
                : 'No approved/active students enrolled in this internship yet'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                  <th className="py-3 pr-4">Intern Name</th>
                  <th className="py-3 pr-4">College / Contact</th>
                  <th className="py-3 pr-4">Live Status</th>
                  <th className="py-3 pr-4">Marked Time</th>
                  {trackSession && <th className="py-3">Quick Override</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {liveRosterPag.pagedItems.map((st) => (
                  <tr key={st.student_id} className="hover:bg-[#F4F8FD]/70">
                    <td className="py-3 pr-4">
                      <p className="font-bold text-[#07152E]">{st.name}</p>
                      <p className="text-xs text-[#475D7D]">{st.email}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#475D7D]">
                      <p className="font-medium text-[#07152E]">{st.college}</p>
                      <p>{st.mobile}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {st.attendance_status === 'Present' ? (
                          <>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Present
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                st.attendance_mode === 'Online'
                                  ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                                  : 'bg-slate-100 text-[#07152E] border border-slate-200'
                              }`}
                            >
                              {st.attendance_mode === 'Online' ? (
                                <Globe className="w-3 h-3" />
                              ) : (
                                <Building2 className="w-3 h-3" />
                              )}
                              {st.attendance_mode === 'Online' ? 'Online' : 'Offline'}
                            </span>
                            {st.attended_slot && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#0062E6] border border-blue-200">
                                {st.attended_slot}
                              </span>
                            )}
                          </>
                        ) : st.attendance_status === 'Leave' ? (
                          <StatusBadge status="Leave" />
                        ) : st.attendance_status === 'OtherSlot' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-[#0062E6] border border-blue-200">
                            Present ({st.other_slot_label || 'Other Slot'})
                          </span>
                        ) : st.attendance_status === 'Waiting' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" /> Waiting Check-In
                          </span>
                        ) : st.attendance_status === 'Pending' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                            Pending (Slot 2)
                          </span>
                        ) : (
                          <StatusBadge status={st.attendance_status === 'Absent' ? 'Absent' : 'pending'} label={st.attendance_status} />
                        )}
                      </div>
                      {st.absence_reason && (
                        <p className="mt-1.5 text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 max-w-xs">
                          <span className="font-bold">Reason:</span> {st.absence_reason}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs font-mono text-[#475D7D]">
                      {st.marked_at ? String(st.marked_at).slice(11, 19) : '—'}
                    </td>
                    {trackSession && (
                      <td className="py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => inlineOverrideStatus(trackSession.id, st.student_id, 'Present', 'Offline')}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                              st.attendance_status === 'Present' && st.attendance_mode !== 'Online'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-emerald-50'
                            }`}
                          >
                            Offline
                          </button>
                          <button
                            type="button"
                            onClick={() => inlineOverrideStatus(trackSession.id, st.student_id, 'Present', 'Online')}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                              st.attendance_status === 'Present' && st.attendance_mode === 'Online'
                                ? 'bg-cyan-600 text-white'
                                : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-cyan-50'
                            }`}
                          >
                            Online
                          </button>
                          <button
                            type="button"
                            onClick={() => inlineOverrideStatus(trackSession.id, st.student_id, 'Leave')}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                              st.attendance_status === 'Leave'
                                ? 'bg-amber-500 text-white'
                                : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-amber-50'
                            }`}
                          >
                            Leave
                          </button>
                          <button
                            type="button"
                            onClick={() => inlineOverrideStatus(trackSession.id, st.student_id, 'Absent')}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                              st.attendance_status === 'Absent'
                                ? 'bg-red-600 text-white'
                                : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-red-50'
                            }`}
                          >
                            Absent
                          </button>
                          {st.attendance_status !== 'Present' && (
                            <button
                              type="button"
                              onClick={() =>
                                setReasonModal({
                                  open: true,
                                  student: st,
                                  sessionId: trackSession.id,
                                  status: st.attendance_status === 'Leave' ? 'Leave' : 'Absent',
                                  reason: st.absence_reason || '',
                                })
                              }
                              title="Add / Edit Absence Reason"
                              className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#EFF6FF] text-[#0062E6] border border-blue-600/20 hover:bg-blue-100"
                            >
                              {st.absence_reason ? 'Edit Reason' : '+ Reason'}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              page={liveRosterPag.page}
              totalPages={liveRosterPag.totalPages}
              totalItems={liveRosterPag.totalItems}
              pageSize={liveRosterPag.pageSize}
              onPageChange={liveRosterPag.setPage}
              onPageSizeChange={liveRosterPag.setPageSize}
            />
          </div>
        )}
      </div>

      {/* Sessions History with ON/OFF Toggle */}
      <div className="kairo-card p-6 overflow-x-auto">
        <h3 className="text-base font-display font-bold text-[#07152E] mb-4">
          All Attendance Sessions &amp; ON/OFF Controls
        </h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
              <th className="py-3 pr-4">Date</th>
              <th className="py-3 pr-4">Internship</th>
              <th className="py-3 pr-4">What Was Taught</th>
              <th className="py-3 pr-4">Present</th>
              <th className="py-3 pr-4">Live Toggle (ON / OFF)</th>
              <th className="py-3">Roster</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sessionsPag.pagedItems.map((s) => (
              <tr key={s.id} className="hover:bg-[#F4F8FD]/60">
                <td className="py-3 pr-4 font-semibold text-[#07152E] whitespace-nowrap">
                  <span>{s.session_date}</span>
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-blue-50 text-[#0062E6] border border-blue-200 text-[10px] font-bold">
                    {s.slot_label || 'Slot 1'}
                  </span>
                </td>
                <td className="py-3 pr-4 font-bold text-[#0062E6]">{s.batch_name}</td>
                <td className="py-3 pr-4 text-xs text-[#07152E]">
                  <p className="font-semibold">{s.topic}</p>
                  <p className="text-[#475D7D] font-mono">
                    {s.open_from?.slice(11, 16)} – {s.open_to?.slice(11, 16)}
                  </p>
                </td>
                <td className="py-3 pr-4 font-bold text-[#07152E]">
                  <p>{s.present_count} / {s.total_students}</p>
                  <p className="text-[11px] font-semibold text-[#475D7D]">
                    Off: {s.offline_count ?? 0} • On: {s.online_count ?? 0}
                  </p>
                </td>
                <td className="py-3 pr-4">
                  <button
                    type="button"
                    onClick={() => handleToggle(s)}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                      s.is_currently_live
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        s.is_currently_live ? 'bg-white animate-pulse' : 'bg-slate-500'
                      }`}
                    />
                    {s.is_currently_live ? 'ON (Click to Turn OFF)' : 'OFF (Turn ON 10m)'}
                  </button>
                </td>
                <td className="py-3">
                  <button
                    type="button"
                    onClick={() => openRoster(s)}
                    className="kairo-btn-secondary text-xs py-1.5 px-3"
                  >
                    <Users className="w-3.5 h-3.5" /> Roster
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination
          page={sessionsPag.page}
          totalPages={sessionsPag.totalPages}
          totalItems={sessionsPag.totalItems}
          pageSize={sessionsPag.pageSize}
          onPageChange={sessionsPag.setPage}
          onPageSizeChange={sessionsPag.setPageSize}
        />
      </div>

      <Modal
        open={Boolean(rosterModal)}
        onClose={() => setRosterModal(null)}
        title={`Roster: ${rosterModal?.batch_name || ''} (${rosterModal?.session_date || ''})`}
        maxWidth="max-w-2xl"
      >
        <div className="mb-3 relative">
          <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search student by name or mobile number..."
            className="kairo-input pl-9 pr-8 py-2 text-xs w-full"
            value={modalSearch}
            onChange={(e) => setModalSearch(e.target.value)}
          />
          {modalSearch && (
            <button
              type="button"
              onClick={() => setModalSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D] hover:text-[#07152E]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {filteredModalRoster.map((r) => (
            <div
              key={r.student_id}
              className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-bold text-sm text-[#07152E]">{r.name}</p>
                  {r.status === 'Present' && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        r.attendance_mode === 'Online'
                          ? 'bg-cyan-50 text-cyan-700 border border-cyan-200'
                          : 'bg-slate-100 text-[#07152E] border border-slate-200'
                      }`}
                    >
                      {r.attendance_mode === 'Online' ? 'Online' : 'Offline'}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475D7D]">{r.email}</p>
                {r.absence_reason && (
                  <p className="text-[11px] text-amber-800 mt-1">
                    <strong>Reason:</strong> {r.absence_reason}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => overrideStatus(r.student_id, 'Present', 'Offline')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    r.status === 'Present' && r.attendance_mode !== 'Online'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-emerald-50'
                  }`}
                >
                  Offline
                </button>
                <button
                  type="button"
                  onClick={() => overrideStatus(r.student_id, 'Present', 'Online')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    r.status === 'Present' && r.attendance_mode === 'Online'
                      ? 'bg-cyan-600 text-white'
                      : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-cyan-50'
                  }`}
                >
                  Online
                </button>
                {['Leave', 'Absent'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => overrideStatus(r.student_id, st)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      r.status === st
                        ? st === 'Leave'
                          ? 'bg-amber-500 text-white'
                          : 'bg-red-600 text-white'
                        : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-blue-50'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        open={reasonModal.open}
        onClose={() => setReasonModal({ open: false, student: null, sessionId: null, status: 'Absent', reason: '' })}
        title={`Absence / Leave Reason — ${reasonModal.student?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={saveReasonOverride} className="space-y-4">
          <div>
            <label className="kairo-label">Status *</label>
            <div className="grid grid-cols-2 gap-2">
              {['Absent', 'Leave'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReasonModal((p) => ({ ...p, status: st }))}
                  className={`py-2 rounded-xl text-xs font-bold border ${
                    reasonModal.status === st
                      ? st === 'Leave'
                        ? 'bg-amber-500 text-white border-amber-500'
                        : 'bg-red-600 text-white border-red-600'
                      : 'bg-[#F4F8FD] text-[#475D7D] border-blue-600/15'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="kairo-label">Reason / Note</label>
            <textarea
              rows={3}
              className="kairo-input"
              placeholder="e.g. Medical leave, College practical exam, Informed mentor..."
              value={reasonModal.reason}
              onChange={(e) => setReasonModal((p) => ({ ...p, reason: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReasonModal({ open: false, student: null, sessionId: null, status: 'Absent', reason: '' })}
              className="kairo-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary text-xs">
              Save Reason
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
