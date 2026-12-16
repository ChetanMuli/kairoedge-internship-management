import React, { useEffect, useState } from 'react';
import { Route, Routes, useNavigate } from 'react-router-dom';
import {
  Activity,
  Award,
  Briefcase,
  Building2,
  CalendarCheck,
  ClipboardList,
  DatabaseBackup,
  Download,
  FileEdit,
  FileSpreadsheet,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile } from '../../api/client';
import DashboardLayout from '../../components/layout/DashboardLayout';
import ProfileView from '../../components/shared/ProfileView';
import ProjectsView from '../../components/shared/ProjectsView';
import RecycleBinView from '../../components/shared/RecycleBinView';
import { LiveAttendanceView, TasksAndVerifyView } from '../../components/shared/OpsViews';
import {
  AnnouncementsSection,
  SupportQueriesSection,
} from '../../components/shared/AnnouncementsAndSupport';
import { LoadingSpinner, Modal, Pagination, StatusBadge, usePagination } from '../../components/ui/Components';
import {
  AdminBatchesView,
  AdminDomainsAndMentorsView,
  AdminLettersView,
  AdminOverview,
  AdminReportsView,
  AdminStudentsView,
} from '../admin/AdminViews';

const NAV_ITEMS = [
  { path: '/superadmin', label: 'Executive Dashboard', icon: LayoutDashboard },
  { path: '/superadmin/company', label: 'Company & Settings', icon: Building2 },
  { path: '/superadmin/templates', label: 'Letter Templates', icon: FileEdit },
  { path: '/superadmin/staff', label: 'Roles & Staff', icon: ShieldCheck },
  { path: '/superadmin/audit', label: 'Audit Logs', icon: Activity },
  { path: '/superadmin/backups', label: 'Backup & Restore', icon: DatabaseBackup },
  { path: '/superadmin/students', label: 'Students', icon: Users },
  { path: '/superadmin/batches', label: 'Internships', icon: FolderKanban },
  { path: '/superadmin/projects', label: 'Projects & Teams', icon: Briefcase },
  { path: '/superadmin/tasks', label: 'Tasks & Verify', icon: ClipboardList },
  { path: '/superadmin/attendance', label: 'Live Attendance', icon: CalendarCheck },
  { path: '/superadmin/domains', label: 'Domains & Mentors', icon: Layers },
  { path: '/superadmin/letters', label: 'Letters & Register', icon: Award },
  { path: '/superadmin/reports', label: 'Reports Center', icon: FileSpreadsheet },
  { path: '/superadmin/announcements', label: 'Announcements', icon: Megaphone },
  { path: '/superadmin/support', label: 'Support Inbox', icon: LifeBuoy },
  { path: '/superadmin/recycle-bin', label: 'Recycle Bin', icon: Trash2 },
];

