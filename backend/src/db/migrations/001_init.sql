-- Kasralainy Surgical Competency eLogbook & Assessment System
-- PostgreSQL 16 Initial Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('trainee', 'consultant', 'chairman')),
  specialty_id TEXT NOT NULL,
  training_level TEXT,
  employee_code TEXT UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role_specialty ON users (role, specialty_id);

CREATE SEQUENCE IF NOT EXISTS operation_case_seq START 1;
CREATE SEQUENCE IF NOT EXISTS cbd_assessment_seq START 1;

CREATE TABLE IF NOT EXISTS operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_code TEXT NOT NULL UNIQUE,
  trainee_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  consultant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  specialty_id TEXT NOT NULL,
  specialty_name TEXT NOT NULL,
  procedure_id TEXT NOT NULL,
  procedure_name TEXT NOT NULL,
  procedure_category TEXT NOT NULL,
  template_id TEXT NOT NULL,
  procedure_date DATE NOT NULL,
  hospital_ticket_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  approval_mode TEXT CHECK (approval_mode IN ('as_submitted', 'modified')),
  submitted_snapshot JSONB NOT NULL,
  evaluated_snapshot JSONB,
  trainee_notes TEXT NOT NULL DEFAULT '',
  consultant_feedback TEXT NOT NULL DEFAULT '',
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operations_trainee ON operations (trainee_id, specialty_id, procedure_date DESC);
CREATE INDEX IF NOT EXISTS idx_operations_consultant_status ON operations (consultant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operations_specialty_status ON operations (specialty_id, status, procedure_date DESC);
CREATE INDEX IF NOT EXISTS idx_operations_evaluated_gin ON operations USING GIN (evaluated_snapshot);
CREATE INDEX IF NOT EXISTS idx_operations_submitted_gin ON operations USING GIN (submitted_snapshot);

CREATE OR REPLACE FUNCTION enforce_operation_snapshot_immutability()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.submitted_snapshot IS DISTINCT FROM OLD.submitted_snapshot THEN
    RAISE EXCEPTION 'submitted_snapshot is immutable once recorded';
  END IF;

  IF OLD.status = 'approved' THEN
    IF NEW.evaluated_snapshot IS DISTINCT FROM OLD.evaluated_snapshot
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.approval_mode IS DISTINCT FROM OLD.approval_mode THEN
      RAISE EXCEPTION 'evaluated_snapshot is immutable once consultant approval is finalized';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_operation_snapshot_immutability ON operations;
CREATE TRIGGER trg_operation_snapshot_immutability
BEFORE UPDATE ON operations
FOR EACH ROW
EXECUTE FUNCTION enforce_operation_snapshot_immutability();

CREATE TABLE IF NOT EXISTS cbd_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assessment_code TEXT NOT NULL UNIQUE,
  trainee_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  consultant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  specialty_id TEXT NOT NULL,
  session_date DATE NOT NULL,
  academic_month TEXT NOT NULL,
  case_topic TEXT NOT NULL,
  presentation_topic TEXT NOT NULL,
  section_a_scores JSONB NOT NULL,
  section_b_scores JSONB NOT NULL,
  entrustability_level INTEGER NOT NULL CHECK (entrustability_level BETWEEN 0 AND 3),
  feedback TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cbd_trainee ON cbd_assessments (trainee_id, session_date DESC);
CREATE INDEX IF NOT EXISTS idx_cbd_specialty_month ON cbd_assessments (specialty_id, academic_month DESC);

CREATE TABLE IF NOT EXISTS pack_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  specialty_id TEXT NOT NULL,
  specialty_name TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'reloaded')),
  filename TEXT NOT NULL,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
