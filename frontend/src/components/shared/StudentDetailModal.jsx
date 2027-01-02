import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  ClipboardList,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileBadge2,
  GraduationCap,
  KeyRound,
  Mail,
  Phone,
  Save,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile, fetchPdfBlobUrl } from '../../api/client';
import { COURSE_OPTIONS } from '../../data/courses';
import LetterPreviewModal from './LetterPreviewModal';
import { LoadingSpinner, Modal, StatusBadge } from '../ui/Components';

export default function StudentDetailModal({
  studentId,
  mode = 'admin',
  initialEdit = false,
  zIndexClass = 'z-50',
  onClose,
  onUpdated,
}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(Boolean(initialEdit));
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [pwdOpen, setPwdOpen] = useState(false);
  const [newPwd, setNewPwd] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);
  const [letterPreview, setLetterPreview] = useState({ open: false, title: '', subtitle: '', url: '', loading: false, error: '', studentId: null, type: '' });

  const openLetterPreview = async (lType, refNo) => {
    const labelMap = { offer: 'Offer Letter', joining: 'Joining Letter', completion: 'Completion Certificate' };
    setLetterPreview({
      open: true,
      title: `${labelMap[lType] || 'Official Letter'} — ${refNo}`,
      subtitle: `${data?.student?.name || ''} • ${data?.student?.domain_name || ''}`,
      url: '',
      loading: true,
      error: '',
      studentId: data.student.id,
      type: lType,
    });
    try {
      const url = await fetchPdfBlobUrl(`/letters/${data.student.id}/${lType}?format=pdf&preview=1`);
      setLetterPreview((p) => ({ ...p, url, loading: false }));
    } catch (err) {
      setLetterPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not load letter preview',
      }));
    }
  };

  const hydrateEditForm = (s) => {
    setEditForm({
      name: s.name || '',
      email: s.email || '',
      mobile: s.mobile || '',
      dob: s.dob || '',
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
  };

  const loadDetail = async () => {
    if (!studentId) return;
    setLoading(true);
    try {
      const url = mode === 'teacher' ? `/teacher/students/${studentId}` : `/admin/students/${studentId}`;
      const res = await api.get(url);
      setData(res.data);
      if (res.data?.student) hydrateEditForm(res.data.student);
    } catch {
      toast.error('Failed to load full student profile');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setEditing(Boolean(initialEdit));
    loadDetail();
  }, [studentId, initialEdit]);

  const handleDocUpload = async (field, file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append(field, file);
      const endpoint = mode === 'teacher' ? `/teacher/students/${studentId}` : `/admin/students/${studentId}`;
      await api.put(endpoint, fd);
      toast.success('Document uploaded!');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveStudentInfo = async (e) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      const endpoint = mode === 'teacher' ? `/teacher/students/${studentId}` : `/admin/students/${studentId}`;
      await api.put(endpoint, editForm);
      toast.success('Student profile updated successfully!');
      setEditing(false);
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not update student profile');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleResetStudentPassword = async (e) => {
    e.preventDefault();
    const clean = newPwd.trim();
    if (clean.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    setSavingPwd(true);
    try {
      await api.put(`/admin/students/${studentId}/password`, { newPassword: clean });
      toast.success(`Password updated for ${data?.student?.name || 'student'}`);
      setPwdOpen(false);
      setNewPwd('');
      setShowNewPwd(false);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update password');
    } finally {
      setSavingPwd(false);
    }
  };

  if (!studentId) return null;

  return (
    <Modal
      open={Boolean(studentId)}
      onClose={onClose}
      title={data?.student?.name || 'Student Full Profile'}
      subtitle={data?.student ? `${data.student.college} • ${data.student.course} (${data.student.year})` : ''}
      maxWidth="max-w-4xl"
      zIndexClass={zIndexClass}
    >
      {loading || !data ? (
        <LoadingSpinner label="Loading student record..." />
      ) : (
        <div className="space-y-5">
          {/* Section 1: Personal & Contact Profile */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-[#F4F8FD] to-white border border-blue-600/15 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {data.student.passport_photo_path || data.student.avatar_url ? (
                  <img
                    src={data.student.passport_photo_path || data.student.avatar_url}
                    alt={data.student.name}
                    className="w-16 h-16 rounded-2xl object-cover border border-blue-600/20 bg-white shadow-xs"
                  />
                ) : (
                  <div
                    className="w-16 h-16 rounded-2xl text-white font-display font-bold text-2xl flex items-center justify-center shrink-0 shadow-sm"
                    style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
                  >
                    {data.student.name?.charAt(0)?.toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-lg font-display font-bold text-[#07152E]">{data.student.name}</h4>
                    <StatusBadge status={data.student.status} />
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-[#475D7D] mt-1">
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-[#0062E6]" /> {data.student.email}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#0062E6]" /> {data.student.mobile}
                    </span>
                    {data.student.dob && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-blue-600/15 font-semibold text-[#07152E]">
                        DOB: {data.student.dob}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-blue-600/15 text-xs">
                  <GraduationCap className="w-4 h-4 text-[#0062E6] shrink-0" />
                  <span className="font-semibold text-[#07152E]">
                    {data.student.course} ({data.student.year})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!editing && data?.student) hydrateEditForm(data.student);
                    setPwdOpen(false);
                    setEditing((v) => !v);
                  }}
                  className={editing ? 'kairo-btn-secondary text-xs py-1.5 px-3' : 'kairo-btn-primary text-xs py-1.5 px-3'}
                >
                  <Edit3 className="w-3.5 h-3.5" /> {editing ? 'Cancel Edit' : 'Edit Student Info'}
                </button>
                {mode === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setNewPwd('');
                      setShowNewPwd(false);
                      setPwdOpen((v) => !v);
                    }}
                    className={pwdOpen ? 'kairo-btn-secondary text-xs py-1.5 px-3' : 'px-3 py-1.5 rounded-xl border border-blue-600/20 bg-white text-[#0062E6] hover:bg-[#EFF6FF] text-xs font-bold inline-flex items-center gap-1.5'}
                  >
                    <KeyRound className="w-3.5 h-3.5" /> {pwdOpen ? 'Close Password' : 'Change Password'}
                  </button>
                )}
              </div>
            </div>

            {mode === 'admin' && pwdOpen ? (
              <form
                onSubmit={handleResetStudentPassword}
                className="pt-4 border-t border-blue-600/15 flex flex-col sm:flex-row sm:items-end gap-3 text-xs"
              >
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="kairo-label mb-0">Set New Student Password (Min 6 Chars) *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setNewPwd('Student@2026');
                        setShowNewPwd(true);
                      }}
                      className="text-[11px] font-bold text-[#0062E6] hover:underline"
                    >
                      Use Default (Student@2026)
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Enter new password for student"
                      className="kairo-input bg-white pr-10"
                      value={newPwd}
                      onChange={(e) => setNewPwd(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      aria-label={showNewPwd ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475D7D]"
                    >
                      {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPwdOpen(false)}
                    className="kairo-btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingPwd} className="kairo-btn-primary text-xs">
                    <KeyRound className="w-3.5 h-3.5" /> {savingPwd ? 'Saving...' : 'Update Password'}
                  </button>
                </div>
              </form>
            ) : editing ? (
              <form
                onSubmit={handleSaveStudentInfo}
                className="pt-4 border-t border-blue-600/15 grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"
              >
                <div>
                  <label className="kairo-label">Full Name *</label>
                  <input
                    type="text"
                    required
                    className="kairo-input bg-white"
                    value={editForm.name || ''}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="kairo-label">Email Address *</label>
                  <input
                    type="email"
                    required
                    className="kairo-input bg-white"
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
                    className="kairo-input bg-white"
                    value={editForm.mobile || ''}
                    onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value.replace(/\D/g, '') })}
                  />
                </div>
                <div>
                  <label className="kairo-label">Date of Birth</label>
                  <input
                    type="date"
                    className="kairo-input bg-white"
                    value={editForm.dob || ''}
                    onChange={(e) => setEditForm({ ...editForm, dob: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="kairo-label">College / Institute</label>
                  <input
                    type="text"
                    className="kairo-input bg-white"
                    value={editForm.college || ''}
                    onChange={(e) => setEditForm({ ...editForm, college: e.target.value })}
                  />
                </div>
                <div>
                  <label className="kairo-label">Status</label>
                  <select
                    className="kairo-input bg-white"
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
                <div>
                  <label className="kairo-label">Course</label>
                  <select
                    className="kairo-input bg-white"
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
                    className="kairo-input bg-white"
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
                    className="kairo-input bg-white"
                    value={editForm.domain_id || ''}
                    onChange={(e) => setEditForm({ ...editForm, domain_id: e.target.value })}
                  >
                    <option value="">Select domain...</option>
                    {(data.activeDomains || []).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="kairo-label">Assigned Internship</label>
                  <select
                    className="kairo-input bg-white"
                    value={editForm.batch_id || ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const chosen = (data.batches || []).find((b) => String(b.id) === String(nextId));
                      setEditForm((prev) => ({
                        ...prev,
                        batch_id: nextId,
                        start_date: chosen?.start_date || prev.start_date,
                        end_date: chosen?.end_date || prev.end_date,
                        internship_type: chosen?.type || prev.internship_type,
                        duration_label: chosen?.duration_label || prev.duration_label,
                      }));
                    }}
                  >
                    <option value="">Unassigned</option>
                    {(data.batches || []).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="kairo-label">Internship Type</label>
                  <select
                    className="kairo-input bg-white"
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
                    className="kairo-input bg-white"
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
                    className="kairo-input bg-white"
                    value={editForm.start_date || ''}
                    onChange={(e) => setEditForm({ ...editForm, start_date: e.target.value })}
                  />
                </div>
                <div>
                  <label className="kairo-label">End Date</label>
                  <input
                    type="date"
                    className="kairo-input bg-white"
                    value={editForm.end_date || ''}
                    onChange={(e) => setEditForm({ ...editForm, end_date: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="kairo-btn-secondary text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingEdit} className="kairo-btn-primary text-xs">
                    <Save className="w-3.5 h-3.5" /> {savingEdit ? 'Saving...' : 'Save Student Changes'}
                  </button>
                </div>
              </form>
            ) : (
              /* Section 2: Academic & Internship Allocation */
              <div className="pt-3 border-t border-blue-600/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2.5 rounded-xl bg-white border border-blue-600/10">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">College</p>
                  <p className="font-semibold text-[#07152E] mt-0.5 truncate" title={data.student.college}>
                    {data.student.college || '—'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-blue-600/10">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Program &amp; Duration</p>
                  <p className="font-semibold text-[#07152E] mt-0.5">
                    {data.student.internship_type} • {data.student.duration_label || `${data.student.duration_months}M`}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-blue-600/10">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Domain</p>
                  <p className="font-bold text-[#0062E6] mt-0.5 truncate">
                    {data.student.domain_name || data.student.preferred_domain_name || '—'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-blue-600/10">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Internship &amp; Dates</p>
                  <p className="font-semibold text-[#07152E] mt-0.5 truncate">
                    {data.student.batch_name || 'Unassigned'}
                    {data.student.start_date ? ` (${data.student.start_date})` : ''}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Optional KYC / Academic Documents */}
          <div>
            <h4 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-2 mb-3">
              <FileBadge2 className="w-4 h-4 text-[#0062E6]" />
              Student Documents (Aadhaar, Passport Photo &amp; College ID — Optional)
            </h4>
            <div className="grid sm:grid-cols-3 gap-3">
              {[
                { key: 'aadhaar', pathKey: 'aadhaar_path', nameKey: 'aadhaar_name', label: 'Aadhaar Card' },
                { key: 'passport_photo', pathKey: 'passport_photo_path', nameKey: 'passport_photo_name', label: 'Passport Size Photo' },
                { key: 'college_id', pathKey: 'college_id_path', nameKey: 'college_id_name', label: 'College ID Card' },
              ].map((doc) => {
                const fileUrl = data.student[doc.pathKey];
                const isImage = fileUrl && /\.(png|jpe?g|webp)$/i.test(fileUrl);
                return (
                  <div key={doc.key} className="p-3.5 rounded-xl bg-white border border-blue-600/15 space-y-2">
                    <p className="text-xs font-bold text-[#07152E]">{doc.label}</p>
                    {fileUrl ? (
                      <>
                        {isImage && (
                          <img
                            src={fileUrl}
                            alt={doc.label}
                            className="h-24 w-full object-cover rounded-lg border border-slate-100"
                          />
                        )}
                        <a
                          href={fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0062E6] hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {data.student[doc.nameKey] || 'Open Document'}
                        </a>
                      </>
                    ) : (
                      <p className="text-xs text-slate-400 py-3">Not uploaded</p>
                    )}

                    <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#07152E] bg-[#F4F8FD] px-2.5 py-1.5 rounded-lg border border-blue-600/15 cursor-pointer hover:bg-[#E8F2FC]">
                      <Upload className="w-3 h-3 text-[#0062E6]" />
                      {uploading ? 'Uploading...' : fileUrl ? 'Replace' : 'Upload'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                        className="hidden"
                        onChange={(e) => handleDocUpload(doc.key, e.target.files?.[0])}
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3-Column Operational Summary */}
          <div className="grid md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5 mb-2">
                <CalendarCheck className="w-4 h-4 text-[#0062E6]" /> Recent Attendance ({data.attendanceRows.length})
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {data.attendanceRows.length === 0 ? (
                  <p className="text-[#475D7D]">No sessions yet.</p>
                ) : (
                  data.attendanceRows.map((a, i) => (
                    <div key={i} className="flex justify-between">
                      <span className="text-[#475D7D]">{a.session_date}</span>
                      <StatusBadge status={a.status} />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5 mb-2">
                <ClipboardList className="w-4 h-4 text-[#0062E6]" /> Task Submissions ({data.submissions.length})
              </p>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {data.submissions.length === 0 ? (
                  <p className="text-[#475D7D]">No submissions yet.</p>
                ) : (
                  data.submissions.map((s, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="truncate text-[#07152E] font-medium">{s.title}</span>
                      <StatusBadge status={s.status} />
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5 mb-2">
                <Award className="w-4 h-4 text-[#0062E6]" /> Official Letters ({data.letters.length})
              </p>
              <div className="space-y-2 text-xs">
                {data.letters.length === 0 ? (
                  <p className="text-[#475D7D]">No letters generated yet.</p>
                ) : (
                  data.letters.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-blue-600/10 last:border-0">
                      <span className="font-mono font-bold text-[#0062E6] flex items-center gap-1 truncate">
                        <Award className="w-3.5 h-3.5 shrink-0" /> {l.ref_no} ({l.type})
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openLetterPreview(l.type, l.ref_no)}
                          className="text-[#07152E] font-bold hover:text-[#0062E6] inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadFile(`/letters/${data.student.id}/${l.type}?format=pdf`, `${l.ref_no}.pdf`)
                          }
                          className="text-[#0062E6] font-bold hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" /> PDF
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              {mode === 'admin' && (
                <div className="mt-3 pt-2.5 border-t border-blue-600/10">
                  <p className="text-[11px] font-bold text-[#475D7D] mb-1.5">Quick Assign Letter:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {['offer', 'joining', 'completion'].map((lType) => (
                      <button
                        key={lType}
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await api.post('/letters/assign', {
                              student_id: data.student.id,
                              type: lType,
                            });
                            toast.success(res.data.message);
                            if (res.data.skipped?.length) {
                              toast.error(res.data.skipped[0].reason);
                            }
                            loadDetail();
                            onUpdated?.();
                          } catch (err) {
                            toast.error(err.response?.data?.error || 'Could not assign letter');
                          }
                        }}
                        className="px-2 py-1 rounded-lg bg-[#0062E6] text-white text-[10px] font-bold uppercase hover:bg-[#0052CC]"
                      >
                        + {lType}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-blue-600/10">
            <button type="button" onClick={onClose} className="kairo-btn-secondary text-xs">
              Close Profile
            </button>
          </div>
        </div>
      )}

      <LetterPreviewModal
        open={letterPreview.open}
        title={letterPreview.title}
        subtitle={letterPreview.subtitle}
        previewUrl={letterPreview.url}
        loading={letterPreview.loading}
        error={letterPreview.error}
        onClose={() => setLetterPreview((p) => ({ ...p, open: false, url: '' }))}
        onDownload={() =>
          downloadFile(
            `/letters/${letterPreview.studentId}/${letterPreview.type}?format=pdf`,
            `${letterPreview.title || 'KairoEdge_Letter'}.pdf`
          )
        }
        onDownloadManual={() =>
          downloadFile(
            `/letters/${letterPreview.studentId}/${letterPreview.type}?format=pdf&manual=1`,
            `${letterPreview.title || 'KairoEdge_Letter'}_Manual.pdf`
          )
        }
      />
    </Modal>
  );
}
