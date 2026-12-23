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
  { key: 'grp2000', label: 'Group (5+) ₹5,000 → ₹2,000', mrp: '5000', pay: '2000', isFree: false, note: 'Group Offer (5+ Students)' },
  { key: 'only500', label: '₹500 Only', mrp: '500', pay: '500', isFree: false, note: '₹500 Fee Plan' },
  { key: 'free', label: 'Free (₹0)', mrp: '5000', pay: '0', isFree: true, note: 'Free / Scholarship' },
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

function ModalStudentPicker({ students, selectedIds, setSelectedIds }) {
  const [q, setQ] = useState('');
  const [quickFilter, setQuickFilter] = useState('all');

  const visible = useMemo(() => {
    const clean = q.trim().toLowerCase();
    return (students || []).filter((s) => {
      if (quickFilter === 'unpaid' && s.paid_amount > 0) return false;
      if (quickFilter === 'token500' && Number(s.paid_amount) !== 500) return false;
      if (clean) {
        const hay = [s.name, s.mobile, s.email, s.batch_name, s.college]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(clean)) return false;
      }
      return true;
    });
  }, [students, q, quickFilter]);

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

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-[#475D7D] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder="Search student name, mobile, batch..."
          className="kairo-input pl-8 py-1.5 text-xs bg-white"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
        {visible.length === 0 ? (
          <p className="text-xs text-[#475D7D] text-center py-4">No matching students</p>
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
                    <p className="font-bold text-[#07152E] truncate">{s.name}</p>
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
  const [data, setData] = useState({ metrics: {}, batches: [], students: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('students');

  const [searchText, setSearchText] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedReceiptIds, setSelectedReceiptIds] = useState([]);

  // Internship Fee Modal
  const [batchFeeModal, setBatchFeeModal] = useState(null);
  const [batchFeeForm, setBatchFeeForm] = useState({ original_fee: '', offer_fee: '' });
  const [savingBatchFee, setSavingBatchFee] = useState(false);

  // Student Custom / Free Fee Modal
  const [studentFeeModal, setStudentFeeModal] = useState(null);
  const [studentFeeForm, setStudentFeeForm] = useState({
    is_free: false,
    custom_original_fee: '',
    custom_fee: '',
    fee_note: '',
    clear_payments: false,
  });
  const [savingStudentFee, setSavingStudentFee] = useState(false);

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

  // Student Ledger / History Modal
  const [historyStudentId, setHistoryStudentId] = useState(null);

  // Clear Payment History Confirmation Modal
  const [clearConfirm, setClearConfirm] = useState(null);
  const [clearingPayments, setClearingPayments] = useState(false);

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
    setStudentFeeForm({
      is_free: Boolean(student.is_free),
      custom_original_fee:
        student.custom_original_fee !== null && student.custom_original_fee !== undefined
          ? String(student.custom_original_fee)
          : String(student.original_fee || ''),
      custom_fee:
        student.custom_fee !== null && student.custom_fee !== undefined
          ? String(student.custom_fee)
          : String(student.total_fee || ''),
      fee_note: student.fee_note || '',
      clear_payments: false,
    });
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
    setSavingStudentFee(true);
    try {
      const payload = resetToDefault
        ? { custom_original_fee: null, custom_fee: null, is_free: false, fee_note: null }
        : {
            is_free: studentFeeForm.is_free,
            custom_original_fee:
              studentFeeForm.custom_original_fee === ''
                ? null
                : Number(studentFeeForm.custom_original_fee),
            custom_fee: studentFeeForm.is_free
              ? 0
              : studentFeeForm.custom_fee === ''
              ? null
              : Number(studentFeeForm.custom_fee),
            fee_note: studentFeeForm.fee_note || null,
            clear_payments: studentFeeForm.is_free && studentFeeForm.clear_payments,
          };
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

  const handleBulkSetFees = async (e) => {
    e.preventDefault();
    if (bulkFeeForm.scope === 'selected' && !selectedIds.length) {
      return toast.error('Select at least 1 student from the list below or switch Apply To');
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
      return toast.error('Select at least 1 student from the list below or switch Apply To');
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
      setSelectedReceiptIds((prev) => prev.filter((id) => id !== p.id));
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete payment');
    }
  };

  const handleConfirmClearPayments = async () => {
    if (!clearConfirm) return;
    setClearingPayments(true);
    try {
      const res = await api.post('/fees/clear-payments', clearConfirm.payload);
      toast.success(res.data.message || 'Payment history cleared');
      setClearConfirm(null);
      setSelectedReceiptIds([]);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to clear payment history');
    } finally {
      setClearingPayments(false);
    }
  };

  const effectiveSearch = (searchText || globalSearch || '').trim().toLowerCase();

  const filteredStudents = useMemo(() => {
    return (data.students || []).filter((s) => {
      if (batchFilter) {
        const stuBatch = String(s.batch_id || s.requested_batch_id || '');
        if (stuBatch !== String(batchFilter)) return false;
      }
      if (statusFilter && s.fee_status !== statusFilter) return false;
      if (effectiveSearch) {
        const hay = [s.name, s.email, s.mobile, s.college, s.batch_name, s.domain_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [data.students, batchFilter, statusFilter, effectiveSearch]);

  const filteredPayments = useMemo(() => {
    return (data.payments || []).filter((p) => {
      if (batchFilter && String(p.batch_id || '') !== String(batchFilter)) return false;
      if (modeFilter && p.payment_mode !== modeFilter) return false;
      if (effectiveSearch) {
        const hay = [
          p.receipt_no,
          p.student_name,
          p.student_email,
          p.student_mobile,
          p.installment_label,
          p.transaction_ref,
          p.batch_name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [data.payments, batchFilter, modeFilter, effectiveSearch]);

  const stuPag = usePagination(filteredStudents, 10);
  const payPag = usePagination(filteredPayments, 10);

  useEffect(() => {
    stuPag.setPage(1);
    payPag.setPage(1);
  }, [effectiveSearch, batchFilter, statusFilter, modeFilter]);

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

  const toggleReceiptSelect = (id) => {
    setSelectedReceiptIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllReceipts = () => {
    const ids = filteredPayments.map((p) => p.id);
    const allChosen = ids.length > 0 && ids.every((id) => selectedReceiptIds.includes(id));
    setSelectedReceiptIds(allChosen ? [] : ids);
  };

  if (loading) return <LoadingSpinner label="Loading fees & receipts..." />;

  const m = data.metrics || {};

  return (
    <div className="space-y-6">
      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <PastelMetricTile
          icon={Wallet}
          label="Total Payable Fees"
          value={fmtMoney(m.totalExpectedFee)}
          sublabel={`${(data.students || []).length} Students (${m.freeStudentsCount || 0} Free)`}
          tone="blue"
        />
        <PastelMetricTile
          icon={CheckCircle2}
          label="Total Collected"
          value={fmtMoney(m.totalCollectedFee)}
          sublabel={`${m.totalPaymentsCount || 0} Payments Logged`}
          tone="green"
        />
        <PastelMetricTile
          icon={Clock}
          label="Remaining Balance"
          value={fmtMoney(m.totalRemainingFee)}
          sublabel={`${m.partialStudentsCount || 0} Partial • ${m.unpaidStudentsCount || 0} Unpaid`}
          tone="amber"
        />
        <PastelMetricTile
          icon={Gift}
          label="Paid & Free Students"
          value={`${m.paidStudentsCount || 0} / ${m.freeStudentsCount || 0}`}
          sublabel="Paid / 100% Free Exempt"
          tone="cyan"
        />
      </div>

      {/* Internship-wise Default & Offer Fees */}
      <div className="kairo-card p-5 space-y-3">
        <div>
          <h3 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-[#0062E6]" />
            Internship Fee Structures (Program Fee &amp; Offer Price)
          </h3>
          <p className="text-xs text-[#475D7D]">
            Set default MRP &amp; Offer Fee per internship (e.g. ₹5,000 → ₹2,999). Customize Groups (e.g. 5 students @ ₹2,000), ₹500-only, or Free students individually/in bulk below.
          </p>
        </div>

        {(data.batches || []).length === 0 ? (
          <p className="text-xs text-[#475D7D]">No internships created yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(data.batches || []).map((b) => {
              const orig = Number(b.original_fee || 0);
              const pay = Number(b.default_fee || 0);
              return (
                <div
                  key={b.id}
                  className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-600/10 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#07152E] truncate">{b.name}</p>
                    <p className="text-[11px] text-[#475D7D]">
                      {b.type} • {b.duration_label || `${b.duration_months} Months`} • {b.student_count || 0} Students
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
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

      {/* Main Ledger & Receipts Card */}
      <div className="kairo-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-600/10 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { key: 'students', label: `Student Fee Ledger (${filteredStudents.length})`, icon: IndianRupee },
              { key: 'receipts', label: `Payment History & Receipts (${filteredPayments.length})`, icon: Receipt },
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
              onClick={() => {
                setBulkFeeForm((p) => ({
                  ...p,
                  scope: selectedIds.length ? 'selected' : batchFilter ? 'batch' : 'selected',
                  batch_id: batchFilter || data.batches?.[0]?.id?.toString() || '',
                }));
                setBulkFeeOpen(true);
              }}
              className="kairo-btn-secondary text-xs py-2 px-3"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#0062E6]" /> Bulk Set Fee / Group Offer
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
              className="kairo-btn-primary text-xs py-2 px-3.5"
            >
              <Plus className="w-3.5 h-3.5" /> Bulk Record ₹500 Token
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={
                activeTab === 'students'
                  ? 'Search name, mobile, email...'
                  : 'Search receipt no., student, UTR...'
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
              value={batchFilter}
              onChange={setBatchFilter}
              options={[
                { value: '', label: 'All Internships' },
                ...(data.batches || []).map((b) => ({ value: String(b.id), label: b.name })),
              ]}
            />
          </div>

          {activeTab === 'students' ? (
            <div className="w-full sm:w-44">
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
          ) : (
            <div className="w-full sm:w-44">
              <CustomSelect
                compact
                value={modeFilter}
                onChange={setModeFilter}
                options={[
                  { value: '', label: 'All Modes' },
                  ...PAYMENT_MODES.map((pm) => ({ value: pm, label: pm })),
                ]}
              />
            </div>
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

          {activeTab === 'receipts' && filteredPayments.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 ml-auto">
              {selectedReceiptIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setClearConfirm({
                      title: `Clear ${selectedReceiptIds.length} Selected Receipt(s)?`,
                      description:
                        'Selected payment receipts will be removed from payment history and student remaining balances will recalculate automatically.',
                      payload: { payment_ids: selectedReceiptIds },
                    })
                  }
                  className="px-3 py-2 rounded-xl bg-red-50 text-red-600 border border-red-200 text-xs font-bold hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear Selected ({selectedReceiptIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setClearConfirm({
                    title: batchFilter
                      ? 'Clear Internship Payment History?'
                      : 'Clear All Payment History?',
                    description: batchFilter
                      ? 'All recorded receipts for this internship will be removed and balances will reset.'
                      : 'All recorded payment receipts across all students will be cleared and balances will recalculate.',
                    payload: batchFilter ? { batch_id: batchFilter } : { all: true },
                  })
                }
                className="px-3 py-2 rounded-xl bg-white text-red-600 border border-red-200 text-xs font-bold hover:bg-red-50 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear {batchFilter ? 'Internship' : 'All'} History
              </button>
            </div>
          )}
        </div>

        {/* Tab 1: Student Fee Ledger */}
        {activeTab === 'students' && (
          <>
            <div className="overflow-x-auto">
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
                    <th className="py-3 pr-4">Student</th>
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
                          <p className="font-bold text-[#0062E6] hover:underline">{s.name}</p>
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
                              title="Installments & Receipts"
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

        {/* Tab 2: Payment History & Receipts */}
        {activeTab === 'receipts' && (
          <>
            {filteredPayments.length === 0 ? (
              <EmptyState icon={Receipt} title="No fee receipts match your filters" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                      <th className="py-3 pr-2 w-8">
                        <input
                          type="checkbox"
                          checked={
                            filteredPayments.length > 0 &&
                            filteredPayments.every((p) => selectedReceiptIds.includes(p.id))
                          }
                          onChange={selectAllReceipts}
                          aria-label="Select all visible receipts"
                        />
                      </th>
                      <th className="py-3 pr-3 w-8">#</th>
                      <th className="py-3 pr-4">Receipt No.</th>
                      <th className="py-3 pr-4">Paid Date</th>
                      <th className="py-3 pr-4">Student</th>
                      <th className="py-3 pr-4">Installment &amp; Mode</th>
                      <th className="py-3 pr-4">Amount</th>
                      <th className="py-3">Receipt PDF &amp; Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payPag.pagedItems.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-[#F4F8FD]">
                        <td className="py-3 pr-2">
                          <input
                            type="checkbox"
                            checked={selectedReceiptIds.includes(p.id)}
                            onChange={() => toggleReceiptSelect(p.id)}
                            aria-label={`Select receipt ${p.receipt_no}`}
                          />
                        </td>
                        <td className="py-3 pr-3 font-bold text-[#475D7D]">
                          {(payPag.page - 1) * payPag.pageSize + idx + 1}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs font-bold text-[#0062E6]">
                          {p.receipt_no}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-[#07152E]">
                          {p.payment_date}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-bold text-[#07152E]">{p.student_name}</p>
                          <p className="text-[#475D7D]">
                            {p.batch_name} • {p.student_mobile}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-semibold text-[#07152E]">{p.installment_label}</p>
                          <p className="text-[#475D7D]">
                            {p.payment_mode}
                            {p.transaction_ref ? ` • Ref: ${p.transaction_ref}` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4 font-extrabold text-emerald-600 text-xs">
                          {fmtMoney(p.amount)}
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openPdfPreview({
                                  title: `Fee Receipt — ${p.receipt_no}`,
                                  subtitle: `${p.student_name} • ${p.installment_label} (${p.payment_date})`,
                                  endpoint: `/fees/payments/${p.id}/receipt`,
                                  filename: `${p.student_name.replace(/\s+/g, '_')}_${p.receipt_no.replace(/[^\w-]+/g, '_')}.pdf`,
                                })
                              }
                              className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                              title="Preview Receipt PDF"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadFile(
                                  `/fees/payments/${p.id}/receipt?format=pdf`,
                                  `${p.student_name.replace(/\s+/g, '_')}_${p.receipt_no.replace(/[^\w-]+/g, '_')}.pdf`
                                )
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-[#0062E6] text-white text-xs font-bold hover:bg-[#0052C2] inline-flex items-center gap-1"
                            >
                              <Download className="w-3.5 h-3.5" /> PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePayment(p)}
                              className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                              title="Remove Payment Entry"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination
              page={payPag.page}
              totalPages={payPag.totalPages}
              totalItems={payPag.totalItems}
              pageSize={payPag.pageSize}
              onPageChange={payPag.setPage}
              onPageSizeChange={payPag.setPageSize}
            />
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

      {/* Modal 2: Bulk Set Fees (With Direct Student Picker & Group Offer Tiers) */}
      <Modal
        open={bulkFeeOpen}
        onClose={() => setBulkFeeOpen(false)}
        title="Bulk Set Fee / Group Offer Structure"
        subtitle="Quickly apply Offer Fee (₹2,999), Group of 5+ (₹2,000), ₹500 Only, or Free to chosen students"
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
                <option value="batch">Specific Internship</option>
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
              selectedIds={selectedIds}
              setSelectedIds={setSelectedIds}
            />
          )}

          {/* 1-Tap Fee Plan & Group Discount Presets */}
          <div className="space-y-1.5">
            <p className="kairo-label mb-0">Quick Fee Plans &amp; Group Offers</p>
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
                <label className="kairo-label">Payable / Group Offer Fee (₹) *</label>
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
              <label className="kairo-label">Offer / Group Plan Tag</label>
              <input
                type="text"
                className="kairo-input"
                placeholder="e.g. Group Offer (5 Students)"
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

      {/* Modal 3: Bulk Record Advance / Token (With Direct Student Picker) */}
      <Modal
        open={bulkPayOpen}
        onClose={() => setBulkPayOpen(false)}
        title="Bulk Record Advance / Token Payment"
        subtitle="Select students directly (or an entire batch/all) to record ₹500 or any installment"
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
                <option value="batch">Specific Internship</option>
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
              selectedIds={selectedIds}
              setSelectedIds={setSelectedIds}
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

      {/* Modal 4 (Base Layer z-50): Student Installments Timeline & Receipts */}
      <Modal
        open={Boolean(historyStudent)}
        onClose={() => setHistoryStudentId(null)}
        title={`Fee Ledger & Receipts: ${historyStudent?.name || ''}`}
        subtitle={
          historyStudent
            ? `${historyStudent.batch_name} • ${historyStudent.email} • ${historyStudent.mobile}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {historyStudent && (
          <div className="space-y-5">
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
                {(historyStudent.payments || []).length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setClearConfirm({
                        title: `Clear Payment History for ${historyStudent.name}?`,
                        description: `All ${historyStudent.payments.length} payment receipt(s) for ${historyStudent.name} will be removed and remaining balance will recalculate.`,
                        payload: { student_id: historyStudent.id },
                      })
                    }
                    className="px-3 py-2 rounded-xl bg-red-50 text-red-600 border border-red-200 text-xs font-bold hover:bg-red-100 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear History
                  </button>
                )}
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
                Installment Payment History ({(historyStudent.payments || []).length})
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

      {/* Modal 5 (Stacked Above Ledger z-[60]): Individual Student Fee / Free Exempt */}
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
        <form onSubmit={(e) => handleSaveStudentFee(e, false)} className="space-y-4">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <p className="kairo-label mb-0">Quick Fee Presets</p>
            <div className="flex flex-wrap gap-1.5">
              {FEE_PLAN_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() =>
                    setStudentFeeForm((p) => ({
                      ...p,
                      is_free: preset.isFree,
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

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 cursor-pointer">
            <div>
              <p className="text-xs font-extrabold text-teal-800 flex items-center gap-1.5">
                <Gift className="w-4 h-4" /> Mark Student as FREE / 100% Fee Exempt
              </p>
              <p className="text-[11px] text-teal-700 mt-0.5">
                Sets payable fee &amp; remaining balance to ₹0
              </p>
            </div>
            <input
              type="checkbox"
              checked={studentFeeForm.is_free}
              onChange={(e) =>
                setStudentFeeForm((p) => ({
                  ...p,
                  is_free: e.target.checked,
                  fee_note: e.target.checked && !p.fee_note ? 'Free / Scholarship' : p.fee_note,
                }))
              }
            />
          </label>

          {studentFeeForm.is_free && Number(studentFeeModal?.paid_amount || 0) > 0 && (
            <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 cursor-pointer">
              <input
                type="checkbox"
                checked={studentFeeForm.clear_payments}
                onChange={(e) =>
                  setStudentFeeForm((p) => ({ ...p, clear_payments: e.target.checked }))
                }
              />
              Also clear existing recorded payments ({fmtMoney(studentFeeModal?.paid_amount)}) for this Free student
            </label>
          )}

          {!studentFeeForm.is_free && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="kairo-label">Program Fee / MRP (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="kairo-input"
                  placeholder="e.g. 5000"
                  value={studentFeeForm.custom_original_fee}
                  onChange={(e) =>
                    setStudentFeeForm({ ...studentFeeForm, custom_original_fee: e.target.value })
                  }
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
                  placeholder="e.g. 500 or 2000"
                  value={studentFeeForm.custom_fee}
                  onChange={(e) =>
                    setStudentFeeForm({ ...studentFeeForm, custom_fee: e.target.value })
                  }
                />
              </div>
            </div>
          )}

          <DiscountBadge
            originalFee={studentFeeForm.custom_original_fee}
            payableFee={studentFeeForm.is_free ? 0 : studentFeeForm.custom_fee}
          />

          <div>
            <label className="kairo-label">Plan / Group Tag (Optional)</label>
            <input
              type="text"
              placeholder="e.g. ₹500 Only, Group of 5, Early Bird Offer"
              className="kairo-input"
              value={studentFeeForm.fee_note}
              onChange={(e) => setStudentFeeForm({ ...studentFeeForm, fee_note: e.target.value })}
            />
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
      </Modal>

      {/* Modal 6 (Stacked Above Ledger z-[60]): Single Record Payment */}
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

      {/* Modal 7 (z-[70]): Confirm Clear Payment History */}
      <Modal
        open={Boolean(clearConfirm)}
        onClose={() => setClearConfirm(null)}
        title={clearConfirm?.title || 'Clear Payment History'}
        maxWidth="max-w-md"
        zIndexClass="z-[70]"
      >
        {clearConfirm && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{clearConfirm.description}</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClearConfirm(null)}
                className="kairo-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={clearingPayments}
                onClick={handleConfirmClearPayments}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {clearingPayments ? 'Clearing...' : 'Confirm Clear'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <LetterPreviewModal
        open={preview.open}
        title={preview.title}
        subtitle={preview.subtitle}
        previewUrl={preview.previewUrl}
        loading={preview.loading}
        error={preview.error}
        manualMode={preview.manualMode}
        onToggleManualMode={() =>
          openPdfPreview({
            title: preview.title,
            subtitle: preview.subtitle,
            endpoint: preview.endpoint,
            filename: preview.filename,
            manual: !preview.manualMode,
          })
        }
        onClose={() => setPreview((p) => ({ ...p, open: false, previewUrl: '' }))}
        onDownload={() => downloadFile(`${preview.endpoint}?format=pdf`, preview.filename)}
        onDownloadManual={() =>
          downloadFile(
            `${preview.endpoint}?format=pdf&manual=1`,
            preview.filename.replace(/\.pdf$/i, '_Manual.pdf')
          )
        }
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
              View your program fee, offer savings, paid steps, remaining balance, and download official KairoEdge PDF receipts
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
