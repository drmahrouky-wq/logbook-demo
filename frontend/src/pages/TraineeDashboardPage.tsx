import {
  Activity,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquare,
  PlusCircle
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { CompetencyBadge } from '../components/CompetencyBadge';
import { OperationStatusPill, TicketNumberBadge } from '../components/StatusPill';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { CbdAssessment, OperationRecord, ProgressResponse } from '../types';

export function TraineeDashboardPage({
  onGoToLogOperation
}: {
  onGoToLogOperation: () => void;
}) {
  const { activeSpecialtyId } = useAuth();
  const [progress, setProgress] = useState<ProgressResponse | null>(null);
  const [operations, setOperations] = useState<OperationRecord[]>([]);
  const [cbdAssessments, setCbdAssessments] = useState<CbdAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedProcId, setExpandedProcId] = useState<string | null>(null);

  useEffect(() => {
    if (!activeSpecialtyId) return;
    let mounted = true;
    setLoading(true);
    Promise.all([
      apiFetch<ProgressResponse>(
        `/api/operations/progress?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
      ),
      apiFetch<{ operations: OperationRecord[] }>(
        `/api/operations?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
      ),
      apiFetch<{ assessments: CbdAssessment[] }>(
        `/api/cbd?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
      )
    ])
      .then(([progRes, opsRes, cbdRes]) => {
        if (!mounted) return;
        setProgress(progRes);
        setOperations(opsRes.operations);
        setCbdAssessments(cbdRes.assessments);
        if (progRes.procedures.length > 0 && !expandedProcId) {
          setExpandedProcId(progRes.procedures[0].procedure_id);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [activeSpecialtyId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading || !progress) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading competency mastery matrix...
      </div>
    );
  }

  const { summary } = progress;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
            Competency Progress Matrix
          </h1>
          <p className="text-xs text-slate-500">
            {progress.specialty_name} · Consultant-verified step mastery (S vs. I)
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToLogOperation}
          className="tap-target inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-800"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Log New Operation</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Total Logged</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {summary.total_logged}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.pending_cases} awaiting verification
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Consultant Verified</div>
          <div className="mt-1 text-2xl font-extrabold text-teal-700">
            {summary.verified_cases}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {summary.verified_steps_total} verified steps
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Supervised (S) Steps</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-600">
            {summary.verified_level_totals.S || 0}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Assisted (A): {summary.verified_level_totals.A || 0}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold text-slate-500">Independent (I)</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            {summary.verified_level_totals.I || 0}
            <span className="ml-1.5 text-sm font-bold text-emerald-600">
              ({summary.independent_pct}%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Of verified operative steps</div>
        </div>
      </div>

      {/* Step-by-Step Procedure Mastery Matrix */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Activity className="h-4 w-4 text-teal-700" />
            <span>Procedure &amp; Step-Level Mastery Matrix</span>
          </h2>
          <div className="hidden items-center gap-2 text-[11px] text-slate-500 sm:flex">
            {progress.competency_levels.map((lvl) => (
              <span key={lvl.code}>
                <strong>{lvl.code}</strong>: {lvl.label}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {progress.procedures.map((proc) => {
            const expanded = expandedProcId === proc.procedure_id;
            return (
              <div
                key={proc.procedure_id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedProcId(expanded ? null : proc.procedure_id)
                  }
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-slate-50"
                >
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wide text-teal-700">
                      {proc.category}
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {proc.procedure_name}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-xs font-bold text-slate-900">
                        {proc.verified_cases} verified / {proc.total_cases} total
                      </div>
                      {proc.pending_cases > 0 && (
                        <div className="text-[11px] font-medium text-amber-700">
                          {proc.pending_cases} pending
                        </div>
                      )}
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-slate-200 bg-slate-50/50 p-3 sm:p-4">
                    <div className="space-y-2.5">
                      {proc.steps.map((step) => {
                        const o = step.verified_counts.O || 0;
                        const a = step.verified_counts.A || 0;
                        const s = step.verified_counts.S || 0;
                        const i = step.verified_counts.I || 0;
                        const total = step.verified_total || 1;
                        return (
                          <div
                            key={step.step_id}
                            className="rounded-xl border border-slate-200 bg-white p-3"
                          >
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div className="text-xs font-semibold text-slate-900">
                                <span className="mr-1.5 font-mono text-slate-400">
                                  #{step.step_id}
                                </span>
                                {step.label}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                                  O:{o}
                                </span>
                                <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
                                  A:{a}
                                </span>
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-amber-900">
                                  S:{s}
                                </span>
                                <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-900">
                                  I:{i}
                                </span>
                                {step.pending_count > 0 && (
                                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                                    +{step.pending_count} pending
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Segmented Mastery Bar */}
                            <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              {step.verified_total > 0 && (
                                <>
                                  <div
                                    style={{ width: `${(i / total) * 100}%` }}
                                    className="bg-emerald-500"
                                    title={`Independent: ${i}`}
                                  />
                                  <div
                                    style={{ width: `${(s / total) * 100}%` }}
                                    className="bg-amber-400"
                                    title={`Supervised: ${s}`}
                                  />
                                  <div
                                    style={{ width: `${(a / total) * 100}%` }}
                                    className="bg-sky-400"
                                    title={`Assisted: ${a}`}
                                  />
                                  <div
                                    style={{ width: `${(o / total) * 100}%` }}
                                    className="bg-slate-400"
                                    title={`Observed: ${o}`}
                                  />
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Logged Operations History */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Clock className="h-4 w-4 text-teal-700" />
          <span>Logged Operations History ({operations.length})</span>
        </h2>

        {operations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            No operations logged in this specialty yet.
          </div>
        ) : (
          <div className="space-y-3">
            {operations.map((op) => {
              const stepsToShow =
                op.status === 'approved' && op.evaluated_snapshot
                  ? op.evaluated_snapshot.steps
                  : op.submitted_snapshot.steps.map((s) => ({
                      ...s,
                      trainee_level: s.level,
                      consultant_level: s.level,
                      overridden: false
                    }));

              return (
                <div
                  key={op.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900">
                          {op.case_code}
                        </span>
                        <span className="text-xs text-slate-500">{op.procedure_date}</span>
                        <TicketNumberBadge
                          ticket={op.hospital_ticket_number}
                          redacted={op.ticket_redacted}
                        />
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-slate-900">
                        {op.procedure_name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {op.procedure_category} · Supervisor: {op.consultant_name}
                      </p>
                    </div>

                    <OperationStatusPill
                      status={op.status}
                      approvalMode={op.approval_mode}
                    />
                  </div>

                  {/* Step Badges */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {stepsToShow.map((st) => (
                      <div
                        key={st.step_id}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                      >
                        <span className="max-w-[140px] truncate text-slate-600">
                          {st.label}
                        </span>
                        {st.overridden ? (
                          <span className="font-mono font-bold text-indigo-700">
                            {st.trainee_level}→{st.consultant_level}
                          </span>
                        ) : (
                          <CompetencyBadge code={st.consultant_level} size="xs" />
                        )}
                      </div>
                    ))}
                  </div>

                  {op.submitted_snapshot.complications.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {op.submitted_snapshot.complications.map((c) => (
                        <span
                          key={c}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  )}

                  {op.consultant_feedback && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50/70 p-2.5 text-xs text-teal-950">
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                      <div>
                        <span className="font-bold">Consultant Feedback: </span>
                        {op.consultant_feedback}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* CBD Evaluations Received */}
      {cbdAssessments.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Award className="h-4 w-4 text-teal-700" />
            <span>Monthly CBD &amp; Presentation Assessments ({cbdAssessments.length})</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {cbdAssessments.map((cbd) => (
              <div
                key={cbd.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-teal-700">
                      {cbd.assessment_code} · {cbd.session_date}
                    </div>
                    <div className="mt-0.5 text-xs font-bold text-slate-900">
                      Case: {cbd.case_topic}
                    </div>
                    <div className="text-xs text-slate-600">
                      Talk: {cbd.presentation_topic}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-xl bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">
                    Entrustment {cbd.entrustability_level}/3
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                    <CheckCircle2 className="h-3 w-3 text-teal-700" />
                    Sec A: {cbd.section_a_scores.overall_section_a}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                    <CheckCircle2 className="h-3 w-3 text-teal-700" />
                    Sec B: {cbd.section_b_scores.overall_section_b}
                  </span>
                </div>
                {cbd.feedback && (
                  <p className="mt-2 text-xs text-slate-600">{cbd.feedback}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
