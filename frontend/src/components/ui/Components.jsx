import React, { useEffect } from 'react';
import { X } from 'lucide-react';

const BADGE_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-blue-50 text-blue-700 border-blue-200',
  completed: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  disabled: 'bg-slate-100 text-slate-600 border-slate-200',
  Present: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Absent: 'bg-red-50 text-red-700 border-red-200',
  Leave: 'bg-amber-50 text-amber-700 border-amber-200',
  Open: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Submitted: 'bg-blue-50 text-blue-700 border-blue-200',
  Reviewed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Scheduled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Evaluated: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  offer: 'bg-blue-50 text-blue-700 border-blue-200',
  joining: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  completion: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function StatusBadge({ status, label }) {
  const cls = BADGE_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${cls}`}
    >
      {label || status}
    </span>
  );
}

const PASTEL_TONES = {
  blue: {
    bg: 'bg-[#EFF6FF]',
    iconBg: 'bg-[#0062E6]',
    accent: 'text-[#0062E6]',
    border: 'border-blue-100',
  },
  cyan: {
    bg: 'bg-[#ECFEFF]',
    iconBg: 'bg-[#00B4D8]',
    accent: 'text-[#0284C7]',
    border: 'border-cyan-100',
  },
  emerald: {
    bg: 'bg-[#ECFDF5]',
    iconBg: 'bg-[#16A34A]',
    accent: 'text-[#16A34A]',
    border: 'border-emerald-100',
  },
  amber: {
    bg: 'bg-[#FFFBEB]',
    iconBg: 'bg-[#F59E0B]',
    accent: 'text-[#D97706]',
    border: 'border-amber-100',
  },
  indigo: {
    bg: 'bg-[#EEF2FF]',
    iconBg: 'bg-[#1E40AF]',
    accent: 'text-[#1E40AF]',
    border: 'border-indigo-100',
  },
};

export function PastelMetricTile({ icon: Icon, value, label, sublabel, tone = 'blue', onClick }) {
  const t = PASTEL_TONES[tone] || PASTEL_TONES.blue;
  return (
    <div
      onClick={onClick}
      className={`${t.bg} ${t.border} border rounded-2xl p-4 transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : ''
      }`}
    >
      <div className={`w-10 h-10 rounded-xl ${t.iconBg} text-white flex items-center justify-center shadow-sm mb-3`}>
        {Icon && <Icon className="w-5 h-5" />}
      </div>
      <div className="text-2xl font-display font-bold text-[#07152E] leading-tight">{value}</div>
      <div className="text-sm font-semibold text-[#07152E]/85 mt-0.5">{label}</div>
      {sublabel && <div className={`text-xs font-medium mt-1 ${t.accent}`}>{sublabel}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', children }) {
  useEffect(() => {
    if (!open) return;
    window.__kairoModalCount = (window.__kairoModalCount || 0) + 1;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.__kairoModalCount = Math.max(0, (window.__kairoModalCount || 1) - 1);
      if (window.__kairoModalCount === 0) {
        document.body.style.overflow = '';
      }
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-[#07152E]/50 backdrop-blur-sm overscroll-contain"
    >
      <div
        className={`bg-white rounded-2xl border border-blue-600/15 shadow-kairo-lg w-full ${maxWidth} max-h-[92dvh] flex flex-col overflow-hidden`}
      >
        <div className="flex items-start justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-blue-600/10 bg-[#F4F8FD]/70 shrink-0">
          <div className="min-w-0 pr-2">
            <h3 className="text-base sm:text-lg font-display font-bold text-[#07152E] truncate">{title}</h3>
            {subtitle && <p className="text-xs text-[#475D7D] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="p-2 rounded-xl text-[#475D7D] hover:text-[#07152E] hover:bg-blue-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="text-center py-12 px-4">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-[#E8F2FC] text-[#0062E6] flex items-center justify-center mb-3">
        {Icon && <Icon className="w-7 h-7" />}
      </div>
      <h4 className="text-base font-display font-bold text-[#07152E]">{title}</h4>
      {description && <p className="text-sm text-[#475D7D] mt-1 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = 'Loading KairoEdge IMS...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-3">
      <div className="w-9 h-9 rounded-full border-[3px] border-[#E8F2FC] border-t-[#0062E6] animate-spin" />
      <p className="text-sm font-medium text-[#475D7D]">{label}</p>
    </div>
  );
}
