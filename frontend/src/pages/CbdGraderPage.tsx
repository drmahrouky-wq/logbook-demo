import {
  AlertCircle,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Send
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { CbdAssessment, RubricGrade } from '../types';

interface TraineeOption {
  id: string;
  full_name: string;
  email: string;
  training_level: string | null;
}

const GRADES: RubricGrade[] = ['Excellent', 'Satisfactory', 'Development Required'];

const GRADE_STYLES: Record<RubricGrade, { active: string; idle: string }> = {
  Excellent: {
    active: 'border-emerald-700 bg-emerald-700 text-white shadow-sm',
    idle: 'border-slate-200 bg-white text-slate-700 hover:bg-emerald-50'
  },
  Satisfactory: {
    active: 'border-sky-700 bg-sky-700 text-white shadow-sm',
    idle: 'border-slate-200 bg-white text-slate-700 hover:bg-sky-50'
  },
  'Development Required': {
    active: 'border-amber-700 bg-amber-600 text-white shadow-sm',
    idle: 'border-slate-200 bg-white text-slate-700 hover:bg-amber-50'
  }
};

const SECTION_A_ITEMS = [
  { key: 'clinical_history_and_examination', label: 'Clinical History & Examination Synthesis' },
  { key: 'diagnostic_workup_and_imaging', label: 'Diagnostic Workup & Imaging Interpretation' },
  { key: 'differential_and_decision_making', label: 'Differential & Operative Decision-Making' },
  { key: 'perioperative_and_complication_plan', label: 'Perioperative & Complication Plan' },
  { key: 'overall_section_a', label: 'Section A Overall Rating (15-min Clinical Case)' }
] as const;

const SECTION_B_ITEMS = [
  { key: 'literature_synthesis_and_evidence', label: 'Literature Synthesis & Evidence Currency' },
  { key: 'slide_clarity_and_structure', label: 'Slide Clarity & Visual Organization' },
  { key: 'time_management_10min', label: 'Time Management (10-min Pacing)' },
  { key: 'qa_defense_and_critical_thinking', label: 'Q&A Defense & Critical Thinking' },
  { key: 'overall_section_b', label: 'Section B Overall Rating (10-min Presentation)' }
] as const;

const ENTRUSTABILITY_LEVELS = [
  {
    level: 0,
    title: 'Level 0 — Observation Only',
    desc: 'Requires full consultant modeling; not yet ready to formulate independent clinical plan.'
  },
  {
    level: 1,
    title: 'Level 1 — Direct Supervision',
    desc: 'Needs proactive consultant prompting to synthesize diagnostic & operative strategy.'
  },
  {
    level: 2,
    title: 'Level 2 — Indirect Supervision',
    desc: 'Safe clinical reasoning and evidence defense; requires only targeted consultant confirmation.'
  },
  {
    level: 3,
    title: 'Level 3 — Independent Readiness',
    desc: 'Ready for senior-level clinical decision-making, complication planning, and peer teaching.'
  }
];

export function CbdGraderPage() {
  const { activeSpecialtyId } = useAuth();
  const [trainees, setTrainees] = useState<TraineeOption[]>([]);
  const [assessments, setAssessments] = useState<CbdAssessment[]>([]);
  const [traineeId, setTraineeId] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [academicMonth, setAcademicMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [caseTopic, setCaseTopic] = useState('');
  const [presentationTopic, setPresentationTopic] = useState('');

  const [sectionA, setSectionA] = useState<Record<string, RubricGrade>>({
    clinical_history_and_examination: 'Satisfactory',
    diagnostic_workup_and_imaging: 'Satisfactory',
    differential_and_decision_making: 'Satisfactory',
    perioperative_and_complication_plan: 'Satisfactory',
    overall_section_a: 'Satisfactory'
  });

  const [sectionB, setSectionB] = useState<Record<string, RubricGrade>>({
    literature_synthesis_and_evidence: 'Satisfactory',
    slide_clarity_and_structure: 'Satisfactory',
    time_management_10min: 'Satisfactory',
    qa_defense_and_critical_thinking: 'Satisfactory',
    overall_section_b: 'Satisfactory'
  });

  const [entrustabilityLevel, setEntrustabilityLevel] = useState<number>(2);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedCode, setSavedCode] = useState<string | null>(null);

  const loadData = async () => {
    if (!activeSpecialtyId) return;
    const [trRes, cbdRes] = await Promise.all([
      apiFetch<{ trainees: TraineeOption[] }>(
        `/api/users/trainees?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
      ),
      apiFetch<{ assessments: CbdAssessment[] }>(
        `/api/cbd?specialty_id=${encodeURIComponent(activeSpecialtyId)}`
      )
    ]);
    setTrainees(trRes.trainees);
    if (trRes.trainees.length > 0 && !trRes.trainees.some((t) => t.id === traineeId)) {
      setTraineeId(trRes.trainees[0].id);
    }
    setAssessments(cbdRes.assessments);
  };

  useEffect(() => {
    void loadData();
  }, [activeSpecialtyId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedCode(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ assessment: CbdAssessment }>('/api/cbd', {
        method: 'POST',
        body: JSON.stringify({
          trainee_id: traineeId,
          specialty_id: activeSpecialtyId,
          session_date: sessionDate,
          academic_month: academicMonth,
          case_topic: caseTopic.trim(),
          presentation_topic: presentationTopic.trim(),
          section_a_scores: sectionA,
          section_b_scores: sectionB,
          entrustability_level: entrustabilityLevel,
          feedback: feedback.trim()
        })
      });
      setSavedCode(res.assessment.assessment_code);
      setCaseTopic('');
      setPresentationTopic('');
      setFeedback('');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed saving CBD assessment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
          Monthly CBD &amp; Short Presentation Grader
        </h1>
        <p className="text-xs text-slate-500">
          Structured Kasralainy departmental academic day assessment (15-min Clinical Case +
          10-min Topic Presentation + Global Entrustability 0–3).
        </p>
      </div>

      {savedCode && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 text-emerald-700" />
          <span>Assessment {savedCode} recorded to trainee academic portfolio.</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Session Metadata */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <ClipboardCheck className="h-4 w-4 text-teal-700" />
            <span>Academic Session Metadata</span>
          </h2>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Trainee
              </label>
              <select
                required
                value={traineeId}
                onChange={(e) => setTraineeId(e.target.value)}
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {trainees.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Session Date
              </label>
              <input
                type="date"
                required
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Academic Month
              </label>
              <input
                type="month"
                required
                value={academicMonth}
                onChange={(e) => setAcademicMonth(e.target.value)}
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Section A Topic — 15-min Clinical Case Discussion
              </label>
              <input
                type="text"
                required
                value={caseTopic}
                onChange={(e) => setCaseTopic(e.target.value)}
                placeholder="e.g. Rutherford IIb Acute Limb Ischemia / Popliteal Trauma"
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Section B Topic — 10-min Predetermined Topic Presentation
              </label>
              <input
                type="text"
                required
                value={presentationTopic}
                onChange={(e) => setPresentationTopic(e.target.value)}
                placeholder="e.g. ESVS Chronic Limb-Threatening Ischemia Revascularization Guidelines"
                className="tap-target w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </section>

        {/* Section A Rubric */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">
            Section A: 15-Minute Clinical Case Discussion (CBD)
          </h2>
          <div className="space-y-3">
            {SECTION_A_ITEMS.map((item) => {
              const isOverall = item.key === 'overall_section_a';
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border p-3 ${
                    isOverall ? 'border-teal-200 bg-teal-50/30' : 'border-slate-200'
                  }`}
                >
                  <div className="mb-2 text-xs font-semibold text-slate-900">
                    {item.label}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {GRADES.map((g) => {
                      const active = sectionA[item.key] === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            setSectionA((prev) => ({ ...prev, [item.key]: g }))
                          }
                          className={`tap-target rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            active ? GRADE_STYLES[g].active : GRADE_STYLES[g].idle
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section B Rubric */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">
            Section B: 10-Minute Predetermined Topic Presentation
          </h2>
          <div className="space-y-3">
            {SECTION_B_ITEMS.map((item) => {
              const isOverall = item.key === 'overall_section_b';
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border p-3 ${
                    isOverall ? 'border-teal-200 bg-teal-50/30' : 'border-slate-200'
                  }`}
                >
                  <div className="mb-2 text-xs font-semibold text-slate-900">
                    {item.label}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {GRADES.map((g) => {
                      const active = sectionB[item.key] === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            setSectionB((prev) => ({ ...prev, [item.key]: g }))
                          }
                          className={`tap-target rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            active ? GRADE_STYLES[g].active : GRADE_STYLES[g].idle
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Global Entrustability Level 0-3 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">
            Global Entrustability Level (0–3) &amp; Feedback
          </h2>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {ENTRUSTABILITY_LEVELS.map((item) => {
              const active = entrustabilityLevel === item.level;
              return (
                <button
                  key={item.level}
                  type="button"
                  onClick={() => setEntrustabilityLevel(item.level)}
                  className={`rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-extrabold">{item.title}</div>
                  <div
                    className={`mt-1 text-[11px] leading-snug ${
                      active ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {item.desc}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Academic Feedback &amp; Action Plan
            </label>
            <textarea
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Strengths, clinical reasoning gaps, and focus topics for next academic day..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="submit"
              disabled={submitting || !traineeId}
              className="tap-target inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Saving...' : 'Submit CBD Assessment'}</span>
            </button>
          </div>
        </section>
      </form>

      {/* Recent CBD History */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <BookOpenCheck className="h-4 w-4 text-teal-700" />
          <span>Recent Departmental CBD Evaluations ({assessments.length})</span>
        </h2>

        <div className="space-y-2.5">
          {assessments.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-800">
                      {a.assessment_code}
                    </span>
                    <span className="text-xs text-slate-500">
                      {a.session_date} ({a.academic_month})
                    </span>
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {a.trainee_name}
                  </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-xl bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                  Entrustability Level {a.entrustability_level}/3
                </span>
              </div>

              <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-slate-700 sm:grid-cols-2">
                <div>
                  <span className="font-semibold">Case (Sec A):</span> {a.case_topic} (
                  <strong>{a.section_a_scores.overall_section_a}</strong>)
                </div>
                <div>
                  <span className="font-semibold">Talk (Sec B):</span> {a.presentation_topic}{' '}
                  (<strong>{a.section_b_scores.overall_section_b}</strong>)
                </div>
              </div>
              {a.feedback && (
                <p className="mt-2 text-xs text-slate-600">{a.feedback}</p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
