import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Crown,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile } from '../../api/client';
import {
  EmptyState,
  LoadingSpinner,
  Modal,
  Pagination,
  PastelMetricTile,
  StatusBadge,
  usePagination,
} from '../ui/Components';

const PROJECT_STATUSES = ['Planning', 'In Progress', 'Completed', 'On Hold'];

export default function ProjectsView({ role = 'admin', globalSearch = '' }) {
  const canManage = ['admin', 'super_admin', 'teacher'].includes(role);
  const [projects, setProjects] = useState([]);
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [domains, setDomains] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filterBatch, setFilterBatch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [localSearch, setLocalSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    batch_id: '',
    domain_id: '',
    deadline: '',
    status: 'In Progress',
    members: [], // [{ student_id, role_title, is_leader }]
  });

  const loadAll = async () => {
    try {
      const requests = [
        api.get('/projects', {
          params: {
            batch_id: filterBatch || undefined,
            status: filterStatus || undefined,
          },
        }),
      ];
      if (role === 'admin' || role === 'super_admin') {
        requests.push(
          api.get('/admin/batches'),
          api.get('/admin/students'),
          api.get('/admin/domains')
        );
      } else if (role === 'teacher') {
        requests.push(api.get('/teacher/batches-students'));
      }
      const res = await Promise.all(requests);
      setProjects(res[0].data.projects || []);
      if (role === 'admin' || role === 'super_admin') {
        setBatches(res[1]?.data?.batches || []);
        setStudents(res[2]?.data?.students || []);
        setDomains(res[3]?.data?.domains || []);
      } else if (role === 'teacher') {
        setBatches(res[1]?.data?.batches || []);
        setStudents(res[1]?.data?.students || []);
        setDomains(res[1]?.data?.domains || []);
      }
    } catch {
      toast.error('Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterBatch, filterStatus]);

  const combinedSearch = (localSearch || globalSearch || '').trim().toLowerCase();
  const filteredProjects = combinedSearch
    ? projects.filter(
        (p) =>
          p.title?.toLowerCase().includes(combinedSearch) ||
          p.batch_name?.toLowerCase().includes(combinedSearch) ||
          p.domain_name?.toLowerCase().includes(combinedSearch) ||
          p.members?.some((m) => m.name?.toLowerCase().includes(combinedSearch))
      )
    : projects;

  const projPag = usePagination(filteredProjects, 6);

  const openCreateModal = () => {
    setEditing(null);
    const firstBatch = batches[0];
    setForm({
      title: '',
      description: '',
      batch_id: firstBatch ? String(firstBatch.id) : '',
      domain_id: firstBatch?.domain_id ? String(firstBatch.domain_id) : '',
      deadline: '',
      status: 'In Progress',
      members: [],
    });
    setModalOpen(true);
  };

  const openEditModal = (p) => {
    setEditing(p);
    setForm({
      title: p.title || '',
      description: p.description || '',
      batch_id: p.batch_id ? String(p.batch_id) : '',
      domain_id: p.domain_id ? String(p.domain_id) : '',
      deadline: p.deadline || '',
      status: p.status || 'In Progress',
      members: (p.members || []).map((m) => ({
        student_id: Number(m.student_id),
        role_title: m.role_title || '',
        is_leader: Boolean(m.is_leader),
      })),
    });
    setModalOpen(true);
  };

  const selectedBatchObj = batches.find((b) => String(b.id) === String(form.batch_id));
  const modalDomainOptions =
    selectedBatchObj?.domains?.length > 0 ? selectedBatchObj.domains : domains;

  const eligibleStudents = students.filter((s) => {
    if (['pending', 'rejected'].includes(s.status)) return false;
    if (form.batch_id && String(s.batch_id) !== String(form.batch_id)) return false;
    return true;
  });

  const toggleMember = (studentId) => {
    const idNum = Number(studentId);
    const exists = form.members.some((m) => m.student_id === idNum);
    setForm((prev) => ({
      ...prev,
      members: exists
        ? prev.members.filter((m) => m.student_id !== idNum)
        : [...prev.members, { student_id: idNum, role_title: '', is_leader: false }],
    }));
  };

  const updateMemberField = (studentId, field, value) => {
    const idNum = Number(studentId);
    setForm((prev) => ({
      ...prev,
      members: prev.members.map((m) => {
        if (field === 'is_leader') {
          if (m.student_id === idNum) return { ...m, is_leader: Boolean(value) };
          return value ? { ...m, is_leader: false } : m;
        }
        return m.student_id === idNum ? { ...m, [field]: value } : m;
      }),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('Project title is required');
    try {
      const payload = {
        ...form,
        batch_id: form.batch_id ? Number(form.batch_id) : null,
        domain_id: form.domain_id ? Number(form.domain_id) : null,
      };
      if (editing) {
        await api.put(`/projects/${editing.id}`, payload);
        toast.success('Project & team updated!');
      } else {
        await api.post('/projects', payload);
        toast.success('Project team created & assigned!');
      }
      setModalOpen(false);
      setEditing(null);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save project');
    }
  };

  const handleDelete = async (p) => {
    try {
      await api.delete(`/projects/${p.id}`);
      toast.success(`"${p.title}" moved to Recycle Bin`);
      loadAll();
    } catch {
      toast.error('Failed to delete project');
    }
  };

  if (loading) return <LoadingSpinner />;

  const activeCount = projects.filter((p) => p.status === 'In Progress').length;
  const completedCount = projects.filter((p) => p.status === 'Completed').length;
  const totalAssignedMembers = projects.reduce((acc, p) => acc + (p.members?.length || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelMetricTile
          tone="blue"
          icon={Briefcase}
          label="Total Projects"
          value={projects.length}
          subtitle="Capstone & team builds"
        />
        <PastelMetricTile
          tone="cyan"
          icon={Users}
          label="Active Builds"
          value={activeCount}
          subtitle="In development"
        />
        <PastelMetricTile
          tone="mint"
          icon={UserCheck}
          label="Team Assignments"
          value={totalAssignedMembers}
          subtitle="Assigned interns"
        />
        <PastelMetricTile
          tone="amber"
          icon={Crown}
          label="Completed"
          value={completedCount}
          subtitle="Delivered projects"
        />
      </div>

      <div className="kairo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">
            {canManage ? 'Projects & Team Allocation' : 'My Internship Projects & Teams'}
          </h2>
          <p className="text-xs text-[#475D7D]">
            {canManage
              ? 'Create teams, assign interns with optional roles & team leader, and export reports'
              : 'View your assigned project team, teammates, Team Leader, and optional roles'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => downloadFile('/reports/projects?format=xlsx', 'KairoEdge_Projects_Report.xlsx')}
                className="kairo-btn-secondary text-xs"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" /> Excel
              </button>
              <button
                type="button"
                onClick={() => downloadFile('/reports/projects?format=pdf', 'KairoEdge_Projects_Report.pdf')}
                className="kairo-btn-secondary text-xs"
              >
                <Download className="w-3.5 h-3.5 text-[#0062E6]" /> PDF Report
              </button>
              <button type="button" onClick={openCreateModal} className="kairo-btn-primary text-xs">
                <Plus className="w-4 h-4" /> Create Project Team
              </button>
            </>
          )}
        </div>
      </div>

      <div className="kairo-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="kairo-input pl-9"
            placeholder="Search project, internship, domain, or team member..."
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
          />
        </div>
        {canManage && (
          <select
            className="kairo-input w-auto"
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
          >
            <option value="">All Internships</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <select
          className="kairo-input w-auto"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="">All Statuses</option>
          {PROJECT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No project teams found"
          description={
            canManage
              ? 'Click "Create Project Team" above to form a team and assign interns.'
              : 'You have not been assigned to a project team yet.'
          }
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {projPag.pagedItems.map((p) => {
            const leader = (p.members || []).find((m) => m.is_leader);
            return (
              <div key={p.id} className="kairo-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-base text-[#07152E]">{p.title}</h3>
                      <p className="text-xs font-semibold text-[#0062E6] mt-0.5">
                        {p.batch_name || 'General'}
                        {p.domain_name ? ` • ${p.domain_name}` : ''}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>

                  {p.description && (
                    <p className="text-xs text-[#475D7D] mt-2 leading-relaxed">{p.description}</p>
                  )}

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-[#475D7D]">
                    {p.deadline && (
                      <span>
                        Deadline: <strong className="text-[#07152E]">{p.deadline}</strong>
                      </span>
                    )}
                    <span>
                      Team Size: <strong className="text-[#07152E]">{p.members?.length || 0}</strong>
                    </span>
                    {leader && (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <Crown className="w-3.5 h-3.5" /> Leader: {leader.name}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-blue-600/10 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#475D7D]">
                      Team Roster
                    </p>
                    {(!p.members || p.members.length === 0) ? (
                      <p className="text-xs text-slate-400">No members assigned yet.</p>
                    ) : (
                      <div className="grid sm:grid-cols-2 gap-2">
                        {p.members.map((m) => (
                          <div
                            key={m.student_id}
                            className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                              m.is_leader
                                ? 'bg-amber-50/70 border-amber-200'
                                : 'bg-[#F4F8FD] border-blue-600/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[#07152E] truncate flex items-center gap-1">
                                {m.is_leader ? <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" /> : null}
                                {m.name}
                              </p>
                              <p className="text-[11px] text-[#475D7D] truncate">
                                {m.role_title || (m.is_leader ? 'Team Leader' : 'Member')}
                              </p>
                            </div>
                            {m.is_leader && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                                LEAD
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {canManage && (
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-blue-600/10">
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      className="kairo-btn-secondary text-xs py-1.5 px-3"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Manage Team
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="p-2 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                      title="Move Project to Recycle Bin"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="kairo-card px-5 py-2">
        <Pagination
          page={projPag.page}
          totalPages={projPag.totalPages}
          totalItems={projPag.totalItems}
          pageSize={projPag.pageSize}
          onPageChange={projPag.setPage}
          onPageSizeChange={projPag.setPageSize}
        />
      </div>

      {/* Create / Edit Project Team Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Project: ${editing.title}` : 'Create Project & Assign Team'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="kairo-label">Project Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. KairoEdge CRM Automation Suite"
                className="kairo-input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div>
              <label className="kairo-label">Internship / Batch</label>
              <select
                className="kairo-input"
                value={form.batch_id}
                onChange={(e) => {
                  const b = batches.find((x) => String(x.id) === e.target.value);
                  setForm({
                    ...form,
                    batch_id: e.target.value,
                    domain_id: b?.domain_id ? String(b.domain_id) : form.domain_id,
                    members: [],
                  });
                }}
              >
                <option value="">— General / Cross-Internship —</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.type})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="kairo-label">Domain</label>
              <select
                className="kairo-input"
                value={form.domain_id}
                onChange={(e) => setForm({ ...form, domain_id: e.target.value })}
              >
                <option value="">— Optional Domain —</option>
                {modalDomainOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="kairo-label">Deadline</label>
              <input
                type="date"
                className="kairo-input"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              />
            </div>

            <div>
              <label className="kairo-label">Status</label>
              <select
                className="kairo-input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {PROJECT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="kairo-label">Description / Scope</label>
            <textarea
              rows={2}
              className="kairo-input"
              placeholder="Deliverables, repository guidelines, sprint expectations..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="kairo-label mb-0">
                Assign Students ({form.members.length} selected — Role &amp; Team Leader optional)
              </label>
            </div>
            <div className="max-h-60 overflow-y-auto rounded-xl border border-blue-600/15 bg-[#F4F8FD]/70 p-2.5 space-y-2">
              {eligibleStudents.length === 0 ? (
                <p className="text-xs text-[#475D7D] p-2">
                  No approved/active students found for this internship filter.
                </p>
              ) : (
                eligibleStudents.map((s) => {
                  const memberEntry = form.members.find((m) => m.student_id === s.id);
                  const isChecked = Boolean(memberEntry);
                  return (
                    <div
                      key={s.id}
                      className={`p-2.5 rounded-xl border flex flex-wrap items-center gap-2 transition-all ${
                        isChecked
                          ? 'bg-white border-[#0062E6]/40 shadow-sm'
                          : 'bg-white/60 border-transparent'
                      }`}
                    >
                      <label className="flex items-center gap-2 flex-1 min-w-[170px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleMember(s.id)}
                        />
                        <div>
                          <p className="text-xs font-bold text-[#07152E]">{s.name}</p>
                          <p className="text-[11px] text-[#475D7D]">
                            {s.domain_name || s.preferred_domain_name || s.college}
                          </p>
                        </div>
                      </label>

                      {isChecked && (
                        <>
                          <input
                            type="text"
                            placeholder="Optional role (e.g. Frontend)"
                            className="kairo-input py-1.5 px-2.5 text-xs w-44"
                            value={memberEntry.role_title || ''}
                            onChange={(e) =>
                              updateMemberField(s.id, 'role_title', e.target.value)
                            }
                          />
                          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(memberEntry.is_leader)}
                              onChange={(e) =>
                                updateMemberField(s.id, 'is_leader', e.target.checked)
                              }
                            />
                            <Crown className="w-3.5 h-3.5" /> Team Leader
                          </label>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="kairo-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary text-xs">
              {editing ? 'Save Project Team' : 'Create Project & Assign'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
