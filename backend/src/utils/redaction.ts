export const REDACTED_TICKET_TEXT = '[REDACTED - POLICY MASKED]';

export interface OperationRow {
  id: string;
  case_code: string;
  trainee_id: string;
  trainee_name?: string;
  trainee_email?: string;
  trainee_level_label?: string | null;
  consultant_id: string;
  consultant_name?: string;
  consultant_email?: string;
  specialty_id: string;
  specialty_name: string;
  procedure_id: string;
  procedure_name: string;
  procedure_category: string;
  template_id: string;
  procedure_date: string | Date;
  hospital_ticket_number: string;
  status: 'pending' | 'approved';
  approval_mode: 'as_submitted' | 'modified' | null;
  submitted_snapshot: unknown;
  evaluated_snapshot: unknown;
  trainee_notes: string;
  consultant_feedback: string;
  approved_at: string | Date | null;
  approved_by: string | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export function formatIsoDate(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    return val.toISOString();
  }
  return String(val);
}

export function formatDateOnly(val: string | Date): string {
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  return String(val).slice(0, 10);
}

export function applyTicketPolicy(
  ticketNumber: string,
  redactTickets: boolean
): { hospital_ticket_number: string; ticket_redacted: boolean } {
  if (!redactTickets) {
    return {
      hospital_ticket_number: ticketNumber,
      ticket_redacted: false
    };
  }
  return {
    hospital_ticket_number: REDACTED_TICKET_TEXT,
    ticket_redacted: true
  };
}

export function serializeOperation(row: OperationRow, redactTickets: boolean) {
  const { hospital_ticket_number, ticket_redacted } = applyTicketPolicy(
    row.hospital_ticket_number,
    redactTickets
  );

  return {
    id: row.id,
    case_code: row.case_code,
    trainee_id: row.trainee_id,
    trainee_name: row.trainee_name,
    trainee_email: row.trainee_email,
    trainee_training_level: row.trainee_level_label ?? null,
    consultant_id: row.consultant_id,
    consultant_name: row.consultant_name,
    consultant_email: row.consultant_email,
    specialty_id: row.specialty_id,
    specialty_name: row.specialty_name,
    procedure_id: row.procedure_id,
    procedure_name: row.procedure_name,
    procedure_category: row.procedure_category,
    template_id: row.template_id,
    procedure_date: formatDateOnly(row.procedure_date),
    hospital_ticket_number,
    ticket_redacted,
    status: row.status,
    approval_mode: row.approval_mode,
    submitted_snapshot: row.submitted_snapshot,
    evaluated_snapshot: row.evaluated_snapshot,
    trainee_notes: row.trainee_notes,
    consultant_feedback: row.consultant_feedback,
    approved_at: formatIsoDate(row.approved_at),
    approved_by: row.approved_by,
    created_at: formatIsoDate(row.created_at),
    updated_at: formatIsoDate(row.updated_at)
  };
}
