import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  Crown,
  Download,
  Edit3,
  FolderKanban,
  Layers,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import api, { downloadFile } from '../../api/client';
import {
  CustomSelect,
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
  const [activeTab, setActiveTab] = useState('projects'); // 'projects' | 'teams'
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [batches, setBatches] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [filterBatch, setFilterBatch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [localSearch, setLocalSearch] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  // Team Modal State (Step 1: Select Internship -> Pick Students -> Create Team)
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState(null);
  const [stuDropdownOpen, setStuDropdownOpen] = useState(false);
  const [stuSearch, setStuSearch] = useState('');
  const stuDropRef = useRef(null);
  const [teamForm, setTeamForm] = useState({
    name: '',
    batch_id: '',
    description: '',
    members: [], // [{ student_id, role_title, is_leader }]
  });

  useEffect(() => {
    if (!stuDropdownOpen) return;
    const onDoc = (e) => {
      if (stuDropRef.current && !stuDropRef.current.contains(e.target)) {
        setStuDropdownOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setStuDropdownOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onEsc);
    };
  }, [stuDropdownOpen]);

  // Project Modal State (Step 2: Project Name + Select Internship -> Pick Team -> Assign)
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [projForm, setProjForm] = useState({
    title: '',
    description: '',
    batch_id: '',
    team_id: '',
    deadline: '',
    status: 'In Progress',
  });

  const loadAll = async () => {
    try {
      const reqs = [
        api.get('/projects', {
          params: {
            batch_id: filterBatch || undefined,
            status: filterStatus || undefined,
          },
        }),
        api.get('/projects/teams', {
          params: { batch_id: filterBatch || undefined },
        }),
      ];
      if (role === 'admin' || role === 'super_admin') {
        reqs.push(api.get('/admin/batches'), api.get('/admin/students'));
      } else if (role === 'teacher') {
        reqs.push(api.get('/teacher/batches-students'));
      }
      const res = await Promise.all(reqs);
      setProjects(res[0].data.projects || []);
      setTeams(res[1].data.teams || []);
      if (role === 'admin' || role === 'super_admin') {
        setBatches(res[2]?.data?.batches || []);
        setStudents(res[3]?.data?.students || []);
      } else if (role === 'teacher') {
        setBatches(res[2]?.data?.batches || []);
        setStudents(res[2]?.data?.students || []);
      }
    } catch {
      // handled cleanly via empty states
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterBatch, filterStatus]);

  const q = (localSearch || globalSearch || '').trim().toLowerCase();
  const filteredProjects = q
    ? projects.filter(
        (p) =>
          p.title?.toLowerCase().includes(q) ||
          p.batch_name?.toLowerCase().includes(q) ||
          p.team_name?.toLowerCase().includes(q) ||
          p.members?.some((m) => m.name?.toLowerCase().includes(q))
      )
    : projects;

  const filteredTeams = q
    ? teams.filter(
        (t) =>
          t.name?.toLowerCase().includes(q) ||
          t.batch_name?.toLowerCase().includes(q) ||
          t.members?.some((m) => m.name?.toLowerCase().includes(q))
      )
    : teams;

  const projPag = usePagination(filteredProjects, 6, `${q}|${filterBatch}|${filterStatus}`);
  const teamPag = usePagination(filteredTeams, 6, `${q}|${filterBatch}`);

  // Team Modal helpers
  const openCreateTeam = (preBatchId = '') => {
    setErrorBanner('');
    setEditingTeam(null);
    const defaultBatch = preBatchId || (batches[0] ? String(batches[0].id) : '');
    setTeamForm({
      name: '',
      batch_id: defaultBatch,
      description: '',
      members: [],
    });
    setTeamModalOpen(true);
  };

  const openEditTeam = (t) => {
    setErrorBanner('');
    setEditingTeam(t);
    setTeamForm({
      name: t.name || '',
      batch_id: t.batch_id ? String(t.batch_id) : '',
      description: t.description || '',
      members: (t.members || []).map((m) => ({
        student_id: Number(m.student_id),
        role_title: m.role_title || '',
        is_leader: Boolean(m.is_leader),
      })),
    });
    setTeamModalOpen(true);
  };

  const studentsForTeamBatch = students.filter((s) => {
    if (['pending', 'rejected'].includes(s.status)) return false;
    if (!teamForm.batch_id) return false;
    return String(s.batch_id) === String(teamForm.batch_id);
  });

  const toggleTeamMember = (studentId) => {
    const idNum = Number(studentId);
    const exists = teamForm.members.some((m) => m.student_id === idNum);
    setTeamForm((prev) => ({
      ...prev,
      members: exists
        ? prev.members.filter((m) => m.student_id !== idNum)
        : [...prev.members, { student_id: idNum, role_title: '', is_leader: false }],
    }));
  };

  const updateTeamMemberField = (studentId, field, value) => {
    const idNum = Number(studentId);
    setTeamForm((prev) => ({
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

  const handleSaveTeam = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    if (!teamForm.name.trim()) return setErrorBanner('Team name is required');
    if (!teamForm.batch_id) return setErrorBanner('Please select an Internship first');
    if (!teamForm.members.length) return setErrorBanner('Select at least one student for this team');

    try {
      const payload = {
        ...teamForm,
        batch_id: Number(teamForm.batch_id),
      };
      if (editingTeam) {
        await api.put(`/projects/teams/${editingTeam.id}`, payload);
      } else {
        await api.post('/projects/teams', payload);
      }
      setTeamModalOpen(false);
      setEditingTeam(null);
      loadAll();
    } catch (err) {
      setErrorBanner(err.response?.data?.error || 'Failed to save team');
    }
  };

  const handleDeleteTeam = async (t) => {
    try {
      await api.delete(`/projects/teams/${t.id}`);
      loadAll();
    } catch {
      // ignore
    }
  };

  // Project Modal helpers
  const openCreateProject = () => {
    setErrorBanner('');
    setEditingProject(null);
    const firstBatchId = batches[0] ? String(batches[0].id) : '';
    const batchTeams = teams.filter((t) => String(t.batch_id) === firstBatchId);
    setProjForm({
      title: '',
      description: '',
      batch_id: firstBatchId,
      team_id: batchTeams[0] ? String(batchTeams[0].id) : '',
      deadline: '',
      status: 'In Progress',
    });
    setProjectModalOpen(true);
  };

  const openEditProject = (p) => {
    setErrorBanner('');
    setEditingProject(p);
    setProjForm({
      title: p.title || '',
      description: p.description || '',
      batch_id: p.batch_id ? String(p.batch_id) : '',
      team_id: p.team_id ? String(p.team_id) : '',
      deadline: p.deadline || '',
      status: p.status || 'In Progress',
    });
    setProjectModalOpen(true);
  };

  const teamsForProjectBatch = teams.filter((t) =>
    projForm.batch_id ? String(t.batch_id) === String(projForm.batch_id) : true
  );
  const selectedTeamPreview = teams.find((t) => String(t.id) === String(projForm.team_id));

  const handleSaveProject = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    if (!projForm.title.trim()) return setErrorBanner('Project name is required');
    if (!projForm.batch_id) return setErrorBanner('Please select an Internship');
    if (!projForm.team_id) return setErrorBanner('Please select a Team to assign this project');

    try {
      const payload = {
        ...projForm,
        batch_id: Number(projForm.batch_id),
        team_id: Number(projForm.team_id),
      };
      if (editingProject) {
        await api.put(`/projects/${editingProject.id}`, payload);
      } else {
        await api.post('/projects', payload);
      }
      setProjectModalOpen(false);
      setEditingProject(null);
      setActiveTab('projects');
      loadAll();
    } catch (err) {
      setErrorBanner(err.response?.data?.error || 'Failed to save project');
    }
  };

  const handleDeleteProject = async (p) => {
    try {
      await api.delete(`/projects/${p.id}`);
      loadAll();
    } catch {
      // ignore
    }
  };

  if (loading) return <LoadingSpinner />;

  const activeCount = projects.filter((p) => p.status === 'In Progress').length;
  const totalMembersInTeams = teams.reduce((acc, t) => acc + (t.members?.length || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelMetricTile
          tone="blue"
          icon={Briefcase}
          label="Projects Assigned"
          value={projects.length}
          subtitle="Active & delivered builds"
        />
        <PastelMetricTile
          tone="cyan"
          icon={Users}
          label="Teams Created"
          value={teams.length}
          subtitle="Internship squads"
        />
        <PastelMetricTile
          tone="mint"
          icon={UserCheck}
          label="Students in Teams"
          value={totalMembersInTeams}
          subtitle="Team assignments"
        />
        <PastelMetricTile
          tone="amber"
          icon={Layers}
          label="In Progress"
          value={activeCount}
          subtitle="Running projects"
        />
      </div>

      {/* Header + Action Buttons */}
      <div className="kairo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">
            {canManage ? 'Teams & Projects Workspace' : 'My Projects & Team'}
          </h2>
          <p className="text-xs text-[#475D7D]">
            {canManage
              ? 'Step 1: Select an Internship & students to Create a Team • Step 2: Create a Project & assign it to a Team'
              : 'View your assigned internship projects, teammates, Team Leader, and optional roles'}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadFile('/reports/projects?format=xlsx', 'KairoEdge_Projects_Report.xlsx')}
              className="kairo-btn-secondary text-xs py-2 px-3"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" /> Excel
            </button>
            <button
              type="button"
              onClick={() => downloadFile('/reports/projects?format=pdf', 'KairoEdge_Projects_Report.pdf')}
              className="kairo-btn-secondary text-xs py-2 px-3"
            >
              <Download className="w-3.5 h-3.5 text-[#0062E6]" /> PDF Report
            </button>
            <button
              type="button"
              onClick={() => openCreateTeam()}
              className="kairo-btn-secondary text-xs py-2 px-3.5 border-[#0062E6]/30 text-[#0062E6] font-bold"
            >
              <Users className="w-4 h-4" /> Create Team
            </button>
            <button
              type="button"
              onClick={openCreateProject}
              className="kairo-btn-primary text-xs py-2 px-3.5"
            >
              <Plus className="w-4 h-4" /> Create Project
            </button>
          </div>
        )}
      </div>

      {/* Tabs + Filters */}
      <div className="kairo-card p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {canManage && (
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'projects', label: `Projects (${filteredProjects.length})`, icon: Briefcase },
              { id: 'teams', label: `Teams (${filteredTeams.length})`, icon: Users },
            ].map((tb) => {
              const Icon = tb.icon;
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => setActiveTab(tb.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                    activeTab === tb.id
                      ? 'bg-[#0062E6] text-white shadow-sm'
                      : 'bg-[#F4F8FD] text-[#475D7D] hover:text-[#07152E]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {tb.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto lg:flex-1 lg:justify-end">
          <div className="relative w-full sm:flex-1 sm:min-w-[190px] sm:max-w-xs">
            <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              className="kairo-input pl-9 py-2 text-xs"
              placeholder="Search project, team, or intern..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
            />
          </div>
          {canManage && (
            <div className="w-full sm:w-48">
              <CustomSelect
                compact
                value={filterBatch}
                onChange={(v) => setFilterBatch(v)}
                placeholder="All Internships"
                icon={FolderKanban}
                options={[
                  { value: '', label: 'All Internships' },
                  ...batches.map((b) => ({ value: String(b.id), label: b.name })),
                ]}
              />
            </div>
          )}
          {activeTab === 'projects' && (
            <div className="w-full sm:w-40">
              <CustomSelect
                compact
                value={filterStatus}
                onChange={(v) => setFilterStatus(v)}
                placeholder="All Statuses"
                options={[
                  { value: '', label: 'All Statuses' },
                  ...PROJECT_STATUSES.map((s) => ({ value: s, label: s })),
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {/* Content Area */}
      {activeTab === 'teams' && canManage ? (
        filteredTeams.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No teams created yet"
            description='Click "Create Team", select an Internship, and pick interns to form a project squad.'
          />
        ) : (
          <>
            <div className="grid md:grid-cols-2 gap-4">
              {teamPag.pagedItems.map((t) => {
                const leader = (t.members || []).find((m) => m.is_leader);
                return (
                  <div key={t.id} className="kairo-card p-5 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-bold text-base text-[#07152E]">{t.name}</h3>
                          <p className="text-xs font-semibold text-[#0062E6] mt-0.5">
                            Internship: {t.batch_name || 'General'}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#0062E6] text-xs font-bold">
                          {t.members?.length || 0} Members
                        </span>
                      </div>
                      {t.description && (
                        <p className="text-xs text-[#475D7D] mt-2 leading-relaxed">{t.description}</p>
                      )}
                      {leader && (
                        <p className="mt-2 inline-flex items-center gap-1 text-xs text-amber-700 font-semibold">
                          <Crown className="w-3.5 h-3.5" /> Team Leader: {leader.name}
                        </p>
                      )}
                      <div className="mt-3 pt-3 border-t border-blue-600/10 grid sm:grid-cols-2 gap-2">
                        {(t.members || []).map((m) => (
                          <div
                            key={m.student_id}
                            className={`px-3 py-2 rounded-xl border text-xs ${
                              m.is_leader
                                ? 'bg-amber-50/70 border-amber-200'
                                : 'bg-[#F4F8FD] border-blue-600/10'
                            }`}
                          >
                            <p className="font-bold text-[#07152E] truncate flex items-center gap-1">
                              {m.is_leader && <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                              {m.name}
                            </p>
                            <p className="text-[11px] text-[#475D7D] truncate">
                              {m.domain_name || 'Intern'}
                              {m.role_title ? ` • ${m.role_title}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-blue-600/10">
                      <button
                        type="button"
                        onClick={() => openEditTeam(t)}
                        className="kairo-btn-secondary text-xs py-1.5 px-3"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit Team
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTeam(t)}
                        className="p-2 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                        title="Move Team to Recycle Bin"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="kairo-card px-5 py-2">
              <Pagination
                page={teamPag.page}
                totalPages={teamPag.totalPages}
                totalItems={teamPag.totalItems}
                pageSize={teamPag.pageSize}
                onPageChange={teamPag.setPage}
                onPageSizeChange={teamPag.setPageSize}
              />
            </div>
          </>
        )
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No projects assigned yet"
          description={
            canManage
              ? 'First click "Create Team" for an Internship, then click "Create Project" to assign a team.'
              : 'You have not been assigned to a project team yet.'
          }
        />
      ) : (
        <>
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
                          {p.batch_name || 'Internship'}
                          {p.team_name ? ` • Team: ${p.team_name}` : ''}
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
                        Members: <strong className="text-[#07152E]">{p.members?.length || 0}</strong>
                      </span>
                      {leader && (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                          <Crown className="w-3.5 h-3.5" /> Leader: {leader.name}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-blue-600/10 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#475D7D]">
                        Assigned Team Members
                      </p>
                      {(!p.members || p.members.length === 0) ? (
                        <p className="text-xs text-slate-400">No members in assigned team.</p>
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
                                  {m.is_leader && <Crown className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                                  {m.name}
                                </p>
                                <p className="text-[11px] text-[#475D7D] truncate">
                                  {m.domain_name || 'Intern'}
                                  {m.role_title ? ` • ${m.role_title}` : ''}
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
                        onClick={() => openEditProject(p)}
                        className="kairo-btn-secondary text-xs py-1.5 px-3"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit Project
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(p)}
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
        </>
      )}

      {/* Modal 1: Create / Edit Team (Select Internship -> Student List) */}
      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title={editingTeam ? `Edit Team: ${editingTeam.name}` : 'Create Team from Internship'}
        subtitle="Select an internship to load enrolled students, then assign roles & Team Leader (optional)"
        size="lg"
      >
        <form onSubmit={handleSaveTeam} className="space-y-4">
          {errorBanner && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorBanner}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Select Internship *</label>
              <CustomSelect
                value={teamForm.batch_id}
                onChange={(val) =>
                  setTeamForm({ ...teamForm, batch_id: val, members: [] })
                }
                searchable={batches.length > 5}
                placeholder="Choose Internship..."
                icon={FolderKanban}
                options={batches.map((b) => ({
                  value: String(b.id),
                  label: b.name,
                  badge: b.type,
                }))}
              />
            </div>
            <div>
              <label className="kairo-label">Team Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Team Alpha / Cloud Squad"
                className="kairo-input"
                value={teamForm.name}
                onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="kairo-label">Team Notes (Optional)</label>
            <input
              type="text"
              placeholder="Brief note about team focus or sprint track..."
              className="kairo-input"
              value={teamForm.description}
              onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })}
            />
          </div>

          <div className="space-y-3">
            <label className="kairo-label mb-0">
              Select Students ({teamForm.members.length} selected — Search &amp; pick from Internship)
            </label>

            {/* Searchable Multi-Select Student Dropdown */}
            <div ref={stuDropRef} className="relative">
              <button
                type="button"
                disabled={!teamForm.batch_id}
                onClick={() => teamForm.batch_id && setStuDropdownOpen((p) => !p)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-sm text-left transition-all ${
                  !teamForm.batch_id
                    ? 'bg-slate-50 text-slate-400 border-blue-600/10 cursor-not-allowed'
                    : stuDropdownOpen
                    ? 'bg-white border-[#0062E6] ring-4 ring-blue-500/15'
                    : 'bg-white border-blue-600/15 hover:border-blue-600/35'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 truncate">
                  <Users className="w-4 h-4 text-[#0062E6] shrink-0" />
                  <span className="truncate font-medium text-[#07152E]">
                    {!teamForm.batch_id
                      ? 'Select an Internship above first...'
                      : teamForm.members.length > 0
                      ? `${teamForm.members.length} student(s) selected — click to add/remove`
                      : `Choose students from this internship (${studentsForTeamBatch.length} available)...`}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#475D7D] shrink-0 transition-transform ${
                    stuDropdownOpen ? 'rotate-180 text-[#0062E6]' : ''
                  }`}
                />
              </button>

              {stuDropdownOpen && teamForm.batch_id && (
                <div className="absolute left-0 right-0 bottom-full mb-1.5 z-50 bg-white rounded-2xl border border-blue-600/15 shadow-[0_-14px_40px_-10px_rgba(7,21,46,0.22)] overflow-hidden">
                  <div className="p-2.5 border-b border-blue-600/10 bg-[#F4F8FD]">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#475D7D] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        autoFocus
                        value={stuSearch}
                        onChange={(e) => setStuSearch(e.target.value)}
                        placeholder="Search student by name, domain, or college..."
                        className="w-full bg-white border border-blue-600/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#07152E] outline-none focus:border-[#0062E6]"
                      />
                    </div>
                  </div>
                  <div className="max-h-56 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
                    {(() => {
                      const sq = stuSearch.trim().toLowerCase();
                      const filtered = sq
                        ? studentsForTeamBatch.filter(
                            (s) =>
                              s.name?.toLowerCase().includes(sq) ||
                              (s.domain_name || s.preferred_domain_name || '').toLowerCase().includes(sq) ||
                              (s.college || '').toLowerCase().includes(sq)
                          )
                        : studentsForTeamBatch;
                      if (filtered.length === 0) {
                        return (
                          <p className="text-xs text-[#475D7D] text-center py-4">
                            No matching students in this internship.
                          </p>
                        );
                      }
                      return filtered.map((s) => {
                        const isChecked = teamForm.members.some((m) => m.student_id === s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleTeamMember(s.id)}
                            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                              isChecked
                                ? 'bg-[#EFF6FF] text-[#0062E6] font-semibold'
                                : 'hover:bg-[#F4F8FD] text-[#07152E]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  isChecked
                                    ? 'bg-[#0062E6] border-[#0062E6] text-white'
                                    : 'bg-white border-slate-300'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3" />}
                              </span>
                              <div className="min-w-0">
                                <p className="font-bold truncate">{s.name}</p>
                                <p className="text-[11px] text-[#475D7D] truncate">
                                  {s.domain_name || s.preferred_domain_name || 'Domain Unset'}
                                  {s.college ? ` • ${s.college}` : ''}
                                </p>
                              </div>
                            </div>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Selected Members Editor Cards */}
            {teamForm.members.length > 0 && (
              <div className="max-h-52 overflow-y-auto overscroll-contain rounded-xl border border-blue-600/15 bg-[#F4F8FD]/70 p-2.5 space-y-2">
                {teamForm.members.map((memberEntry) => {
                  const s = students.find((x) => x.id === memberEntry.student_id);
                  if (!s) return null;
                  return (
                    <div
                      key={s.id}
                      className="p-2.5 rounded-xl border bg-white border-[#0062E6]/25 shadow-xs flex flex-wrap items-center gap-2"
                    >
                      <div className="flex-1 min-w-[150px]">
                        <p className="text-xs font-bold text-[#07152E]">{s.name}</p>
                        <p className="text-[11px] text-[#0062E6] font-semibold">
                          {s.domain_name || s.preferred_domain_name || 'Domain Unset'}
                        </p>
                      </div>
                      <input
                        type="text"
                        placeholder="Optional role (e.g. Frontend)"
                        className="kairo-input py-1.5 px-2.5 text-xs w-40"
                        value={memberEntry.role_title || ''}
                        onChange={(e) =>
                          updateTeamMemberField(s.id, 'role_title', e.target.value)
                        }
                      />
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(memberEntry.is_leader)}
                          onChange={(e) =>
                            updateTeamMemberField(s.id, 'is_leader', e.target.checked)
                          }
                        />
                        <Crown className="w-3.5 h-3.5" /> Leader
                      </label>
                      <button
                        type="button"
                        onClick={() => toggleTeamMember(s.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50"
                        title="Remove from team"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTeamModalOpen(false)}
              className="kairo-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary text-xs">
              {editingTeam ? 'Save Team Changes' : 'Create Team'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Create / Edit Project (Project Name + Internship -> Teams List -> Assign) */}
      <Modal
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={editingProject ? `Edit Project: ${editingProject.title}` : 'Create Project & Assign Team'}
        subtitle="Enter Project Name, choose Internship, and assign a created Team"
        size="lg"
      >
        <form onSubmit={handleSaveProject} className="space-y-4">
          {errorBanner && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorBanner}
            </div>
          )}

          <div>
            <label className="kairo-label">Project Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. KairoEdge CRM Automation Suite"
              className="kairo-input"
              value={projForm.title}
              onChange={(e) => setProjForm({ ...projForm, title: e.target.value })}
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Select Internship *</label>
              <CustomSelect
                value={projForm.batch_id}
                onChange={(val) => {
                  const firstT = teams.find((t) => String(t.batch_id) === String(val));
                  setProjForm({
                    ...projForm,
                    batch_id: val,
                    team_id: firstT ? String(firstT.id) : '',
                  });
                }}
                searchable={batches.length > 5}
                placeholder="Choose Internship..."
                icon={FolderKanban}
                options={batches.map((b) => ({
                  value: String(b.id),
                  label: b.name,
                  badge: b.type,
                }))}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="kairo-label mb-0">Assign Team *</label>
                <button
                  type="button"
                  onClick={() => {
                    setProjectModalOpen(false);
                    openCreateTeam(projForm.batch_id);
                  }}
                  className="text-[11px] font-bold text-[#0062E6] hover:underline"
                >
                  + New Team
                </button>
              </div>
              <CustomSelect
                value={projForm.team_id}
                onChange={(val) => setProjForm({ ...projForm, team_id: val })}
                placeholder={
                  teamsForProjectBatch.length
                    ? 'Select a Team...'
                    : 'No teams created in this Internship'
                }
                icon={Users}
                options={teamsForProjectBatch.map((t) => {
                  const lead = (t.members || []).find((m) => m.is_leader);
                  return {
                    value: String(t.id),
                    label: t.name,
                    sublabel: lead ? `Leader: ${lead.name}` : 'No leader set',
                    badge: `${t.members?.length || 0} members`,
                  };
                })}
              />
            </div>
          </div>

          {selectedTeamPreview && (
            <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/15 space-y-2">
              <p className="text-xs font-bold text-[#07152E]">
                Selected Team Preview: {selectedTeamPreview.name} ({selectedTeamPreview.members?.length || 0} members)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(selectedTeamPreview.members || []).map((m) => (
                  <span
                    key={m.student_id}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      m.is_leader
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-white text-[#07152E] border-blue-600/15'
                    }`}
                  >
                    {m.is_leader && <Crown className="w-3 h-3 text-amber-600" />}
                    {m.name} ({m.domain_name || 'Intern'}
                    {m.role_title ? ` • ${m.role_title}` : ''})
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Deadline</label>
              <input
                type="date"
                className="kairo-input"
                value={projForm.deadline}
                onChange={(e) => setProjForm({ ...projForm, deadline: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Status</label>
              <CustomSelect
                value={projForm.status}
                onChange={(val) => setProjForm({ ...projForm, status: val })}
                options={PROJECT_STATUSES.map((s) => ({ value: s, label: s }))}
              />
            </div>
          </div>

          <div>
            <label className="kairo-label">Description / Scope (Optional)</label>
            <textarea
              rows={2}
              className="kairo-input"
              placeholder="Project goals, deliverables, sprint plan..."
              value={projForm.description}
              onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setProjectModalOpen(false)}
              className="kairo-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary text-xs">
              {editingProject ? 'Update Project' : 'Create & Assign Project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
