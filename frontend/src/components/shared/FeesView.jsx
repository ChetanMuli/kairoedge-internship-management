import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  Gift,
  IndianRupee,
  Layers,
  Plus,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { downloadFile, fetchPdfBlobUrl } from '../../api/client';
import LetterPreviewModal from './LetterPreviewModal';
import {
  CustomSelect,
  EmptyState,
  LoadingSpinner,
  Modal,
  Pagination,
  PastelMetricTile,
  usePagination,
} from '../ui/Components';

const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Card', 'Cheque', 'Online'];
const QUICK_LABELS = [
  'Advance / Token',
  '1st Installment',
  '2nd Installment',
  '3rd Installment',
  'Final Balance',
  'Full Payment',
];

const FEE_PLAN_PRESETS = [
  { key: 'std5000', label: 'Standard ₹5,000', mrp: '5000', pay: '5000', isFree: false, note: 'Standard Fee' },
  { key: 'offer2999', label: 'Offer ₹4,999 → ₹2,999', mrp: '4999', pay: '2999', isFree: false, note: 'Offer Fee' },
  { key: 'only500', label: '₹500 Only', mrp: '500', pay: '500', isFree: false, note: '₹500 Fee Plan' },
  { key: 'free', label: 'Free (₹0)', mrp: '5000', pay: '0', isFree: true, note: 'Free / Scholarship' },
];

const GROUP_TIER_PRESETS = [
  {
    key: 'grp5',
    label: '5+ Students Group (₹5,000 → ₹2,000)',
    tier_label: '5+ Students Group',
    mrp: '5000',
    pay: '2000',
  },
  {
    key: 'grp10',
    label: '10+ Students Group (₹5,000 → ₹1,500)',
    tier_label: '10+ Students Group',
    mrp: '5000',
    pay: '1500',
  },
  {
    key: 'grpCustom',
    label: 'Custom Group Tier',
    tier_label: 'Special Group Offer',
    mrp: '4999',
    pay: '2499',
  },
];

function fmtMoney(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function DiscountBadge({ originalFee, payableFee }) {
  const orig = Number(originalFee || 0);
  const pay = Number(payableFee || 0);
  if (orig <= pay || orig <= 0) return null;
  const save = orig - pay;
  const pct = Math.round((save / orig) * 100);
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
      Save {fmtMoney(save)} ({pct}% OFF)
    </span>
  );
}

