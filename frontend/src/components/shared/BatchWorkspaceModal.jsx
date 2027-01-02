import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  Power,
  Search,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { LoadingSpinner, Modal, StatusBadge } from '../ui/Components';
import StudentDetailModal from './StudentDetailModal';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function BatchWorkspaceModal({ batchId, mode = 'admin', onClose, onUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('students'); // 'students' | 'calendar'
  const [topic, setTopic] = useState('');
  const [slotLabel, setSlotLabel] = useState('Slot 1');
  const [durationMins, setDurationMins] = useState(10);
  const [selectedStudentId, setSelectedStudentId] = useState(null);

  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateStr, setSelectedDateStr] = useState(null);
  const [dayRoster, setDayRoster] = useState([]);
  const [rosterSession, setRosterSession] = useState(null);
  const [rosterSearch, setRosterSearch] = useState('');

  const loadWorkspace = async () => {
    if (!batchId) return;
    setLoading(true);
    try {
      const url = mode === 'teacher' ? `/teacher/batches/${batchId}` : `/admin/batches/${batchId}`;
      const res = await api.get(url);
      setData(res.data);
    } catch {
      toast.error('Failed to load batch workspace');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [batchId]);

  const sessionsByDate = useMemo(() => {
    const map = {};
    for (const s of data?.sessions || []) {
      if (!map[s.session_date]) map[s.session_date] = [];
      map[s.session_date].push(s);
    }
    return map;
  }, [data]);

  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDayIdx = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstDayIdx; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, dateStr, sessions: sessionsByDate[dateStr] || [] });
    }
    return cells;
  }, [calMonth, sessionsByDate]);

  const handleStartPresenty = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/ops/attendance/sessions', {
        batch_id: batchId,
        topic: topic.trim(),
        duration_mins: Number(durationMins) || 10,
        slot_label: slotLabel,
      });
      toast.success(res.data.message);
      setTopic('');
      await loadWorkspace();
      onUpdated?.();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not start presenty');
    }
  };

  const handleToggleLive = async (sess) => {
    try {
      const res = await api.put(`/ops/attendance/sessions/${sess.id}/toggle`, {
        is_active: !sess.is_currently_live,
        duration_mins: 10,
      });
      toast.success(res.data.message);
      await loadWorkspace();
      onUpdated?.();
    } catch {
      toast.error('Failed to toggle attendance');
    }
  };

  const inspectDaySession = async (dateStr, sess) => {
    setSelectedDateStr(dateStr);
    setRosterSession(sess);
    try {
      const res = await api.get(`/ops/attendance/sessions/${sess.id}/roster`);
      setDayRoster(res.data.roster || []);
    } catch {
      setDayRoster([]);
    }
  };

  const overrideStatus = async (studentId, status) => {
    if (!rosterSession) return;
    try {
      await api.put(`/ops/attendance/sessions/${rosterSession.id}/override`, {
        student_id: studentId,
        status,
      });
      toast.success(`Marked ${status}`);
      inspectDaySession(selectedDateStr, rosterSession);
      loadWorkspace();
    } catch {
      toast.error('Failed to update attendance');
    }
  };

  if (!batchId) return null;

  const liveSession = (data?.sessions || []).find((s) => s.is_currently_live);

  return (
    <>
      <Modal
        open={Boolean(batchId)}
        onClose={onClose}
        title={data?.batch ? `Batch: ${data.batch.name}` : 'Batch Workspace'}
        subtitle={
          data?.batch
            ? `${data.batch.domain_name} • ${data.batch.type} (${data.batch.duration_label || `${data.batch.duration_months}M`}) • ${data.batch.start_date} → ${data.batch.end_date}`
            : ''
        }
        maxWidth="max-w-5xl"
      >
        {loading || !data ? (
          <LoadingSpinner label="Loading batch students & teaching calendar..." />
        ) : (
          <div className="space-y-5">
            {/* Inline Start Presenty Strip inside Batch */}
            <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-[#0062E6]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#07152E]">
                    Batch Live Presenty Control
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={data.batch.status} />
                  {liveSession && (
                    <button
                      type="button"
                      onClick={() => handleToggleLive(liveSession)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold"
                    >
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      ON ({liveSession.slot_label || 'Slot 1'} • {liveSession.present_count}/{liveSession.total_students}) — Click to Turn OFF
                    </button>
                  )}
                </div>
              </div>

              <form onSubmit={handleStartPresenty} className="grid sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-3">
                  <label className="kairo-label">Slot *</label>
                  <select
                    className="kairo-input bg-white text-xs"
                    value={slotLabel}
                    onChange={(e) => setSlotLabel(e.target.value)}
                  >
                    <option value="Slot 1">Slot 1</option>
                    <option value="Slot 2">Slot 2</option>
                  </select>
                </div>
                <div className="sm:col-span-5">
                  <label className="kairo-label">What was taught in {slotLabel}? *</label>
                  <input
                    type="text"
                    required
                    placeholder="Enter today's taught topic to start attendance..."
                    className="kairo-input bg-white"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="kairo-label">Mins</label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    className="kairo-input bg-white"
                    value={durationMins}
                    onChange={(e) => setDurationMins(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <button type="submit" className="kairo-btn-primary w-full text-xs py-2.5">
                    <Power className="w-3.5 h-3.5" /> Start {slotLabel}
                  </button>
                </div>
              </form>
            </div>

            {/* Tabs: Students vs Teaching Calendar */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('students')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 ${
                  tab === 'students' ? 'bg-[#0062E6] text-white shadow' : 'bg-[#F4F8FD] text-[#475D7D]'
                }`}
              >
                <Users className="w-4 h-4" /> Students in Batch ({data.students.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('calendar')}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 ${
                  tab === 'calendar' ? 'bg-[#0062E6] text-white shadow' : 'bg-[#F4F8FD] text-[#475D7D]'
                }`}
              >
                <Calendar className="w-4 h-4" /> Teaching &amp; Attendance Calendar ({data.sessions.length})
              </button>
            </div>

            {tab === 'students' ? (
              <div className="overflow-x-auto rounded-2xl border border-blue-600/10">
                {data.students.length === 0 ? (
                  <p className="text-sm text-[#475D7D] text-center py-10">
                    No students allocated to this batch yet.
                  </p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-[#F4F8FD]">
                      <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                        <th className="py-2.5 px-4 w-10">#</th>
                        <th className="py-2.5 px-4">Student</th>
                        <th className="py-2.5 px-4">College / Course</th>
                        <th className="py-2.5 px-4">Attendance</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4">Profile</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.students.map((s, idx) => (
                        <tr
                          key={s.id}
                          onClick={() => setSelectedStudentId(s.id)}
                          className="hover:bg-[#F4F8FD] cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-bold text-[#475D7D]">{idx + 1}</td>
                          <td className="py-2.5 px-4">
                            <p className="font-bold text-[#0062E6] hover:underline">{s.name}</p>
                            <p className="text-xs text-[#475D7D]">
                              {s.email} • {s.mobile}
                            </p>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-[#475D7D]">
                            <p className="font-medium text-[#07152E]">{s.college}</p>
                            <p>
                              {s.course} • {s.year}
                            </p>
                          </td>
                          <td className="py-2.5 px-4 font-bold text-[#07152E]">{s.attendance_percent}%</td>
                          <td className="py-2.5 px-4">
                            <StatusBadge status={s.status} />
                          </td>
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedStudentId(s.id);
                              }}
                              className="kairo-btn-secondary text-xs py-1 px-2.5"
                            >
                              <Eye className="w-3.5 h-3.5" /> View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Month Navigator */}
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1))
                    }
                    className="kairo-btn-secondary text-xs py-1.5 px-3"
                  >
                    <ChevronLeft className="w-4 h-4" /> Prev
                  </button>
                  <h4 className="font-display font-bold text-base text-[#07152E]">
                    {calMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                  </h4>
                  <button
                    type="button"
                    onClick={() =>
                      setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1))
                    }
                    className="kairo-btn-secondary text-xs py-1.5 px-3"
                  >
                    Next <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Calendar Grid */}
                <div className="grid grid-cols-7 gap-1.5 text-xs">
                  {WEEKDAYS.map((wd) => (
                    <div key={wd} className="text-center font-bold text-[#475D7D] py-1">
                      {wd}
                    </div>
                  ))}
                  {calendarDays.map((cell, idx) => {
                    if (!cell) {
                      return <div key={`empty-${idx}`} className="min-h-[76px] rounded-xl bg-slate-50/50" />;
                    }
                    const hasSessions = cell.sessions.length > 0;
                    const primarySess = cell.sessions[0];
                    const isSelected = selectedDateStr === cell.dateStr;
                    return (
                      <div
                        key={cell.dateStr}
                        onClick={() => primarySess && inspectDaySession(cell.dateStr, primarySess)}
                        className={`min-h-[78px] rounded-xl p-1.5 border transition-all flex flex-col justify-between ${
                          hasSessions
                            ? isSelected
                              ? 'bg-[#0062E6] text-white border-[#0062E6] cursor-pointer shadow'
                              : 'bg-[#EFF6FF] border-blue-200 hover:border-[#0062E6] cursor-pointer'
                            : 'bg-white border-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`font-bold text-[11px] ${
                              isSelected ? 'text-white' : 'text-[#07152E]'
                            }`}
                          >
                            {cell.day}
                          </span>
                          {hasSessions && (
                            <span
                              className={`text-[9px] font-bold px-1.5 rounded-full ${
                                isSelected ? 'bg-white/25 text-white' : 'bg-[#0062E6] text-white'
                              }`}
                            >
                              {primarySess.present_count}/{primarySess.total_students}
                            </span>
                          )}
                        </div>
                        {primarySess && (
                          <p
                            className={`text-[10px] font-semibold line-clamp-2 leading-tight mt-1 ${
                              isSelected ? 'text-blue-50' : 'text-[#0062E6]'
                            }`}
                            title={primarySess.topic}
                          >
                            {primarySess.topic}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Selected Date Teaching Log & Roster */}
                {rosterSession && (
                  <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[11px] font-bold uppercase text-[#0062E6]">
                            Taught on {selectedDateStr}
                          </p>
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-[#0062E6] text-[10px] font-bold">
                            {rosterSession.slot_label || 'Slot 1'}
                          </span>
                        </div>
                        <h5 className="text-base font-display font-bold text-[#07152E]">
                          {rosterSession.topic}
                        </h5>
                        <p className="text-xs text-[#475D7D]">
                          By {rosterSession.conductor_name} • {rosterSession.open_from?.slice(11, 16)} –{' '}
                          {rosterSession.open_to?.slice(11, 16)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(sessionsByDate[selectedDateStr] || []).length > 1 &&
                          (sessionsByDate[selectedDateStr] || []).map((ds) => (
                            <button
                              key={ds.id}
                              type="button"
                              onClick={() => inspectDaySession(selectedDateStr, ds)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                                ds.id === rosterSession.id
                                  ? 'bg-[#0062E6] text-white border-[#0062E6]'
                                  : 'bg-white text-[#07152E] border-blue-600/15'
                              }`}
                            >
                              {ds.slot_label || 'Slot 1'}
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={() => handleToggleLive(rosterSession)}
                          className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                            rosterSession.is_currently_live
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-blue-600/15 text-[#07152E]'
                          }`}
                        >
                          {rosterSession.is_currently_live ? 'ON (Turn OFF)' : 'Re-open 10m'}
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        placeholder="Search intern name or mobile number..."
                        className="kairo-input pl-8 pr-7 py-1.5 text-xs bg-white w-full"
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                      />
                      {rosterSearch && (
                        <button
                          type="button"
                          onClick={() => setRosterSearch('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D]"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2">
                      {dayRoster
                        .filter((r) => {
                          const q = rosterSearch.trim().toLowerCase();
                          if (!q) return true;
                          const d = q.replace(/\D/g, '');
                          return (
                            String(r.name || '').toLowerCase().includes(q) ||
                            String(r.email || '').toLowerCase().includes(q) ||
                            String(r.mobile || '').includes(q) ||
                            (d && String(r.mobile || '').includes(d))
                          );
                        })
                        .map((r) => (
                        <div
                          key={r.student_id}
                          className="p-2.5 rounded-xl bg-white border border-blue-600/10 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#07152E] truncate block">{r.name}</span>
                            {r.status === 'OtherSlot' && (
                              <span className="text-[10px] font-bold text-sky-700">
                                Present in {r.other_slot_label || 'Other Slot'}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-1">
                            {['Present', 'Absent', 'Leave'].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => overrideStatus(r.student_id, st)}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  r.status === st
                                    ? st === 'Present'
                                      ? 'bg-emerald-600 text-white'
                                      : st === 'Leave'
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-red-600 text-white'
                                    : 'bg-slate-100 text-[#475D7D]'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <StudentDetailModal
        studentId={selectedStudentId}
        mode={mode}
        onClose={() => setSelectedStudentId(null)}
        onUpdated={loadWorkspace}
      />
    </>
  );
}
