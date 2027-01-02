import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building,
  Camera,
  ExternalLink,
  FileBadge2,
  GraduationCap,
  KeyRound,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { COURSE_OPTIONS as COURSES } from '../../data/courses';
import { StatusBadge } from '../ui/Components';

const YEARS = ['FY', 'SY', 'TY', 'Final Year', 'Passed out'];

export default function ProfileView() {
  const { user, refreshMe } = useAuth();
  const prof = user?.profile || {};

  const [form, setForm] = useState({
    name: '',
    mobile: '',
    dob: '',
    designation: '',
    department: '',
    bio: '',
    college: '',
    course: 'B.Tech',
    year: 'Final Year',
  });
  const [files, setFiles] = useState({});
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [saving, setSaving] = useState(false);
  const [saveBanner, setSaveBanner] = useState(null);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        mobile: user.mobile || '',
        dob: user.dob || '',
        designation: user.designation || '',
        department: user.department || '',
        bio: user.bio || '',
        college: user.profile?.college || '',
        course: user.profile?.course || 'B.Tech',
        year: user.profile?.year || 'Final Year',
      });
    }
  }, [user]);

  const roleLabel =
    user?.role === 'super_admin'
      ? 'Super Administrator'
      : user?.role === 'admin'
      ? 'Program Administrator'
      : user?.role === 'teacher'
      ? 'Teacher / Technical Mentor'
      : 'Internship Trainee';

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveBanner(null);
    try {
      const fd = new FormData();
      fd.append('name', form.name);
      fd.append('mobile', form.mobile);
      fd.append('dob', form.dob || '');
      fd.append('designation', form.designation);
      fd.append('department', form.department);
      fd.append('bio', form.bio);
      if (user.role === 'student') {
        fd.append('college', form.college);
        fd.append('course', form.course);
        fd.append('year', form.year);
      }
      if (files.avatar) fd.append('avatar', files.avatar);
      if (files.aadhaar) fd.append('aadhaar', files.aadhaar);
      if (files.passport_photo) fd.append('passport_photo', files.passport_photo);
      if (files.college_id) fd.append('college_id', files.college_id);

      await api.put('/auth/profile', fd);
      await refreshMe();
      setFiles({});
      setSaveBanner({
        type: 'success',
        text: 'Profile updated successfully! Changes automatically apply to your Letters & Certificates.',
      });
      toast.success('Profile updated successfully!');
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to update profile';
      setSaveBanner({ type: 'error', text: msg });
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    try {
      await api.put('/auth/password', pwdForm);
      toast.success('Password updated successfully!');
      setPwdForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Password update failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Profile Header Card */}
      <div className="kairo-card overflow-hidden">
        <div
          className="h-32 sm:h-36 relative px-6 pt-5 flex justify-between items-start"
          style={{
            background:
              'radial-gradient(500px 240px at 85% 20%, rgba(14, 197, 243, 0.35), transparent 65%), linear-gradient(135deg, #07152E 0%, #0A2463 55%, #0062E6 100%)',
          }}
        >
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-white text-xs font-semibold">
            <BadgeCheck className="w-3.5 h-3.5 text-[#0EC5F3]" />
            KairoEdge Verified Account
          </span>
          <StatusBadge status={user?.status} />
        </div>

        <div className="px-6 pb-6 -mt-10 relative flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <div className="relative w-24 h-24 rounded-2xl bg-white p-1 shadow-lg border border-blue-600/15 shrink-0">
              {user?.avatar_url || prof.passport_photo_path ? (
                <img
                  src={user?.avatar_url || prof.passport_photo_path}
                  alt={user?.name}
                  className="w-full h-full object-cover rounded-xl"
                />
              ) : (
                <div
                  className="w-full h-full rounded-xl text-white font-display font-bold text-3xl flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
                >
                  {user?.name?.charAt(0)?.toUpperCase() || 'K'}
                </div>
              )}
              <label
                title="Upload Profile Photo"
                className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl bg-[#0062E6] text-white flex items-center justify-center shadow cursor-pointer hover:bg-[#0052CC]"
              >
                <Camera className="w-4 h-4" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setFiles({ ...files, avatar: e.target.files?.[0] || null })}
                />
              </label>
            </div>

            <div className="pt-2 sm:pt-12">
              <h2 className="text-2xl font-display font-bold text-[#07152E]">{user?.name}</h2>
              <p className="text-sm font-semibold text-[#0062E6]">
                {user?.designation || roleLabel}
                {user?.department ? ` • ${user.department}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-4 mt-2 text-xs text-[#475D7D]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#0062E6]" /> {user?.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#0062E6]" /> {user?.mobile}
                </span>
              </div>
            </div>
          </div>

          {files.avatar && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
              New photo selected: {files.avatar.name} (Click Save Changes)
            </span>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Editable Profile Form */}
        <form onSubmit={handleSaveProfile} className="lg:col-span-8 kairo-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-display font-bold text-[#07152E]">
                Personal &amp; Professional Details
              </h3>
              <p className="text-xs text-[#475D7D]">Keep your KairoEdge directory details accurate</p>
            </div>
            <button type="submit" disabled={saving} className="kairo-btn-primary text-xs">
              <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>

          {saveBanner && (
            <div
              className={`rounded-xl px-4 py-2.5 text-xs font-semibold border ${
                saveBanner.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {saveBanner.text}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="kairo-label">Full Name *</label>
              <input
                type="text"
                required
                className="kairo-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Mobile Number (10 Digits) *</label>
              <input
                type="tel"
                required
                maxLength={10}
                className="kairo-input"
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })}
              />
            </div>
            <div>
              <label className="kairo-label">Date of Birth (Birthday)</label>
              <input
                type="date"
                className="kairo-input"
                value={form.dob}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
              />
              {!form.dob && (
                <p className="text-[11px] text-[#0062E6] font-semibold mt-1">
                  Please add your Birth Date so our team can celebrate &amp; wish you on your birthday!
                </p>
              )}
            </div>
            <div>
              <label className="kairo-label">Designation / Title</label>
              <div className="relative">
                <Briefcase className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={roleLabel}
                  className="kairo-input pl-9"
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="kairo-label">Department / Track</label>
              <div className="relative">
                <Building className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="e.g. Full Stack Engineering"
                  className="kairo-input pl-9"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                />
              </div>
            </div>

            {user?.role === 'student' && (
              <>
                <div className="sm:col-span-2">
                  <label className="kairo-label">College / Institute</label>
                  <div className="relative">
                    <GraduationCap className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      className="kairo-input pl-9"
                      value={form.college}
                      onChange={(e) => setForm({ ...form, college: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="kairo-label">Course / Stream</label>
                  <select
                    className="kairo-input"
                    value={form.course}
                    onChange={(e) => setForm({ ...form, course: e.target.value })}
                  >
                    {!COURSES.includes(form.course) && form.course && (
                      <option value={form.course}>{form.course}</option>
                    )}
                    {COURSES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#475D7D] mt-1">
                    Updating Course or College automatically updates your Offer, Joining &amp; Completion Letters.
                  </p>
                </div>
                <div>
                  <label className="kairo-label">Academic Year</label>
                  <select
                    className="kairo-input"
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <label className="kairo-label">About / Bio</label>
              <textarea
                rows={3}
                placeholder="Write a brief professional summary or skill focus..."
                className="kairo-input"
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
              />
            </div>
          </div>

          {/* Optional KYC & Academic Documents for Students */}
          {user?.role === 'student' && (
            <div className="pt-4 border-t border-blue-600/10 space-y-3">
              <div>
                <h4 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-2">
                  <FileBadge2 className="w-4 h-4 text-[#0062E6]" />
                  Verification Documents (Optional)
                </h4>
                <p className="text-xs text-[#475D7D]">
                  Upload Aadhaar Card, Passport Size Photo, and College ID (JPG, PNG, or PDF)
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                {[
                  { key: 'aadhaar', pathKey: 'aadhaar_path', nameKey: 'aadhaar_name', label: 'Aadhaar Card' },
                  { key: 'passport_photo', pathKey: 'passport_photo_path', nameKey: 'passport_photo_name', label: 'Passport Photo' },
                  { key: 'college_id', pathKey: 'college_id_path', nameKey: 'college_id_name', label: 'College ID Card' },
                ].map((doc) => (
                  <div key={doc.key} className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 space-y-2">
                    <p className="text-xs font-bold text-[#07152E]">{doc.label}</p>
                    {prof[doc.pathKey] ? (
                      <a
                        href={prof[doc.pathKey]}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#0062E6] hover:underline flex items-center gap-1 truncate"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{prof[doc.nameKey] || 'View Uploaded'}</span>
                      </a>
                    ) : (
                      <p className="text-[11px] text-[#475D7D]">Not uploaded yet</p>
                    )}
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#07152E] bg-white border border-blue-600/15 px-2.5 py-1.5 rounded-lg cursor-pointer hover:bg-blue-50">
                      <Upload className="w-3.5 h-3.5 text-[#0062E6]" />
                      {files[doc.key] ? files[doc.key].name.slice(0, 14) : 'Choose File'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        className="hidden"
                        onChange={(e) => setFiles({ ...files, [doc.key]: e.target.files?.[0] || null })}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>

        {/* Right Column: Program Snapshot + Password Change */}
        <div className="lg:col-span-4 space-y-6">
          {user?.role === 'student' && (
            <div className="kairo-card p-5 space-y-3">
              <h3 className="text-base font-display font-bold text-[#07152E]">Internship Assignment</h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-[#475D7D]">Program Type</span>
                  <strong className="text-[#07152E]">{prof.internship_type}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-[#475D7D]">Duration</span>
                  <strong className="text-[#07152E]">{prof.duration_label || `${prof.duration_months} Months`}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-[#475D7D]">Domain</span>
                  <strong className="text-[#0062E6]">{prof.domain_name || 'Pending'}</strong>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-[#475D7D]">Batch</span>
                  <strong className="text-[#07152E]">{prof.batch_name || 'Not Allocated'}</strong>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-[#475D7D]">Mentor</span>
                  <strong className="text-[#07152E]">{prof.mentor_name || 'TBD'}</strong>
                </div>
              </div>
            </div>
          )}

          {user?.role === 'teacher' && user?.permissions && (
            <div className="kairo-card p-5 space-y-3">
              <h3 className="text-base font-display font-bold text-[#07152E] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0062E6]" /> My Mentor Permissions
              </h3>
              <div className="space-y-1.5 text-xs">
                {[
                  ['can_create_batch', 'Create & Manage Batches'],
                  ['can_assign_letters', 'Assign / Release Letters'],
                  ['can_manage_tasks', 'Assign & Grade Tasks'],
                  ['can_manage_attendance', 'Open & Override Attendance'],
                  ['can_manage_demos', 'Schedule & Score Demos'],
                  ['can_export_reports', 'Export Batch Reports'],
                ].map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between py-1">
                    <span className="text-[#475D7D]">{label}</span>
                    <span
                      className={`font-bold px-2 py-0.5 rounded-full text-[11px] ${
                        user.permissions[key]
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {user.permissions[key] ? 'Allowed' : 'Restricted'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="kairo-card p-5 space-y-4">
            <h3 className="text-base font-display font-bold text-[#07152E] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#0062E6]" /> Account Security
            </h3>
            <div>
              <label className="kairo-label">Current Password</label>
              <input
                type="password"
                required
                className="kairo-input"
                value={pwdForm.currentPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">New Password (Min 8 Chars)</label>
              <input
                type="password"
                required
                minLength={8}
                className="kairo-input"
                value={pwdForm.newPassword}
                onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              />
            </div>
            <button type="submit" className="kairo-btn-secondary w-full text-xs">
              Update Password
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
