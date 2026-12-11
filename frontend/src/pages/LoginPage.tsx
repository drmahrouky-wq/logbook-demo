import { AlertCircle, ArrowRight, Lock, Shield, UserCheck } from 'lucide-react';
import React, { useState } from 'react';
import { KasralainyMark } from '../components/AppShell';
import { PolicyBanner } from '../components/PolicyBanner';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../lib/api';

const DEMO_ACCOUNTS = [
  {
    role: 'Trainee (Vascular)',
    email: 'trainee@kasralainy.edu.eg',
    name: 'Dr. Ahmed El-Masry',
    desc: 'Log operations in OR/CathLab & track step-by-step mastery'
  },
  {
    role: 'Consultant (Vascular)',
    email: 'consultant@kasralainy.edu.eg',
    name: 'Prof. Dr. Tarek Abdel-Fattah',
    desc: '1-tap approvals, step overrides & Monthly CBD/Presentation grader'
  },
  {
    role: 'Chairman / Admin',
    email: 'chairman@kasralainy.edu.eg',
    name: 'Prof. Dr. Hisham El-Gammal',
    desc: 'Cohort audit, CSV/PDF exam eligibility export & JSON Pack Manager'
  },
  {
    role: 'Trainee (Pediatric)',
    email: 'peds.trainee@kasralainy.edu.eg',
    name: 'Dr. Youssef Mansour',
    desc: 'Test multi-specialty Pediatric Surgery pack out of the box'
  }
];

export function LoginPage() {
  const { login, privacyPolicy } = useAuth();
  const [email, setEmail] = useState('trainee@kasralainy.edu.eg');
  const [password, setPassword] = useState('Kasralainy2026!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('Kasralainy2026!');
    setError(null);
    setSubmitting(true);
    try {
      await login(demoEmail, 'Kasralainy2026!');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <PolicyBanner />

      <div className="mx-auto flex min-h-[calc(100vh-44px)] max-w-5xl flex-col justify-center px-4 py-8 lg:flex-row lg:items-center lg:gap-10">
        {/* Institutional Hero */}
        <div className="mb-8 space-y-5 lg:mb-0 lg:w-1/2">
          <div className="inline-flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
            <KasralainyMark className="h-10 w-10" />
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-700">
                Cairo University
              </div>
              <div className="text-sm font-extrabold text-slate-900">
                Kasralainy Faculty of Medicine
              </div>
            </div>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Surgical Competency eLogbook &amp; Workplace Assessment
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
            Self-hosted, JSON-driven multi-specialty residency tracking and workplace-based
            assessment platform built for fast OR/CathLab entry and Egyptian Law 151/2020
            patient data sovereignty.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="mb-1 flex items-center gap-2 text-xs font-bold text-slate-900">
                <Shield className="h-4 w-4 text-teal-700" />
                <span>Institutional Access &amp; Privacy</span>
              </div>
              <p className="text-xs text-slate-600">
                Reachable from any authorized network over HTTPS; optional ticket masking via{' '}
                <code>REDACT_HOSPITAL_TICKETS</code>.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="mb-1 flex items-center gap-2 text-xs font-bold text-slate-900">
                <Lock className="h-4 w-4 text-teal-700" />
                <span>100% On-Premise Stack</span>
              </div>
              <p className="text-xs text-slate-600">
                Zero external cloud calls or CDNs. All fonts, icons, and packs bundled locally.
              </p>
            </div>
          </div>
        </div>

        {/* Sign-in Card */}
        <div className="w-full lg:w-1/2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-md sm:p-8">
            <h2 className="text-xl font-bold text-slate-900">Sign in to eLogbook</h2>
            <p className="mt-1 text-xs text-slate-500">
              Use your Kasralainy institutional email and password.
            </p>

            {error && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Institutional Email
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@kasralainy.edu.eg"
                  className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Password
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="tap-target flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60"
              >
                <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Quick Demo Account Switcher */}
            {(!privacyPolicy || privacyPolicy.appEnv === 'development') && (
              <div className="mt-6 border-t border-slate-200 pt-5">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <UserCheck className="h-3.5 w-3.5 text-teal-700" />
                    <span>1-Click Demo Accounts</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Pass: Kasralainy2026!
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DEMO_ACCOUNTS.map((acct) => (
                    <button
                      key={acct.email}
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleQuickDemoLogin(acct.email)}
                      className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-left transition hover:border-teal-500 hover:bg-teal-50/50"
                    >
                      <span className="text-[11px] font-bold text-teal-800">{acct.role}</span>
                      <span className="text-xs font-semibold text-slate-900">{acct.name}</span>
                      <span className="mt-0.5 text-[10px] leading-snug text-slate-500">
                        {acct.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
