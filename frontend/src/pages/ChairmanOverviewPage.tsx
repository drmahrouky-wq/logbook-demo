import {
  Award,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Users
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { AdminOverviewResponse } from '../types';

export function ChairmanOverviewPage() {
  const { activeSpecialtyId } = useAuth();
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeSpecialtyId) return;
    let mounted = true;
    setLoading(true);
    apiFetch<AdminOverviewResponse>(
      `/api/admin/overview?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
    )
      .then((res) => {
        if (mounted) setOverview(res);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [activeSpecialtyId]);

  if (loading || !overview) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading department cohort overview...
      </div>
    );
  }

  const { kpis, trainees, procedures, privacyPolicy } = overview;
  const maxProcTotal = Math.max(1, ...procedures.map((p) => p.total));

  const csvUrl = `/api/admin/export/csv?specialty_id=${encodeURIComponent(activeSpecialtyId)}`;
  const pdfUrl = `/api/admin/export/pdf?specialty_id=${encodeURIComponent(activeSpecialtyId)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
            Department Overview &amp; Exam Audit
          </h1>
          <p className="text-xs text-slate-500">
            {overview.specialty_name} · Cohort volumes, independent-step attainment &amp;
            eligibility exports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={csvUrl}
            className="tap-target inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-700" />
            <span>Export CSV</span>
          </a>

          <a
            href={pdfUrl}
            className="tap-target inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800"
          >
            <FileText className="h-4 w-4 text-teal-400" />
            <span>Download PDF Report</span>
            <Download className="h-3.5 w-3.5 opacity-80" />
          </a>
        </div>
      </div>

      {privacyPolicy.redactHospitalTickets && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            Ticket redaction enabled (REDACT_HOSPITAL_TICKETS=true): CSV &amp; PDF exports
            mask all patient hospital ticket numbers per institutional policy.
          </span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Total Operations</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {kpis.total_operations}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis.pending_operations} pending review
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Verification Rate</div>
          <div className="mt-1 text-2xl font-extrabold text-teal-700">
            {kpis.verification_rate_pct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis.verified_operations} consultant-signed
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Independent (I)</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            {kpis.independent_step_pct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Of verified operative steps</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Active Trainees</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {kpis.active_trainees}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Enrolled in specialty</div>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-1">
          <div className="text-xs font-semibold text-slate-500">Avg CBD Entrustment</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {kpis.avg_entrustability !== null ? `${kpis.avg_entrustability}/3` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {kpis.cbd_assessments_count} academic evaluations
          </div>
        </div>
      </div>

      {/* Cohort Trainee Attainment Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Users className="h-4 w-4 text-teal-700" />
            <span>Cohort Trainee Attainment &amp; Exam Eligibility</span>
          </h2>
          <span className="text-[11px] font-medium text-slate-500">
            Criteria: Verified cases &amp; Independent step ratio
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Trainee</th>
                <th className="px-4 py-3">Cases (Ver / Tot)</th>
                <th className="px-4 py-3">Verified Steps (O / A / S / I)</th>
                <th className="px-4 py-3">Independent %</th>
                <th className="px-4 py-3">Monthly CBD</th>
                <th className="px-4 py-3">Exam Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trainees.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{t.full_name}</div>
                    <div className="text-[11px] text-slate-500">
                      {t.training_level || t.email}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                    {t.verified_cases} / {t.total_cases}
                    {t.pending_cases > 0 && (
                      <span className="ml-1.5 text-[10px] font-sans font-semibold text-amber-700">
                        ({t.pending_cases} pend)
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                        O:{t.step_counts.O || 0}
                      </span>
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-800">
                        A:{t.step_counts.A || 0}
                      </span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">
                        S:{t.step_counts.S || 0}
                      </span>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-900">
                        I:{t.step_counts.I || 0}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                        <div
                          style={{ width: `${t.independent_pct}%` }}
                          className="h-full bg-emerald-600"
                        />
                      </div>
                      <span className="font-mono font-bold text-slate-900">
                        {t.independent_pct}%
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700">
                    {t.avg_entrustability !== null ? (
                      <span className="inline-flex items-center gap-1">
                        <Award className="h-3.5 w-3.5 text-teal-700" />
                        {t.avg_entrustability.toFixed(1)}/3 ({t.cbd_count})
                      </span>
                    ) : (
                      <span className="text-slate-400">No CBD yet</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {t.exam_eligible ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        Eligible
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        In Progress
                      </span>
                    )}
                  </td>
                </tr>
              ))}
              {trainees.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No trainees registered in this specialty yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Procedure Volume Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="mb-3.5 flex items-center gap-2 text-sm font-bold text-slate-900">
          <BarChart3 className="h-4 w-4 text-teal-700" />
          <span>Procedure Volume Distribution</span>
        </h2>

        <div className="space-y-3">
          {procedures.map((proc) => (
            <div key={proc.procedure_id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">{proc.procedure_name}</span>
                  <span className="ml-2 text-[11px] text-slate-500">
                    ({proc.category})
                  </span>
                </div>
                <span className="font-mono font-semibold text-slate-700">
                  {proc.verified} verified / {proc.total} total
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${(proc.total / maxProcTotal) * 100}%` }}
                  className="h-full rounded-full bg-slate-300"
                />
                <div
                  style={{ width: `${(proc.verified / maxProcTotal) * 100}%` }}
                  className="absolute inset-y-0 left-0 rounded-full bg-teal-600"
                />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
