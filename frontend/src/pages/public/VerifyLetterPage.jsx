import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, QrCode, Search, ShieldCheck, XCircle } from 'lucide-react';
import api from '../../api/client';
import { StatusBadge } from '../../components/ui/Components';

export default function VerifyLetterPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRef = searchParams.get('ref') || '';

  const [refInput, setRefInput] = useState(initialRef);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const runLookup = async (ref) => {
    if (!ref.trim()) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.get('/letters/verify', { params: { ref: ref.trim() } });
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Letter reference not found');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialRef) {
      runLookup(initialRef);
    }
  }, [initialRef]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSearchParams({ ref: refInput.trim() });
    runLookup(refInput);
  };

  return (
    <div className="min-h-screen bg-[#F4F8FD] flex flex-col items-center justify-center p-5">
      <div className="w-full max-w-2xl">
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/login"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#0062E6] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Portal Login
          </Link>
          <div className="bg-white px-3 py-1.5 rounded-xl border border-blue-600/10 shadow-sm">
            <img
              src="/images/kairoedge-logo-wide.jpg"
              alt="KairoEdge"
              className="h-11 object-contain mix-blend-multiply"
            />
          </div>
        </div>

        <div className="kairo-card p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-11 h-11 rounded-2xl bg-[#E8F2FC] text-[#0062E6] flex items-center justify-center">
              <QrCode className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-bold text-[#07152E]">
                Official Letter Verification
              </h1>
              <p className="text-xs text-[#475D7D]">
                Verify authenticity of KairoEdge Offer, Joining &amp; Completion Certificates
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#475D7D] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                placeholder="Enter Reference No. (e.g. OFR/2026/0001 or CMP/2026/0001)"
                className="kairo-input pl-10"
                value={refInput}
                onChange={(e) => setRefInput(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="kairo-btn-primary shrink-0">
              {loading ? 'Verifying...' : 'Verify Authenticity'}
            </button>
          </form>

          {/* Sample quick check */}
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#475D7D]">
            <span>Sample refs:</span>
            {['OFR/2026/0001', 'JOI/2026/0001', 'CMP/2026/0001'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setRefInput(sample);
                  setSearchParams({ ref: sample });
                  runLookup(sample);
                }}
                className="font-mono font-semibold text-[#0062E6] hover:underline"
              >
                {sample}
              </button>
            ))}
          </div>

          {error && (
            <div className="mt-6 p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-700">
              <XCircle className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-bold text-sm">Verification Failed</p>
                <p className="text-xs mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {result?.valid && (
            <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-emerald-200/70">
                <div className="flex items-center gap-2.5 text-emerald-700">
                  <CheckCircle2 className="w-6 h-6" />
                  <div>
                    <p className="font-display font-bold text-base">Verified Authentic Document</p>
                    <p className="text-xs text-emerald-600">
                      Issued by {result.company?.company_name || 'KairoEdge Technologies Pvt. Ltd.'}
                    </p>
                  </div>
                </div>
                <StatusBadge status={result.letter.type} />
              </div>

              <div className="grid sm:grid-cols-2 gap-3 mt-4 text-sm">
                <div>
                  <p className="text-[11px] uppercase font-bold text-[#475D7D]">Reference No.</p>
                  <p className="font-mono font-bold text-[#07152E]">{result.letter.ref_no}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-[#475D7D]">Intern Name</p>
                  <p className="font-bold text-[#07152E]">{result.letter.student_name}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-[#475D7D]">College / Institute</p>
                  <p className="font-medium text-[#07152E]">{result.letter.college}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-[#475D7D]">Domain &amp; Program</p>
                  <p className="font-medium text-[#07152E]">
                    {result.letter.domain_name} ({result.letter.internship_type},{' '}
                    {result.letter.duration_label || `${result.letter.duration_months} Months`})
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-[#475D7D]">Batch</p>
                  <p className="font-medium text-[#07152E]">{result.letter.batch_name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase font-bold text-[#475D7D]">Issued On</p>
                  <p className="font-medium text-[#07152E]">{result.letter.generated_at}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-emerald-200/70 flex items-center gap-2 text-xs text-emerald-700">
                <ShieldCheck className="w-4 h-4" />
                Signatory: {result.company?.signatory_name} ({result.company?.signatory_designation})
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
