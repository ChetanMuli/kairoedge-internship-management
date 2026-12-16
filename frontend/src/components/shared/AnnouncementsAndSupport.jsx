import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  LifeBuoy,
  Megaphone,
  MessageSquarePlus,
  Send,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { EmptyState, LoadingSpinner, Modal, Pagination, StatusBadge, usePagination } from '../ui/Components';

export function AnnouncementsSection() {
  const { user } = useAuth();
  const isAdmin = ['admin', 'super_admin'].includes(user?.role);

  const [announcements, setAnnouncements] = useState([]);
  const [batches, setBatches] = useState([]);
  const [domains, setDomains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeAnn, setActiveAnn] = useState(null);
  const [form, setForm] = useState({
    title: '',
    message: '',
    target_role: 'all',
    internship_type: 'all',
    batch_id: '',
    domain_id: '',
  });

  const loadAll = async () => {
    try {
      const aRes = await api.get('/announcements');
      setAnnouncements(aRes.data.announcements || []);
      if (isAdmin) {
        const [bRes, dRes] = await Promise.all([api.get('/admin/batches'), api.get('/admin/domains')]);
        setBatches(bRes.data.batches || []);
        setDomains(dRes.data.domains || []);
      }
    } catch {
      toast.error('Failed to load announcements');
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
      await api.post('/admin/announcements', {
        ...form,
        batch_id: form.batch_id || null,
        domain_id: form.domain_id || null,
      });
      toast.success('Announcement broadcasted!');
      setForm({
        title: '',
        message: '',
        target_role: 'all',
        internship_type: 'all',
        batch_id: '',
        domain_id: '',
      });
      loadAll();
    } catch {
      toast.error('Failed to publish announcement');
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/admin/announcements/${id}`);
      toast.success('Announcement removed');
      loadAll();
    } catch {
      toast.error('Failed to delete announcement');
    }
  };

  const annPag = usePagination(announcements, 6);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {isAdmin && (
        <form onSubmit={handleCreate} className="kairo-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#0062E6]" />
            <div>
              <h2 className="text-lg font-display font-bold text-[#07152E]">Publish Announcement</h2>
              <p className="text-xs text-[#475D7D]">
                Target all cohorts or filter by Internship Type (OJT / College Internship), Batch, or Domain
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="kairo-label">Title *</label>
              <input
                type="text"
                required
                placeholder="e.g. OJT Mid-Term Review Schedule"
                className="kairo-input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Audience</label>
              <select
                className="kairo-input"
                value={form.target_role}
                onChange={(e) => setForm({ ...form, target_role: e.target.value })}
              >
                <option value="all">Everyone</option>
                <option value="student">Students Only</option>
                <option value="teacher">Teachers Only</option>
              </select>
            </div>
            <div>
              <label className="kairo-label">Internship Type</label>
              <select
                className="kairo-input"
                value={form.internship_type}
                onChange={(e) => setForm({ ...form, internship_type: e.target.value })}
              >
                <option value="all">All Types</option>
                <option value="OJT">OJT</option>
                <option value="College Internship">College Internship</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="kairo-label">Specific Batch (Optional)</label>
              <select
                className="kairo-input"
                value={form.batch_id}
                onChange={(e) => setForm({ ...form, batch_id: e.target.value })}
              >
                <option value="">All Batches</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.type} • {b.duration_label || `${b.duration_months}M`})
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="kairo-label">Specific Domain (Optional)</label>
              <select
                className="kairo-input"
                value={form.domain_id}
                onChange={(e) => setForm({ ...form, domain_id: e.target.value })}
              >
                <option value="">All Domains</option>
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-4">
              <label className="kairo-label">Message *</label>
              <textarea
                rows={3}
                required
                placeholder="Write the announcement details..."
                className="kairo-input"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" className="kairo-btn-primary text-xs">
              <Send className="w-4 h-4" /> Broadcast Announcement
            </button>
          </div>
        </form>
      )}

      <div className="kairo-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-[#0062E6]" />
          <h3 className="text-lg font-display font-bold text-[#07152E]">Announcements Feed</h3>
        </div>
        {announcements.length === 0 ? (
          <EmptyState icon={Megaphone} title="No announcements" description="Updates from KairoEdge Admin will appear here." />
        ) : (
          <>
            <div className="space-y-3">
              {annPag.pagedItems.map((a) => (
                <div
                  key={a.id}
                  onClick={() => setActiveAnn(a)}
                  className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 hover:border-[#0062E6]/40 hover:bg-[#EFF6FF]/60 transition-all cursor-pointer flex justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-display font-bold text-base text-[#07152E]">{a.title}</h4>
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-blue-50 text-[#0062E6] border border-blue-200">
                        {a.target_role === 'all' ? 'All Users' : a.target_role}
                      </span>
                      {a.internship_type && a.internship_type !== 'all' && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200">
                          {a.internship_type}
                        </span>
                      )}
                      {a.batch_name && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                          Internship: {a.batch_name}
                        </span>
                      )}
                      {a.domain_name && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                          {a.domain_name}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#475D7D] mt-1.5 leading-relaxed line-clamp-2">
                      {a.message}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <p className="text-[11px] text-slate-400">
                        Posted by {a.author_name || 'Admin'} • {a.created_at}
                      </p>
                      <span className="text-xs font-bold text-[#0062E6]">Click to read full →</span>
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(a.id);
                      }}
                      className="p-2 rounded-xl text-red-500 hover:bg-red-50 self-start shrink-0"
                      title="Move Announcement to Recycle Bin"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <Pagination
              page={annPag.page}
              totalPages={annPag.totalPages}
              totalItems={annPag.totalItems}
              pageSize={annPag.pageSize}
              onPageChange={annPag.setPage}
              onPageSizeChange={annPag.setPageSize}
            />
          </>
        )}
      </div>

      {/* Full Announcement Reader Modal */}
      <Modal
        open={Boolean(activeAnn)}
        onClose={() => setActiveAnn(null)}
        title={activeAnn?.title || 'Announcement'}
        subtitle={`Posted by ${activeAnn?.author_name || 'KairoEdge Admin'} • ${activeAnn?.created_at || ''}`}
      >
        {activeAnn && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0062E6] border border-blue-200">
                Target: {activeAnn.target_role === 'all' ? 'All Users' : activeAnn.target_role}
              </span>
              {activeAnn.internship_type && activeAnn.internship_type !== 'all' && (
                <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200">
                  {activeAnn.internship_type}
                </span>
              )}
              {activeAnn.batch_name && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                  Internship: {activeAnn.batch_name}
                </span>
              )}
              {activeAnn.domain_name && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                  {activeAnn.domain_name}
                </span>
              )}
            </div>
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

export function SupportQueriesSection() {
  const { user } = useAuth();
  const isAdmin = ['admin', 'super_admin'].includes(user?.role);

  const [queries, setQueries] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    subject: '',
    category: 'Attendance',
    priority: 'Medium',
    message: '',
  });
  const [replyModal, setReplyModal] = useState(null);
  const [replyForm, setReplyForm] = useState({ admin_reply: '', status: 'Resolved' });

  const loadQueries = async () => {
    try {
      const res = await api.get('/support', { params: { status: statusFilter || undefined } });
      setQueries(res.data.queries || []);
    } catch {
      toast.error('Failed to load support queries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueries();
  }, [statusFilter]);

  const handleSubmitQuery = async (e) => {
    e.preventDefault();
    try {
      await api.post('/support', form);
      toast.success('Query sent to Admin!');
      setForm({ subject: '', category: 'Attendance', priority: 'Medium', message: '' });
      loadQueries();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not submit query');
    }
  };

  const handleReplySubmit = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/support/${replyModal.id}/reply`, replyForm);
      toast.success('Reply saved & user notified!');
      setReplyModal(null);
      loadQueries();
    } catch {
      toast.error('Failed to save reply');
    }
  };

  const handleDeleteQuery = async (id) => {
    try {
      await api.delete(`/support/${id}`);
      toast.success('Query moved to Recycle Bin');
      loadQueries();
    } catch {
      toast.error('Failed to delete query');
    }
  };

  const qPag = usePagination(queries, 8);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      {!isAdmin && (
        <form onSubmit={handleSubmitQuery} className="kairo-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-5 h-5 text-[#0062E6]" />
            <div>
              <h2 className="text-lg font-display font-bold text-[#07152E]">Raise Support Query / Help Request</h2>
              <p className="text-xs text-[#475D7D]">
                Facing an issue with attendance, tasks, batch, or letters? Message KairoEdge Admin directly.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="kairo-label">Subject *</label>
              <input
                type="text"
                required
                placeholder="Brief summary of your issue..."
                className="kairo-input"
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Category</label>
              <select
                className="kairo-input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {['Attendance', 'Tasks', 'Letters', 'Batch', 'Profile', 'Technical', 'Other'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="kairo-label">Priority</label>
              <select
                className="kairo-input"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
            <div className="sm:col-span-4">
              <label className="kairo-label">Describe Your Problem *</label>
              <textarea
                rows={3}
                required
                placeholder="Explain your query clearly so Admin can resolve it fast..."
                className="kairo-input"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" className="kairo-btn-primary text-xs">
              <Send className="w-4 h-4" /> Send Query to Admin
            </button>
          </div>
        </form>
      )}

      <div className="kairo-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-[#0062E6]" />
            <div>
              <h3 className="text-lg font-display font-bold text-[#07152E]">
                {isAdmin ? 'Student & Mentor Support Inbox' : 'My Support Tickets'}
              </h3>
              <p className="text-xs text-[#475D7D]">
                {isAdmin
                  ? 'Review incoming issues, respond, and mark queries resolved'
                  : 'Track responses from KairoEdge Administration'}
              </p>
            </div>
          </div>
          <select
            className="kairo-input w-auto"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>

        {queries.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="No support queries" description="Everything looks clear right now." />
        ) : (
          <>
            <div className="space-y-3">
              {qPag.pagedItems.map((q) => (
                <div key={q.id} className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-display font-bold text-base text-[#07152E]">{q.subject}</h4>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white border border-blue-600/15 text-[#0062E6]">
                          {q.category}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            q.priority === 'High'
                              ? 'bg-red-50 text-red-700'
                              : q.priority === 'Medium'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {q.priority}
                        </span>
                      </div>
                      {isAdmin && (
                        <p className="text-xs text-[#475D7D] mt-1">
                          From: <strong className="text-[#07152E]">{q.sender_name}</strong> ({q.sender_role}) •{' '}
                          {q.sender_email} {q.batch_name ? `• Batch: ${q.batch_name}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={q.status === 'Resolved' ? 'Evaluated' : q.status === 'In Progress' ? 'Submitted' : 'Pending'}
                        label={q.status}
                      />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyModal(q);
                            setReplyForm({
                              admin_reply: q.admin_reply || '',
                              status: q.status === 'Open' ? 'Resolved' : q.status,
                            });
                          }}
                          className="kairo-btn-primary text-xs py-1.5 px-3"
                        >
                          Reply / Update
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteQuery(q.id)}
                        className="p-1.5 rounded-xl text-red-500 hover:bg-red-50"
                        title="Move to Recycle Bin"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-[#07152E] leading-relaxed">{q.message}</p>

                  {q.admin_reply && (
                    <div className="p-3 rounded-xl bg-white border border-emerald-200 text-xs">
                      <p className="font-bold text-emerald-700">
                        Admin Reply {q.replied_by_name ? `(${q.replied_by_name})` : ''}:
                      </p>
                      <p className="text-[#07152E] mt-1">{q.admin_reply}</p>
                    </div>
                  )}

                  <p className="text-[10px] text-slate-400">Submitted on {q.created_at}</p>
                </div>
              ))}
            </div>
            <Pagination
              page={qPag.page}
              totalPages={qPag.totalPages}
              totalItems={qPag.totalItems}
              pageSize={qPag.pageSize}
              onPageChange={qPag.setPage}
              onPageSizeChange={qPag.setPageSize}
            />
          </>
        )}
      </div>

      <Modal
        open={Boolean(replyModal)}
        onClose={() => setReplyModal(null)}
        title={`Respond to Query #${replyModal?.id || ''}`}
        subtitle={replyModal?.subject}
      >
        <form onSubmit={handleReplySubmit} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#F4F8FD] text-xs text-[#07152E]">
            <strong>{replyModal?.sender_name}:</strong> {replyModal?.message}
          </div>
          <div>
            <label className="kairo-label">Status</label>
            <select
              className="kairo-input"
              value={replyForm.status}
              onChange={(e) => setReplyForm({ ...replyForm, status: e.target.value })}
            >
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
          <div>
            <label className="kairo-label">Official Response *</label>
            <textarea
              rows={4}
              required
              placeholder="Write your reply to the student/mentor..."
              className="kairo-input"
              value={replyForm.admin_reply}
              onChange={(e) => setReplyForm({ ...replyForm, admin_reply: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setReplyModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" className="kairo-btn-primary">
              Send Reply
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
