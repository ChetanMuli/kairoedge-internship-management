import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

const BADGE_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-blue-50 text-blue-700 border-blue-200',
  completed: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200',
  Planning: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'On Hold': 'bg-amber-50 text-amber-700 border-amber-200',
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
  green: {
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
      className={`${t.bg} ${t.border} border rounded-2xl p-3.5 sm:p-4 transition-all duration-200 min-w-0 ${
        onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md active:scale-[0.99]' : ''
      }`}
    >
      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl ${t.iconBg} text-white flex items-center justify-center shadow-sm mb-2.5 sm:mb-3`}>
        {Icon && <Icon className="w-4 h-4 sm:w-5 sm:h-5" />}
      </div>
      <div className="text-lg sm:text-2xl font-display font-bold text-[#07152E] leading-tight truncate">{value}</div>
      <div className="text-xs sm:text-sm font-semibold text-[#07152E]/85 mt-0.5 leading-snug">{label}</div>
      {sublabel && <div className={`text-[11px] sm:text-xs font-medium mt-1 leading-snug line-clamp-2 ${t.accent}`}>{sublabel}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = 'max-w-xl', zIndexClass = 'z-50', children }) {
  useEffect(() => {
    if (!open) return;
    window.__kairoModalCount = (window.__kairoModalCount || 0) + 1;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const scrollContainers = Array.from(document.querySelectorAll('[data-scroll-container]'));
    scrollContainers.forEach((el) => {
      if (window.__kairoModalCount === 1) {
        el.dataset.prevOverflow = el.style.overflow || '';
      }
      el.style.overflow = 'hidden';
    });

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.__kairoModalCount = Math.max(0, (window.__kairoModalCount || 1) - 1);
      if (window.__kairoModalCount === 0) {
        document.documentElement.style.overflow = '';
        document.body.style.overflow = '';
        document.querySelectorAll('[data-scroll-container]').forEach((el) => {
          el.style.overflow = el.dataset.prevOverflow || '';
          delete el.dataset.prevOverflow;
        });
      }
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-2.5 sm:p-4 bg-[#07152E]/55 backdrop-blur-md overscroll-none touch-none`}
    >
      <div
        className={`bg-white rounded-2xl border border-blue-600/15 shadow-kairo-lg w-full ${maxWidth} max-h-[90dvh] flex flex-col overflow-hidden touch-auto`}
      >
        <div className="flex items-start justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-blue-600/10 bg-[#F4F8FD]/70 shrink-0">
          <div className="min-w-0 pr-2">
            <h3 className="text-base sm:text-lg font-display font-bold text-[#07152E] leading-snug">{title}</h3>
            {subtitle && <p className="text-xs text-[#475D7D] mt-0.5 leading-snug">{subtitle}</p>}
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
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y">{children}</div>
      </div>
    </div>,
    document.body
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

export function usePagination(items = [], defaultPageSize = 10, resetKey = null) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);
  const isFirstResetRef = useRef(true);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (isFirstResetRef.current) {
      isFirstResetRef.current = false;
      return;
    }
    setPage(1);
  }, [resetKey]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [totalPages, page]);

  const start = (safePage - 1) * pageSize;
  const pagedItems = items.slice(start, start + pageSize);

  return {
    page: safePage,
    setPage: (next) => {
      const raw = typeof next === 'function' ? next(safePage) : Number(next);
      const clamped = Math.min(Math.max(1, Number.isFinite(raw) ? raw : 1), totalPages);
      setPage(clamped);
    },
    pageSize,
    setPageSize: (nextSize) => {
      setPageSize(Number(nextSize) || defaultPageSize);
      setPage(1);
    },
    totalPages,
    totalItems,
    pagedItems,
  };
}

