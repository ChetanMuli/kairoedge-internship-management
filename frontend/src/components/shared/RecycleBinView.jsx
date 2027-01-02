import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { EmptyState, LoadingSpinner, Modal, Pagination, usePagination } from '../ui/Components';

const CATEGORY_TABS = [
  { key: 'all', label: 'All Items' },
  { key: 'student', label: 'Students' },
  { key: 'internship', label: 'Internships' },
  { key: 'team', label: 'Teams' },
  { key: 'project', label: 'Projects' },
  { key: 'college', label: 'Colleges' },
  { key: 'teacher', label: 'Teachers' },
  { key: 'task', label: 'Tasks' },
  { key: 'announcement', label: 'Announcements' },
  { key: 'letter', label: 'Letters' },
  { key: 'support', label: 'Support Queries' },
  { key: 'domain', label: 'Domains' },
];

export default function RecycleBinView() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState('all');
  const [search, setSearch] = useState('');
  const [confirmPermanent, setConfirmPermanent] = useState(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  const load = async () => {
    try {
      const res = await api.get('/recycle-bin');
      setItems(res.data.items || []);
    } catch {
      toast.error('Failed to load Recycle Bin');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleRestore = async (item) => {
    try {
      const res = await api.post('/recycle-bin/restore', {
        entity: item.entity,
        id: item.id,
      });
      toast.success(res.data.message || 'Restored successfully!');
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not restore item');
    }
  };

  const handlePermanentDelete = async () => {
    if (!confirmPermanent) return;
    try {
      const res = await api.post('/recycle-bin/permanent', {
        entity: confirmPermanent.entity,
        id: confirmPermanent.id,
      });
      toast.success(res.data.message || 'Deleted permanently');
      setConfirmPermanent(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Permanent delete failed');
    }
  };

  const handleEmptyBin = async () => {
    try {
      const res = await api.delete('/recycle-bin/empty');
      toast.success(res.data.message || 'Recycle Bin emptied');
      setConfirmEmptyAll(false);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Could not empty Recycle Bin');
    }
  };

  const isTeacher = user?.role === 'teacher';
  const tabs = isTeacher
    ? CATEGORY_TABS.filter((t) => ['all', 'internship', 'project', 'task'].includes(t.key))
    : CATEGORY_TABS;

  const q = search.trim().toLowerCase();
  const visible = items.filter((item) => {
    if (filterCat !== 'all' && item.entity !== filterCat) return false;
    if (q) {
      const hay = `${item.title} ${item.subtitle} ${item.label}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const binPag = usePagination(visible, 10, `${filterCat}|${q}`);

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-6">
      <div className="kairo-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-display font-bold text-[#07152E]">
                Recycle Bin ({items.length})
              </h2>
              <p className="text-xs text-[#475D7D]">
                Every deleted record lands here first. Restore items anytime or delete permanently.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={load} className="kairo-btn-secondary text-xs py-2 px-3">
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmEmptyAll(true)}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Empty Recycle Bin
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Tabs & Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((t) => {
              const count =
                t.key === 'all'
                  ? items.length
                  : items.filter((i) => i.entity === t.key).length;
              if (t.key !== 'all' && count === 0) return null;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilterCat(t.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    filterCat === t.key
                      ? 'bg-[#0062E6] text-white'
                      : 'bg-[#F4F8FD] text-[#475D7D] border border-blue-600/15 hover:bg-[#E8F2FC]'
                  }`}
                >
                  {t.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search deleted items..."
              className="kairo-input pl-9 py-2 text-xs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon={Trash2}
            title="Recycle Bin is empty"
            subtitle="Deleted students, internships, tasks, announcements, letters, and queries will appear here."
          />
        ) : (
          <>
            <div className="divide-y divide-slate-100 border-t border-blue-600/10">
              {binPag.pagedItems.map((item) => (
                <div
                  key={`${item.entity}-${item.id}`}
                  className="py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F4F8FD]/50 px-2 rounded-xl"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E8F2FC] text-[#0062E6]">
                        {item.label}
                      </span>
                      <p className="font-bold text-sm text-[#07152E] truncate">{item.title}</p>
                    </div>
                    <p className="text-xs text-[#475D7D] mt-1 truncate">{item.subtitle}</p>
                    <p className="text-[11px] text-[#475D7D]/80 mt-0.5 font-mono">
                      Deleted: {String(item.deleted_at).slice(0, 19).replace('T', ' ')}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestore(item)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmPermanent(item)}
                      className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Forever
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <Pagination
              page={binPag.page}
              totalPages={binPag.totalPages}
              totalItems={binPag.totalItems}
              pageSize={binPag.pageSize}
              onPageChange={binPag.setPage}
              onPageSizeChange={binPag.setPageSize}
            />
          </>
        )}
      </div>

      {/* Confirm Permanent Delete */}
      <Modal
        open={Boolean(confirmPermanent)}
        onClose={() => setConfirmPermanent(null)}
        title="Delete Permanently?"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <p className="font-bold">This cannot be undone.</p>
              <p className="mt-1">
                <strong>{confirmPermanent?.title}</strong> ({confirmPermanent?.label}) will be
                permanently removed from the database.
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmPermanent(null)}
              className="kairo-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handlePermanentDelete}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
            >
              Yes, Delete Forever
            </button>
          </div>
        </div>
      </Modal>

      {/* Confirm Empty Recycle Bin */}
      <Modal
        open={confirmEmptyAll}
        onClose={() => setConfirmEmptyAll(false)}
        title="Empty Entire Recycle Bin?"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">
              This will permanently erase all <strong>{items.length}</strong> items currently in
              the Recycle Bin. Are you sure?
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmEmptyAll(false)}
              className="kairo-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleEmptyBin}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
            >
              Empty Recycle Bin
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
