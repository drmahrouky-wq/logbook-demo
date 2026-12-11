import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  Lock,
  MessageSquare,
  SlidersHorizontal
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CompetencyBadge, getCompetencyButtonClasses } from '../components/CompetencyBadge';
import { OperationStatusPill, TicketNumberBadge } from '../components/StatusPill';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { OperationRecord } from '../types';

export function ConsultantApprovalsPage() {
  const { user, activeSpecialtyId } = useAuth();
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'all'>('pending');
  const [scope, setScope] = useState<'assigned' | 'specialty'>(
    user?.role === 'chairman' ? 'specialty' : 'assigned'
  );
  const [operations, setOperations] = useState<OperationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Expanded inline step-override state
  const [editingOpId, setEditingOpId] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [feedbackText, setFeedbackText] = useState('');

  const loadOperations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (activeSpecialtyId) qs.set('specialty_id', activeSpecialtyId);
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      qs.set('scope', scope);

      const res = await apiFetch<{ operations: OperationRecord[] }>(
        `/api/operations?${qs.toString()}`
      );
      setOperations(res.operations);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed loading approvals queue');
    } finally {
      setLoading(false);
    }
  }, [activeSpecialtyId, statusFilter, scope]);

  useEffect(() => {
    void loadOperations();
  }, [loadOperations]);

  const startEditing = (op: OperationRecord) => {
    setEditingOpId(op.id);
    const initial: Record<number, string> = {};
    for (const s of op.submitted_snapshot.steps) {
      initial[s.step_id] = s.level;
    }
    setOverrides(initial);
    setFeedbackText(op.consultant_feedback || '');
  };

  const handleApproveAsSubmitted = async (op: OperationRecord) => {
    setBusyId(op.id);
    setError(null);
    try {
      await apiFetch(`/api/operations/${op.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'as_submitted',
          feedback: ''
        })
      });
      if (editingOpId === op.id) setEditingOpId(null);
      await loadOperations();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approval failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveWithOverrides = async (op: OperationRecord) => {
    setBusyId(op.id);
    setError(null);
    try {
      const stepOverrides = op.submitted_snapshot.steps.map((s) => ({
        step_id: s.step_id,
        level: overrides[s.step_id] || s.level
      }));

      await apiFetch(`/api/operations/${op.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          mode: 'modified',
          step_overrides: stepOverrides,
          feedback: feedbackText.trim()
        })
      });
      setEditingOpId(null);
      await loadOperations();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed saving overrides');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
            Consultant Approvals Queue
          </h1>
          <p className="text-xs text-slate-500">
            1-tap approval or tap any individual operative step to adjust competency ratings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {(['pending', 'approved', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition ${
                  statusFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {user?.role === 'consultant' && (
            <button
              type="button"
              onClick={() =>
                setScope((prev) => (prev === 'assigned' ? 'specialty' : 'assigned'))
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-teal-700" />
              <span>{scope === 'assigned' ? 'My Queue' : 'All Specialty'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading operative queue...
        </div>
      ) : operations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
          <div className="mt-2 text-sm font-bold text-slate-900">Queue Clear</div>
          <p className="mt-1 text-xs text-slate-500">
            No {statusFilter === 'all' ? '' : statusFilter} operative submissions found for
            this specialty filter.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {operations.map((op) => {
            const isEditing = editingOpId === op.id;
            const isBusy = busyId === op.id;

            return (
              <div
                key={op.id}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-teal-800">
                          {op.case_code}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {op.procedure_date}
                        </span>
                        <TicketNumberBadge
                          ticket={op.hospital_ticket_number}
                          redacted={op.ticket_redacted}
                        />
                      </div>

                      <h2 className="text-base font-extrabold text-slate-900">
                        {op.procedure_name}
                      </h2>
                      <div className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-900">
                          {op.trainee_name}
                        </span>
                        {op.trainee_training_level ? ` (${op.trainee_training_level})` : ''} ·{' '}
                        {op.procedure_category}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <OperationStatusPill
                        status={op.status}
                        approvalMode={op.approval_mode}
                      />
                    </div>
                  </div>

                  {op.ticket_redacted && (
                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                      <span>
                        Institutional redaction policy active (REDACT_HOSPITAL_TICKETS=true)
                        — patient ticket number masked at the API level.
                      </span>
                    </div>
                  )}

                  {/* Complications & Trainee Notes */}
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {op.submitted_snapshot.complications.map((c) => (
                      <span
                        key={c}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                      >
                        {c}
                      </span>
                    ))}
                  </div>

                  {op.trainee_notes && (
                    <p className="mt-2.5 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">Trainee Note: </span>
                      {op.trainee_notes}
                    </p>
                  )}

                  {/* Steps Summary vs Inline Override Editor */}
                  {!isEditing ? (
                    <div className="mt-4 space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {(op.status === 'approved' && op.evaluated_snapshot
                          ? op.evaluated_snapshot.steps
                          : op.submitted_snapshot.steps.map((s) => ({
                              ...s,
                              trainee_level: s.level,
                              consultant_level: s.level,
                              overridden: false
                            }))
                        ).map((st) => (
                          <div
                            key={st.step_id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2"
                          >
                            <span className="text-xs font-medium text-slate-800">
                              <span className="mr-1 font-mono text-slate-400">
                                {st.step_id}.
                              </span>
                              {st.label}
                            </span>
                            {st.overridden ? (
                              <div className="flex shrink-0 items-center gap-1">
                                <span className="font-mono text-[11px] text-slate-400 line-through">
                                  {st.trainee_level}
                                </span>
                                <CompetencyBadge code={st.consultant_level} size="xs" />
                              </div>
                            ) : (
                              <CompetencyBadge code={st.consultant_level} size="xs" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3 rounded-2xl border border-teal-200 bg-teal-50/30 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-teal-950">
                          Tap any step badge to override trainee competency level
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingOpId(null)}
                          className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        {op.submitted_snapshot.steps.map((st) => {
                          const current = overrides[st.step_id] || st.level;
                          const changed = current !== st.level;
                          return (
                            <div
                              key={st.step_id}
                              className={`rounded-xl border bg-white p-2.5 ${
                                changed ? 'border-indigo-300 ring-1 ring-indigo-200' : 'border-slate-200'
                              }`}
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900">
                                  {st.step_id}. {st.label}
                                </span>
                                {changed && (
                                  <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800">
                                    Submitted: {st.level} → Verified: {current}
                                  </span>
                                )}
                              </div>

                              <div
                                className="grid gap-1.5"
                                style={{
                                  gridTemplateColumns: `repeat(${op.submitted_snapshot.competency_levels.length}, minmax(0, 1fr))`
                                }}
                              >
                                {op.submitted_snapshot.competency_levels.map((lvl) => (
                                  <button
                                    key={lvl.code}
                                    type="button"
                                    onClick={() =>
                                      setOverrides((prev) => ({
                                        ...prev,
                                        [st.step_id]: lvl.code
                                      }))
                                    }
                                    className={`tap-target rounded-lg border py-1.5 font-mono text-xs font-extrabold transition ${getCompetencyButtonClasses(
                                      lvl.code,
                                      current === lvl.code
                                    )}`}
                                  >
                                    {lvl.code}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">
                          Consultant Feedback / Coaching Note
                        </label>
                        <textarea
                          rows={2}
                          value={feedbackText}
                          onChange={(e) => setFeedbackText(e.target.value)}
                          placeholder="Specific operative feedback for the trainee's portfolio..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                        />
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApproveWithOverrides(op)}
                          className="tap-target inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-800 disabled:opacity-60"
                        >
                          <Check className="h-4 w-4" />
                          <span>{isBusy ? 'Saving...' : 'Save Overrides & Approve'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {op.status === 'approved' && op.consultant_feedback && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-950">
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <div>
                        <span className="font-bold">Feedback: </span>
                        {op.consultant_feedback}
                      </div>
                    </div>
                  )}

                  {/* 1-Tap Approval Action Bar */}
                  {op.status === 'pending' && !isEditing && (
                    <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-end">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => startEditing(op)}
                        className="tap-target inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Override Steps / Add Feedback</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleApproveAsSubmitted(op)}
                        className="tap-target inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {isBusy ? 'Approving...' : 'Approve All As Submitted'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
