import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  HelpCircle,
  Lock,
  Mail,
  MapPin,
  Phone,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/ui/Components';

const DEMO_ACCOUNTS = [
  { label: 'Student', email: 'rohan.intern@kairoedge.com', pass: 'Student@1234', icon: GraduationCap },
  { label: 'Teacher', email: 'aarav.mentor@kairoedge.com', pass: 'Teacher@1234', icon: Users },
  { label: 'Admin', email: 'admin@kairoedge.com', pass: 'Admin@1234', icon: UserCheck },
  { label: 'Super Admin', email: 'superadmin@kairoedge.com', pass: 'Admin@1234', icon: Shield },
];

export default function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();

  const [showPwd, setShowPwd] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [supportMeta, setSupportMeta] = useState({
    phone: '+91 7083642355',
    email: 'info@kairoedge.com',
    address: 'Swami Samarth Society, F-14, Sai Chowk, Pashan Sus-road, Pune 411021',
    website: 'https://kairoedge.com',
  });

  const redirectByRole = (role) => {
    if (role === 'student') navigate('/student');
    else if (role === 'teacher') navigate('/teacher');
    else if (role === 'admin') navigate('/admin');
    else if (role === 'super_admin') navigate('/superadmin');
  };

  useEffect(() => {
    if (user) redirectByRole(user.role);
  }, [user]);

  useEffect(() => {
    api
      .get('/auth/public-meta')
      .then((res) => {
        const c = res.data?.company;
        if (c) {
          setSupportMeta((prev) => ({
            phone: c.phone || prev.phone,
            email: c.email || prev.email,
            address: c.address || prev.address,
            website: c.website || prev.website,
          }));
        }
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    setSubmitting(true);
    try {
      const loggedUser = await login(loginForm.email, loginForm.password);
      redirectByRole(loggedUser.role);
    } catch (err) {
      setErrorBanner(err.response?.data?.error || 'Unable to sign in. Please check credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demo) => {
    setLoginForm({ email: demo.email, password: demo.pass });
    setErrorBanner('');
    setSubmitting(true);
    try {
      const loggedUser = await login(demo.email, demo.pass);
      redirectByRole(loggedUser.role);
    } catch (err) {
      setErrorBanner(err.response?.data?.error || 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden grid lg:grid-cols-12 bg-[#F8FBFF] overflow-x-hidden">
      {/* Left Clean Executive Banner (Minimal, crisp live production feel) */}
      <div
        className="hidden lg:flex lg:col-span-5 relative overflow-hidden text-white px-9 py-8 flex-col justify-between"
        style={{
          background:
            'radial-gradient(520px 360px at 90% 10%, rgba(14, 197, 243, 0.25), transparent 65%), radial-gradient(460px 340px at 10% 95%, rgba(0, 98, 230, 0.42), transparent 65%), linear-gradient(155deg, #040D1F 0%, #081C42 55%, #0052CC 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />

        {/* Brand & Live Status */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white p-1 shadow-lg ring-2 ring-cyan-400/25 shrink-0 flex items-center justify-center">
              <img
                src="/images/kairoedge-logo-circle.jpg"
                alt="KairoEdge Technologies"
                className="w-9 h-9 object-contain rounded-xl"
              />
            </div>
            <div>
              <p className="font-display font-extrabold text-xl tracking-tight leading-none">
                Kairo<span className="text-[#0EC5F3]">Edge</span>
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-blue-200/85 mt-1 font-semibold">
                Technologies Pvt. Ltd.
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-[11px] font-bold text-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Live Portal
          </span>
        </div>

        {/* Clean Center Focus (Minimal uncluttered info) */}
        <div className="relative z-10 my-auto space-y-6 max-w-md">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-400/15 border border-cyan-300/25 text-[11px] font-bold tracking-wider text-cyan-200 mb-3">
              <Sparkles className="w-3.5 h-3.5 text-[#0EC5F3]" />
              KAIROEDGE INTERNSHIP PORTAL
            </div>

            <h1 className="text-[36px] font-display font-extrabold leading-[1.12] tracking-tight">
              Your Business,{' '}
              <span className="bg-gradient-to-r from-[#0EC5F3] via-[#38BDF8] to-[#93C5FD] bg-clip-text text-transparent">
                Our Technology
              </span>
            </h1>

            <p className="text-sm text-blue-100/85 mt-3 leading-relaxed">
              Official operations workspace for KairoEdge OJT &amp; College Internship programs —
              attendance, project teams, deliverables, and authenticated letters in one place.
            </p>
          </div>

          <div className="space-y-2.5 text-xs text-blue-100/90">
            {[
              'Real-time Classroom & Online Presenty Tracking',
              'Structured Internship Project Teams & Mentor Reviews',
              'QR-Verified Offer, Joining & Completion Certificates',
            ].map((line) => (
              <div key={line} className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#0EC5F3] shrink-0" />
                <span className="font-medium">{line}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Minimal Footer */}
        <div className="relative z-10 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-[11px] text-blue-100/80">
          <span className="flex items-center gap-1.5 truncate">
            <MapPin className="w-3.5 h-3.5 text-[#0EC5F3] shrink-0" />
            Pune &amp; Ahilyanagar, Maharashtra
          </span>
          <a
            href={supportMeta.website || 'https://kairoedge.com'}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-bold text-[#0EC5F3] hover:underline shrink-0"
          >
            <Globe className="w-3.5 h-3.5" /> kairoedge.com
          </a>
        </div>
      </div>

      {/* Right Airy Floating-Shape Sign-In Canvas (WardSetu-inspired clean layout in KairoEdge colors) */}
      <div className="lg:col-span-7 relative flex flex-col items-center justify-center p-4 sm:p-8 min-h-[100dvh] lg:min-h-0 overflow-hidden bg-gradient-to-br from-[#F8FBFF] via-white to-[#EEF6FF]">
        {/* Organic Soft Gradient Blobs Behind Card */}
        <div
          className="pointer-events-none absolute -top-20 -left-24 w-72 h-72 sm:w-96 sm:h-96 opacity-45"
          style={{
            background: 'linear-gradient(135deg, #BAE6FD 0%, #60A5FA 100%)',
            borderRadius: '44% 56% 52% 48% / 48% 42% 58% 52%',
          }}
        />
        <div
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 right-[-60px] sm:right-8 w-64 h-64 sm:w-80 sm:h-80 opacity-50"
          style={{
            background: 'linear-gradient(145deg, #0EC5F3 0%, #0062E6 100%)',
            borderRadius: '54% 46% 38% 62% / 44% 58% 42% 56%',
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-16 left-1/4 w-44 h-44 sm:w-56 sm:h-56 opacity-35"
          style={{
            background: 'linear-gradient(135deg, #38BDF8 0%, #2563EB 100%)',
            borderRadius: '60% 40% 55% 45% / 45% 60% 40% 55%',
          }}
        />

        {/* Centered Auth Stack */}
        <div className="relative z-10 w-full max-w-[410px] flex flex-col items-center">
          {/* Top Centered Brand & Title (Airy & clean above card like reference) */}
          <div className="flex flex-col items-center text-center mb-4">
            <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-white/90 border border-blue-600/15 shadow-sm mb-2.5">
              <img
                src="/images/kairoedge-logo-circle.jpg"
                alt="KairoEdge"
                className="w-7 h-7 object-contain rounded-lg"
              />
              <span className="font-display font-extrabold text-base text-[#07152E]">
                Kairo<span className="text-[#0062E6]">Edge</span> IMS
              </span>
            </div>
            <span className="px-3 py-0.5 rounded-full bg-[#EFF6FF] border border-blue-600/15 text-[10px] font-bold uppercase tracking-widest text-[#0062E6] mb-1.5">
              INTERNSHIP WORKSPACE
            </span>
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-[#07152E] tracking-tight">
              Sign in
            </h2>
          </div>

          {/* Crisp Floating White Card */}
          <div className="w-full bg-white/95 backdrop-blur-md rounded-3xl border border-blue-600/10 shadow-[0_24px_60px_-15px_rgba(7,21,46,0.16)] p-5 sm:p-7">
            {errorBanner && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {errorBanner}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="kairo-label normal-case text-[13px] font-bold text-[#07152E] tracking-normal">
                  Your email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#475D7D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    placeholder="e.g. you@kairoedge.com"
                    className="kairo-input pl-10 py-2.5 bg-[#F9FBFF]"
                    value={loginForm.email}
                    onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="kairo-label normal-case text-[13px] font-bold text-[#07152E] tracking-normal">
                  Your password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#475D7D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    placeholder="Enter your password"
                    className="kairo-input pl-10 pr-10 py-2.5 bg-[#F9FBFF]"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((p) => !p)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475D7D] hover:text-[#07152E]"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-full text-sm font-bold text-white shadow-[0_12px_28px_-6px_rgba(0,98,230,0.45)] transition-all hover:brightness-105 active:scale-[0.99] inline-flex items-center justify-center gap-2 disabled:opacity-60"
                style={{ background: 'linear-gradient(90deg, #00A8E8 0%, #0062E6 55%, #0B2559 100%)' }}
              >
                {submitting ? 'Signing in...' : 'Sign in'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {/* Side-by-Side Forgot Password & Register Actions (Matching Reference Layout) */}
            <div className="grid grid-cols-2 gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="py-2.5 px-3 rounded-xl border border-blue-600/15 bg-[#F8FBFF] hover:bg-[#EFF6FF] text-xs font-bold text-[#07152E] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#0062E6]" />
                Forgot password?
              </button>
              <Link
                to="/register"
                className="py-2.5 px-3 rounded-xl border border-blue-600/20 bg-[#EFF6FF] hover:bg-[#DCEBFF] text-xs font-bold text-[#0062E6] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Register
              </Link>
            </div>

            {/* Collapsible Quick Demo Access */}
            <div className="mt-4 pt-3 border-t border-blue-600/10">
              <button
                type="button"
                onClick={() => setShowDemo((v) => !v)}
                className="w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#475D7D] hover:text-[#0062E6] py-1 transition-colors"
              >
                <span>Quick Demo Access</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showDemo ? 'rotate-180' : ''}`}
                />
              </button>

              {showDemo && (
                <div className="grid grid-cols-2 gap-2 mt-2.5">
                  {DEMO_ACCOUNTS.map((d) => {
                    const Icon = d.icon;
                    return (
                      <button
                        key={d.label}
                        type="button"
                        disabled={submitting}
                        onClick={() => handleDemoLogin(d)}
                        className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#F4F8FD] hover:bg-[#E8F2FC] border border-blue-600/15 text-xs font-bold text-[#07152E] transition-colors"
                      >
                        <Icon className="w-3.5 h-3.5 text-[#0062E6] shrink-0" />
                        <span>{d.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-[#475D7D] mt-4 text-center">
            © 2026 KairoEdge Technologies Private Limited
          </p>
        </div>
      </div>

      {/* Forgot Password & Support Contact Modal */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Forgot Password & Support"
        subtitle="Contact KairoEdge Administration to reset or verify your portal credentials"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#F4F8FD] border border-blue-600/15 text-xs text-[#07152E] leading-relaxed">
            For security, account password resets are handled by KairoEdge Support. Please reach
            out using the official contact details below with your registered email address and name:
          </div>

          <div className="space-y-2.5">
            <a
              href={`tel:${supportMeta.phone.replace(/\s+/g, '')}`}
              className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-blue-600/15 hover:border-[#0062E6]/40 hover:bg-[#F8FBFF] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#0062E6] flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#475D7D]">
                  Support Helpline
                </p>
                <p className="text-sm font-bold text-[#07152E]">{supportMeta.phone}</p>
              </div>
            </a>

            <a
              href={`mailto:${supportMeta.email}?subject=KairoEdge%20IMS%20Password%20Reset%20Request`}
              className="flex items-center gap-3 p-3.5 rounded-2xl bg-white border border-blue-600/15 hover:border-[#0062E6]/40 hover:bg-[#F8FBFF] transition-all"
            >
              <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#0062E6] flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#475D7D]">
                  Support Email
                </p>
                <p className="text-sm font-bold text-[#0062E6]">{supportMeta.email}</p>
              </div>
            </a>

            <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#F4F8FD] border border-blue-600/10">
              <div className="w-10 h-10 rounded-xl bg-white text-[#0062E6] flex items-center justify-center shrink-0 border border-blue-600/10">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#475D7D]">
                  KairoEdge Office
                </p>
                <p className="text-xs font-medium text-[#07152E] mt-0.5 leading-relaxed">
                  {supportMeta.address}
                </p>
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="kairo-btn-primary text-xs px-5"
            >
              Got it
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
