import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  IndianRupee,
  Plus,
  Receipt,
  Search,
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

function fmtMoney(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function FeeStatusPill({ status }) {
  const styles = {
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

export function FeesManagementView({ globalSearch = '' }) {
  const [data, setData] = useState({ metrics: {}, batches: [], students: [], payments: [] });
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('students');

  const [searchText, setSearchText] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');

  // Modals
  const [batchFeeModal, setBatchFeeModal] = useState(null);
  const [batchFeeValue, setBatchFeeValue] = useState('');
  const [savingBatchFee, setSavingBatchFee] = useState(false);

  const [studentFeeModal, setStudentFeeModal] = useState(null);
  const [studentFeeValue, setStudentFeeValue] = useState('');
  const [savingStudentFee, setSavingStudentFee] = useState(false);

  const [payModalStudent, setPayModalStudent] = useState(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'UPI',
    installment_label: '',
    transaction_ref: '',
    notes: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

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

  const openRecordPayment = (student) => {
    const nextStep = (student.installment_count || 0) + 1;
    const rem = Number(student.remaining_amount || 0);
    const label =
      nextStep === 1 && rem > 0 && Number(student.paid_amount || 0) === 0
        ? '1st Installment'
        : nextStep === 2
        ? '2nd Installment'
        : nextStep === 3
        ? '3rd Installment'
        : `Installment #${nextStep}`;
    setPayModalStudent(student);
    setPayForm({
      amount: rem > 0 ? String(rem) : '',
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
      const res = await api.put(`/fees/batches/${batchFeeModal.id}/default-fee`, {
        default_fee: Number(batchFeeValue || 0),
      });
      toast.success(res.data.message || 'Internship default fee updated');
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
      const res = await api.put(`/fees/students/${studentFeeModal.id}/fee`, {
        custom_fee: resetToDefault ? null : studentFeeValue === '' ? null : Number(studentFeeValue),
      });
      toast.success(res.data.message || 'Student fee updated');
      setStudentFeeModal(null);
      await loadFees();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update student fee');
    } finally {
      setSavingStudentFee(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    setSavingPayment(true);
    try {
      const res = await api.post(`/fees/students/${payModalStudent.id}/payments`, payForm);
      toast.success(res.data.message || 'Payment recorded!');
      const newPayId = res.data.id;
      const newReceiptNo = res.data.receipt_no;
      const stuName = payModalStudent.name;
      setPayModalStudent(null);
      await loadFees();
      if (newPayId) {
        openPdfPreview({
          title: `Fee Receipt — ${newReceiptNo}`,
          subtitle: `${stuName} • ${payForm.installment_label || 'Installment'}`,
          endpoint: `/fees/payments/${newPayId}/receipt`,
          filename: `${stuName.replace(/\s+/g, '_')}_${newReceiptNo.replace(/[^\w-]+/g, '_')}.pdf`,
        });
      }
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

  if (loading) return <LoadingSpinner label="Loading fees & receipts..." />;

  const m = data.metrics || {};

  return (
    <div className="space-y-6">
      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <PastelMetricTile
          icon={Wallet}
          label="Total Expected Fee"
          value={fmtMoney(m.totalExpectedFee)}
          sublabel={`${(data.students || []).length} Students`}
          tone="blue"
        />
        <PastelMetricTile
          icon={CheckCircle2}
          label="Total Collected"
          value={fmtMoney(m.totalCollectedFee)}
          sublabel={`${m.totalPaymentsCount || 0} Receipts Issued`}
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
          icon={Users}
          label="Fully Paid Students"
          value={m.paidStudentsCount || 0}
          sublabel="100% Settled"
          tone="cyan"
        />
      </div>

      {/* Internship-wise Default Fee Quick Strip */}
      <div className="kairo-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-bold text-[#07152E] flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-[#0062E6]" />
              Internship-Wise Default Fees
            </h3>
            <p className="text-xs text-[#475D7D]">
              Each internship has its own default fee; you can also customize fees individually for any student below.
            </p>
          </div>
        </div>

        {(data.batches || []).length === 0 ? (
          <p className="text-xs text-[#475D7D]">No internships created yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(data.batches || []).map((b) => (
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
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-blue-600/15 text-xs font-extrabold text-[#0062E6]">
                    {fmtMoney(b.default_fee)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setBatchFeeModal(b);
                      setBatchFeeValue(String(Number(b.default_fee || 0)));
                    }}
                    className="p-1.5 rounded-lg bg-white text-[#0062E6] border border-blue-600/15 hover:bg-[#EFF6FF]"
                    title="Edit Internship Default Fee"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filter & Tabs Bar */}
      <div className="kairo-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-600/10 pb-3">
          <div className="flex items-center gap-2">
            {[
              { key: 'students', label: `Student Fee Ledger (${filteredStudents.length})`, icon: IndianRupee },
              { key: 'receipts', label: `All Receipts & Installments (${filteredPayments.length})`, icon: Receipt },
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
        </div>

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
                  { value: 'Paid', label: 'Paid' },
                  { value: 'Partial', label: 'Partial' },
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
        </div>

        {/* Tab 1: Student Fee Ledger */}
        {activeTab === 'students' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                    <th className="py-3 pr-3 w-10">#</th>
                    <th className="py-3 pr-4">Student</th>
                    <th className="py-3 pr-4">Internship / Domain</th>
                    <th className="py-3 pr-4">Total Fee</th>
                    <th className="py-3 pr-4">Paid</th>
                    <th className="py-3 pr-4">Remaining</th>
                    <th className="py-3 pr-4">Steps</th>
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
                            <span className="font-bold text-[#07152E]">{fmtMoney(s.total_fee)}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setStudentFeeModal(s);
                                setStudentFeeValue(
                                  s.custom_fee !== null && s.custom_fee !== undefined
                                    ? String(s.custom_fee)
                                    : String(s.total_fee || '')
                                );
                              }}
                              className="p-1 rounded bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                              title="Customize Student Fee"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-[10px] text-[#475D7D]">
                            {s.is_custom_fee ? 'Custom Student Fee' : 'Internship Default'}
                          </p>
                        </td>
                        <td className="py-3 pr-4 font-bold text-emerald-600 text-xs">
                          {fmtMoney(s.paid_amount)}
                        </td>
                        <td
                          className={`py-3 pr-4 font-bold text-xs ${
                            s.remaining_amount > 0 ? 'text-red-600' : 'text-emerald-600'
                          }`}
                        >
                          {fmtMoney(s.remaining_amount)}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-[#475D7D]">
                          {s.installment_count} {s.installment_count === 1 ? 'Step' : 'Steps'}
                        </td>
                        <td className="py-3 pr-4">
                          <FeeStatusPill status={s.fee_status} />
                        </td>
                        <td className="py-3" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openRecordPayment(s)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0062E6] text-white text-xs font-bold hover:bg-[#0052C2] inline-flex items-center gap-1"
                              title="Record Installment Payment"
                            >
                              <Plus className="w-3.5 h-3.5" /> Pay
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryStudentId(s.id)}
                              className="p-1.5 rounded-lg bg-[#EFF6FF] text-[#0062E6] hover:bg-[#DBEAFE]"
                              title="View Installments & Receipts"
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
                              title="View Full Fee Statement PDF"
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

        {/* Tab 2: All Receipts & Installments */}
        {activeTab === 'receipts' && (
          <>
            {filteredPayments.length === 0 ? (
              <EmptyState icon={Receipt} title="No fee receipts match your filters" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-[#475D7D] border-b border-blue-600/10">
                      <th className="py-3 pr-3 w-10">#</th>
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
                              title="Download Receipt With Stamp & Sign"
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

      {/* Modal 1: Edit Internship Default Fee */}
      <Modal
        open={Boolean(batchFeeModal)}
        onClose={() => setBatchFeeModal(null)}
        title={`Internship Default Fee: ${batchFeeModal?.name || ''}`}
        subtitle="Students in this internship inherit this fee unless customized individually"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveBatchFee} className="space-y-4">
          <div>
            <label className="kairo-label">Default Internship Fee (₹) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              className="kairo-input"
              placeholder="e.g. 5000"
              value={batchFeeValue}
              onChange={(e) => setBatchFeeValue(e.target.value)}
            />
          </div>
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

      {/* Modal 2: Set Custom Individual Student Fee */}
      <Modal
        open={Boolean(studentFeeModal)}
        onClose={() => setStudentFeeModal(null)}
        title={`Set Student Fee: ${studentFeeModal?.name || ''}`}
        subtitle={`${studentFeeModal?.batch_name || ''} • Internship Default: ${fmtMoney(
          studentFeeModal?.batch_default_fee
        )}`}
        maxWidth="max-w-md"
      >
        <form onSubmit={(e) => handleSaveStudentFee(e, false)} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/15 text-xs text-[#475D7D]">
            Already Paid: <strong className="text-emerald-600">{fmtMoney(studentFeeModal?.paid_amount)}</strong>
          </div>
          <div>
            <label className="kairo-label">Custom Student Total Fee (₹) *</label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              className="kairo-input"
              placeholder="e.g. 3500"
              value={studentFeeValue}
              onChange={(e) => setStudentFeeValue(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleSaveStudentFee(null, true)}
              disabled={savingStudentFee}
              className="text-xs font-bold text-[#0062E6] hover:underline"
            >
              Reset to Internship Default ({fmtMoney(studentFeeModal?.batch_default_fee)})
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setStudentFeeModal(null)} className="kairo-btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={savingStudentFee} className="kairo-btn-primary">
                {savingStudentFee ? 'Saving...' : 'Save Student Fee'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Record Installment Payment */}
      <Modal
        open={Boolean(payModalStudent)}
        onClose={() => setPayModalStudent(null)}
        title={`Record Payment: ${payModalStudent?.name || ''}`}
        subtitle={`${payModalStudent?.batch_name || ''} • ${payModalStudent?.mobile || ''}`}
        maxWidth="max-w-lg"
      >
        {payModalStudent && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#F4F8FD] border border-blue-600/15 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Total Fee</p>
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

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="kairo-label mb-0">Amount Paying Now (₹) *</label>
                  {payModalStudent.remaining_amount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPayForm((p) => ({ ...p, amount: String(payModalStudent.remaining_amount) }))
                      }
                      className="text-[11px] font-bold text-[#0062E6] hover:underline"
                    >
                      Fill Remaining
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  className="kairo-input"
                  placeholder="e.g. 2000"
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
                  placeholder="e.g. 1st Installment, 2nd Installment, Full Payment"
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
                  placeholder="e.g. Paid at Pune office / 1st part payment"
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
                <Receipt className="w-4 h-4" />
                {savingPayment ? 'Recording...' : 'Record Payment & Generate Receipt'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal 4: Student Installments Timeline & Receipts */}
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
                <p className="text-[10px] font-bold uppercase text-[#475D7D]">Total Fee</p>
                <p className="text-base font-extrabold text-[#07152E] mt-0.5">
                  {fmtMoney(historyStudent.total_fee)}
                </p>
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
                <button
                  type="button"
                  onClick={() => openRecordPayment(historyStudent)}
                  className="kairo-btn-primary text-xs py-2 px-3.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Record Installment Payment
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStudentFeeModal(historyStudent);
                    setStudentFeeValue(
                      historyStudent.custom_fee !== null && historyStudent.custom_fee !== undefined
                        ? String(historyStudent.custom_fee)
                        : String(historyStudent.total_fee || '')
                    );
                  }}
                  className="kairo-btn-secondary text-xs py-2 px-3.5"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#0062E6]" /> Edit Student Fee
                </button>
              </div>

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
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#0062E6]" /> Consolidated Statement PDF
              </button>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-display font-bold uppercase tracking-wider text-[#475D7D]">
                Installment Payment History ({(historyStudent.payments || []).length})
              </h4>

              {(historyStudent.payments || []).length === 0 ? (
                <EmptyState icon={CreditCard} title="No payments recorded for this student yet" />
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
          label="Total Program Fee"
          value={fmtMoney(s.total_fee)}
          sublabel={s.batch_name || 'Assigned Internship'}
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
              View your installment history, remaining fee balance, and download official KairoEdge PDF receipts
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

        {payments.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No fee payments recorded yet"
            subtitle="Once KairoEdge Administration records your payment or installment, your official receipt PDF will appear here."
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
