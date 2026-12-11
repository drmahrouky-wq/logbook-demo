import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Hash,
  Send,
  Sparkles,
  UserCheck
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getCompetencyButtonClasses } from '../components/CompetencyBadge';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { OperationRecord, ProcedureDefinition } from '../types';

interface ConsultantOption {
  id: string;
  full_name: string;
  email: string;
  role: string;
  specialty_id: string;
  training_level: string | null;
}

export function LogOperationPage({
  onOperationSubmitted
}: {
  onOperationSubmitted: () => void;
}) {
  const { activePack, activeSpecialtyId, packLoading } = useAuth();

  const [consultants, setConsultants] = useState<ConsultantOption[]>([]);
  const [procedureId, setProcedureId] = useState('');
  const [procedureDate, setProcedureDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [ticketNumber, setTicketNumber] = useState('');
  const [consultantId, setConsultantId] = useState('');
  const [stepRatings, setStepRatings] = useState<Record<number, string>>({});
  const [selectedComplications, setSelectedComplications] = useState<string[]>([]);
  const [traineeNotes, setTraineeNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOp, setCreatedOp] = useState<OperationRecord | null>(null);

  useEffect(() => {
    if (!activeSpecialtyId) return;
    let mounted = true;
    apiFetch<{ consultants: ConsultantOption[] }>(
      `/api/users/consultants?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
    )
      .then((res) => {
        if (!mounted) return;
        setConsultants(res.consultants);
        if (res.consultants.length > 0) {
          setConsultantId(res.consultants[0].id);
        }
      })
      .catch(() => {
        if (mounted) setConsultants([]);
      });
    return () => {
      mounted = false;
    };
  }, [activeSpecialtyId]);

  useEffect(() => {
    if (!activePack) return;
    const firstProc = activePack.procedures[0];
    setProcedureId(firstProc ? firstProc.id : '');
    setStepRatings({});
    setSelectedComplications([]);
    setCreatedOp(null);
    setError(null);
  }, [activePack]);

  const groupedProcedures = useMemo(() => {
    if (!activePack) return [];
    const groups = new Map<string, ProcedureDefinition[]>();
    for (const proc of activePack.procedures) {
      const existing = groups.get(proc.category) || [];
      existing.push(proc);
      groups.set(proc.category, existing);
    }
    return Array.from(groups.entries());
  }, [activePack]);

  const selectedProcedure = useMemo(
    () => activePack?.procedures.find((p) => p.id === procedureId) || null,
    [activePack, procedureId]
  );

  const selectedTemplate = useMemo(() => {
    if (!activePack || !selectedProcedure) return null;
    return activePack.templates[selectedProcedure.template] || null;
  }, [activePack, selectedProcedure]);

  const activeSteps = useMemo(() => {
    if (!selectedProcedure || !selectedTemplate) return [];
    const stepById = new Map(selectedTemplate.steps.map((s) => [s.id, s]));
    return selectedProcedure.active_steps
      .map((stepId) => stepById.get(stepId))
      .filter((s): s is { id: number; label: string } => Boolean(s));
  }, [selectedProcedure, selectedTemplate]);

  const ratedCount = activeSteps.filter((s) => Boolean(stepRatings[s.id])).length;
  const allStepsRated = activeSteps.length > 0 && ratedCount === activeSteps.length;

  const handleProcedureChange = (nextProcId: string) => {
    setProcedureId(nextProcId);
    setStepRatings({});
    setSelectedComplications([]);
    setCreatedOp(null);
    setError(null);
  };

  const handleStepTap = (stepId: number, code: string) => {
    setStepRatings((prev) => ({ ...prev, [stepId]: code }));
  };

  const handleQuickFillAll = (code: string) => {
    const next: Record<number, string> = {};
    for (const step of activeSteps) {
      next[step.id] = code;
    }
    setStepRatings(next);
  };

  const toggleComplication = (tag: string) => {
    const isNoneOption = tag.toLowerCase().startsWith('none');
    setSelectedComplications((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (isNoneOption) {
        return [tag];
      }
      return [...prev.filter((item) => !item.toLowerCase().startsWith('none')), tag];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePack || !selectedProcedure) return;

    if (!allStepsRated) {
      setError(`Please tap a competency level for all ${activeSteps.length} active steps.`);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const payloadSteps: Record<string, string> = {};
      for (const step of activeSteps) {
        payloadSteps[String(step.id)] = stepRatings[step.id];
      }

      const defaultNone = selectedTemplate?.difficulties_and_complications.find((c) =>
        c.toLowerCase().startsWith('none')
      );
      const complications =
        selectedComplications.length > 0
          ? selectedComplications
          : defaultNone
            ? [defaultNone]
            : [];

      const res = await apiFetch<{ operation: OperationRecord }>('/api/operations', {
        method: 'POST',
        body: JSON.stringify({
          specialty_id: activePack.specialty_id,
          procedure_id: selectedProcedure.id,
          procedure_date: procedureDate,
          hospital_ticket_number: ticketNumber.trim(),
          consultant_id: consultantId,
          step_ratings: payloadSteps,
          complications,
          trainee_notes: traineeNotes.trim()
        })
      });

      setCreatedOp(res.operation);
      setTicketNumber('');
      setStepRatings({});
      setSelectedComplications([]);
      setTraineeNotes('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to log operation');
    } finally {
      setSubmitting(false);
    }
  };

  if (packLoading || !activePack) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading specialty JSON schema...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
            <Sparkles className="h-3 w-3" />
            {activePack.specialty_name}
          </span>
          <h1 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
            Log Operative Case
          </h1>
          <p className="text-xs text-slate-500">
            Fast thumb-tap competency logging for OR &amp; CathLab verification.
          </p>
        </div>
      </div>

      {createdOp && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
              <div>
                <div className="text-sm font-bold text-emerald-950">
                  Case {createdOp.case_code} submitted for consultant approval
                </div>
                <div className="text-xs text-emerald-800">
                  {createdOp.procedure_name} · Supervising Consultant:{' '}
                  {createdOp.consultant_name}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOperationSubmitted}
              className="rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
            >
              View Progress Matrix
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Section 1: Case Metadata */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3.5 flex items-center gap-2 text-sm font-bold text-slate-900">
            <ClipboardList className="h-4 w-4 text-teal-700" />
            <span>1. Case &amp; Procedure Details</span>
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Procedure (Grouped by Category)
              </label>
              <select
                value={procedureId}
                onChange={(e) => handleProcedureChange(e.target.value)}
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                {groupedProcedures.map(([category, procs]) => (
                  <optgroup key={category} label={category}>
                    {procs.map((proc) => (
                      <option key={proc.id} value={proc.id}>
                        {proc.name} ({proc.active_steps.length} steps)
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>Operation Date</span>
              </label>
              <input
                type="date"
                required
                value={procedureDate}
                onChange={(e) => setProcedureDate(e.target.value)}
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Hash className="h-3.5 w-3.5 text-slate-400" />
                <span>Hospital Ticket Number</span>
              </label>
              <input
                type="text"
                required
                value={ticketNumber}
                onChange={(e) => setTicketNumber(e.target.value)}
                placeholder="e.g. KSL-OR4-26-10912"
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <UserCheck className="h-3.5 w-3.5 text-slate-400" />
                <span>Supervising Consultant</span>
              </label>
              <select
                required
                value={consultantId}
                onChange={(e) => setConsultantId(e.target.value)}
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {consultants.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.email})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Section 2: Active Operative Steps */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                2. Active Operative Steps ({ratedCount}/{activeSteps.length})
              </h2>
              <p className="text-[11px] text-slate-500">
                Template: <span className="font-mono">{selectedProcedure?.template}</span> · Tap
                your level for each step
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-[11px] font-semibold text-slate-400">Set all:</span>
              {activePack.competency_levels.map((lvl) => (
                <button
                  key={lvl.code}
                  type="button"
                  onClick={() => handleQuickFillAll(lvl.code)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                >
                  {lvl.code}
                </button>
              ))}
            </div>
          </div>

          {/* Competency Legend */}
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-600 sm:grid-cols-4">
            {activePack.competency_levels.map((lvl) => (
              <div key={lvl.code} className="flex items-center gap-1.5">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-200 font-mono text-[11px] font-bold text-slate-800">
                  {lvl.code}
                </span>
                <span className="truncate font-medium">{lvl.label}</span>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            {activeSteps.map((step, index) => {
              const selectedCode = stepRatings[step.id];
              return (
                <div
                  key={step.id}
                  className={`rounded-xl border p-3 transition ${
                    selectedCode
                      ? 'border-teal-200 bg-teal-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">
                      <span className="mr-1.5 font-mono text-xs text-slate-400">
                        {String(index + 1).padStart(2, '0')}.
                      </span>
                      {step.label}
                    </div>
                    {selectedCode && (
                      <span className="font-mono text-xs font-bold text-teal-700">
                        {selectedCode}
                      </span>
                    )}
                  </div>

                  <div
                    className="grid gap-2"
                    style={{
                      gridTemplateColumns: `repeat(${activePack.competency_levels.length}, minmax(0, 1fr))`
                    }}
                  >
                    {activePack.competency_levels.map((lvl) => {
                      const isSelected = selectedCode === lvl.code;
                      return (
                        <button
                          key={lvl.code}
                          type="button"
                          onClick={() => handleStepTap(step.id, lvl.code)}
                          className={`tap-target flex flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition active:scale-[0.98] ${getCompetencyButtonClasses(
                            lvl.code,
                            isSelected
                          )}`}
                        >
                          <span className="font-mono text-base font-extrabold leading-none">
                            {lvl.code}
                          </span>
                          <span className="mt-1 hidden text-[10px] font-medium leading-tight sm:block">
                            {lvl.label.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 3: Difficulties & Intraoperative Complications */}
        {selectedTemplate && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-1 text-sm font-bold text-slate-900">
              3. Difficulties &amp; Intraoperative Complications
            </h2>
            <p className="mb-3 text-xs text-slate-500">
              Tap all applicable findings from the <span className="font-mono">{selectedProcedure?.template}</span>{' '}
              template.
            </p>

            <div className="flex flex-wrap gap-2">
              {selectedTemplate.difficulties_and_complications.map((tag) => {
                const active = selectedComplications.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleComplication(tag)}
                    className={`tap-target rounded-xl border px-3 py-2 text-left text-xs font-semibold transition active:scale-[0.98] ${
                      active
                        ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="mt-4">
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Brief Operative Note (Optional)
              </label>
              <textarea
                rows={2}
                value={traineeNotes}
                onChange={(e) => setTraineeNotes(e.target.value)}
                placeholder="Conduit quality, wire/catheter strategy, clamp time, or key learning point..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </section>
        )}

        {/* Submit Bar */}
        <div className="sticky bottom-16 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur md:static md:bottom-auto md:shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-bold text-slate-900">
                {allStepsRated
                  ? 'Ready for submission'
                  : `${activeSteps.length - ratedCount} steps remaining`}
              </div>
              <div className="text-[11px] text-slate-500">
                {ratedCount} / {activeSteps.length} operative steps rated
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !allStepsRated}
              className="tap-target inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Submitting...' : 'Submit Operation'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