function CompanySettingsView() {
  const [settings, setSettings] = useState(null);
  const [files, setFiles] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/superadmin/settings')
      .then((res) => setSettings(res.data.settings || {}))
      .catch(() => toast.error('Failed to load settings'));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(settings).forEach(([k, v]) => {
        if (v !== null && v !== undefined && !['logo_path', 'letterhead_path', 'signature_path', 'stamp_path', 'updated_at', 'id'].includes(k)) {
          fd.append(k, String(v));
        }
      });
      if (files.logo) fd.append('logo', files.logo);
      if (files.letterhead) fd.append('letterhead', files.letterhead);
      if (files.signature) fd.append('signature', files.signature);
      if (files.stamp) fd.append('stamp', files.stamp);

      const res = await api.put('/superadmin/settings', fd);
      setSettings(res.data.settings);
      setFiles({});
      toast.success('Company profile & system settings updated!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return <LoadingSpinner />;

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="kairo-card p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">
              Company Profile &amp; Branding Assets
            </h2>
            <p className="text-xs text-[#475D7D]">
              Used automatically on generated PDF Offer, Joining, and Completion letters
            </p>
          </div>
          <button type="submit" disabled={saving} className="kairo-btn-primary text-sm">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="kairo-label">Company Name</label>
            <input
              type="text"
              className="kairo-input"
              value={settings.company_name || ''}
              onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Tagline</label>
            <input
              type="text"
              className="kairo-input"
              value={settings.tagline || ''}
              onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="kairo-label">Office Address</label>
            <input
              type="text"
              className="kairo-input"
              value={settings.address || ''}
              onChange={(e) => setSettings({ ...settings, address: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Official Email</label>
            <input
              type="email"
              className="kairo-input"
              value={settings.email || ''}
              onChange={(e) => setSettings({ ...settings, email: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Phone Numbers</label>
            <input
              type="text"
              className="kairo-input"
              value={settings.phone || ''}
              onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Signatory Name</label>
            <input
              type="text"
              className="kairo-input"
              value={settings.signatory_name || ''}
              onChange={(e) => setSettings({ ...settings, signatory_name: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">Signatory Designation</label>
            <input
              type="text"
              className="kairo-input"
              value={settings.signatory_designation || ''}
              onChange={(e) => setSettings({ ...settings, signatory_designation: e.target.value })}
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-blue-600/10">
          {[
            { key: 'logo', pathKey: 'logo_path', label: 'Company Logo' },
            { key: 'letterhead', pathKey: 'letterhead_path', label: 'A4 Letterhead Image' },
            { key: 'signature', pathKey: 'signature_path', label: 'Signatory Signature' },
            { key: 'stamp', pathKey: 'stamp_path', label: 'Company Seal / Stamp' },
          ].map((asset) => (
            <div key={asset.key} className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              <label className="kairo-label">{asset.label}</label>
              {settings[asset.pathKey] && (
                <img
                  src={settings[asset.pathKey]}
                  alt={asset.label}
                  className="h-14 w-auto object-contain mb-2 rounded bg-white p-1 border"
                />
              )}
              <input
                type="file"
                accept="image/*"
                className="text-xs w-full"
                onChange={(e) => setFiles({ ...files, [asset.key]: e.target.files?.[0] })}
              />
            </div>
          ))}
        </div>
      </div>

      {/* System Policies */}
      <div className="kairo-card p-6">
        <h3 className="text-base font-display font-bold text-[#07152E] mb-4">
          System Policies &amp; Numbering Format
        </h3>
        <div className="grid sm:grid-cols-4 gap-4">
          <div>
            <label className="kairo-label">Min Attendance % (Completion)</label>
            <input
              type="number"
              min={0}
              max={100}
              className="kairo-input"
              value={settings.min_attendance_percent ?? 75}
              onChange={(e) =>
                setSettings({ ...settings, min_attendance_percent: Number(e.target.value) })
              }
            />
          </div>
          <div>
            <label className="kairo-label">Default Window (Mins)</label>
            <input
              type="number"
              min={5}
              className="kairo-input"
              value={settings.default_attendance_window_mins ?? 45}
              onChange={(e) =>
                setSettings({ ...settings, default_attendance_window_mins: Number(e.target.value) })
              }
            />
          </div>
          <div>
            <label className="kairo-label">Ref Number Format</label>
            <input
              type="text"
              className="kairo-input font-mono text-xs"
              value={settings.ref_format || '{PREFIX}/{YEAR}/{SEQ}'}
              onChange={(e) => setSettings({ ...settings, ref_format: e.target.value })}
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm font-semibold text-[#07152E] cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(settings.qr_verification_enabled)}
                onChange={(e) =>
                  setSettings({ ...settings, qr_verification_enabled: e.target.checked ? 1 : 0 })
                }
              />
              QR Verification on Letters
            </label>
          </div>
        </div>
      </div>
    </form>
  );
}

const PLACEHOLDERS = [
  '{name}',
  '{college}',
  '{course}',
  '{domain}',
  '{batch}',
  '{internship_type}',
  '{duration}',
  '{start_date}',
  '{end_date}',
  '{ref_no}',
  '{company_name}',
];

function LetterTemplatesView() {
  const [templates, setTemplates] = useState({});
  const [activeType, setActiveType] = useState('offer');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/superadmin/settings')
      .then((res) => {
        const map = Object.fromEntries((res.data.templates || []).map((t) => [t.type, t]));
        setTemplates(map);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;
  const current = templates[activeType] || { subject: '', body_html: '' };

  const insertPlaceholder = (ph) => {
    setTemplates((prev) => ({
      ...prev,
      [activeType]: {
        ...current,
        body_html: `${current.body_html || ''}${ph}`,
      },
    }));
  };

  const handleSave = async () => {
    try {
      await api.put(`/superadmin/templates/${activeType}`, {
        subject: current.subject,
        body_html: current.body_html,
      });
      toast.success(`${activeType.toUpperCase()} template saved!`);
    } catch {
      toast.error('Failed to save template');
    }
  };

  return (
    <div className="kairo-card p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">Letter Template Editor</h2>
          <p className="text-xs text-[#475D7D]">
            Customize Offer, Joining &amp; Completion templates using dynamic student placeholders
          </p>
        </div>
        <button type="button" onClick={handleSave} className="kairo-btn-primary text-sm">
          <Save className="w-4 h-4" /> Save Template
        </button>
      </div>

      <div className="flex gap-2">
        {[
          { id: 'offer', label: 'Offer Letter' },
          { id: 'joining', label: 'Joining Letter' },
          { id: 'completion', label: 'Completion Certificate' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveType(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              activeType === t.id
                ? 'bg-[#0062E6] text-white'
                : 'bg-[#F4F8FD] text-[#475D7D] hover:text-[#07152E]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div>
        <p className="kairo-label">Click Placeholder to Append</p>
        <div className="flex flex-wrap gap-1.5">
          {PLACEHOLDERS.map((ph) => (
            <button
              key={ph}
              type="button"
              onClick={() => insertPlaceholder(ph)}
              className="px-2.5 py-1 rounded-lg bg-[#E8F2FC] hover:bg-[#DBEAFE] text-[#0062E6] font-mono text-xs font-bold"
            >
              {ph}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div>
          <label className="kairo-label">Subject Line</label>
          <input
            type="text"
            className="kairo-input"
            value={current.subject}
            onChange={(e) =>
              setTemplates((prev) => ({
                ...prev,
                [activeType]: { ...current, subject: e.target.value },
              }))
            }
          />
        </div>
        <div>
          <label className="kairo-label">Letter Body Content</label>
          <textarea
            rows={12}
            className="kairo-input font-mono text-xs leading-relaxed"
            value={current.body_html}
            onChange={(e) =>
              setTemplates((prev) => ({
                ...prev,
                [activeType]: { ...current, body_html: e.target.value },
              }))
            }
          />
        </div>
      </div>
    </div>
  );
}

const STAFF_PERM_LABELS = [
  ['can_create_batch', 'Create Batches'],
  ['can_assign_letters', 'Assign Letters'],
  ['can_manage_tasks', 'Manage Tasks'],
  ['can_manage_attendance', 'Manage Attendance'],
  ['can_manage_demos', 'Manage Demos'],
  ['can_export_reports', 'Export Reports'],
];

function StaffRolesView() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [permModal, setPermModal] = useState(null);
  const [permEdit, setPermEdit] = useState({});
  const [form, setForm] = useState({
    role: 'admin',
    name: '',
    email: '',
    mobile: '',
    password: '',
    designation: '',
    department: '',
    permissions: {
      can_create_batch: true,
      can_assign_letters: true,
      can_manage_tasks: true,
      can_manage_attendance: true,
      can_manage_demos: true,
      can_export_reports: true,
    },
  });

  const load = async () => {
    try {
      const res = await api.get('/superadmin/staff');
      setUsers(res.data.users || []);
    } catch {
      toast.error('Failed to load staff accounts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/superadmin/staff', form);
      toast.success(`${form.role} account created!`);
      setForm({
        role: 'admin',
        name: '',
        email: '',
        mobile: '',
        password: '',
        designation: '',
        department: '',
        permissions: {
          can_create_batch: true,
          can_assign_letters: true,
          can_manage_tasks: true,
          can_manage_attendance: true,
          can_manage_demos: true,
          can_export_reports: true,
        },
      });
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to create staff account');
    }
  };

  const toggleStatus = async (u) => {
    try {
      await api.put(`/superadmin/staff/${u.id}`, {
        status: u.status === 'active' ? 'disabled' : 'active',
      });
      toast.success('Account status updated');
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Update failed');
    }
  };

  const savePermissions = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/superadmin/staff/${permModal.id}`, { permissions: permEdit });
      toast.success('Teacher permissions updated!');
      setPermModal(null);
      load();
    } catch {
      toast.error('Failed to save permissions');
    }
  };

  const staffPag = usePagination(users, 10);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="kairo-card p-6 space-y-4">
        <h2 className="text-lg font-display font-bold text-[#07152E]">
          Create Admin / Teacher / Super Admin
        </h2>
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <select
              className="kairo-input"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="admin">Admin</option>
              <option value="teacher">Teacher / Mentor</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <input
              type="text"
              required
              placeholder="Full Name"
              className="kairo-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <input
              type="email"
              required
              placeholder="Email"
              className="kairo-input"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <input
              type="tel"
              required
              maxLength={10}
              placeholder="10-digit Mobile"
              className="kairo-input"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })}
            />
            <input
              type="text"
              placeholder="Designation (Optional)"
              className="kairo-input"
              value={form.designation}
              onChange={(e) => setForm({ ...form, designation: e.target.value })}
            />
            <div className="flex gap-2">
              <input
                type="password"
                required
                minLength={8}
                placeholder="Password"
                className="kairo-input"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button type="submit" className="kairo-btn-primary shrink-0">
                <UserPlus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {form.role === 'teacher' && (
            <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex flex-wrap gap-3">
              <span className="text-xs font-bold text-[#0062E6] mr-1">Teacher Permissions:</span>
              {STAFF_PERM_LABELS.map(([key, label]) => (
                <label key={key} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07152E]">
                  <input
                    type="checkbox"
                    checked={Boolean(form.permissions[key])}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        permissions: { ...form.permissions, [key]: e.target.checked },
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </form>
      </div>

      <div className="kairo-card p-6 overflow-x-auto">
        <h3 className="text-base font-display font-bold text-[#07152E] mb-4">Staff Accounts</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
              <th className="py-2.5 pr-4">Name &amp; Designation</th>
              <th className="py-2.5 pr-4">Role</th>
              <th className="py-2.5 pr-4">Email / Mobile</th>
              <th className="py-2.5 pr-4">Status</th>
              <th className="py-2.5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staffPag.pagedItems.map((u) => (
              <tr key={u.id}>
                <td className="py-3 pr-4">
                  <p className="font-bold text-[#07152E]">{u.name}</p>
                  <p className="text-xs text-[#475D7D]">{u.designation || u.role}</p>
                </td>
                <td className="py-3 pr-4 uppercase text-xs font-bold text-[#0062E6]">{u.role}</td>
                <td className="py-3 pr-4 text-xs text-[#475D7D]">
                  {u.email} • {u.mobile}
                </td>
                <td className="py-3 pr-4">
                  <StatusBadge status={u.status} />
                </td>
                <td className="py-3">
                  <div className="flex gap-2">
                    {u.role === 'teacher' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPermModal(u);
                          setPermEdit(u.permissions || {});
                        }}
                        className="kairo-btn-secondary text-xs py-1 px-2.5"
                      >
                        Permissions
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleStatus(u)}
                      className="kairo-btn-secondary text-xs py-1 px-3"
                    >
                      {u.status === 'active' ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination
          page={staffPag.page}
          totalPages={staffPag.totalPages}
          totalItems={staffPag.totalItems}
          pageSize={staffPag.pageSize}
          onPageChange={staffPag.setPage}
          onPageSizeChange={staffPag.setPageSize}
        />
      </div>

      <Modal
        open={Boolean(permModal)}
        onClose={() => setPermModal(null)}
        title={`Teacher Permissions: ${permModal?.name || ''}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={savePermissions} className="space-y-3">
          {STAFF_PERM_LABELS.map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/10 text-sm font-semibold text-[#07152E] cursor-pointer"
            >
              <span>{label}</span>
              <input
                type="checkbox"
                checked={Boolean(permEdit[key])}
                onChange={(e) => setPermEdit({ ...permEdit, [key]: e.target.checked })}
              />
            </label>
          ))}
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setPermModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Save Permissions
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function AuditLogsView({ globalSearch }) {
  const [logs, setLogs] = useState([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/superadmin/audit-logs', {
        params: { role: roleFilter || undefined, search: globalSearch || undefined },
      })
      .then((res) => setLogs(res.data.logs || []))
      .finally(() => setLoading(false));
  }, [roleFilter, globalSearch]);

  const auditPag = usePagination(logs, 15);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="kairo-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">System Audit Trail</h2>
          <p className="text-xs text-[#475D7D]">Immutable record of who did what and when</p>
        </div>
        <select
          className="kairo-input w-auto"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">All Roles</option>
          <option value="super_admin">Super Admin</option>
          <option value="admin">Admin</option>
          <option value="teacher">Teacher</option>
          <option value="student">Student</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left uppercase text-[#475D7D] border-b border-blue-600/10">
              <th className="py-2.5 pr-4">Timestamp</th>
              <th className="py-2.5 pr-4">Actor</th>
              <th className="py-2.5 pr-4">Action</th>
              <th className="py-2.5 pr-4">Entity</th>
              <th className="py-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {auditPag.pagedItems.map((l) => (
              <tr key={l.id} className="hover:bg-[#F4F8FD]/60">
                <td className="py-2.5 pr-4 font-mono text-[#475D7D] whitespace-nowrap">
                  {l.created_at}
                </td>
                <td className="py-2.5 pr-4">
                  <span className="font-bold text-[#07152E]">{l.user_name}</span>{' '}
                  <span className="text-[#0062E6] uppercase">({l.user_role})</span>
                </td>
                <td className="py-2.5 pr-4 font-mono font-bold text-[#07152E]">{l.action}</td>
                <td className="py-2.5 pr-4 text-[#475D7D]">
                  {l.entity_type} {l.entity_id ? `#${l.entity_id}` : ''}
                </td>
                <td className="py-2.5 text-[#475D7D] max-w-md truncate">{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        page={auditPag.page}
        totalPages={auditPag.totalPages}
        totalItems={auditPag.totalItems}
        pageSize={auditPag.pageSize}
        onPageChange={auditPag.setPage}
        onPageSizeChange={auditPag.setPageSize}
      />
    </div>
  );
}

function BackupsView() {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restoreFile, setRestoreFile] = useState(null);

  const load = async () => {
    try {
      const res = await api.get('/superadmin/backups');
      setBackups(res.data.backups || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreateBackup = async () => {
    try {
      await api.post('/superadmin/backups/create');
      toast.success('Database backup created!');
      load();
    } catch {
      toast.error('Backup failed');
    }
  };

  const handleRestore = async (e) => {
    e.preventDefault();
    if (!restoreFile) return;
    if (!window.confirm('Restoring a backup replaces current database records. Continue?')) return;
    try {
      const fd = new FormData();
      fd.append('backup', restoreFile);
      await api.post('/superadmin/backups/restore', fd);
      toast.success('Database restored successfully!');
      setRestoreFile(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Restore failed');
    }
  };

  const backPag = usePagination(backups, 10);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="kairo-card p-6 space-y-3">
          <h2 className="text-lg font-display font-bold text-[#07152E]">Create Database Backup</h2>
          <p className="text-xs text-[#475D7D]">
            Exports all tables (users, profiles, batches, tasks, attendance, letters, settings, audit logs) into a downloadable JSON snapshot.
          </p>
          <button type="button" onClick={handleCreateBackup} className="kairo-btn-primary text-sm">
            <DatabaseBackup className="w-4 h-4" /> Create Backup Snapshot Now
          </button>
        </div>

        <form onSubmit={handleRestore} className="kairo-card p-6 space-y-3">
          <h2 className="text-lg font-display font-bold text-[#07152E]">Restore from Backup</h2>
          <p className="text-xs text-[#475D7D]">Upload a previously downloaded KairoEdge IMS `.json` backup file.</p>
          <div className="flex gap-2">
            <input
              type="file"
              accept=".json"
              required
              className="kairo-input"
              onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
            />
            <button type="submit" className="kairo-btn-secondary text-sm shrink-0">
              <Upload className="w-4 h-4 text-[#0062E6]" /> Restore
            </button>
          </div>
        </form>
      </div>

      <div className="kairo-card p-6 overflow-x-auto">
        <h3 className="text-base font-display font-bold text-[#07152E] mb-4">Backup History</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
              <th className="py-2.5 pr-4">Filename</th>
              <th className="py-2.5 pr-4">Size</th>
              <th className="py-2.5 pr-4">Created By</th>
              <th className="py-2.5 pr-4">Date</th>
              <th className="py-2.5">Download</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {backPag.pagedItems.map((b) => (
              <tr key={b.id}>
                <td className="py-2.5 pr-4 font-mono text-xs font-bold text-[#07152E]">{b.filename}</td>
                <td className="py-2.5 pr-4 text-xs text-[#475D7D]">
                  {(Number(b.size_bytes || 0) / 1024).toFixed(1)} KB
                </td>
                <td className="py-2.5 pr-4 text-xs text-[#475D7D]">{b.created_by_name || 'System'}</td>
                <td className="py-2.5 pr-4 text-xs text-[#475D7D]">{b.created_at}</td>
                <td className="py-2.5">
                  <button
                    type="button"
                    onClick={() => downloadFile(`/superadmin/backups/${b.id}/download`, b.filename)}
                    className="kairo-btn-secondary text-xs py-1 px-3"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination
          page={backPag.page}
          totalPages={backPag.totalPages}
          totalItems={backPag.totalItems}
          pageSize={backPag.pageSize}
          onPageChange={backPag.setPage}
          onPageSizeChange={backPag.setPageSize}
        />
      </div>
    </div>
  );
}

export default function SuperAdminPortal() {
  const [globalSearch, setGlobalSearch] = useState('');
  const navigate = useNavigate();

  return (
    <DashboardLayout
      navItems={NAV_ITEMS}
      title="Super Admin Governance"
      subtitle="Full system control: company branding, letter templates, roles, audit trail & backups"
      onGlobalSearch={setGlobalSearch}
    >
      <Routes>
        <Route
          index
          element={<AdminOverview onNavigate={(sub) => navigate(`/superadmin/${sub}`)} />}
        />
        <Route path="company" element={<CompanySettingsView />} />
        <Route path="templates" element={<LetterTemplatesView />} />
        <Route path="staff" element={<StaffRolesView />} />
        <Route path="audit" element={<AuditLogsView globalSearch={globalSearch} />} />
        <Route path="backups" element={<BackupsView />} />
        <Route path="students" element={<AdminStudentsView globalSearch={globalSearch} />} />
        <Route path="batches" element={<AdminBatchesView />} />
        <Route path="projects" element={<ProjectsView role="super_admin" globalSearch={globalSearch} />} />
        <Route path="tasks" element={<TasksAndVerifyView />} />
        <Route path="attendance" element={<LiveAttendanceView />} />
        <Route path="domains" element={<AdminDomainsAndMentorsView />} />
        <Route path="letters" element={<AdminLettersView />} />
        <Route path="reports" element={<AdminReportsView />} />
        <Route path="announcements" element={<AnnouncementsSection />} />
        <Route path="support" element={<SupportQueriesSection />} />
        <Route path="recycle-bin" element={<RecycleBinView />} />
        <Route path="profile" element={<ProfileView />} />
      </Routes>
    </DashboardLayout>
  );
}
