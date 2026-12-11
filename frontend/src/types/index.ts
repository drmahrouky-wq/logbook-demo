export type UserRole = 'trainee' | 'consultant' | 'chairman';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  specialty_id: string;
  training_level: string | null;
  employee_code: string | null;
}

export interface PrivacyPolicyContext {
  redactHospitalTickets: boolean;
  mode: 'visible' | 'redacted';
  appEnv: string;
}

export interface CompetencyLevel {
  code: string;
  label: string;
}

export interface OperativeStep {
  id: number;
  label: string;
}

export interface OperativeTemplate {
  steps: OperativeStep[];
  difficulties_and_complications: string[];
}

export interface ProcedureDefinition {
  id: string;
  name: string;
  category: string;
  template: string;
  active_steps: number[];
}

export interface SpecialtyPack {
  specialty_id: string;
  specialty_name: string;
  competency_levels: CompetencyLevel[];
  templates: Record<string, OperativeTemplate>;
  procedures: ProcedureDefinition[];
}

export interface PackSummary {
  specialty_id: string;
  specialty_name: string;
  filename: string;
  template_count: number;
  procedure_count: number;
  competency_levels: CompetencyLevel[];
  updated_at: string;
}

export interface SubmittedStep {
  step_id: number;
  label: string;
  level: string;
}

export interface EvaluatedStep {
  step_id: number;
  label: string;
  trainee_level: string;
  consultant_level: string;
  overridden: boolean;
}

export interface OperationRecord {
  id: string;
  case_code: string;
  trainee_id: string;
  trainee_name?: string;
  trainee_email?: string;
  trainee_training_level?: string | null;
  consultant_id: string;
  consultant_name?: string;
  consultant_email?: string;
  specialty_id: string;
  specialty_name: string;
  procedure_id: string;
  procedure_name: string;
  procedure_category: string;
  template_id: string;
  procedure_date: string;
  hospital_ticket_number: string;
  ticket_redacted: boolean;
  status: 'pending' | 'approved';
  approval_mode: 'as_submitted' | 'modified' | null;
  submitted_snapshot: {
    competency_levels: CompetencyLevel[];
    steps: SubmittedStep[];
    complications: string[];
  };
  evaluated_snapshot: {
    competency_levels: CompetencyLevel[];
    steps: EvaluatedStep[];
    complications: string[];
    evaluated_by_name?: string;
    evaluated_at?: string;
  } | null;
  trainee_notes: string;
  consultant_feedback: string;
  approved_at: string | null;
  created_at: string | null;
}

export interface StepMasteryProgress {
  step_id: number;
  label: string;
  verified_counts: Record<string, number>;
  verified_total: number;
  pending_count: number;
  mastery_pct: number;
}

export interface ProcedureProgress {
  procedure_id: string;
  procedure_name: string;
  category: string;
  total_cases: number;
  verified_cases: number;
  pending_cases: number;
  steps: StepMasteryProgress[];
}

export interface ProgressResponse {
  specialty_id: string;
  specialty_name: string;
  competency_levels: CompetencyLevel[];
  summary: {
    total_logged: number;
    verified_cases: number;
    pending_cases: number;
    verified_steps_total: number;
    verified_level_totals: Record<string, number>;
    independent_pct: number;
  };
  procedures: ProcedureProgress[];
}

export type RubricGrade = 'Excellent' | 'Satisfactory' | 'Development Required';

export interface CbdAssessment {
  id: string;
  assessment_code: string;
  trainee_id: string;
  trainee_name: string;
  trainee_email: string;
  trainee_training_level: string | null;
  consultant_id: string;
  consultant_name: string;
  specialty_id: string;
  session_date: string;
  academic_month: string;
  case_topic: string;
  presentation_topic: string;
  section_a_scores: {
    clinical_history_and_examination: RubricGrade;
    diagnostic_workup_and_imaging: RubricGrade;
    differential_and_decision_making: RubricGrade;
    perioperative_and_complication_plan: RubricGrade;
    overall_section_a: RubricGrade;
  };
  section_b_scores: {
    literature_synthesis_and_evidence: RubricGrade;
    slide_clarity_and_structure: RubricGrade;
    time_management_10min: RubricGrade;
    qa_defense_and_critical_thinking: RubricGrade;
    overall_section_b: RubricGrade;
  };
  entrustability_level: number;
  feedback: string;
  created_at: string;
}

export interface AdminOverviewResponse {
  specialty_id: string;
  specialty_name: string;
  kpis: {
    total_operations: number;
    verified_operations: number;
    pending_operations: number;
    verification_rate_pct: number;
    independent_step_pct: number;
    active_trainees: number;
    cbd_assessments_count: number;
    avg_entrustability: number | null;
  };
  trainees: Array<{
    id: string;
    email: string;
    full_name: string;
    employee_code: string | null;
    training_level: string | null;
    total_cases: number;
    verified_cases: number;
    pending_cases: number;
    step_counts: Record<string, number>;
    independent_pct: number;
    cbd_count: number;
    avg_entrustability: number | null;
    exam_eligible: boolean;
  }>;
  procedures: Array<{
    procedure_id: string;
    procedure_name: string;
    category: string;
    total: number;
    verified: number;
  }>;
  privacyPolicy: PrivacyPolicyContext;
}

export interface PackAuditLog {
  id: string;
  specialty_id: string;
  specialty_name: string;
  action: 'created' | 'updated' | 'reloaded';
  filename: string;
  uploaded_by_name: string | null;
  uploaded_by_email: string | null;
  created_at: string;
}