export function CustomSelect({
  options = [],
  value,
  onChange,
  placeholder = 'Select an option...',
  searchable = false,
  searchPlaceholder = 'Type to search...',
  disabled = false,
  icon: Icon = null,
  className = '',
  menuAlign = 'left',
  compact = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const normalized = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string' || typeof opt === 'number'
          ? { value: String(opt), label: String(opt) }
          : { ...opt, value: opt.value === undefined || opt.value === null ? '' : String(opt.value) }
      ),
    [options]
  );

  const selected = normalized.find((o) => o.value === String(value ?? ''));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalized;
    return normalized.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [normalized, query]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((p) => !p)}
        className={`w-full flex items-center justify-between gap-2 text-left bg-white border rounded-xl transition-all outline-none ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2.5 text-sm'
        } ${
          disabled
            ? 'bg-slate-50 text-slate-400 border-blue-600/10 cursor-not-allowed'
            : open
            ? 'border-[#0062E6] ring-4 ring-blue-500/15 shadow-sm'
            : 'border-blue-600/15 hover:border-blue-600/35 hover:bg-[#F9FBFF]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          {Icon && <Icon className="w-4 h-4 text-[#0062E6] shrink-0" />}
          <span
            className={`truncate font-medium ${
              selected ? 'text-[#07152E]' : 'text-slate-400 font-normal'
            }`}
          >
            {selected ? selected.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#475D7D] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0062E6]' : ''
          }`}
        />
      </button>

      {open && !disabled && (
        <div
          className={`absolute z-50 mt-1.5 min-w-full w-max max-w-[min(92vw,460px)] bg-white rounded-2xl border border-blue-600/15 shadow-[0_18px_40px_-10px_rgba(7,21,46,0.2)] overflow-hidden ${
            menuAlign === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {searchable && (
            <div className="p-2 border-b border-blue-600/10 bg-[#F4F8FD]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#475D7D] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full bg-white border border-blue-600/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#07152E] outline-none focus:border-[#0062E6]"
                />
              </div>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="text-xs text-[#475D7D] text-center py-4 px-3">No matching options</p>
            ) : (
              filtered.map((opt) => {
                const isActive = opt.value === String(value ?? '');
                return (
                  <button
                    key={`${opt.value}__${opt.label}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChange?.(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#0062E6] font-bold'
                        : 'text-[#07152E] hover:bg-[#F4F8FD]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{opt.label}</p>
                      {opt.sublabel && (
                        <p className="text-[11px] text-[#475D7D] truncate mt-0.5">{opt.sublabel}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {opt.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#0062E6] border border-blue-100 text-[10px] font-bold">
                          {opt.badge}
                        </span>
                      )}
                      {isActive && <Check className="w-3.5 h-3.5 text-[#0062E6]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function Pagination({ page, totalPages, totalItems, pageSize, onPageChange, onPageSizeChange }) {
  if (!totalItems || totalItems === 0) return null;
  const safeTotalPages = Math.max(1, totalPages || 1);
  const safePage = Math.min(Math.max(1, page || 1), safeTotalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  const pages = [];
  const winStart = Math.max(1, safePage - 2);
  const winEnd = Math.min(safeTotalPages, winStart + 4);
  for (let p = Math.max(1, winEnd - 4); p <= winEnd; p++) pages.push(p);

  const sizeOptions = Array.from(new Set([Number(pageSize) || 10, 10, 20, 50, 100])).sort((a, b) => a - b);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 mt-4 border-t border-blue-600/10 text-xs">
      <div className="flex flex-wrap items-center gap-2.5 text-[#475D7D]">
        <span>
          Showing <strong className="text-[#07152E]">{start}–{end}</strong> of{' '}
          <strong className="text-[#07152E]">{totalItems}</strong>
        </span>
        {onPageSizeChange && (
          <select
            aria-label="Items per page"
            className="w-auto bg-white text-[#07152E] border border-blue-600/15 rounded-lg py-1.5 px-2.5 text-xs font-semibold outline-none focus:border-[#0062E6] cursor-pointer"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
          >
            {sizeOptions.map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
        )}
      </div>

      {safeTotalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="p-1.5 rounded-lg border border-blue-600/15 bg-white text-[#07152E] disabled:opacity-40 hover:bg-[#EFF6FF]"
            aria-label="Previous page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          {pages[0] > 1 && (
            <>
              <button
                type="button"
                onClick={() => onPageChange(1)}
                className="min-w-[28px] h-7 px-2 rounded-lg font-bold bg-white text-[#475D7D] border border-blue-600/15 hover:bg-[#EFF6FF]"
              >
                1
              </button>
              {pages[0] > 2 && <span className="px-1 text-[#475D7D]">...</span>}
            </>
          )}

          {pages.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`min-w-[28px] h-7 px-2 rounded-lg font-bold transition-colors ${
                p === safePage
                  ? 'bg-[#0062E6] text-white shadow-sm'
                  : 'bg-white text-[#475D7D] border border-blue-600/15 hover:bg-[#EFF6FF]'
              }`}
            >
              {p}
            </button>
          ))}

          {pages[pages.length - 1] < safeTotalPages && (
            <>
              {pages[pages.length - 1] < safeTotalPages - 1 && (
                <span className="px-1 text-[#475D7D]">...</span>
              )}
              <button
                type="button"
                onClick={() => onPageChange(safeTotalPages)}
                className="min-w-[28px] h-7 px-2 rounded-lg font-bold bg-white text-[#475D7D] border border-blue-600/15 hover:bg-[#EFF6FF]"
              >
                {safeTotalPages}
              </button>
            </>
          )}

          <button
            type="button"
            disabled={safePage >= safeTotalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="p-1.5 rounded-lg border border-blue-600/15 bg-white text-[#07152E] disabled:opacity-40 hover:bg-[#EFF6FF]"
            aria-label="Next page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