function FeeStatusPill({ status }) {
  const styles = {
    Free: 'bg-teal-50 text-teal-700 border-teal-200',
    Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    Partial: 'bg-amber-50 text-amber-700 border-amber-200',
    Unpaid: 'bg-red-50 text-red-600 border-red-200',
    'Not Set': 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
        styles[status] || styles['Not Set']
      }`}
    >
      {status}
    </span>
  );
}

function ModalStudentPicker({ students, batches = [], selectedIds, setSelectedIds, initialBatchId = '' }) {
  const [q, setQ] = useState('');
  const [batchId, setBatchId] = useState(initialBatchId);
  const [quickFilter, setQuickFilter] = useState('all');

  useEffect(() => {
    setBatchId(initialBatchId || '');
  }, [initialBatchId]);

  const visible = useMemo(() => {
    const clean = q.trim().toLowerCase();
    return (students || []).filter((s) => {
      if (batchId) {
        const stuBatch = String(s.batch_id || s.requested_batch_id || '');
        if (stuBatch !== String(batchId)) return false;
      }
      if (quickFilter === 'unpaid' && s.paid_amount > 0) return false;
      if (quickFilter === 'token500' && Number(s.paid_amount) !== 500) return false;
      if (quickFilter === 'nogroup' && s.fee_group_id) return false;
      if (clean) {
        const hay = [s.name, s.mobile, s.email, s.batch_name, s.college, s.fee_group_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(clean)) return false;
      }
      return true;
    });
  }, [students, batchId, q, quickFilter]);

  const toggleId = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllVisible = () => {
    const visibleIds = visible.map((s) => s.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  return (
    <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-[#07152E]">
          Select Students ({selectedIds.length} chosen)
        </span>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {[
            { key: 'all', label: 'All' },
            { key: 'unpaid', label: '0 Paid' },
            { key: 'token500', label: '₹500 Paid' },
            { key: 'nogroup', label: 'No Group' },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setQuickFilter(f.key)}
              className={`px-2 py-0.5 rounded-md font-bold border ${
                quickFilter === f.key
                  ? 'bg-[#0062E6] text-white border-[#0062E6]'
                  : 'bg-white text-[#475D7D] border-blue-600/15'
              }`}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={selectAllVisible}
            className="px-2 py-0.5 rounded-md bg-white border border-blue-600/15 font-bold text-[#0062E6] hover:bg-[#EFF6FF]"
          >
            Select Visible ({visible.length})
          </button>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-0.5 rounded-md bg-white border border-red-200 font-bold text-red-600 hover:bg-red-50"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#475D7D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search student name, mobile, college..."
            className="kairo-input pl-8 py-1.5 text-xs bg-white"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          className="kairo-input py-1.5 text-xs bg-white"
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
        >
          <option value="">All Internships</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
        {visible.length === 0 ? (
          <p className="text-xs text-[#475D7D] text-center py-4">No matching students for these filters</p>
        ) : (
          visible.map((s) => {
            const checked = selectedIds.includes(s.id);
            return (
              <label
                key={s.id}
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked
                    ? 'bg-[#EFF6FF] border-[#0062E6] text-[#07152E]'
                    : 'bg-white border-blue-600/10 text-[#475D7D] hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleId(s.id)}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-bold text-[#07152E] truncate">{s.name}</p>
                      {s.fee_group_name && (
                        <span className="px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 text-[9px] font-bold shrink-0">
                          {s.fee_group_name}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-[#475D7D] truncate">
                      {s.mobile} • {s.batch_name}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 text-[10px]">
                  <p className="font-bold text-[#07152E]">
                    {s.is_free ? 'FREE' : `Fee ${fmtMoney(s.total_fee)}`}
                  </p>
                  <p className="text-emerald-600 font-semibold">Paid {fmtMoney(s.paid_amount)}</p>
                </div>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

export function FeesManagementView({ globalSearch = '' }) {
  const [data, setData] = useState({ metrics: {}, batches: [], students: [], feeGroups: [] });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('students');

  const [searchText, setSearchText] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [fromDateFilter, setFromDateFilter] = useState('');
  const [toDateFilter, setToDateFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

  // Internship Fee Modal
  const [batchFeeModal, setBatchFeeModal] = useState(null);
  const [batchFeeForm, setBatchFeeForm] = useState({ original_fee: '', offer_fee: '' });
  const [savingBatchFee, setSavingBatchFee] = useState(false);

  // Student Custom / Free Fee Modal
  const [studentFeeModal, setStudentFeeModal] = useState(null);
  const [studentFeeForm, setStudentFeeForm] = useState({
    mode: 'default',
    is_free: false,
    custom_original_fee: '',
    custom_fee: '',
    fee_note: '',
  });
  const [savingStudentFee, setSavingStudentFee] = useState(false);

  // Fee Group Modal (Create / Edit 5+ or 10+ Group)
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupForm, setGroupForm] = useState({
    name: '',
    batch_id: '',
    tier_label: '5+ Students Group',
    original_fee: '5000',
    offer_fee: '2000',
    notes: '',
  });
  const [groupMemberIds, setGroupMemberIds] = useState([]);
  const [savingGroup, setSavingGroup] = useState(false);

  // Bulk Set Fee Modal
  const [bulkFeeOpen, setBulkFeeOpen] = useState(false);
  const [bulkFeeForm, setBulkFeeForm] = useState({
    scope: 'selected',
    batch_id: '',
    original_fee: '5000',
    offer_fee: '2999',
    is_free: false,
    fee_note: 'Offer Fee',
    skip_free: true,
  });
  const [savingBulkFee, setSavingBulkFee] = useState(false);

  // Bulk Record Advance / Token Modal
  const [bulkPayOpen, setBulkPayOpen] = useState(false);
  const [bulkPayForm, setBulkPayForm] = useState({
    scope: 'selected',
    batch_id: '',
    amount: '500',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'UPI',
    installment_label: 'Advance / Token',
    transaction_ref: '',
    notes: '',
    skip_if_has_payments: true,
    skip_if_free: true,
  });
  const [savingBulkPay, setSavingBulkPay] = useState(false);

  // Single Record Payment Modal
  const [payModalStudent, setPayModalStudent] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'UPI',
    installment_label: 'Advance / Token',
    transaction_ref: '',
    notes: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  // Student Ledger & Payment History Modal
  const [historyStudentId, setHistoryStudentId] = useState(null);

  const [preview, setPreview] = useState({
    open: false,
    title: '',
    subtitle: '',
    previewUrl: '',
    loading: false,
    error: '',
    endpoint: '',
    filename: '',
    manualMode: false,
  });

  const loadFees = async () => {
    try {
      const res = await api.get('/fees/summary');
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load fees data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFees();
  }, []);

  const openPdfPreview = async ({ title, subtitle, endpoint, filename, manual = false }) => {
    setPreview({
      open: true,
      title,
      subtitle,
      previewUrl: '',
      loading: true,
      error: '',
      endpoint,
      filename,
      manualMode: manual,
    });
    try {
      const url = await fetchPdfBlobUrl(`${endpoint}?preview=1${manual ? '&manual=1' : ''}`);
      setPreview((p) => ({ ...p, previewUrl: url, loading: false }));
    } catch (err) {
      setPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not render receipt PDF',
      }));
    }
  };

  const openStudentFeeEditor = (student) => {
    setStudentFeeModal(student);
    const hasCustom = student.custom_fee !== null && student.custom_fee !== undefined;
    const is500Only =
      !student.is_free &&
      hasCustom &&
      Number(student.custom_fee) === 500 &&
      (student.custom_original_fee === null ||
        student.custom_original_fee === undefined ||
        Number(student.custom_original_fee) === 500);
    const initialMode = student.is_free
      ? 'free'
      : is500Only
      ? 'only500'
      : hasCustom
      ? 'custom'
      : 'default';
    setStudentFeeForm({
      mode: initialMode,
      is_free: Boolean(student.is_free),
      custom_original_fee:
        student.custom_original_fee !== null && student.custom_original_fee !== undefined
          ? String(student.custom_original_fee)
          : '',
      custom_fee: hasCustom ? String(student.custom_fee) : String(student.total_fee || ''),
      fee_note: student.fee_note || '',
    });
  };

  const openCreateGroupModal = () => {
    setEditingGroup(null);
    const preIds = [...selectedIds];
    const auto10 = preIds.length >= 10;
    setGroupForm({
      name: '',
      batch_id: batchFilter || '',
      tier_label: auto10 ? '10+ Students Group' : '5+ Students Group',
      original_fee: '5000',
      offer_fee: auto10 ? '1500' : '2000',
      notes: '',
    });
    setGroupMemberIds(preIds);
    setGroupModalOpen(true);
  };

  const openEditGroupModal = (g) => {
    setEditingGroup(g);
    setGroupForm({
      name: g.name || '',
      batch_id: g.batch_id ? String(g.batch_id) : '',
      tier_label: g.tier_label || '5+ Students Group',
      original_fee: String(g.original_fee || 5000),
      offer_fee: String(g.offer_fee || 2000),
      notes: g.notes || '',
    });
    setGroupMemberIds((g.members || []).map((m) => m.id));
    setGroupModalOpen(true);
  };

  const openRecordPayment = (student) => {
    const nextStep = (student.installment_count || 0) + 1;
    const rem = Number(student.remaining_amount || 0);
    const label =
      nextStep === 1
        ? 'Advance / Token'
        : nextStep === 2
        ? '2nd Installment'
        : nextStep === 3
        ? '3rd Installment'
        : `Installment #${nextStep}`;
    setPayModalStudent(student);
    setPayForm({
      amount: nextStep === 1 && (rem === 0 || rem >= 500) ? '500' : rem > 0 ? String(rem) : '',
      payment_date: new Date().toISOString().slice(0, 10),
      payment_mode: 'UPI',
      installment_label: label,
      transaction_ref: '',
      notes: '',
    });
  };

  const handleSaveBatchFee = async (e) => {
    e.preventDefault();
    setSavingBatchFee(true);
    try {
      const offer = Number(batchFeeForm.offer_fee || 0);
      const orig =
        batchFeeForm.original_fee !== '' && Number(batchFeeForm.original_fee) > offer
          ? Number(batchFeeForm.original_fee)
          : offer;
      const res = await api.put(`/fees/batches/${batchFeeModal.id}/default-fee`, {
        original_fee: orig,
        offer_fee: offer,
      });
      toast.success(res.data.message || 'Internship fee updated');
      setBatchFeeModal(null);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update internship fee');
    } finally {
      setSavingBatchFee(false);
    }
  };

  const handleSaveStudentFee = async (e, resetToDefault = false) => {
    if (e) e.preventDefault();
    if (!studentFeeModal) return;
    setSavingStudentFee(true);
    try {
      const effectiveMode = resetToDefault ? 'default' : studentFeeForm.mode;
      let payload;
      if (effectiveMode === 'default') {
        payload = { custom_original_fee: null, custom_fee: null, is_free: false, fee_note: null };
      } else if (effectiveMode === 'free') {
        payload = {
          is_free: true,
          custom_original_fee: null,
          custom_fee: 0,
          fee_note: studentFeeForm.fee_note || 'Free / Scholarship',
        };
      } else if (effectiveMode === 'only500') {
        payload = {
          is_free: false,
          custom_original_fee: 500,
          custom_fee: 500,
          fee_note: studentFeeForm.fee_note || '₹500 Fee Plan',
        };
      } else {
        const payVal = studentFeeForm.custom_fee === '' ? null : Number(studentFeeForm.custom_fee);
        const origRaw =
          studentFeeForm.custom_original_fee === '' ? null : Number(studentFeeForm.custom_original_fee);
        const origVal = origRaw !== null && payVal !== null && origRaw > payVal ? origRaw : payVal;
        payload = {
          is_free: false,
          custom_original_fee: origVal,
          custom_fee: payVal,
          fee_note: studentFeeForm.fee_note || null,
        };
      }
      const res = await api.put(`/fees/students/${studentFeeModal.id}/fee`, payload);
      toast.success(res.data.message || 'Student fee updated');
      setStudentFeeModal(null);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update student fee');
    } finally {
      setSavingStudentFee(false);
    }
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    if (!groupMemberIds.length) {
      return toast.error('Please select at least 1 student for this fee group');
    }
    setSavingGroup(true);
    try {
      const payload = {
        ...groupForm,
        batch_id: groupForm.batch_id || null,
        original_fee: Number(groupForm.original_fee || 0),
        offer_fee: Number(groupForm.offer_fee || 0),
        student_ids: groupMemberIds,
      };
      if (editingGroup) {
        const res = await api.put(`/fees/groups/${editingGroup.id}`, payload);
        toast.success(res.data.message || 'Fee group updated');
      } else {
        const res = await api.post('/fees/groups', payload);
        toast.success(res.data.message || 'Fee group created');
      }
      setGroupModalOpen(false);
      setSelectedIds([]);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save fee group');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (g) => {
    try {
      const res = await api.delete(`/fees/groups/${g.id}`);
      toast.success(res.data.message || 'Fee group removed');
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete fee group');
    }
  };

  const handleBulkSetFees = async (e) => {
    e.preventDefault();
    if (bulkFeeForm.scope === 'selected' && !selectedIds.length) {
      return toast.error('Select at least 1 student or choose Specific Internship / All Students');
    }
    setSavingBulkFee(true);
    try {
      const res = await api.post('/fees/bulk-set-fee', {
        student_ids: bulkFeeForm.scope === 'selected' ? selectedIds : undefined,
        batch_id: bulkFeeForm.scope === 'batch' ? bulkFeeForm.batch_id : undefined,
        original_fee: bulkFeeForm.original_fee === '' ? null : Number(bulkFeeForm.original_fee),
        offer_fee: bulkFeeForm.is_free ? 0 : Number(bulkFeeForm.offer_fee || 0),
        is_free: bulkFeeForm.is_free,
        fee_note: bulkFeeForm.fee_note,
        skip_free: bulkFeeForm.skip_free,
      });
      toast.success(res.data.message || 'Bulk fees updated!');
      setBulkFeeOpen(false);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to bulk update fees');
    } finally {
      setSavingBulkFee(false);
    }
  };

  const handleBulkRecordPayment = async (e) => {
    e.preventDefault();
    if (bulkPayForm.scope === 'selected' && !selectedIds.length) {
      return toast.error('Select at least 1 student or choose Specific Internship / All Students');
    }
    setSavingBulkPay(true);
    try {
      const res = await api.post('/fees/bulk-record-payment', {
        student_ids: bulkPayForm.scope === 'selected' ? selectedIds : undefined,
        batch_id: bulkPayForm.scope === 'batch' ? bulkPayForm.batch_id : undefined,
        amount: Number(bulkPayForm.amount || 500),
        payment_date: bulkPayForm.payment_date,
        payment_mode: bulkPayForm.payment_mode,
        installment_label: bulkPayForm.installment_label,
        transaction_ref: bulkPayForm.transaction_ref,
        notes: bulkPayForm.notes,
        skip_if_has_payments: bulkPayForm.skip_if_has_payments,
        skip_if_free: bulkPayForm.skip_if_free,
      });
      toast.success(res.data.message || 'Bulk payment recorded!');
      setBulkPayOpen(false);
      setSelectedIds([]);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to record bulk payment');
    } finally {
      setSavingBulkPay(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setSavingPayment(true);
    try {
      const res = await api.post(`/fees/students/${payModalStudent.id}/payments`, payForm);
      toast.success(res.data.message || 'Payment recorded!');
      setPayModalStudent(null);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to record payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePayment = async (p) => {
    try {
      const res = await api.delete(`/fees/payments/${p.id}`);
      toast.success(res.data.message || 'Payment removed');
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete payment');
    }
  };

  const effectiveSearch = (searchText || globalSearch || '').trim().toLowerCase();

  const collegeStats = useMemo(() => {
    const map = new Map();
    (data.students || []).forEach((s) => {
      const c = String(s.college || '').trim();
      if (c) map.set(c, (map.get(c) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [data.students]);

  const filteredStudents = useMemo(() => {
    return (data.students || []).filter((s) => {
      if (batchFilter) {
        const stuBatch = String(s.batch_id || s.requested_batch_id || '');
        if (stuBatch !== String(batchFilter)) return false;
      }
      if (collegeFilter && String(s.college || '').trim().toLowerCase() !== collegeFilter.toLowerCase()) {
        return false;
      }
      if (groupFilter === 'INGROUP' && !s.fee_group_id) return false;
      else if (groupFilter === 'NOGROUP' && s.fee_group_id) return false;
      else if (groupFilter && !['INGROUP', 'NOGROUP'].includes(groupFilter)) {
        if (String(s.fee_group_id || '') !== String(groupFilter)) return false;
      }
      if (statusFilter && s.fee_status !== statusFilter) return false;
      if (modeFilter || fromDateFilter || toDateFilter) {
        const matchingPays = (s.payments || []).filter((p) => {
          if (modeFilter && p.payment_mode !== modeFilter) return false;
          if (fromDateFilter && p.payment_date < fromDateFilter) return false;
          if (toDateFilter && p.payment_date > toDateFilter) return false;
          return true;
        });
        if (matchingPays.length === 0) return false;
      }
      if (effectiveSearch) {
        const hay = [
          s.name,
          s.email,
          s.mobile,
          s.college,
          s.batch_name,
          s.domain_name,
          s.fee_group_name,
          s.fee_group_tier,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [
    data.students,
    batchFilter,
    collegeFilter,
    groupFilter,
    statusFilter,
    modeFilter,
    fromDateFilter,
    toDateFilter,
    effectiveSearch,
  ]);

  // Dynamic Summary reflecting currently selected internship / filters
  const viewMetrics = useMemo(() => {
    const list = filteredStudents;
    let expected = 0;
    let collected = 0;
    let remaining = 0;
    let paidCnt = 0;
    let partialCnt = 0;
    let unpaidCnt = 0;
    let freeCnt = 0;
    let groupedCnt = 0;
    let paySteps = 0;
    for (const s of list) {
      expected += Number(s.total_fee || 0);
      collected += Number(s.paid_amount || 0);
      remaining += Number(s.remaining_amount || 0);
      paySteps += Number(s.installment_count || 0);
      if (s.fee_status === 'Free') freeCnt++;
      else if (s.fee_status === 'Paid') paidCnt++;
      else if (s.fee_status === 'Partial') partialCnt++;
      else if (s.fee_status === 'Unpaid') unpaidCnt++;
      if (s.fee_group_id) groupedCnt++;
    }
    return {
      totalExpectedFee: expected,
      totalCollectedFee: collected,
      totalRemainingFee: remaining,
      paidStudentsCount: paidCnt,
      partialStudentsCount: partialCnt,
      unpaidStudentsCount: unpaidCnt,
      freeStudentsCount: freeCnt,
      groupedStudentsCount: groupedCnt,
      totalPaymentsCount: paySteps,
      studentCount: list.length,
    };
  }, [filteredStudents]);

  const filteredGroups = useMemo(() => {
    return (data.feeGroups || []).filter((g) => {
      if (batchFilter && String(g.batch_id || '') !== String(batchFilter)) return false;
      if (effectiveSearch) {
        const hay = [
          g.name,
          g.tier_label,
          g.batch_name,
          ...(g.members || []).map((m) => `${m.name} ${m.mobile}`),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [data.feeGroups, batchFilter, effectiveSearch]);

  const stuPag = usePagination(filteredStudents, 10);

  useEffect(() => {
    stuPag.setPage(1);
  }, [effectiveSearch, batchFilter, collegeFilter, groupFilter, statusFilter, modeFilter, fromDateFilter, toDateFilter]);

  const historyStudent = useMemo(
    () => (data.students || []).find((s) => Number(s.id) === Number(historyStudentId)) || null,
    [data.students, historyStudentId]
  );

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFiltered = () => {
    const ids = filteredStudents.map((s) => s.id);
    const allChosen = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    setSelectedIds(allChosen ? [] : ids);
  };

  if (loading) return <LoadingSpinner label="Loading fees & receipts..." />;

  const m = data.metrics || {};
  const hasAnyFilter = Boolean(
    batchFilter || collegeFilter || groupFilter || statusFilter || modeFilter || fromDateFilter || toDateFilter || searchText
  );
  const selectedBatchName = (data.batches || []).find((b) => String(b.id) === String(batchFilter))?.name;

  return (
    <div className="space-y-6">
      {/* Dynamic KPI Metrics (Reflects Active Internship / Filters) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <PastelMetricTile
          icon={Wallet}
          label={selectedBatchName ? 'Internship Payable Fees' : 'Total Payable Fees'}
          value={fmtMoney(viewMetrics.totalExpectedFee)}
          sublabel={`${viewMetrics.studentCount} Students • ${viewMetrics.paidStudentsCount} Paid • ${viewMetrics.freeStudentsCount} Free`}
          tone="blue"
        />
        <PastelMetricTile
          icon={CheckCircle2}
          label="Collected Amount"
          value={fmtMoney(viewMetrics.totalCollectedFee)}
          sublabel={`${viewMetrics.totalPaymentsCount} Receipt Entries`}
          tone="green"
        />
        <PastelMetricTile
          icon={Clock}
          label="Remaining Balance"
          value={fmtMoney(viewMetrics.totalRemainingFee)}
          sublabel={`${viewMetrics.partialStudentsCount} Partial • ${viewMetrics.unpaidStudentsCount} Unpaid`}
          tone="amber"
        />
        <PastelMetricTile
          icon={Layers}
          label="Fee Groups & Offers"
          value={`${filteredGroups.length} Groups`}
          sublabel={`${viewMetrics.groupedStudentsCount} Grouped • ${m.feeGroupsCount || 0} Total Groups`}
          tone="cyan"
        />
      </div>

      {/* Clickable Internship-wise Default & Offer Fees */}
      <div className="kairo-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-[#0062E6]" />
              Internship Fee Structures &amp; Quick Filter
            </h3>
            <p className="text-xs text-[#475D7D]">
              Click any internship card below to view only that internship&apos;s students &amp; summary, or select{' '}
              <strong>All Internships</strong>.
            </p>
          </div>
          {batchFilter && (
            <button
              type="button"
              onClick={() => setBatchFilter('')}
              className="px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#0062E6] border border-blue-200 text-xs font-bold hover:bg-[#DBEAFE]"
            >
              Show All Internships ({(data.students || []).length})
            </button>
          )}
        </div>

        {(data.batches || []).length === 0 ? (
          <p className="text-xs text-[#475D7D]">No internships created yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(data.batches || []).map((b) => {
              const orig = Number(b.original_fee || 0);
              const pay = Number(b.default_fee || 0);
              const isSelected = String(batchFilter) === String(b.id);
              return (
                <div
                  key={b.id}
                  onClick={() => setBatchFilter(isSelected ? '' : String(b.id))}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setBatchFilter(isSelected ? '' : String(b.id));
                    }
                  }}
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-[#EFF6FF] border-[#0062E6] ring-2 ring-[#0062E6]/20'
                      : 'bg-[#F4F8FD] border-blue-600/10 hover:border-blue-600/30'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#07152E] truncate flex items-center gap-1.5">
                      {b.name}
                      {isSelected && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0062E6] text-white text-[9px] uppercase">
                          Filtered
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#475D7D]">
                      {b.type} • {b.duration_label || `${b.duration_months} Months`} • {b.student_count || 0} Students
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <div className="px-2.5 py-1 rounded-lg bg-white border border-blue-600/15 text-right">
                      {orig > pay && (
                        <span className="text-[10px] line-through text-slate-400 mr-1.5">
                          {fmtMoney(orig)}
                        </span>
                      )}
                      <span className="text-xs font-extrabold text-[#0062E6]">{fmtMoney(pay)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBatchFeeModal(b);
                        setBatchFeeForm({
                          original_fee: String(orig > 0 ? orig : pay || ''),
                          offer_fee: String(pay || ''),
                        });
                      }}
                      className="p-1.5 rounded-lg bg-white text-[#0062E6] border border-blue-600/15 hover:bg-[#EFF6FF]"
                      title="Edit Internship Fee & Offer Price"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Card: Student Fee Ledger & Fee Groups */}
      <div className="kairo-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-600/10 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'students', label: `Student Fee Ledger (${filteredStudents.length})`, icon: IndianRupee },
              { key: 'groups', label: `Fee Groups: 5+ / 10+ (${filteredGroups.length})`, icon: Users },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                    active
                      ? 'text-white shadow-kairo-btn'
                      : 'bg-[#F4F8FD] text-[#475D7D] hover:bg-[#E8F2FC]'
                  }`}
                  style={active ? { background: 'linear-gradient(135deg, #00B4D8, #0062E6)' } : undefined}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateGroupModal}
              className="kairo-btn-secondary text-xs py-2 px-3 flex-1 sm:flex-initial"
            >
              <Users className="w-3.5 h-3.5 text-[#0062E6]" /> Create Group (5+ / 10+)
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkFeeForm((p) => ({
                  ...p,
                  scope: selectedIds.length ? 'selected' : batchFilter ? 'batch' : 'selected',
                  batch_id: batchFilter || data.batches?.[0]?.id?.toString() || '',
                }));
                setBulkFeeOpen(true);
              }}
              className="kairo-btn-secondary text-xs py-2 px-3 flex-1 sm:flex-initial"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0062E6]" /> Bulk Set Fee
            </button>
            <button
              type="button"
              onClick={() => {
                setBulkPayForm((p) => ({
                  ...p,
                  scope: selectedIds.length ? 'selected' : batchFilter ? 'batch' : 'selected',
                  batch_id: batchFilter || data.batches?.[0]?.id?.toString() || '',
                }));
                setBulkPayOpen(true);
              }}
              className="kairo-btn-primary text-xs py-2 px-3.5 w-full sm:w-auto"
            >
              <Plus className="w-3.5 h-3.5" /> Bulk Record ₹500 Token
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={
                activeTab === 'students'
                  ? 'Search name, mobile, college...'
                  : 'Search group name or member...'
              }
              className="kairo-input pl-9 pr-8 w-full"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475D7D]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="w-full sm:w-52">
            <CustomSelect
              compact
              searchable={(data.batches || []).length > 6}
              value={batchFilter}
              onChange={setBatchFilter}
              options={[
                { value: '', label: `All Internships (${(data.students || []).length})` },
                ...(data.batches || []).map((b) => ({
                  value: String(b.id),
                  label: `${b.name} (${b.student_count || 0})`,
                })),
              ]}
            />
          </div>

          {activeTab === 'students' && (
            <>
              <div className="w-full sm:w-52">
                <CustomSelect
                  compact
                  searchable
                  value={collegeFilter}
                  onChange={setCollegeFilter}
                  options={[
                    { value: '', label: `All Colleges (${collegeStats.length})` },
                    ...collegeStats.map((c) => ({
                      value: c.name,
                      label: `${c.name} (${c.count})`,
                    })),
                  ]}
                />
              </div>
              <div className="w-full sm:w-48">
                <CustomSelect
                  compact
                  value={groupFilter}
                  onChange={setGroupFilter}
                  options={[
                    { value: '', label: 'All Groups / Individual' },
                    { value: 'INGROUP', label: 'Only Group Offer Students' },
                    { value: 'NOGROUP', label: 'Only Non-Group Students' },
                    ...(data.feeGroups || []).map((g) => ({
                      value: String(g.id),
                      label: `${g.name} (${g.tier_label})`,
                    })),
                  ]}
                />
              </div>
              <div className="w-full sm:w-40">
                <CustomSelect
                  compact
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: '', label: 'All Fee Statuses' },
                    { value: 'Free', label: 'Free / Exempt' },
                    { value: 'Paid', label: 'Paid' },
                    { value: 'Partial', label: 'Partial / Advance' },
                    { value: 'Unpaid', label: 'Unpaid' },
                    { value: 'Not Set', label: 'Fee Not Set' },
                  ]}
                />
              </div>
              <div className="w-full sm:w-36">
                <CustomSelect
                  compact
                  value={modeFilter}
                  onChange={setModeFilter}
                  options={[
                    { value: '', label: 'All Modes' },
                    ...PAYMENT_MODES.map((mName) => ({ value: mName, label: mName })),
                  ]}
                />
              </div>
              <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
                <input
                  type="date"
                  className="kairo-input w-full sm:w-auto text-xs"
                  title="Payment From Date"
                  value={fromDateFilter}
                  onChange={(e) => setFromDateFilter(e.target.value)}
                />
                <input
                  type="date"
                  className="kairo-input w-full sm:w-auto text-xs"
                  title="Payment To Date"
                  value={toDateFilter}
                  onChange={(e) => setToDateFilter(e.target.value)}
                />
              </div>
            </>
          )}

          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                setBatchFilter('');
                setCollegeFilter('');
                setGroupFilter('');
                setStatusFilter('');
                setModeFilter('');
                setFromDateFilter('');
                setToDateFilter('');
              }}
              className="text-xs font-bold text-[#0062E6] hover:underline px-2 py-1"
            >
              Reset Filters
            </button>
          )}

          {activeTab === 'students' && selectedIds.length > 0 && (
            <span className="text-xs font-bold text-[#0062E6] bg-[#EFF6FF] px-3 py-1.5 rounded-xl border border-blue-200">
              {selectedIds.length} Selected{' '}
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="ml-1.5 text-red-500 hover:underline"
              >
                Clear
              </button>
            </span>
          )}
        </div>

        {/* Tab 1: Student Fee Ledger (Click any student to open THAT student's payment history & receipts) */}
        {activeTab === 'students' && (
          <>
            {/* Mobile Responsive Student Fee Cards */}
            <div className="md:hidden space-y-3">
              {stuPag.pagedItems.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#475D7D]">
                  No students match your search or selected filters.
                </p>
              ) : (
                stuPag.pagedItems.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setHistoryStudentId(s.id)}
                    className="p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-2.5 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          className="mt-1 shrink-0"
                          checked={selectedIds.includes(s.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleSelect(s.id)}
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#0062E6] truncate">{s.name}</p>
                          <p className="text-[11px] text-[#475D7D] truncate">{s.mobile} • {s.batch_name}</p>
                          {s.fee_group_name && (
                            <span className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                              <Users className="w-2.5 h-2.5" /> {s.fee_group_name}
                            </span>
                          )}
                        </div>
                      </div>
                      <FeeStatusPill status={s.fee_status} />
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-white border border-blue-600/10 text-center text-xs">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[#475D7D]">Payable</p>
                        <p className="font-extrabold text-[#07152E]">{s.is_free ? 'FREE' : fmtMoney(s.total_fee)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[#475D7D]">Paid</p>
                        <p className="font-extrabold text-emerald-600">{fmtMoney(s.paid_amount)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-[#475D7D]">Remaining</p>
                        <p className={`font-extrabold ${s.remaining_amount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                          {fmtMoney(s.remaining_amount)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
                      {!s.is_free && (
                        <button
                          type="button"
                          onClick={() => openRecordPayment(s)}
                          className="flex-1 py-2 rounded-xl bg-[#0062E6] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Pay
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openStudentFeeEditor(s)}
                        className="flex-1 py-2 rounded-xl bg-white border border-blue-600/15 text-[#07152E] text-xs font-bold inline-flex items-center justify-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit Fee
                      </button>
                      <button
                        type="button"
                        onClick={() => setHistoryStudentId(s.id)}
                        className="p-2 rounded-xl bg-white border border-blue-600/15 text-[#0062E6]"
                        title="Receipts"
                      >
                        <Receipt className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                    <th className="py-3 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredStudents.length > 0 &&
                          filteredStudents.every((s) => selectedIds.includes(s.id))
                        }
                        onChange={selectAllFiltered}
                        aria-label="Select all filtered students"
                      />
                    </th>
                    <th className="py-3 pr-3 w-8">#</th>
                    <th className="py-3 pr-4">Student &amp; Group</th>
                    <th className="py-3 pr-4">Internship / Domain</th>
                    <th className="py-3 pr-4">Program / Offer Fee</th>
                    <th className="py-3 pr-4">Paid</th>
                    <th className="py-3 pr-4">Remaining</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stuPag.pagedItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-sm text-[#475D7D]">
                        No students match your search or selected filters.
                      </td>
                    </tr>
                  ) : (
                    stuPag.pagedItems.map((s, idx) => (
                      <tr
                        key={s.id}
                        onClick={() => setHistoryStudentId(s.id)}
                        className="hover:bg-[#F4F8FD] cursor-pointer"
                      >
                        <td className="py-3 pr-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s.id)}
                            onChange={() => toggleSelect(s.id)}
                            aria-label={`Select ${s.name}`}
                          />
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#475D7D]">
                          {(stuPag.page - 1) * stuPag.pageSize + idx + 1}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-[#0062E6] hover:underline">{s.name}</p>
                            {s.fee_group_name && (
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setGroupFilter(String(s.fee_group_id));
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold hover:bg-indigo-100"
                                title={`Filter by group: ${s.fee_group_name} (${s.fee_group_tier})`}
                              >
                                <Users className="w-2.5 h-2.5" />
                                {s.fee_group_name}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#475D7D]">
                            {s.mobile} • {s.email}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-semibold text-[#07152E]">{s.batch_name}</p>
                          <p className="text-[#475D7D]">{s.domain_name}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <div className="flex items-center gap-1.5">
                            {s.is_free ? (
                              <span className="font-extrabold text-teal-700">FREE (₹0)</span>
                            ) : (
                              <span>
                                {s.original_fee > s.total_fee && (
                                  <span className="line-through text-slate-400 mr-1.5">
                                    {fmtMoney(s.original_fee)}
                                  </span>
                                )}
                                <span className="font-bold text-[#07152E]">
                                  {fmtMoney(s.total_fee)}
                                </span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openStudentFeeEditor(s);
                              }}
                              className="p-1 rounded bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                              title="Edit Student Fee / Mark Free"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[10px] text-[#475D7D]">
                            {s.is_free
                              ? s.fee_note || 'Fee Exempt / Free'
                              : s.fee_group_tier
                              ? s.fee_group_tier
                              : s.is_custom_fee
                              ? s.fee_note || 'Custom Fee'
                              : 'Internship Default'}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-bold text-emerald-600">{fmtMoney(s.paid_amount)}</p>
                          {s.installment_count > 0 && (
                            <p className="text-[10px] text-[#475D7D]">
                              {s.installment_count} {s.installment_count === 1 ? 'Step' : 'Steps'}
                            </p>
                          )}
                        </td>
                        <td
                          className={`py-3 pr-4 font-bold text-xs ${
                            s.remaining_amount > 0 ? 'text-red-600' : 'text-emerald-600'
                          }`}
                        >
                          {fmtMoney(s.remaining_amount)}
                        </td>
                        <td className="py-3 pr-4">
                          <FeeStatusPill status={s.fee_status} />
                        </td>
                        <td className="py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            {!s.is_free && (
                              <button
                                type="button"
                                onClick={() => openRecordPayment(s)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#0062E6] text-white text-xs font-bold hover:bg-[#0052C2] inline-flex items-center gap-1"
                                title="Record Installment / Token Payment"
                              >
                                <Plus className="w-3.5 h-3.5" /> Pay
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setHistoryStudentId(s.id)}
                              className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                              title="View Student Payment History & Receipts"
                            >
                              <Receipt className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openPdfPreview({
                                  title: `Fee Statement — ${s.name}`,
                                  subtitle: `${s.batch_name} • Total Paid ${fmtMoney(s.paid_amount)}`,
                                  endpoint: `/fees/students/${s.id}/statement`,
                                  filename: `${s.name.replace(/\s+/g, '_')}_Fee_Statement.pdf`,
                                })
                              }
                              className="p-1.5 rounded-lg bg-slate-100 text-[#07152E] hover:bg-slate-200"
                              title="Fee Statement PDF"
                            >
                              <FileSpreadsheet className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={stuPag.page}
              totalPages={stuPag.totalPages}
              totalItems={stuPag.totalItems}
              pageSize={stuPag.pageSize}
              onPageChange={stuPag.setPage}
              onPageSizeChange={stuPag.setPageSize}
            />
          </>
        )}

        {/* Tab 2: Fee Groups (Who is in which 5+ / 10+ Group Offer) */}
        {activeTab === 'groups' && (
          <>
            {filteredGroups.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No Fee Groups created yet"
                description="Group students joining together (5+ or 10+ friends) so you can track who belongs to each group and apply group offer fees."
                action={
                  <button type="button" onClick={openCreateGroupModal} className="kairo-btn-primary text-xs">
                    <Plus className="w-4 h-4" /> Create First Fee Group
                  </button>
                }
              />
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {filteredGroups.map((g) => (
                  <div
                    key={g.id}
                    className="p-4 sm:p-5 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-display font-bold text-base text-[#07152E]">
                              {g.name}
                            </h4>
                            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                              {g.tier_label}
                            </span>
                          </div>
                          <p className="text-xs text-[#475D7D] mt-0.5">
                            {g.batch_name || 'Mixed / Any Internship'} •{' '}
                            <strong className="text-[#07152E]">{g.member_count} Members</strong>
                          </p>
                        </div>
                        <div className="text-right">
                          {g.original_fee > g.offer_fee && (
                            <span className="text-xs line-through text-slate-400 mr-1.5">
                              {fmtMoney(g.original_fee)}
                            </span>
                          )}
                          <span className="text-base font-extrabold text-[#0062E6]">
                            {fmtMoney(g.offer_fee)}
                          </span>
                          <p className="text-[10px] text-[#475D7D]">per student</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-white border border-blue-600/10 text-xs">
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#475D7D]">Group Total</p>
                          <p className="font-extrabold text-[#07152E]">{fmtMoney(g.total_payable)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#475D7D]">Collected</p>
                          <p className="font-extrabold text-emerald-600">{fmtMoney(g.total_paid)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold uppercase text-[#475D7D]">Remaining</p>
                          <p className="font-extrabold text-red-600">{fmtMoney(g.total_remaining)}</p>
                        </div>
                      </div>

                      {/* Member List (Click any member to open their Fee Ledger & Receipts) */}
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#475D7D] mb-1.5">
                          Group Members (Click to open payments &amp; receipts)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(g.members || []).map((mem) => (
                            <button
                              key={mem.id}
                              type="button"
                              onClick={() => setHistoryStudentId(mem.id)}
                              className="px-2.5 py-1 rounded-lg bg-white border border-blue-600/15 hover:border-[#0062E6] text-xs flex items-center gap-1.5 transition-colors"
                            >
                              <span className="font-bold text-[#07152E]">{mem.name}</span>
                              <span
                                className={`text-[10px] font-bold ${
                                  mem.remaining_amount <= 0 ? 'text-emerald-600' : 'text-amber-600'
                                }`}
                              >
                                ({fmtMoney(mem.paid_amount)}/{fmtMoney(mem.total_fee)})
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-blue-600/10">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedIds((g.members || []).map((x) => x.id));
                            setBulkPayForm((p) => ({ ...p, scope: 'selected' }));
                            setBulkPayOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#0062E6] text-white text-xs font-bold hover:bg-[#0052C2] inline-flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Bulk Pay Group
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditGroupModal(g)}
                          className="kairo-btn-secondary text-xs py-1.5 px-3"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit Group &amp; Members
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(g)}
                        className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                        title="Dissolve Fee Group"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Modal 1: Internship Default Fee & Offer Price */}
      <Modal
        open={Boolean(batchFeeModal)}
        onClose={() => setBatchFeeModal(null)}
        title={`Internship Fee: ${batchFeeModal?.name || ''}`}
        subtitle="Set Original Program Fee (MRP) and Offer / Final Payable Fee"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveBatchFee} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Program Fee / MRP (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="kairo-input"
                placeholder="e.g. 5000"
                value={batchFeeForm.original_fee}
                onChange={(e) => setBatchFeeForm({ ...batchFeeForm, original_fee: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Offer / Payable Fee (₹) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                className="kairo-input"
                placeholder="e.g. 2999"
                value={batchFeeForm.offer_fee}
                onChange={(e) => setBatchFeeForm({ ...batchFeeForm, offer_fee: e.target.value })}
              />
            </div>
          </div>
          <DiscountBadge originalFee={batchFeeForm.original_fee} payableFee={batchFeeForm.offer_fee} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBatchFeeModal(null)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingBatchFee} className="kairo-btn-primary">
              {savingBatchFee ? 'Saving...' : 'Save Internship Fee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Create / Edit Fee Group (5+ / 10+ Students Offer Groups) */}
      <Modal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        title={editingGroup ? `Edit Fee Group: ${editingGroup.name}` : 'Create Student Fee Group (5+ / 10+ Offer)'}
        subtitle="Track who belongs together in a group and automatically apply 5+ or 10+ group discount rates"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveGroup} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Group Name / Identifier *</label>
              <input
                type="text"
                required
                placeholder="e.g. COEP Friends Group A"
                className="kairo-input"
                value={groupForm.name}
                onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Internship Filter (Optional)</label>
              <select
                className="kairo-input"
                value={groupForm.batch_id}
                onChange={(e) => setGroupForm({ ...groupForm, batch_id: e.target.value })}
              >
                <option value="">All / Mixed Internships</option>
                {(data.batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="kairo-label mb-0">Group Tier Presets</p>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                  groupMemberIds.length >= 10
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : groupMemberIds.length >= 5
                    ? 'bg-blue-50 text-[#0062E6] border border-blue-200'
                    : 'bg-slate-100 text-[#475D7D]'
                }`}
              >
                {groupMemberIds.length} Selected{' '}
                {groupMemberIds.length >= 10
                  ? '→ Eligible for 10+ Group Tier'
                  : groupMemberIds.length >= 5
                  ? '→ Eligible for 5+ Group Tier'
                  : ''}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {GROUP_TIER_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() =>
                    setGroupForm((p) => ({
                      ...p,
                      tier_label: preset.tier_label,
                      original_fee: preset.mrp,
                      offer_fee: preset.pay,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#0062E6] border border-blue-200 text-xs font-bold transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="kairo-label">Group Tier Label *</label>
              <input
                type="text"
                required
                className="kairo-input"
                placeholder="e.g. 5+ Students Group"
                value={groupForm.tier_label}
                onChange={(e) => setGroupForm({ ...groupForm, tier_label: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Program MRP (₹)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="kairo-input"
                value={groupForm.original_fee}
                onChange={(e) => setGroupForm({ ...groupForm, original_fee: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Group Offer Fee (₹) *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                className="kairo-input"
                value={groupForm.offer_fee}
                onChange={(e) => setGroupForm({ ...groupForm, offer_fee: e.target.value })}
              />
            </div>
          </div>

          <DiscountBadge originalFee={groupForm.original_fee} payableFee={groupForm.offer_fee} />

          <ModalStudentPicker
            students={data.students || []}
            batches={data.batches || []}
            selectedIds={groupMemberIds}
            setSelectedIds={setGroupMemberIds}
            initialBatchId={groupForm.batch_id}
          />

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setGroupModalOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingGroup} className="kairo-btn-primary">
              {savingGroup ? 'Saving...' : editingGroup ? 'Update Fee Group' : 'Create Fee Group'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Bulk Set Fees (Internship-Filtered Picker & Tiers) */}
      <Modal
        open={bulkFeeOpen}
        onClose={() => setBulkFeeOpen(false)}
        title="Bulk Set Fee Structure"
        subtitle="Filter students by Internship or pick individually to apply MRP / Offer / ₹500 Only / Free"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleBulkSetFees} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Apply To *</label>
              <select
                className="kairo-input"
                value={bulkFeeForm.scope}
                onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, scope: e.target.value })}
              >
                <option value="selected">Pick Specific Students ({selectedIds.length} Selected)</option>
                <option value="batch">Entire Internship</option>
                <option value="all">All Students</option>
              </select>
            </div>
            {bulkFeeForm.scope === 'batch' && (
              <div>
                <label className="kairo-label">Choose Internship *</label>
                <select
                  className="kairo-input"
                  value={bulkFeeForm.batch_id}
                  onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, batch_id: e.target.value })}
                >
                  {(data.batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {bulkFeeForm.scope === 'selected' && (
            <ModalStudentPicker
              students={data.students || []}
              batches={data.batches || []}
              selectedIds={selectedIds}
              setSelectedIds={setSelectedIds}
              initialBatchId={batchFilter}
            />
          )}

          <div className="space-y-1.5">
            <p className="kairo-label mb-0">Quick Fee Plans</p>
            <div className="flex flex-wrap gap-1.5">
              {FEE_PLAN_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() =>
                    setBulkFeeForm((p) => ({
                      ...p,
                      original_fee: preset.mrp,
                      offer_fee: preset.pay,
                      is_free: preset.isFree,
                      fee_note: preset.note,
                    }))
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#0062E6] border border-blue-200 text-xs font-bold transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold text-teal-800 bg-teal-50 p-3 rounded-xl border border-teal-200">
            <input
              type="checkbox"
              checked={bulkFeeForm.is_free}
              onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, is_free: e.target.checked })}
            />
            Mark selected students as Free / 100% Fee Exempt (₹0)
          </label>

          {!bulkFeeForm.is_free && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="kairo-label">Program Fee / MRP (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="kairo-input"
                  value={bulkFeeForm.original_fee}
                  onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, original_fee: e.target.value })}
                />
              </div>
              <div>
                <label className="kairo-label">Offer / Payable Fee (₹) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  className="kairo-input"
                  value={bulkFeeForm.offer_fee}
                  onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, offer_fee: e.target.value })}
                />
              </div>
            </div>
          )}

          <DiscountBadge
            originalFee={bulkFeeForm.original_fee}
            payableFee={bulkFeeForm.is_free ? 0 : bulkFeeForm.offer_fee}
          />

          <div className="grid sm:grid-cols-2 gap-3 items-center">
            <div>
              <label className="kairo-label">Plan Tag (Optional)</label>
              <input
                type="text"
                className="kairo-input"
                placeholder="e.g. Offer Fee, ₹500 Fee Plan"
                value={bulkFeeForm.fee_note}
                onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, fee_note: e.target.value })}
              />
            </div>
            {!bulkFeeForm.is_free && (
              <label className="flex items-center gap-2 text-xs font-semibold text-[#475D7D] pt-4">
                <input
                  type="checkbox"
                  checked={bulkFeeForm.skip_free}
                  onChange={(e) => setBulkFeeForm({ ...bulkFeeForm, skip_free: e.target.checked })}
                />
                Skip students already marked Free
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setBulkFeeOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingBulkFee} className="kairo-btn-primary">
              {savingBulkFee ? 'Applying...' : 'Apply Fee Structure'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 4: Bulk Record Advance / Token (Internship-Filtered Picker) */}
      <Modal
        open={bulkPayOpen}
        onClose={() => setBulkPayOpen(false)}
        title="Bulk Record Advance / Token Payment"
        subtitle="Filter by Internship or pick students to record ₹500 or any installment"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleBulkRecordPayment} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Apply To *</label>
              <select
                className="kairo-input"
                value={bulkPayForm.scope}
                onChange={(e) => setBulkPayForm({ ...bulkPayForm, scope: e.target.value })}
              >
                <option value="selected">Pick Specific Students ({selectedIds.length} Selected)</option>
                <option value="batch">Entire Internship</option>
                <option value="all">All Eligible Students</option>
              </select>
            </div>
            {bulkPayForm.scope === 'batch' && (
              <div>
                <label className="kairo-label">Choose Internship *</label>
                <select
                  className="kairo-input"
                  value={bulkPayForm.batch_id}
                  onChange={(e) => setBulkPayForm({ ...bulkPayForm, batch_id: e.target.value })}
                >
                  {(data.batches || []).map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {bulkPayForm.scope === 'selected' && (
            <ModalStudentPicker
              students={data.students || []}
              batches={data.batches || []}
              selectedIds={selectedIds}
              setSelectedIds={setSelectedIds}
              initialBatchId={batchFilter}
            />
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="kairo-label">Amount Per Student (₹) *</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                className="kairo-input"
                value={bulkPayForm.amount}
                onChange={(e) => setBulkPayForm({ ...bulkPayForm, amount: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Payment Date *</label>
              <input
                type="date"
                required
                className="kairo-input"
                value={bulkPayForm.payment_date}
                onChange={(e) => setBulkPayForm({ ...bulkPayForm, payment_date: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Step / Label *</label>
              <input
                type="text"
                required
                className="kairo-input"
                value={bulkPayForm.installment_label}
                onChange={(e) => setBulkPayForm({ ...bulkPayForm, installment_label: e.target.value })}
              />
            </div>
            <div>
              <label className="kairo-label">Payment Mode *</label>
              <select
                className="kairo-input"
                value={bulkPayForm.payment_mode}
                onChange={(e) => setBulkPayForm({ ...bulkPayForm, payment_mode: e.target.value })}
              >
                {PAYMENT_MODES.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/10 text-xs">
            <label className="flex items-center gap-2 font-semibold text-[#07152E]">
              <input
                type="checkbox"
                checked={bulkPayForm.skip_if_has_payments}
                onChange={(e) =>
                  setBulkPayForm({ ...bulkPayForm, skip_if_has_payments: e.target.checked })
                }
              />
              Skip students who already have a recorded payment (prevents duplicates)
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#07152E]">
              <input
                type="checkbox"
                checked={bulkPayForm.skip_if_free}
                onChange={(e) => setBulkPayForm({ ...bulkPayForm, skip_if_free: e.target.checked })}
              />
              Skip students marked Free / Fee Exempt
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setBulkPayOpen(false)} className="kairo-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingBulkPay} className="kairo-btn-primary">
              {savingBulkPay ? 'Recording...' : `Record ₹${bulkPayForm.amount || 500} Payment`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 5 (Base Layer z-50): Individual Student Payment History & Receipts */}
      <Modal
        open={Boolean(historyStudent)}
        onClose={() => setHistoryStudentId(null)}
        title={`Fee Ledger & Payment History: ${historyStudent?.name || ''}`}
        subtitle={
          historyStudent
            ? `${historyStudent.batch_name} • ${historyStudent.email} • ${historyStudent.mobile}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {historyStudent && (
          <div className="space-y-5">
            {historyStudent.fee_group_name && (
              <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  Fee Group: {historyStudent.fee_group_name} ({historyStudent.fee_group_tier})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const g = (data.feeGroups || []).find(
                      (x) => Number(x.id) === Number(historyStudent.fee_group_id)
                    );
                    if (g) openEditGroupModal(g);
                  }}
                  className="text-xs font-extrabold underline hover:text-indigo-950"
                >
                  View / Edit Group Members
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Payable Fee</p>
                {historyStudent.is_free ? (
                  <p className="text-base font-extrabold text-teal-700 mt-0.5">FREE (₹0)</p>
                ) : (
                  <p className="text-base font-extrabold text-[#07152E] mt-0.5">
                    {historyStudent.original_fee > historyStudent.total_fee && (
                      <span className="text-xs line-through text-slate-400 mr-1.5">
                        {fmtMoney(historyStudent.original_fee)}
                      </span>
                    )}
                    {fmtMoney(historyStudent.total_fee)}
                  </p>
                )}
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Total Paid</p>
                <p className="text-base font-extrabold text-emerald-600 mt-0.5">
                  {fmtMoney(historyStudent.paid_amount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Remaining</p>
                <p
                  className={`text-base font-extrabold mt-0.5 ${
                    historyStudent.remaining_amount > 0 ? 'text-red-600' : 'text-emerald-600'
                  }`}
                >
                  {fmtMoney(historyStudent.remaining_amount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Status</p>
                <div className="mt-1">
                  <FeeStatusPill status={historyStudent.fee_status} />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {!historyStudent.is_free && (
                  <button
                    type="button"
                    onClick={() => openRecordPayment(historyStudent)}
                    className="kairo-btn-primary text-xs py-2 px-3.5"
                  >
                    <Plus className="w-3.5 h-3.5" /> Record Installment
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openStudentFeeEditor(historyStudent)}
                  className="kairo-btn-secondary text-xs py-2 px-3.5"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit Fee / Free Status
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openPdfPreview({
                      title: `Fee Statement — ${historyStudent.name}`,
                      subtitle: `${historyStudent.batch_name} • ${historyStudent.installment_count} Payments`,
                      endpoint: `/fees/students/${historyStudent.id}/statement`,
                      filename: `${historyStudent.name.replace(/\s+/g, '_')}_Fee_Statement.pdf`,
                    })
                  }
                  className="kairo-btn-secondary text-xs py-2 px-3.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#0062E6]" /> Statement PDF
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-display font-bold uppercase tracking-wider text-[#475D7D]">
                Payment History ({(historyStudent.payments || []).length})
              </h4>

              {(historyStudent.payments || []).length === 0 ? (
                <EmptyState
                  icon={CreditCard}
                  title={
                    historyStudent.is_free
                      ? 'Student is marked Free / 100% Fee Exempt'
                      : 'No payments recorded for this student yet'
                  }
                />
              ) : (
                <div className="space-y-2.5">
                  {historyStudent.payments.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-white border border-blue-600/15 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#0062E6]">
                            {p.receipt_no}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#07152E] text-[11px] font-bold">
                            {p.installment_label}
                          </span>
                          <span className="text-xs font-semibold text-[#475D7D]">
                            {p.payment_date}
                          </span>
                        </div>
                        <p className="text-xs text-[#475D7D] mt-1">
                          Mode: <strong className="text-[#07152E]">{p.payment_mode}</strong>
                          {p.transaction_ref ? ` • Ref: ${p.transaction_ref}` : ''}
                          {p.notes ? ` • ${p.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-emerald-600 mr-1">
                          {fmtMoney(p.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openPdfPreview({
                              title: `Fee Receipt — ${p.receipt_no}`,
                              subtitle: `${historyStudent.name} • ${p.installment_label}`,
                              endpoint: `/fees/payments/${p.id}/receipt`,
                              filename: `${historyStudent.name.replace(/\s+/g, '_')}_${p.receipt_no.replace(/[^\w-]+/g, '_')}.pdf`,
                            })
                          }
                          className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                          title="Preview Receipt"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadFile(
                              `/fees/payments/${p.id}/receipt?format=pdf`,
                              `${historyStudent.name.replace(/\s+/g, '_')}_${p.receipt_no.replace(/[^\w-]+/g, '_')}.pdf`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#0062E6] text-white text-xs font-bold hover:bg-[#0052C2] inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" /> Receipt PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(p)}
                          className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                          title="Delete Entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 6 (Stacked z-[60]): Individual Student Fee / Free Exempt */}
      <Modal
        open={Boolean(studentFeeModal)}
        onClose={() => setStudentFeeModal(null)}
        title={`Student Fee Settings: ${studentFeeModal?.name || ''}`}
        subtitle={`${studentFeeModal?.batch_name || ''} • Internship Default: ${fmtMoney(
          studentFeeModal?.batch_default_fee
        )}`}
        maxWidth="max-w-lg"
        zIndexClass="z-[60]"
      >
        {studentFeeModal && (() => {
          const previewPayable =
            studentFeeForm.mode === 'free'
              ? 0
              : studentFeeForm.mode === 'default'
              ? Number(studentFeeModal.batch_default_fee || 0)
              : studentFeeForm.mode === 'only500'
              ? 500
              : Number(studentFeeForm.custom_fee || 0);
          const previewPaid = Number(studentFeeModal.paid_amount || 0);
          const previewRemaining = Math.max(previewPayable - previewPaid, 0);
          const previewStatus =
            studentFeeForm.mode === 'free'
              ? 'Free'
              : previewPayable <= 0
              ? 'Not Set'
              : previewRemaining === 0
              ? 'Paid'
              : previewPaid > 0
              ? 'Partial'
              : 'Unpaid';

          const selectMode = (modeKey) => {
            if (modeKey === 'default') {
              setStudentFeeForm({
                mode: 'default',
                is_free: false,
                custom_original_fee: '',
                custom_fee: String(studentFeeModal.batch_default_fee || ''),
                fee_note: '',
              });
            } else if (modeKey === 'only500') {
              setStudentFeeForm({
                mode: 'only500',
                is_free: false,
                custom_original_fee: '500',
                custom_fee: '500',
                fee_note: '₹500 Fee Plan',
              });
            } else if (modeKey === 'free') {
              setStudentFeeForm({
                mode: 'free',
                is_free: true,
                custom_original_fee: '',
                custom_fee: '0',
                fee_note: 'Free / Scholarship',
              });
            } else {
              const currentCustom =
                studentFeeForm.custom_fee && Number(studentFeeForm.custom_fee) > 0
                  ? studentFeeForm.custom_fee
                  : String(studentFeeModal.batch_default_fee || '');
              setStudentFeeForm({
                mode: 'custom',
                is_free: false,
                custom_original_fee: currentCustom,
                custom_fee: currentCustom,
                fee_note: studentFeeForm.fee_note && studentFeeForm.fee_note !== 'Free / Scholarship'
                  ? studentFeeForm.fee_note
                  : 'Custom Fee',
              });
            }
          };

          return (
            <form onSubmit={(e) => handleSaveStudentFee(e, false)} className="space-y-4">
              {/* 4-Card Clear Fee Mode Selector */}
              <div className="space-y-1.5">
                <p className="kairo-label mb-0">1. Choose Fee Plan for This Student</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      key: 'default',
                      title: 'Internship Default',
                      desc: fmtMoney(studentFeeModal.batch_default_fee),
                    },
                    {
                      key: 'only500',
                      title: '₹500 Only Plan',
                      desc: 'Final Fee = ₹500',
                    },
                    {
                      key: 'custom',
                      title: 'Custom / Offer Fee',
                      desc: 'Set any custom amount',
                    },
                    {
                      key: 'free',
                      title: 'Free / Exempt',
                      desc: '₹0 Payable (Free)',
                    },
                  ].map((opt) => {
                    const active = studentFeeForm.mode === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => selectMode(opt.key)}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active
                            ? 'bg-[#EFF6FF] border-[#0062E6] ring-2 ring-[#0062E6]/20'
                            : 'bg-white border-blue-600/15 hover:bg-[#F4F8FD]'
                        }`}
                      >
                        <p className={`text-xs font-extrabold ${active ? 'text-[#0062E6]' : 'text-[#07152E]'}`}>
                          {opt.title}
                        </p>
                        <p className="text-[11px] text-[#475D7D] mt-0.5">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {studentFeeForm.mode === 'custom' && (
                <>
                  <div className="space-y-1.5">
                    <p className="kairo-label mb-0">Quick Offer Presets</p>
                    <div className="flex flex-wrap gap-1.5">
                      {FEE_PLAN_PRESETS.filter((p) => !p.isFree && p.key !== 'token500').map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() =>
                            setStudentFeeForm((p) => ({
                              ...p,
                              mode: 'custom',
                              is_free: false,
                              custom_original_fee: preset.mrp,
                              custom_fee: preset.pay,
                              fee_note: preset.note,
                            }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#0062E6] border border-blue-200 text-[11px] font-bold"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="kairo-label">Offer / Payable Fee (₹) *</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        className="kairo-input"
                        placeholder="e.g. 500 or 2000"
                        value={studentFeeForm.custom_fee}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStudentFeeForm((p) => ({
                            ...p,
                            custom_fee: val,
                            custom_original_fee:
                              p.custom_original_fee && Number(p.custom_original_fee) > Number(val || 0)
                                ? p.custom_original_fee
                                : val,
                          }));
                        }}
                      />
                    </div>
                    <div>
                      <label className="kairo-label">Original MRP (Optional ₹)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        className="kairo-input"
                        placeholder="Leave equal for no strikethrough"
                        value={studentFeeForm.custom_original_fee}
                        onChange={(e) =>
                          setStudentFeeForm({ ...studentFeeForm, custom_original_fee: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <DiscountBadge
                    originalFee={studentFeeForm.custom_original_fee}
                    payableFee={studentFeeForm.custom_fee}
                  />
                </>
              )}

              <div>
                <label className="kairo-label">Plan Note / Label (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. ₹500 Fee Plan, Early Bird Offer, Free"
                  className="kairo-input"
                  value={studentFeeForm.fee_note}
                  onChange={(e) => setStudentFeeForm({ ...studentFeeForm, fee_note: e.target.value })}
                />
              </div>

              {/* Live Calculation Preview */}
              <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/15 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#475D7D] uppercase tracking-wider">Live Ledger Preview</span>
                  <FeeStatusPill status={previewStatus} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center pt-1">
                  <div className="p-2 rounded-lg bg-white border border-blue-600/10">
                    <p className="text-[10px] font-bold text-[#475D7D] uppercase">Payable</p>
                    <p className="text-sm font-extrabold text-[#07152E]">{fmtMoney(previewPayable)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-blue-600/10">
                    <p className="text-[10px] font-bold text-[#475D7D] uppercase">Already Paid</p>
                    <p className="text-sm font-extrabold text-emerald-600">{fmtMoney(previewPaid)}</p>
                  </div>
                  <div className="p-2 rounded-lg bg-white border border-blue-600/10">
                    <p className="text-[10px] font-bold text-[#475D7D] uppercase">Remaining</p>
                    <p
                      className={`text-sm font-extrabold ${
                        previewRemaining > 0 ? 'text-red-600' : 'text-emerald-600'
                      }`}
                    >
                      {fmtMoney(previewRemaining)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleSaveStudentFee(null, true)}
                  disabled={savingStudentFee}
                  className="text-xs font-bold text-[#0062E6] hover:underline"
                >
                  Reset to Internship Default
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStudentFeeModal(null)}
                    className="kairo-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingStudentFee} className="kairo-btn-primary">
                    {savingStudentFee ? 'Saving...' : 'Save Student Fee'}
                  </button>
                </div>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Modal 7 (Stacked z-[60]): Single Record Payment */}
      <Modal
        open={Boolean(payModalStudent)}
        onClose={() => setPayModalStudent(null)}
        title={`Record Payment: ${payModalStudent?.name || ''}`}
        subtitle={`${payModalStudent?.batch_name || ''} • ${payModalStudent?.mobile || ''}`}
        maxWidth="max-w-lg"
        zIndexClass="z-[60]"
      >
        {payModalStudent && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/15 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Payable Fee</p>
                <p className="font-extrabold text-[#07152E] text-sm mt-0.5">
                  {fmtMoney(payModalStudent.total_fee)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Already Paid</p>
                <p className="font-extrabold text-emerald-600 text-sm mt-0.5">
                  {fmtMoney(payModalStudent.paid_amount)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Remaining</p>
                <p className="font-extrabold text-red-600 text-sm mt-0.5">
                  {fmtMoney(payModalStudent.remaining_amount)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_LABELS.map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setPayForm((p) => ({ ...p, installment_label: lbl }))}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
                    payForm.installment_label === lbl
                      ? 'bg-[#0062E6] text-white border-[#0062E6]'
                      : 'bg-white text-[#475D7D] border-blue-600/15 hover:bg-[#EFF6FF]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="kairo-label mb-0">Amount Paying Now (₹) *</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPayForm((p) => ({ ...p, amount: '500' }))}
                      className="text-[11px] font-bold text-[#0062E6] hover:underline"
                    >
                      ₹500
                    </button>
                    {payModalStudent.remaining_amount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPayForm((p) => ({ ...p, amount: String(payModalStudent.remaining_amount) }))
                        }
                        className="text-[11px] font-bold text-emerald-600 hover:underline"
                      >
                        Remaining
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  className="kairo-input"
                  placeholder="e.g. 500"
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                />
              </div>

              <div>
                <label className="kairo-label">Payment Date *</label>
                <input
                  type="date"
                  required
                  className="kairo-input"
                  value={payForm.payment_date}
                  onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                />
              </div>

              <div>
                <label className="kairo-label">Installment / Step Label *</label>
                <input
                  type="text"
                  required
                  className="kairo-input"
                  value={payForm.installment_label}
                  onChange={(e) => setPayForm({ ...payForm, installment_label: e.target.value })}
                />
              </div>

              <div>
                <label className="kairo-label">Payment Mode *</label>
                <select
                  className="kairo-input"
                  value={payForm.payment_mode}
                  onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}
                >
                  {PAYMENT_MODES.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="kairo-label">UTR / Transaction Reference (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. UPI Ref / Bank UTR / Cash Voucher No."
                  className="kairo-input"
                  value={payForm.transaction_ref}
                  onChange={(e) => setPayForm({ ...payForm, transaction_ref: e.target.value })}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="kairo-label">Notes / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Token paid at registration"
                  className="kairo-input"
                  value={payForm.notes}
                  onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPayModalStudent(null)}
                className="kairo-btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={savingPayment} className="kairo-btn-primary">
                <CheckCircle2 className="w-4 h-4" />
                {savingPayment ? 'Saving...' : 'Save Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <LetterPreviewModal
        open={preview.open}
        title={preview.title}
        subtitle={preview.subtitle}
        previewUrl={preview.previewUrl}
        loading={preview.loading}
        error={preview.error}
        onClose={() => setPreview((p) => ({ ...p, open: false, previewUrl: '' }))}
        onDownload={() => downloadFile(`${preview.endpoint}?format=pdf`, preview.filename)}
      />
    </div>
  );
}

export function StudentFeesView() {
  const [info, setInfo] = useState({ student: null, payments: [] });
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState({
    open: false,
    title: '',
    subtitle: '',
    previewUrl: '',
    loading: false,
    error: '',
    endpoint: '',
    filename: '',
  });

  useEffect(() => {
    api
      .get('/fees/my')
      .then((res) => setInfo(res.data))
      .catch(() => toast.error('Failed to load fee details'))
      .finally(() => setLoading(false));
  }, []);

  const openPreview = async ({ title, subtitle, endpoint, filename }) => {
    setPreview({
      open: true,
      title,
      subtitle,
      previewUrl: '',
      loading: true,
      error: '',
      endpoint,
      filename,
    });
    try {
      const url = await fetchPdfBlobUrl(`${endpoint}?preview=1`);
      setPreview((p) => ({ ...p, previewUrl: url, loading: false }));
    } catch (err) {
      setPreview((p) => ({
        ...p,
        loading: false,
        error: err.response?.data?.error || 'Could not preview receipt',
      }));
    }
  };

  if (loading) return <LoadingSpinner label="Loading your fee summary & receipts..." />;

  const s = info.student || {};
  const payments = info.payments || [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <PastelMetricTile
          icon={Wallet}
          label="Payable Program Fee"
          value={s.is_free ? 'FREE (₹0)' : fmtMoney(s.total_fee)}
          sublabel={
            !s.is_free && s.original_fee > s.total_fee
              ? `MRP ${fmtMoney(s.original_fee)} • Save ${fmtMoney(s.discount_amount)}`
              : s.fee_group_name
              ? `${s.fee_group_name} (${s.fee_group_tier})`
              : s.fee_note || s.batch_name || 'Assigned Internship'
          }
          tone="blue"
        />
        <PastelMetricTile
          icon={CheckCircle2}
          label="Total Paid"
          value={fmtMoney(s.paid_amount)}
          sublabel={`${payments.length} ${payments.length === 1 ? 'Receipt' : 'Receipts'}`}
          tone="green"
        />
        <PastelMetricTile
          icon={Clock}
          label="Remaining Balance"
          value={fmtMoney(s.remaining_amount)}
          sublabel={`Status: ${s.fee_status || 'Unpaid'}`}
          tone="amber"
        />
        <PastelMetricTile
          icon={Receipt}
          label="Last Payment"
          value={s.last_payment_date || 'None'}
          sublabel={s.domain_name || ''}
          tone="cyan"
        />
      </div>

      <div className="kairo-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-600/10 pb-3">
          <div>
            <h2 className="text-lg font-display font-bold text-[#07152E]">
              My Fee Installments &amp; Official Receipts
            </h2>
            <p className="text-xs text-[#475D7D]">
              View your program fee, group/offer savings, paid steps, remaining balance, and download official KairoEdge PDF receipts
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {s.fee_group_name && (
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                {s.fee_group_name} ({s.fee_group_tier})
              </span>
            )}
            <FeeStatusPill status={s.fee_status || 'Not Set'} />
            {payments.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  openPreview({
                    title: `Fee Statement — ${s.name}`,
                    subtitle: `${s.batch_name} • Total Paid ${fmtMoney(s.paid_amount)}`,
                    endpoint: `/fees/students/${s.id}/statement`,
                    filename: `${(s.name || 'Student').replace(/\s+/g, '_')}_Fee_Statement.pdf`,
                  })
                }
                className="kairo-btn-secondary text-xs py-2 px-3.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0062E6]" /> Full Statement PDF
              </button>
            )}
          </div>
        </div>

        {s.is_free ? (
          <EmptyState
            icon={Gift}
            title="100% Fee Exempt / Free Internship Seat"
            subtitle={s.fee_note || 'No internship fee payment is required for your enrollment.'}
          />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No fee payments recorded yet"
            subtitle="Once KairoEdge Administration records your advance token or installment, your official receipt PDF will appear here."
          />
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-[#0062E6]">
                      {p.receipt_no}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-blue-600/15 text-[11px] font-bold text-[#07152E]">
                      {p.installment_label}
                    </span>
                    <span className="text-xs font-semibold text-[#475D7D]">
                      Paid on {p.payment_date}
                    </span>
                  </div>
                  <p className="text-xs text-[#475D7D]">
                    Mode: <strong className="text-[#07152E]">{p.payment_mode}</strong>
                    {p.transaction_ref ? ` • Ref: ${p.transaction_ref}` : ''}
                    {p.notes ? ` • ${p.notes}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-base font-extrabold text-emerald-600 mr-2">
                    {fmtMoney(p.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      openPreview({
                        title: `Fee Receipt — ${p.receipt_no}`,
                        subtitle: `${p.installment_label} • ${p.payment_date}`,
                        endpoint: `/fees/payments/${p.id}/receipt`,
                        filename: `${(s.name || 'Student').replace(/\s+/g, '_')}_${p.receipt_no.replace(/[^\w-]+/g, '_')}.pdf`,
                      })
                    }
                    className="kairo-btn-secondary text-xs py-2 px-3"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#0062E6]" /> View
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadFile(
                        `/fees/payments/${p.id}/receipt?format=pdf`,
                        `${(s.name || 'Student').replace(/\s+/g, '_')}_${p.receipt_no.replace(/[^\w-]+/g, '_')}.pdf`
                      )
                    }
                    className="kairo-btn-primary text-xs py-2 px-3.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Receipt
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <LetterPreviewModal
        open={preview.open}
        title={preview.title}
        subtitle={preview.subtitle}
        previewUrl={preview.previewUrl}
        loading={preview.loading}
        error={preview.error}
        onClose={() => setPreview((p) => ({ ...p, open: false, previewUrl: '' }))}
        onDownload={() => downloadFile(`${preview.endpoint}?format=pdf`, preview.filename)}
      />
    </div>
  );
}
