import React, { useState } from 'react';
import { CalendarCheck, Power } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { Modal } from '../ui/Components';

export default function StartPresentyModal({ batch, onClose, onStarted }) {
  const [topic, setTopic] = useState('');
  const [durationMins, setDurationMins] = useState(10);
  const [saving, setSaving] = useState(false);

  if (!batch) return null;

  const handleStart = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/ops/attendance/sessions', {
        batch_id: batch.id,
        topic: topic.trim(),
        duration_mins: Number(durationMins) || 10,
      });
      toast.success(res.data.message);
      setTopic('');
      onStarted?.();
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not start presenty');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(batch)}
      onClose={onClose}
      title={`Start Presenty — ${batch.name}`}
      subtitle={`${batch.domain_name || ''} • ${batch.type} (${batch.duration_label || `${batch.duration_months}M`})`}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleStart} className="space-y-4">
        <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-blue-200 text-xs text-[#07152E]">
          <strong>Step 1:</strong> Fill in what you taught today.{' '}
          <strong>Step 2:</strong> Click <em>Start Presenty Now</em> to immediately notify students with a{' '}
          <strong>{durationMins}-minute</strong> live attendance popup.
        </div>

        <div>
          <label className="kairo-label">What was taught today? (Topic / Summary) *</label>
          <textarea
            rows={3}
            required
            autoFocus
            placeholder="e.g. React Hooks, REST API Auth & MySQL Joins"
            className="kairo-input"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </div>

        <div>
          <label className="kairo-label">Attendance Window (Minutes)</label>
          <input
            type="number"
            min={1}
            max={120}
            className="kairo-input"
            value={durationMins}
            onChange={(e) => setDurationMins(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="kairo-btn-secondary text-xs">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="kairo-btn-primary text-xs">
            <Power className="w-4 h-4" />
            {saving ? 'Starting...' : 'Start Presenty Now'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
