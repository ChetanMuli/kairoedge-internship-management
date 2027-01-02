import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileBadge2,
  FolderKanban,
  GraduationCap,
  Layers,
  Lock,
  Mail,
  Phone,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { CustomSelect } from '../../components/ui/Components';
import { ALL_COLLEGES } from '../../data/colleges';
import { COURSE_OPTIONS as COURSES } from '../../data/courses';

const YEARS = ['FY', 'SY', 'TY', 'Final Year', 'Passed out'];
const TYPES = ['OJT', 'College Internship'];
const DURATIONS = ['120 Hours', '45 Days', '3 Months', '6 Months'];

/** Resize/compress phone camera images so registration stays fast & under reverse-proxy limits. */
async function compressImageForUpload(file) {
  if (!file || !file.type || !file.type.startsWith('image/') || file.size <= 180 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          return resolve(file);
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob || blob.size >= file.size) return resolve(file);
            const cleanBase = (file.name || 'document').replace(/\.[^.]+$/, '');
            resolve(new File([blob], `${cleanBase}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.8
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function extractRegisterError(err) {
  const data = err?.response?.data;
  if (data && typeof data === 'object' && data.error) {
    return data.error;
  }
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed?.error) return parsed.error;
      } catch {
        // ignore JSON parse fallback
      }
    }
  }
  const status = err?.response?.status;
  if (status === 413) {
    return 'Uploaded files are too large for the server. Please upload smaller photos/PDFs or skip optional documents and upload later in My Profile.';
  }
  if (status === 429) {
    return 'Too many attempts from this network right now. Please wait 1 minute and try again.';
  }
  if (err?.code === 'ECONNABORTED') {
    return 'Upload timed out on your network. Please try again or skip optional documents and upload them later in My Profile.';
  }
  if (!err?.response) {
    return 'Network connection interrupted while submitting. Please check your internet and try again.';
  }
  return `Registration failed (${status}). Please try again.`;
}

export default function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [domains, setDomains] = useState([]);
  const [collegeList, setCollegeList] = useState(ALL_COLLEGES);
  const [openBatches, setOpenBatches] = useState([]);
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [regSuccess, setRegSuccess] = useState(false);

  const [collegeCity, setCollegeCity] = useState('All');
  const [selectedCollegeOption, setSelectedCollegeOption] = useState('');
  const [customCollege, setCustomCollege] = useState('');

  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    mobile: '',
    dob: '',
    course: 'B.Tech',
    year: 'Final Year',
    requested_batch_id: '',
    internship_type: '',
    duration_label: '',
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
        const cols = res.data.colleges || [];
        setDomains(list);
        setOpenBatches(batches);
        if (cols.length) setCollegeList(cols);
      })
      .catch(() => {});
  }, []);

  const collegeCities = useMemo(() => {
    const unique = Array.from(new Set(collegeList.map((c) => c.city).filter(Boolean)));
    return ['All', ...unique];
  }, [collegeList]);

  const filteredColleges = useMemo(() => {
    return collegeList.filter((c) => collegeCity === 'All' || c.city === collegeCity);
  }, [collegeList, collegeCity]);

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
      setRegForm((prev) => ({
        ...prev,
        requested_batch_id: '',
        internship_type: '',
        duration_label: '',
        preferred_domain_id: '',
      }));
      return;
    }
    if (batchId === 'CUSTOM') {
      setRegForm((prev) => ({
        ...prev,
        requested_batch_id: 'CUSTOM',
        internship_type: prev.internship_type || '',
        duration_label: prev.duration_label || '',
        preferred_domain_id: '',
      }));
      return;
    }
    const chosen = openBatches.find((b) => String(b.id) === String(batchId));
    if (chosen) {
      const doms = chosen.domains?.length ? chosen.domains : chosen.domain_id ? [{ id: chosen.domain_id }] : [];
      const singleDomId = doms.length === 1 && doms[0]?.id ? String(doms[0].id) : '';
      setRegForm((prev) => ({
        ...prev,
        requested_batch_id: String(chosen.id),
        internship_type: chosen.type,
        duration_label: chosen.duration_label || `${chosen.duration_months} Months`,
        preferred_domain_id: singleDomId,
      }));
    }
  };

  const showRegisterError = (msg) => {
    setErrorBanner(msg);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorBanner('');

    if (!regForm.requested_batch_id) {
      showRegisterError('Please select an Internship Program');
      return;
    }

    if (!regForm.preferred_domain_id) {
      showRegisterError('Please select your preferred internship domain');
      return;
    }

    if (!regForm.internship_type) {
      showRegisterError('Please select an Internship Type');
      return;
    }

    if (!regForm.duration_label) {
      showRegisterError('Please select Internship Duration');
      return;
    }

    const finalCollege =
      selectedCollegeOption === 'OTHER' ? customCollege.trim() : selectedCollegeOption.trim();
    if (!finalCollege) {
      showRegisterError('Please select your College / Institute or enter it under Other');
      return;
    }

    const cleanPwd = regForm.password.trim();
    const cleanConfirmPwd = regForm.confirmPassword.trim();
    if (cleanPwd.length < 8) {
      showRegisterError('Password must be at least 8 characters');
      return;
    }

    if (cleanPwd !== cleanConfirmPwd) {
      showRegisterError('Password and Confirm Password do not match');
      return;
    }

    setSubmitting(true);
    try {
      const [aadhaarFile, passportFile, collegeIdFile] = await Promise.all([
        docFiles.aadhaar ? compressImageForUpload(docFiles.aadhaar) : null,
        docFiles.passport_photo ? compressImageForUpload(docFiles.passport_photo) : null,
        docFiles.college_id ? compressImageForUpload(docFiles.college_id) : null,
      ]);

      const totalBytes =
        (aadhaarFile?.size || 0) + (passportFile?.size || 0) + (collegeIdFile?.size || 0);
      if (totalBytes > 24 * 1024 * 1024) {
        showRegisterError(
          'Total uploaded documents exceed 24 MB. Please select smaller files or upload them later in My Profile.'
        );
        return;
      }

      const fd = new FormData();
      fd.append('name', regForm.name.trim());
      fd.append('email', regForm.email.trim());
      fd.append('mobile', regForm.mobile.trim());
      if (regForm.dob) fd.append('dob', regForm.dob);
      fd.append('college', finalCollege);
      fd.append('course', regForm.course);
      fd.append('year', regForm.year);
      if (regForm.requested_batch_id && regForm.requested_batch_id !== 'CUSTOM') {
        fd.append('requested_batch_id', regForm.requested_batch_id);
      }
      fd.append('internship_type', regForm.internship_type);
      fd.append('duration_label', regForm.duration_label);
      fd.append('preferred_domain_id', regForm.preferred_domain_id);
      fd.append('password', cleanPwd);

      if (aadhaarFile) fd.append('aadhaar', aadhaarFile);
      if (passportFile) fd.append('passport_photo', passportFile);
      if (collegeIdFile) fd.append('college_id', collegeIdFile);

      await api.post('/auth/register', fd, { timeout: 120000 });
      setRegSuccess(true);
      setDocFiles({ aadhaar: null, passport_photo: null, college_id: null });
    } catch (err) {
      showRegisterError(extractRegisterError(err));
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
                {/* Step 1: Select Internship Program THEN Choose Preferred Domain */}
                <div className="p-4 sm:p-5 rounded-2xl bg-[#EFF6FF]/85 border border-blue-200 space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="kairo-label text-[#0062E6] flex items-center gap-1.5 mb-1.5">
                        <FolderKanban className="w-4 h-4" />
                        1. Select Internship Program *
                      </label>
                      <CustomSelect
                        value={regForm.requested_batch_id}
                        onChange={(val) => handleBatchSelect(val)}
                        searchable={openBatches.length > 5}
                        searchPlaceholder="Search open internships..."
                        placeholder="-- Select Internship Program --"
                        icon={FolderKanban}
                        options={[
                          ...openBatches.map((b) => ({
                            value: String(b.id),
                            label: b.name,
                            sublabel: `${b.domain_names || b.domain_name || 'Multi-Domain'} • Starts ${b.start_date}`,
                            badge: `${b.type} • ${b.duration_label || `${b.duration_months}M`}`,
                          })),
                          {
                            value: 'CUSTOM',
                            label: 'Custom / General Track',
                            sublabel: 'Pick Track Type, Duration & Domain manually below',
                          },
                        ]}
                      />
                    </div>

                    <div>
                      <label className="kairo-label text-[#0062E6] flex items-center gap-1.5 mb-1.5">
                        <Layers className="w-4 h-4" />
                        Choose Preferred Domain *
                      </label>
                      <CustomSelect
                        value={regForm.preferred_domain_id}
                        onChange={(val) => setRegForm({ ...regForm, preferred_domain_id: val })}
                        searchable={availableDomains.length > 6}
                        searchPlaceholder="Search technology domain..."
                        icon={Layers}
                        placeholder="-- Select Domain --"
                        options={availableDomains.map((d) => ({
                          value: String(d.id),
                          label: d.name,
                          sublabel: selectedBatch ? `Included in ${selectedBatch.name}` : undefined,
                        }))}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#475D7D]">
                    {selectedBatch
                      ? `Selected "${selectedBatch.name}" (${selectedBatch.type}, ${selectedBatch.duration_label || `${selectedBatch.duration_months} Months`}). Choose the domain you want from this internship's available tracks.`
                      : 'First select an active Internship above, then pick the domain you want to pursue inside it.'}
                  </p>
                </div>

                {/* Step 2: Personal Details */}
                <div className="space-y-4">
                  <h2 className="text-sm font-display font-bold uppercase tracking-wider text-[#07152E] flex items-center gap-2 border-b border-blue-600/10 pb-2">
                    <User className="w-4 h-4 text-[#0062E6]" />
                    2. Personal &amp; Contact Information
                  </h2>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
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
                          placeholder="9876543210"
                          className="kairo-input pl-9"
                          value={regForm.mobile}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            const normalized =
                              digits.length === 12 && digits.startsWith('91')
                                ? digits.slice(2)
                                : digits.length === 11 && digits.startsWith('0')
                                ? digits.slice(1)
                                : digits.slice(0, 10);
                            setRegForm({ ...regForm, mobile: normalized });
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="kairo-label">Date of Birth (Optional)</label>
                      <input
                        type="date"
                        className="kairo-input"
                        value={regForm.dob}
                        onChange={(e) => setRegForm({ ...regForm, dob: e.target.value })}
                      />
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
                        College / Institute ({filteredColleges.length} listed) *
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {collegeCities.map((city) => (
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

                    <CustomSelect
                      value={selectedCollegeOption}
                      onChange={(val) => setSelectedCollegeOption(val)}
                      searchable
                      searchPlaceholder="Search college (e.g. COEP, PICT, Sanjivani)..."
                      placeholder={`Select your college (${filteredColleges.length} available)...`}
                      icon={Building2}
                      options={[
                        ...filteredColleges.map((c) => ({
                          value: c.name,
                          label: c.name,
                          badge: c.city,
                        })),
                        {
                          value: 'OTHER',
                          label: 'Other (Enter College Name Manually)',
                          sublabel: 'Type your college name if not listed above',
                          badge: 'Custom',
                        },
                      ]}
                    />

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
                      <CustomSelect
                        value={regForm.course}
                        onChange={(val) => setRegForm({ ...regForm, course: val })}
                        options={COURSES.map((c) => ({ value: c, label: c }))}
                      />
                    </div>
                    <div>
                      <label className="kairo-label">Academic Year *</label>
                      <CustomSelect
                        value={regForm.year}
                        onChange={(val) => setRegForm({ ...regForm, year: val })}
                        options={YEARS.map((y) => ({ value: y, label: y }))}
                      />
                    </div>
                    <div>
                      <label className="kairo-label">Internship Type *</label>
                      <CustomSelect
                        disabled={Boolean(selectedBatch)}
                        placeholder="-- Select Type --"
                        value={regForm.internship_type}
                        onChange={(val) => setRegForm({ ...regForm, internship_type: val })}
                        options={TYPES.map((t) => ({ value: t, label: t }))}
                      />
                    </div>
                    <div>
                      <label className="kairo-label">Duration *</label>
                      <CustomSelect
                        disabled={Boolean(selectedBatch)}
                        placeholder="-- Select Duration --"
                        value={regForm.duration_label}
                        onChange={(val) => setRegForm({ ...regForm, duration_label: val })}
                        options={DURATIONS.map((d) => ({ value: d, label: d }))}
                        icon={Clock}
                      />
                    </div>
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
                          autoComplete="new-password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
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
                        autoComplete="new-password"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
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
                          accept=".jpg,.jpeg,.jfif,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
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
