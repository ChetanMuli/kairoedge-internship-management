import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarCheck,
  ClipboardList,
  Download,
  ExternalLink,
  FileBadge2,
  Mail,
  Phone,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile } from '../../api/client';
import { LoadingSpinner, Modal, StatusBadge } from '../ui/Components';

export default function StudentDetailModal({ studentId, mode = 'admin', onClose, onUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const loadDetail = async () => {
    if (!studentId) return;
    setLoading(true);
    try {
      const url = mode === 'teacher' ? `/teacher/students/${studentId}` : `/admin/students/${studentId}`;
      const res = await api.get(url);
      setData(res.data);
    } catch {
      toast.error('Failed to load full student profile');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [studentId]);

  const handleDocUpload = async (field, file) => {
    if (!file || mode === 'teacher') return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append(field, file);
      await api.put(`/admin/students/${studentId}`, fd);
      toast.success('Document uploaded!');
      await loadDetail();
      onUpdated?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload failed');
    } finally {
      setUploading(false);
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
    >
      {loading || !data ? (
        <LoadingSpinner label="Loading student record..." />
      ) : (
        <div className="space-y-6">
          {/* Header Profile Card */}
          <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {data.student.passport_photo_path || data.student.avatar_url ? (
                <img
                  src={data.student.passport_photo_path || data.student.avatar_url}
                  alt={data.student.name}
                  className="w-16 h-16 rounded-2xl object-cover border border-blue-600/20 bg-white"
                />
              ) : (
                <div
                  className="w-16 h-16 rounded-2xl text-white font-display font-bold text-2xl flex items-center justify-center shrink-0"
                  style={{ background: 'linear-gradient(135deg, #00B4D8, #0062E6)' }}
                >
                  {data.student.name?.charAt(0)?.toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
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
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
              <div>
                <span className="text-[#475D7D]">Program:</span>{' '}
                <strong className="text-[#07152E]">
                  {data.student.internship_type} ({data.student.duration_label || `${data.student.duration_months}M`})
                </strong>
              </div>
              <div>
                <span className="text-[#475D7D]">Domain:</span>{' '}
                <strong className="text-[#0062E6]">{data.student.domain_name || data.student.preferred_domain_name}</strong>
              </div>
              <div>
                <span className="text-[#475D7D]">Batch:</span>{' '}
                <strong className="text-[#07152E]">
                  {data.student.batch_name || (data.student.requested_batch_name ? `Requested: ${data.student.requested_batch_name}` : 'Unassigned')}
                </strong>
              </div>
              <div>
                <span className="text-[#475D7D]">Dates:</span>{' '}
                <strong className="text-[#07152E]">
                  {data.student.start_date || '—'} → {data.student.end_date || '—'}
                </strong>
              </div>
            </div>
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

                    {mode !== 'teacher' && (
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
                    )}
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
                      <span className="font-bold text-[#0062E6] shrink-0">
                        {s.marks !== null ? `${s.marks}/${s.max_marks}` : s.status}
                      </span>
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
                    <div key={l.id} className="flex items-center justify-between py-1 border-b border-blue-600/10 last:border-0">
                      <span className="font-mono font-bold text-[#0062E6] flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" /> {l.ref_no} ({l.type})
                      </span>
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
    </Modal>
  );
}
