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
  IndianRupee,
  KeyRound,
  Mail,
  Phone,
  Receipt,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile, fetchPdfBlobUrl } from '../../api/client';
import { COURSE_OPTIONS } from '../../data/courses';
import LetterPreviewModal from './LetterPreviewModal';
import { LoadingSpinner, Modal, StatusBadge } from '../ui/Components';

const formatInr = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;
const LETTER_LABELS = {
  offer: 'Offer Letter',
  joining: 'Joining Letter',
  completion: 'Completion Certificate',
};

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
  const [assigningType, setAssigningType] = useState('');
  const [letterAlert, setLetterAlert] = useState(null);
  const [letterPreview, setLetterPreview] = useState({
    open: false,
    title: '',
    subtitle: '',
    url: '',
    loading: false,
    error: '',
    studentId: null,
    type: '',
    downloadEndpoint: '',
    downloadFilename: '',
    isFeePdf: false,
  });

  const openLetterPreview = async (lType, refNo) => {
    setLetterPreview({
      open: true,
      title: `${LETTER_LABELS[lType] || 'Official Letter'} — ${refNo}`,
      subtitle: `${data?.student?.name || ''} • ${data?.student?.domain_name || ''}`,
      url: '',
      loading: true,
      error: '',
      studentId: data.student.id,
      type: lType,
      downloadEndpoint: `/letters/${data.student.id}/${lType}?format=pdf`,
      downloadFilename: `${lType}_${refNo}.pdf`,
      isFeePdf: false,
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

  const openFeePdfPreview = async ({ title, endpoint, filename }) => {
    setLetterPreview({
      open: true,
      title,
      subtitle: `${data?.student?.name || ''} • ${data?.student?.batch_name || ''}`,
      url: '',
      loading: true,
      error: '',
      studentId: data?.student?.id || null,
      type: '',
      downloadEndpoint: `${endpoint}?format=pdf`,
      downloadFilename: filename,
      isFeePdf: true,
    });
    try {
      const url = await fetchPdfBlobUrl(`${endpoint}?format=pdf&preview=1`);
      setLetterPreview((p) => ({ ...p, url, loading: false }));
    } catch (err) {
      setLetterPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not load PDF preview',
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
      const res = await api.get(url, { params: { _t: Date.now() } });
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
    setLetterAlert(null);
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
                    value={editForm.status === 'active' ? 'approved' : editForm.status || 'approved'}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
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

          {/* Complete Fees & Payment Receipts Section */}
          {data.canViewFees && data.feeSummary && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-1.5">
                      <IndianRupee className="w-4 h-4 text-[#0062E6]" />
                      Fees &amp; Payment Receipts ({data.feePayments?.length || 0})
                    </h4>
                    <StatusBadge status={data.feeSummary.fee_status} />
                    {data.feeSummary.fee_group_name && (
                      <span className="px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[10px] font-bold">
                        Group: {data.feeSummary.fee_group_name}
                      </span>
                    )}
                  </div>
                  {data.feeSummary.fee_note && (
                    <p className="text-xs text-[#475D7D] mt-1">Note: {data.feeSummary.fee_note}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openFeePdfPreview({
                        title: `Fee Statement — ${data.student.name}`,
                        endpoint: `/fees/students/${data.student.id}/statement`,
                        filename: `${(data.student.name || 'Student').replace(/\s+/g, '_')}_Fee_Statement.pdf`,
                      })
                    }
                    className="kairo-btn-secondary text-xs py-1.5 px-3"
                  >
                    <Eye className="w-3.5 h-3.5" /> View Statement
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        `/fees/students/${data.student.id}/statement?format=pdf`,
                        `${(data.student.name || 'Student').replace(/\s+/g, '_')}_Fee_Statement.pdf`
                      )
                    }
                    className="kairo-btn-primary text-xs py-1.5 px-3"
                  >
                    <Download className="w-3.5 h-3.5" /> Statement PDF
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white border border-blue-600/10">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Payable Fee</p>
                  <div className="flex items-baseline gap-1.5 mt-0.5 flex-wrap">
                    <span className="text-sm font-display font-bold text-[#07152E]">
                      {data.feeSummary.is_free ? 'Free (₹0)' : formatInr(data.feeSummary.total_fee)}
                    </span>
                    {data.feeSummary.discount_amount > 0 && (
                      <span className="text-[11px] text-slate-400 line-through">
                        {formatInr(data.feeSummary.original_fee)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-emerald-500/20">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Total Paid</p>
                  <p className="text-sm font-display font-bold text-emerald-700 mt-0.5">
                    {formatInr(data.feeSummary.paid_amount)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-rose-500/20">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Remaining Balance</p>
                  <p className="text-sm font-display font-bold text-rose-600 mt-0.5">
                    {formatInr(data.feeSummary.remaining_amount)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-blue-600/10">
                  <p className="text-[10px] font-bold uppercase text-[#475D7D]">Installments / Last Paid</p>
                  <p className="text-xs font-semibold text-[#07152E] mt-1">
                    {data.feeSummary.installment_count || 0} receipt
                    {data.feeSummary.installment_count === 1 ? '' : 's'}
                    {data.feeSummary.last_payment_date ? ` · ${data.feeSummary.last_payment_date}` : ''}
                  </p>
                </div>
              </div>

              {data.feePayments?.length > 0 ? (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {data.feePayments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3 rounded-xl bg-white border border-blue-600/10 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#0062E6] inline-flex items-center gap-1">
                            <Receipt className="w-3.5 h-3.5 shrink-0" /> {p.receipt_no}
                          </span>
                          <span className="font-display font-bold text-emerald-700">
                            {formatInr(p.amount)}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[#07152E] font-semibold text-[10px]">
                            {p.payment_mode}
                          </span>
                          <span className="text-[11px] text-[#475D7D]">{p.payment_date}</span>
                        </div>
                        {(p.transaction_ref || p.notes) && (
                          <p className="text-[11px] text-[#475D7D] mt-0.5 truncate">
                            {p.transaction_ref ? `Ref: ${p.transaction_ref}` : ''}
                            {p.transaction_ref && p.notes ? ' · ' : ''}
                            {p.notes || ''}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            openFeePdfPreview({
                              title: `Fee Receipt — ${p.receipt_no}`,
                              endpoint: `/fees/payments/${p.id}/receipt`,
                              filename: `${(data.student.name || 'Student').replace(/\s+/g, '_')}_${String(p.receipt_no || 'Receipt').replace(/[^\w-]+/g, '_')}.pdf`,
                            })
                          }
                          className="text-[#07152E] font-bold hover:text-[#0062E6] inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-[#F4F8FD]"
                        >
                          <Eye className="w-3 h-3" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadFile(
                              `/fees/payments/${p.id}/receipt?format=pdf`,
                              `${(data.student.name || 'Student').replace(/\s+/g, '_')}_${String(p.receipt_no || 'Receipt').replace(/[^\w-]+/g, '_')}.pdf`
                            )
                          }
                          className="text-[#0062E6] font-bold hover:underline inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFF6FF]"
                        >
                          <Download className="w-3 h-3" /> Receipt PDF
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#475D7D]">No fee payments recorded for this student yet.</p>
              )}
            </div>
          )}

          {/* Issued Letters & Certificates Full View */}
          {(() => {
            const canManageLetters = mode === 'admin' || Boolean(data.canAssignLetters);
            const handleQuickAssign = async (lType) => {
              const existing = (data.letters || []).find((x) => x.type === lType);
              setAssigningType(lType);
              setLetterAlert(null);
              try {
                if (existing) {
                  const res = await api.put(`/letters/${existing.id}/assignment`, { assigned_to_student: true });
                  const okMsg = res.data?.message || `${LETTER_LABELS[lType] || lType} assigned & made visible to student`;
                  setLetterAlert({ type: 'success', text: okMsg });
                  toast.success(okMsg);
                } else {
                  const res = await api.post('/letters/assign', {
                    student_id: data.student.id,
                    type: lType,
                  });
                  if (res.data?.skipped?.length && Number(res.data?.assignedCount || 0) === 0) {
                    const skipErr = res.data.skipped[0].reason || 'Could not assign letter';
                    setLetterAlert({ type: 'error', text: skipErr });
                    toast.error(skipErr);
                  } else {
                    const okMsg = res.data?.message || `${LETTER_LABELS[lType] || lType} assigned!`;
                    setLetterAlert({ type: 'success', text: okMsg });
                    toast.success(okMsg);
                  }
                }
                await loadDetail();
                onUpdated?.();
              } catch (err) {
                const errMsg = err.response?.data?.error || err.message || 'Could not assign letter';
                setLetterAlert({ type: 'error', text: errMsg });
                toast.error(errMsg);
              } finally {
                setAssigningType('');
              }
            };

            return (
              <div className="p-4 sm:p-5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <h4 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#0062E6]" />
                    Issued Letters &amp; Certificates ({data.letters.length})
                  </h4>
                  {canManageLetters && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold text-[#475D7D] mr-1">Quick Assign:</span>
                      {['offer', 'joining', 'completion'].map((lType) => {
                        const existing = (data.letters || []).find((x) => x.type === lType);
                        const isVisible = existing && Number(existing.assigned_to_student) === 1;
                        const busy = assigningType === lType;
                        if (isVisible) {
                          return (
                            <span
                              key={lType}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold uppercase"
                              title="Already issued & visible to student"
                            >
                              ✓ {lType}
                            </span>
                          );
                        }
                        return (
                          <button
                            key={lType}
                            type="button"
                            disabled={Boolean(assigningType)}
                            onClick={() => handleQuickAssign(lType)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase disabled:opacity-60 ${
                              existing
                                ? 'bg-amber-500 text-white hover:bg-amber-600'
                                : 'bg-[#0062E6] text-white hover:bg-[#0052CC]'
                            }`}
                          >
                            {busy ? 'Assigning...' : existing ? `Assign ${lType}` : `+ ${lType}`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {letterAlert && (
                  <div
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border ${
                      letterAlert.type === 'error'
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {letterAlert.text}
                  </div>
                )}

                {data.letters.length === 0 ? (
                  <p className="text-xs text-[#475D7D]">No letters issued for this student yet.</p>
                ) : (
                  <div className="space-y-2">
                    {data.letters.map((l) => {
                      const isAssigned = Number(l.assigned_to_student) === 1;
                      return (
                        <div
                          key={l.id}
                          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 p-3 rounded-xl bg-white border border-blue-600/10 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#0062E6] font-bold text-[10px] uppercase">
                                {LETTER_LABELS[l.type] || l.type}
                              </span>
                              <span className="font-mono font-bold text-[#07152E]">{l.ref_no}</span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isAssigned
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {isAssigned ? 'Visible to Student' : 'Hidden from Student'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#475D7D] mt-1">
                              Issued: {l.generated_at ? String(l.generated_at).slice(0, 10) : '—'}
                              {l.generated_by_name ? ` · By ${l.generated_by_name}` : ''}
                              {Number(l.download_count || 0) > 0 ? ` · ${l.download_count} download(s)` : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openLetterPreview(l.type, l.ref_no)}
                              className="text-[#07152E] font-bold hover:text-[#0062E6] inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-[#F4F8FD]"
                            >
                              <Eye className="w-3 h-3" /> View
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadFile(`/letters/${data.student.id}/${l.type}?format=pdf`, `${l.ref_no}.pdf`)
                              }
                              className="text-[#0062E6] font-bold hover:underline inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFF6FF]"
                            >
                              <Download className="w-3 h-3" /> PDF
                            </button>
                            {canManageLetters && (
                              <>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setLetterAlert(null);
                                    try {
                                      const res = await api.put(`/letters/${l.id}/assignment`, {
                                        assigned_to_student: !isAssigned,
                                      });
                                      const msg =
                                        res.data?.message ||
                                        (isAssigned
                                          ? 'Hidden from student portal'
                                          : 'Assigned & visible in student portal');
                                      setLetterAlert({ type: 'success', text: msg });
                                      toast.success(msg);
                                      await loadDetail();
                                      onUpdated?.();
                                    } catch (err) {
                                      const errMsg = err.response?.data?.error || 'Could not update visibility';
                                      setLetterAlert({ type: 'error', text: errMsg });
                                      toast.error(errMsg);
                                    }
                                  }}
                                  className="text-[#475D7D] font-semibold hover:text-[#07152E] px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-50"
                                >
                                  {isAssigned ? 'Hide' : 'Assign'}
                                </button>
                                <button
                                  type="button"
                                  title="Remove letter to Recycle Bin"
                                  onClick={async () => {
                                    const confirmMsg =
                                      l.type === 'completion'
                                        ? `Remove Completion Certificate (${l.ref_no})? This will move it to Recycle Bin and revert the student back to Approved if the batch is still active.`
                                        : `Move ${LETTER_LABELS[l.type] || l.type} (${l.ref_no}) to Recycle Bin?`;
                                    if (!window.confirm(confirmMsg)) return;
                                    setLetterAlert(null);
                                    try {
                                      const res = await api.delete(`/letters/${l.id}`);
                                      const msg = res.data?.message || 'Letter moved to Recycle Bin';
                                      setLetterAlert({ type: 'success', text: msg });
                                      toast.success(msg);
                                      await loadDetail();
                                      onUpdated?.();
                                    } catch (err) {
                                      const errMsg = err.response?.data?.error || 'Could not remove letter';
                                      setLetterAlert({ type: 'error', text: errMsg });
                                      toast.error(errMsg);
                                    }
                                  }}
                                  className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 2-Column Operational Summary */}
          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-[#F4F8FD] border border-blue-600/10">
              <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5 mb-2">
                <CalendarCheck className="w-4 h-4 text-[#0062E6]" /> Recent Attendance ({data.attendanceRows.length})
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs pr-1">
                {data.attendanceRows.length === 0 ? (
                  <p className="text-[#475D7D]">No sessions yet.</p>
                ) : (
                  data.attendanceRows.map((a, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 py-1 border-b border-blue-600/5 last:border-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[#07152E] font-medium whitespace-nowrap">
                          {String(a.session_date || '').slice(0, 10)}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#0062E6] border border-blue-200 text-[10px] font-bold shrink-0">
                          {a.slot_label || 'Slot 1'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {a.status === 'Present' && a.attendance_mode && (
                          <span className="text-[10px] font-semibold text-[#475D7D]">
                            {a.attendance_mode}
                          </span>
                        )}
                        {a.status === 'OtherSlot' ? (
                          <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                            Present ({a.other_slot_label || 'Other Slot'})
                          </span>
                        ) : (
                          <StatusBadge status={a.status} />
                        )}
                      </div>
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
            letterPreview.downloadEndpoint || `/letters/${letterPreview.studentId}/${letterPreview.type}?format=pdf`,
            letterPreview.downloadFilename || `${letterPreview.title || 'KairoEdge_Document'}.pdf`
          )
        }
        onDownloadManual={
          letterPreview.isFeePdf
            ? null
            : () =>
                downloadFile(
                  `/letters/${letterPreview.studentId}/${letterPreview.type}?format=pdf&manual=1`,
                  `${letterPreview.title || 'KairoEdge_Letter'}_Manual.pdf`
                )
        }
      />
    </Modal>
  );
}
