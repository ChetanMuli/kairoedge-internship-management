import React, { useEffect, useState } from 'react';
import {
  Building2,
  GraduationCap,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import api from '../../api/client';
import {
  CustomSelect,
  EmptyState,
  LoadingSpinner,
  Modal,
  Pagination,
  PastelMetricTile,
  usePagination,
} from '../ui/Components';

const CITY_PRESETS = ['Pune', 'Ahilyanagar', 'Mumbai', 'Nashik', 'Chhatrapati Sambhajinagar', 'Other'];

export default function CollegesView({ readOnly = false }) {
  const [colleges, setColleges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cityFilter, setCityFilter] = useState('All');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', city: 'Pune', customCity: '' });
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await api.get('/colleges', {
        params: {
          city: cityFilter !== 'All' ? cityFilter : undefined,
          search: search.trim() || undefined,
        },
      });
      setColleges(res.data.colleges || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [cityFilter, search]);

  const clgPag = usePagination(colleges, 12, `${cityFilter}|${search}`);

  const citiesAvailable = Array.from(new Set(['Pune', 'Ahilyanagar', ...colleges.map((c) => c.city).filter(Boolean)]));

  const handleAdd = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const chosenCity = form.city === 'Other' ? form.customCity.trim() : form.city;
    if (!form.name.trim()) return setErrorMsg('College name is required');
    if (!chosenCity) return setErrorMsg('Please enter city / district name');

    setSaving(true);
    try {
      await api.post('/colleges', { name: form.name.trim(), city: chosenCity });
      setModalOpen(false);
      setForm({ name: '', city: 'Pune', customCity: '' });
      load();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Could not add college');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c) => {
    try {
      await api.put(`/colleges/${c.id}`, { active: c.active ? 0 : 1 });
      load();
    } catch {
      // handled cleanly on reload
    }
  };

  const handleDelete = async (c) => {
    try {
      await api.delete(`/colleges/${c.id}`);
      load();
    } catch {
      // ignore
    }
  };

  if (loading) return <LoadingSpinner />;

  const puneCount = colleges.filter((c) => c.city === 'Pune').length;
  const nagarCount = colleges.filter((c) => c.city === 'Ahilyanagar').length;
  const totalStudents = colleges.reduce((acc, c) => acc + Number(c.student_count || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <PastelMetricTile
          tone="blue"
          icon={GraduationCap}
          label="Total Colleges"
          value={colleges.length}
          subtitle="Partner & listed institutes"
        />
        <PastelMetricTile
          tone="cyan"
          icon={Building2}
          label="Pune Region"
          value={puneCount}
          subtitle="Pune colleges"
        />
        <PastelMetricTile
          tone="indigo"
          icon={MapPin}
          label="Ahilyanagar Region"
          value={nagarCount}
          subtitle="Ahilyanagar colleges"
        />
        <PastelMetricTile
          tone="emerald"
          icon={Users}
          label="Enrolled Interns"
          value={totalStudents}
          subtitle="Across listed colleges"
        />
      </div>

      <div className="kairo-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-[#07152E]">
            Colleges &amp; Institutes Directory
          </h2>
          <p className="text-xs text-[#475D7D]">
            All colleges shown here automatically appear in the Student Registration dropdown
          </p>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setForm({ name: '', city: 'Pune', customCity: '' });
              setModalOpen(true);
            }}
            className="kairo-btn-primary text-xs"
          >
            <Plus className="w-4 h-4" /> Add New College
          </button>
        )}
      </div>

      <div className="kairo-card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            className="kairo-input pl-9"
            placeholder="Search college name or city (e.g. COEP, PICT, Sanjivani)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-56">
          <CustomSelect
            value={cityFilter}
            onChange={(val) => setCityFilter(val || 'All')}
            options={[
              { value: 'All', label: 'All Regions / Cities' },
              ...citiesAvailable.map((ct) => ({ value: ct, label: ct })),
            ]}
            icon={MapPin}
          />
        </div>
      </div>

      <div className="kairo-card p-5 overflow-x-auto">
        {colleges.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="No colleges match your filter"
            description="Add a new college using the button above or clear your search filter."
          />
        ) : (
          <>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                  <th className="py-3 pr-4 w-12">#</th>
                  <th className="py-3 pr-4">College / Institute Name</th>
                  <th className="py-3 pr-4">City / Region</th>
                  <th className="py-3 pr-4">Interns</th>
                  <th className="py-3 pr-4">Visibility</th>
                  {!readOnly && <th className="py-3">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clgPag.pagedItems.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-[#F4F8FD]">
                    <td className="py-3 pr-4 font-bold text-[#475D7D]">
                      {(clgPag.page - 1) * clgPag.pageSize + idx + 1}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-[#07152E]">{c.name}</td>
                    <td className="py-3 pr-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#0062E6] border border-[#0062E6]/15 text-xs font-semibold">
                        <MapPin className="w-3 h-3" /> {c.city}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-bold text-[#07152E]">{c.student_count || 0}</td>
                    <td className="py-3 pr-4">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => toggleActive(c)}
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          c.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {c.active ? 'Active' : 'Hidden'}
                      </button>
                    </td>
                    {!readOnly && (
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                          title="Move College to Recycle Bin"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination
              page={clgPag.page}
              totalPages={clgPag.totalPages}
              totalItems={clgPag.totalItems}
              pageSize={clgPag.pageSize}
              onPageChange={clgPag.setPage}
              onPageSizeChange={clgPag.setPageSize}
            />
          </>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add New College / Institute"
        subtitle="Added colleges become immediately available in Student Registration"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="kairo-label">College / University Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. MIT Academy of Engineering, Alandi, Pune"
              className="kairo-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="kairo-label">City / District *</label>
            <CustomSelect
              value={form.city}
              onChange={(val) => setForm({ ...form, city: val })}
              options={CITY_PRESETS.map((c) => ({ value: c, label: c }))}
              icon={MapPin}
            />
          </div>
          {form.city === 'Other' && (
            <div>
              <label className="kairo-label">Enter City / District Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Satara / Solapur / Kolhapur"
                className="kairo-input"
                value={form.customCity}
                onChange={(e) => setForm({ ...form, customCity: e.target.value })}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="kairo-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="kairo-btn-primary text-xs">
              {saving ? 'Adding...' : 'Add College'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
