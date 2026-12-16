import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Shield,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';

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
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });

  const redirectByRole = (role) => {
    if (role === 'student') navigate('/student');
    else if (role === 'teacher') navigate('/teacher');
    else if (role === 'admin') navigate('/admin');
    else if (role === 'super_admin') navigate('/superadmin');
  };

  useEffect(() => {
    if (user) {
      redirectByRole(user.role);
    }
  }, [user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    setSubmitting(true);
    try {
      const loggedUser = await login(loginForm.email, loginForm.password);
      toast.success(`Welcome back, ${loggedUser.name}!`);
      redirectByRole(loggedUser.role);
    } catch (err) {
      const msg = err.response?.data?.error || 'Unable to sign in. Please check credentials.';
      setErrorBanner(msg);
      toast.error(msg);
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
      toast.success(`Signed in as ${demo.label}: ${loggedUser.name}`);
      redirectByRole(loggedUser.role);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Demo login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F4F8FD]">
      {/* Left Executive Showcase (Proportional spacing, zero clipping at laptop & desktop heights) */}
      <div
        className="lg:col-span-6 relative overflow-hidden text-white p-6 sm:p-8 lg:px-10 lg:py-8 flex flex-col justify-between"
        style={{
          background:
            'radial-gradient(560px 380px at 88% 12%, rgba(14, 197, 243, 0.3), transparent 65%), radial-gradient(460px 340px at 8% 92%, rgba(0, 98, 230, 0.42), transparent 62%), linear-gradient(155deg, #040D1F 0%, #081C42 52%, #0052CC 100%)',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#0EC5F3]/15 blur-3xl" />

        {/* Top Brand Emblem */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white p-1 shadow-xl ring-2 ring-cyan-400/25 shrink-0 flex items-center justify-center">
            <img
              src="/images/kairoedge-logo-circle.jpg"
              alt="KairoEdge Technologies"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-xl"
            />
          </div>
          <div>
            <p className="font-display font-extrabold text-xl sm:text-2xl tracking-tight leading-none">
              Kairo<span className="text-[#0EC5F3]">Edge</span>
            </p>
            <p className="text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-blue-200/90 mt-1 font-semibold">
              Technologies Private Limited
            </p>
          </div>
        </div>

        {/* Center Hero Statement & Compact Pillars */}
        <div className="relative z-10 my-6 lg:my-auto py-2 space-y-5 max-w-lg">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-400/15 border border-cyan-300/25 text-[11px] font-bold tracking-wider text-cyan-200 mb-3">
              <Sparkles className="w-3.5 h-3.5 text-[#0EC5F3]" />
              INTERNSHIP MANAGEMENT PLATFORM
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[36px] font-display font-extrabold leading-[1.12] tracking-tight">
              Your Business,{' '}
              <span className="bg-gradient-to-r from-[#0EC5F3] via-[#38BDF8] to-[#93C5FD] bg-clip-text text-transparent">
                Our Technology
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-blue-100/85 mt-2.5 leading-relaxed">
              Unified workspace for KairoEdge OJT &amp; College Internship programs across Pune &amp;
              Ahilyanagar — live attendance, daily topic calendars, mentor review, and official letters.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[
              { val: '12+', lbl: 'Tech Domains' },
              { val: '10 Min', lbl: 'Live Presenty' },
              { val: 'QR', lbl: 'Official Letters' },
            ].map((stat) => (
              <div
                key={stat.lbl}
                className="rounded-xl bg-white/[0.08] border border-white/15 py-2.5 px-2 text-center backdrop-blur-sm"
              >
                <p className="text-base sm:text-lg font-display font-extrabold text-[#0EC5F3]">
                  {stat.val}
                </p>
                <p className="text-[10px] sm:text-[11px] font-semibold text-blue-100/80">
                  {stat.lbl}
                </p>
              </div>
            ))}
          </div>

          <div className="hidden sm:grid gap-2">
            {[
              {
                icon: Clock,
                title: 'Topic-Synced Classroom Attendance',
                desc: 'Live 10-minute check-in synced directly with daily taught topics.',
              },
              {
                icon: FileCheck2,
                title: 'Mentor Task Verification',
                desc: 'Direct review of intern screenshots, PDFs, and project archives.',
              },
              {
                icon: Award,
                title: 'Official KairoEdge Letterhead',
                desc: 'Offer, Joining & Completion PDFs with QR verification.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.06] border border-white/10"
                >
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#0EC5F3] to-[#0062E6] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white leading-tight">{item.title}</p>
                    <p className="text-[11px] text-blue-100/75 truncate mt-0.5">{item.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Address */}
        <div className="relative z-10 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-blue-200/85">
          <span className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#0EC5F3]" />
            Pashan Sus-road, Pune 411021 • Ahilyanagar Branch
          </span>
          <span className="font-semibold text-white">info@kairoedge.com</span>
        </div>
      </div>

      {/* Right Executive Sign-In Panel */}
      <div
        className="lg:col-span-6 flex flex-col items-center justify-center p-4 sm:p-8"
        style={{
          background:
            'radial-gradient(500px 340px at 80% 15%, rgba(14, 197, 243, 0.12), transparent 65%), radial-gradient(460px 320px at 15% 85%, rgba(0, 98, 230, 0.08), transparent 65%), #F4F8FD',
        }}
      >
        <div className="w-full max-w-[430px] my-auto">
          <div className="bg-white rounded-3xl border border-blue-600/15 shadow-[0_24px_55px_-15px_rgba(7,21,46,0.12)] overflow-hidden">
            <div
              className="h-1.5 w-full"
              style={{ background: 'linear-gradient(90deg, #0EC5F3 0%, #0062E6 60%, #07152E 100%)' }}
            />

            <div className="p-6 sm:p-7">
              {/* Centered Brand Logo */}
              <div className="flex flex-col items-center text-center pb-4 mb-5 border-b border-blue-600/10">
                <div className="overflow-hidden h-14 flex items-center justify-center mb-2">
                  <img
                    src="/images/kairoedge-logo-wide.jpg"
                    alt="KairoEdge Technologies Private Limited"
                    className="h-16 w-auto object-contain scale-125 mix-blend-multiply"
                  />
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-extrabold text-[#07152E] tracking-tight">
                  Sign in to KairoEdge IMS
                </h2>
                <p className="text-xs text-[#475D7D] mt-1">
                  Enter your credentials to access your internship workspace
                </p>
              </div>

              {errorBanner && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {errorBanner}
                </div>
              )}

              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <label className="kairo-label">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#475D7D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="you@kairoedge.com"
                      className="kairo-input pl-10 py-2.5"
                      value={loginForm.email}
                      onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="kairo-label">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#475D7D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      placeholder="Enter your password"
                      className="kairo-input pl-10 pr-10 py-2.5"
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
                  className="kairo-btn-primary w-full py-2.5 text-sm mt-1"
                >
                  {submitting ? 'Signing in...' : 'Sign In'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* Dedicated Separate Registration Button Directly Under Login Button */}
              <div className="mt-4 pt-4 border-t border-blue-600/10 space-y-2">
                <p className="text-[11px] font-semibold text-center text-[#475D7D]">
                  New intern joining a KairoEdge program?
                </p>
                <Link
                  to="/register"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border-2 border-[#0062E6]/25 bg-[#EFF6FF]/75 hover:bg-[#E0EEFF] text-[#0062E6] font-bold text-sm transition-all"
                >
                  <UserPlus className="w-4 h-4" />
                  Create New Account / Register
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {/* Clean Collapsible Demo Access (Keeps live login compact & executive) */}
              <div className="mt-4 pt-3 border-t border-blue-600/10">
                <button
                  type="button"
                  onClick={() => setShowDemo((v) => !v)}
                  className="w-full flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#475D7D] hover:text-[#0062E6] py-1 transition-colors"
                >
                  <span>Quick Demo Accounts</span>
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
          </div>

          <p className="text-center text-[11px] text-[#475D7D] mt-3.5">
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
        </div>
      </div>
    </div>
  );
}
