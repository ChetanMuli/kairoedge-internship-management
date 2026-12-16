import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileBadge2,
  FolderKanban,
  GraduationCap,
  Lock,
  Mail,
  Phone,
  Search,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { ALL_COLLEGES } from '../../data/colleges';

const COURSES = ['B.E', 'B.Tech', 'BCA', 'MCA', 'BSc IT', 'Diploma', 'Other'];
const YEARS = ['FY', 'SY', 'TY', 'Final Year', 'Passed out'];
const TYPES = ['OJT', 'College Internship'];
const DURATIONS = ['120 Hours', '45 Days', '3 Months', '6 Months'];

export default function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [domains, setDomains] = useState([]);
  const [openBatches, setOpenBatches] = useState([]);
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [regSuccess, setRegSuccess] = useState(false);

  const [collegeCity, setCollegeCity] = useState('All');
  const [collegeQuery, setCollegeQuery] = useState('');
  const [selectedCollegeOption, setSelectedCollegeOption] = useState('');
  const [customCollege, setCustomCollege] = useState('');

  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    mobile: '',
    course: 'B.Tech',
    year: 'Final Year',
    requested_batch_id: '',
    internship_type: 'OJT',
    duration_label: '6 Months',
    preferred_domain_id: '',
    password: '',
    confirmPassword: '',
  });

  const [docFiles, setDocFiles] = useState({
    aadhaar: null,
    passport_photo: null,
    college_id: null,
  });

  useEffect(() => {
    if (user) {
      if (user.role === 'student') navigate('/student');
      else if (user.role === 'teacher') navigate('/teacher');
      else if (user.role === 'admin') navigate('/admin');
      else if (user.role === 'super_admin') navigate('/superadmin');
    }
  }, [user, navigate]);

  useEffect(() => {
    api
      .get('/auth/public-meta')
      .then((res) => {
        const list = res.data.domains || [];
        const batches = res.data.openBatches || [];
        setDomains(list);
        setOpenBatches(batches);
        if (list.length && !regForm.preferred_domain_id) {
          setRegForm((prev) => ({ ...prev, preferred_domain_id: String(list[0].id) }));
        }
      })
      .catch(() => {});
  }, []);

  const filteredColleges = useMemo(() => {
    const q = collegeQuery.trim().toLowerCase();
    return ALL_COLLEGES.filter((c) => {
      if (collegeCity !== 'All' && c.city !== collegeCity) return false;
      if (q && !c.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [collegeCity, collegeQuery]);

  const selectedBatch = useMemo(
    () => openBatches.find((b) => String(b.id) === String(regForm.requested_batch_id)) || null,
    [openBatches, regForm.requested_batch_id]
  );
  const availableDomains = useMemo(
    () => (selectedBatch?.domains?.length ? selectedBatch.domains : domains),
    [selectedBatch, domains]
  );

  const handleBatchSelect = (batchId) => {
    if (!batchId) {
      setRegForm((prev) => ({ ...prev, requested_batch_id: '' }));
      return;
    }
    const chosen = openBatches.find((b) => String(b.id) === String(batchId));
    if (chosen) {
      const firstDomId = chosen.domains?.[0]?.id || chosen.domain_id;
      setRegForm((prev) => ({
        ...prev,
        requested_batch_id: String(chosen.id),
        internship_type: chosen.type,
        duration_label: chosen.duration_label || `${chosen.duration_months} Months`,
        preferred_domain_id: firstDomId ? String(firstDomId) : prev.preferred_domain_id,
      }));
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorBanner('');

    const finalCollege =
      selectedCollegeOption === 'OTHER' ? customCollege.trim() : selectedCollegeOption.trim();
    if (!finalCollege) {
      const msg = 'Please select your College / Institute or enter it under Other';
      setErrorBanner(msg);
      toast.error(msg);
      return;
    }

    if (regForm.password !== regForm.confirmPassword) {
      const msg = 'Password and Confirm Password do not match';
      setErrorBanner(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('name', regForm.name);
      fd.append('email', regForm.email);
      fd.append('mobile', regForm.mobile);
      fd.append('college', finalCollege);
      fd.append('course', regForm.course);
      fd.append('year', regForm.year);
      if (regForm.requested_batch_id) fd.append('requested_batch_id', regForm.requested_batch_id);
      fd.append('internship_type', regForm.internship_type);
      fd.append('duration_label', regForm.duration_label);
      fd.append('preferred_domain_id', regForm.preferred_domain_id);
      fd.append('password', regForm.password);

      if (docFiles.aadhaar) fd.append('aadhaar', docFiles.aadhaar);
      if (docFiles.passport_photo) fd.append('passport_photo', docFiles.passport_photo);
      if (docFiles.college_id) fd.append('college_id', docFiles.college_id);

      await api.post('/auth/register', fd);
      setRegSuccess(true);
      setDocFiles({ aadhaar: null, passport_photo: null, college_id: null });
      toast.success('Registration submitted for Admin approval!');
    } catch (err) {
      const msg = err.response?.data?.error || 'Registration failed';
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{
        background:
          'radial-gradient(640px 420px at 90% 5%, rgba(14, 197, 243, 0.14), transparent 60%), radial-gradient(520px 380px at 8% 88%, rgba(0, 98, 230, 0.08), transparent 60%), #F4F8FD',
      }}
    >
      {/* Top Executive Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-blue-600/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/login" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-0.5 border border-blue-600/15 shadow-xs flex items-center justify-center">
              <img
                src="/images/kairoedge-logo-circle.jpg"
                alt="KairoEdge"
                className="w-8 h-8 object-contain rounded-lg"
              />
            </div>
            <div>
              <p className="font-display font-extrabold text-lg text-[#07152E] leading-none">
                Kairo<span className="text-[#0062E6]">Edge</span>
              </p>
              <p className="text-[10px] uppercase tracking-widest text-[#475D7D] font-bold mt-0.5">
                Technologies Private Limited
              </p>
            </div>
          </Link>
          <Link
            to="/login"
            className="kairo-btn-secondary text-xs sm:text-sm py-2 px-3.5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Clean Header Banner */}
        <div
          className="rounded-3xl p-6 sm:p-7 text-white mb-6 relative overflow-hidden shadow-kairo-lg"
          style={{
            background:
              'radial-gradient(420px 260px at 95% 15%, rgba(14, 197, 243, 0.35), transparent 65%), linear-gradient(135deg, #050F24 0%, #091E4A 55%, #0055D4 100%)',
          }}
        >
          <div className="relative z-10">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-400/15 border border-cyan-300/30 text-[11px] font-bold text-cyan-200 mb-2.5">
              <Sparkles className="w-3.5 h-3.5 text-[#0EC5F3]" />
              INTERN ENROLLMENT APPLICATION
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold tracking-tight">
              Register for KairoEdge Internship &amp; OJT
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/85 mt-1.5 max-w-2xl">
              Select your preferred internship track, choose your Pune or Ahilyanagar college, and
              create your intern portal credentials.
            </p>
          </div>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-3xl border border-blue-600/15 shadow-[0_24px_60px_-15px_rgba(7,21,46,0.1)] overflow-hidden">
          <div
            className="h-1.5 w-full"
            style={{ background: 'linear-gradient(90deg, #0EC5F3, #0062E6, #07152E)' }}
          />

          <div className="p-5 sm:p-8">
            {errorBanner && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {errorBanner}
              </div>
            )}

            {regSuccess ? (
              <div className="text-center py-8 space-y-4">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <h2 className="text-2xl font-display font-extrabold text-[#07152E]">
                  Application Submitted Successfully!
                </h2>
                <p className="text-sm text-[#475D7D] max-w-md mx-auto leading-relaxed">
                  Your enrollment is currently{' '}
                  <span className="font-bold text-amber-600">Pending Admin Approval</span>. Once
                  approved by KairoEdge Admin, you can sign in to view your schedule, mark live
                  attendance, submit tasks, and download assigned letters.
                </p>
                <div className="pt-2">
                  <Link to="/login" className="kairo-btn-primary inline-flex">
                    Go to Sign In Page
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRegister} className="space-y-6">
                {/* Step 1: Internship Program */}
                <div className="p-4 sm:p-5 rounded-2xl bg-[#EFF6FF]/80 border border-blue-200 space-y-2">
                  <label className="kairo-label text-[#0062E6] flex items-center gap-1.5 mb-1">
                    <FolderKanban className="w-4 h-4" />
                    1. Select Internship Program / Track
                  </label>
                  <select
                    className="kairo-input bg-white"
                    value={regForm.requested_batch_id}
                    onChange={(e) => handleBatchSelect(e.target.value)}
                  >
                    <option value="">
                      — General Track (Choose Track, Duration &amp; Domain Below) —
                    </option>
                    {openBatches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} — {b.domain_names || b.domain_name} | {b.type} (
                        {b.duration_label || `${b.duration_months} Months`}) • Starts {b.start_date}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-[#475D7D]">
                    {openBatches.length > 0
                      ? 'Choose an active internship cohort to auto-fill your track, duration, and domain, or keep General Track to select manually below.'
                      : 'Choose your internship type, duration, and preferred technology domain in Section 3 below.'}
                  </p>
                </div>

                {/* Step 2: Personal Details */}
                <div className="space-y-4">
                  <h2 className="text-sm font-display font-bold uppercase tracking-wider text-[#07152E] flex items-center gap-2 border-b border-blue-600/10 pb-2">
                    <User className="w-4 h-4 text-[#0062E6]" />
                    2. Personal &amp; Contact Information
                  </h2>

                  <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <label className="kairo-label">Full Name *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rohan Deshpande"
                        className="kairo-input"
                        value={regForm.name}
                        onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="kairo-label">Email Address *</label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          placeholder="rohan@college.edu"
                          className="kairo-input pl-9"
                          value={regForm.email}
                          onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="kairo-label">Mobile Number (10 Digits) *</label>
                      <div className="relative">
                        <Phone className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="tel"
                          required
                          pattern="\d{10}"
                          maxLength={10}
                          placeholder="9876543210"
                          className="kairo-input pl-9"
                          value={regForm.mobile}
                          onChange={(e) =>
                            setRegForm({ ...regForm, mobile: e.target.value.replace(/\D/g, '') })
                          }
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Step 3: Academic & College Selector */}
                <div className="space-y-4">
                  <h2 className="text-sm font-display font-bold uppercase tracking-wider text-[#07152E] flex items-center gap-2 border-b border-blue-600/10 pb-2">
                    <GraduationCap className="w-4 h-4 text-[#0062E6]" />
                    3. Academic &amp; College Details
                  </h2>

                  <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="kairo-label mb-0 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#0062E6]" />
                        College / Institute (Pune &amp; Ahilyanagar) *
                      </label>
                      <div className="flex gap-1">
                        {['All', 'Pune', 'Ahilyanagar'].map((city) => (
                          <button
                            key={city}
                            type="button"
                            onClick={() => setCollegeCity(city)}
                            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                              collegeCity === city
                                ? 'bg-[#0062E6] text-white'
                                : 'bg-white text-[#475D7D] border border-blue-600/15'
                            }`}
                          >
                            {city}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="relative">
                        <Search className="w-4 h-4 text-[#475D7D] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Filter by college name (COEP, PICT, Sanjivani)..."
                          className="kairo-input pl-9 text-xs py-2.5 bg-white"
                          value={collegeQuery}
                          onChange={(e) => setCollegeQuery(e.target.value)}
                        />
                      </div>

                      <select
                        required
                        className="kairo-input bg-white"
                        value={selectedCollegeOption}
                        onChange={(e) => setSelectedCollegeOption(e.target.value)}
                      >
                        <option value="">
                          — Select College ({filteredColleges.length} found) —
                        </option>
                        {filteredColleges.map((c) => (
                          <option key={c.name} value={c.name}>
                            [{c.city}] {c.name}
                          </option>
                        ))}
                        <option value="OTHER">Other (Enter College Name Manually)</option>
                      </select>
                    </div>

                    {selectedCollegeOption === 'OTHER' && (
                      <div className="p-3.5 rounded-xl bg-white border-2 border-[#0062E6]/35 shadow-sm">
                        <label className="kairo-label text-[#0062E6]">
                          Enter Your College / Institute Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Type full college / university name..."
                          className="kairo-input"
                          value={customCollege}
                          onChange={(e) => setCustomCollege(e.target.value)}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="kairo-label">Course / Stream *</label>
                      <select
                        className="kairo-input"
                        value={regForm.course}
                        onChange={(e) => setRegForm({ ...regForm, course: e.target.value })}
                      >
                        {COURSES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="kairo-label">Academic Year *</label>
                      <select
                        className="kairo-input"
                        value={regForm.year}
                        onChange={(e) => setRegForm({ ...regForm, year: e.target.value })}
                      >
                        {YEARS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="kairo-label">Internship Type *</label>
                      <select
                        className="kairo-input"
                        disabled={Boolean(regForm.requested_batch_id)}
                        value={regForm.internship_type}
                        onChange={(e) =>
                          setRegForm({ ...regForm, internship_type: e.target.value })
                        }
                      >
                        {TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="kairo-label">Duration *</label>
                      <select
                        className="kairo-input"
                        disabled={Boolean(regForm.requested_batch_id)}
                        value={regForm.duration_label}
                        onChange={(e) =>
                          setRegForm({ ...regForm, duration_label: e.target.value })
                        }
                      >
                        {DURATIONS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="kairo-label">
                      Preferred Domain *{' '}
                      {selectedBatch?.domains?.length > 1 && (
                        <span className="text-[#0062E6] font-normal">
                          (Select 1 of {selectedBatch.domains.length} domains in {selectedBatch.name})
                        </span>
                      )}
                    </label>
                    <select
                      required
                      disabled={Boolean(regForm.requested_batch_id) && availableDomains.length <= 1}
                      className="kairo-input"
                      value={regForm.preferred_domain_id}
                      onChange={(e) =>
                        setRegForm({ ...regForm, preferred_domain_id: e.target.value })
                      }
                    >
                      {availableDomains.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Step 4: Security */}
                <div className="space-y-4">
                  <h2 className="text-sm font-display font-bold uppercase tracking-wider text-[#07152E] flex items-center gap-2 border-b border-blue-600/10 pb-2">
                    <Lock className="w-4 h-4 text-[#0062E6]" />
                    4. Account Password
                  </h2>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="kairo-label">Password (Min 8 Characters) *</label>
                      <div className="relative">
                        <input
                          type={showPwd ? 'text' : 'password'}
                          required
                          minLength={8}
                          placeholder="Create password"
                          className="kairo-input pr-10"
                          value={regForm.password}
                          onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((p) => !p)}
                          aria-label={showPwd ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475D7D]"
                        >
                          {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="kairo-label">Confirm Password *</label>
                      <input
                        type={showPwd ? 'text' : 'password'}
                        required
                        minLength={8}
                        placeholder="Re-enter password"
                        className={`kairo-input ${
                          regForm.confirmPassword && regForm.password !== regForm.confirmPassword
                            ? 'border-red-400 focus:border-red-500'
                            : ''
                        }`}
                        value={regForm.confirmPassword}
                        onChange={(e) =>
                          setRegForm({ ...regForm, confirmPassword: e.target.value })
                        }
                      />
                      {regForm.confirmPassword && regForm.password !== regForm.confirmPassword && (
                        <p className="text-[11px] font-semibold text-red-600 mt-1">
                          Passwords do not match
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Step 5: Optional Documents */}
                <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/10 space-y-2.5">
                  <p className="text-xs font-bold text-[#07152E] flex items-center gap-1.5">
                    <FileBadge2 className="w-4 h-4 text-[#0062E6]" />
                    5. Student Documents (Optional — can also be uploaded later from My Profile)
                  </p>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {[
                      { key: 'aadhaar', label: 'Aadhaar Card' },
                      { key: 'passport_photo', label: 'Passport Photo' },
                      { key: 'college_id', label: 'College ID' },
                    ].map((doc) => (
                      <label
                        key={doc.key}
                        className="flex flex-col items-center justify-center p-3 rounded-xl bg-white border border-dashed border-blue-600/25 cursor-pointer hover:bg-blue-50/50 text-center transition-colors"
                      >
                        <Upload className="w-4 h-4 text-[#0062E6] mb-1" />
                        <span className="text-xs font-bold text-[#07152E]">{doc.label}</span>
                        <span className="text-[11px] text-[#475D7D] truncate max-w-full mt-0.5">
                          {docFiles[doc.key] ? docFiles[doc.key].name : 'Optional (JPG/PNG/PDF)'}
                        </span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp,.pdf"
                          className="hidden"
                          onChange={(e) =>
                            setDocFiles({ ...docFiles, [doc.key]: e.target.files?.[0] || null })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Submit & Back to Login */}
                <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="kairo-btn-primary w-full sm:flex-1 py-3.5 text-sm"
                  >
                    {submitting ? 'Submitting Application...' : 'Submit Internship Application'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <Link
                    to="/login"
                    className="kairo-btn-secondary w-full sm:w-auto py-3.5 px-5 text-sm"
                  >
                    Already Have an Account? Sign In
                  </Link>
                </div>
              </form>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-[#475D7D] mt-6">
          © 2026 KairoEdge Technologies Private Limited •{' '}
          <a
            href="https://kairoedge.com"
            target="_blank"
            rel="noreferrer"
            className="text-[#0062E6] font-semibold hover:underline"
          >
            kairoedge.com
          </a>
        </p>
      </main>
    </div>
  );
}
