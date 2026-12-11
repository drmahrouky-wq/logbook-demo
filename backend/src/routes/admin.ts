import { Router } from 'express';
import { pool } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';
import { packManager } from '../packs/packManager';
import { asyncHandler } from '../utils/asyncHandler';
import {
  AuditReportPayload,
  buildAuditPdfBuffer,
  ProcedureVolumeSummary,
  TraineeAuditSummary
} from '../utils/pdfReport';
import {
  applyTicketPolicy,
  formatDateOnly,
  OperationRow
} from '../utils/redaction';

const router = Router();

interface TraineeRow {
  id: string;
  full_name: string;
  email: string;
  training_level: string | null;
  employee_code: string | null;
  specialty_id: string;
}

async function computeCohortOverview(specialtyId: string) {
  const pack = packManager.getPack(specialtyId);
  const specialtyName = pack?.specialty_name || specialtyId;

  const traineesRes = await pool.query<TraineeRow>(
    `SELECT id, full_name, email, training_level, employee_code, specialty_id
     FROM users
     WHERE role = 'trainee' AND is_active = TRUE AND specialty_id = $1
     ORDER BY full_name ASC`,
    [specialtyId]
  );

  const opsRes = await pool.query<OperationRow>(
    `SELECT o.*, t.full_name AS trainee_name, c.full_name AS consultant_name
     FROM operations o
     JOIN users t ON t.id = o.trainee_id
     JOIN users c ON c.id = o.consultant_id
     WHERE o.specialty_id = $1
     ORDER BY o.procedure_date DESC, o.created_at DESC`,
    [specialtyId]
  );

  const cbdRes = await pool.query<{
    trainee_id: string;
    entrustability_level: number;
  }>(
    `SELECT trainee_id, entrustability_level
     FROM cbd_assessments
     WHERE specialty_id = $1`,
    [specialtyId]
  );

  const cbdByTrainee = new Map<string, number[]>();
  for (const row of cbdRes.rows) {
    const arr = cbdByTrainee.get(row.trainee_id) || [];
    arr.push(Number(row.entrustability_level));
    cbdByTrainee.set(row.trainee_id, arr);
  }

  const traineeStatsMap = new Map<
    string,
    TraineeAuditSummary & { id: string; email: string }
  >();

  for (const t of traineesRes.rows) {
    const cbds = cbdByTrainee.get(t.id) || [];
    const avgEntrustability =
      cbds.length > 0
        ? cbds.reduce((acc, n) => acc + n, 0) / cbds.length
        : null;

    traineeStatsMap.set(t.id, {
      id: t.id,
      email: t.email,
      full_name: t.full_name,
      employee_code: t.employee_code,
      training_level: t.training_level,
      total_cases: 0,
      verified_cases: 0,
      pending_cases: 0,
      step_counts: { O: 0, A: 0, S: 0, I: 0 },
      independent_pct: 0,
      cbd_count: cbds.length,
      avg_entrustability: avgEntrustability,
      exam_eligible: false
    });
  }

  const procVolumeMap = new Map<string, ProcedureVolumeSummary>();
  if (pack) {
    for (const proc of pack.procedures) {
      procVolumeMap.set(proc.id, {
        procedure_id: proc.id,
        procedure_name: proc.name,
        category: proc.category,
        total: 0,
        verified: 0
      });
    }
  }

  let totalOperations = 0;
  let verifiedOperations = 0;
  let pendingOperations = 0;
  let totalVerifiedSteps = 0;
  let totalIndependentSteps = 0;

  for (const op of opsRes.rows) {
    totalOperations++;
    if (op.status === 'approved') {
      verifiedOperations++;
    } else {
      pendingOperations++;
    }

    const pVol = procVolumeMap.get(op.procedure_id) || {
      procedure_id: op.procedure_id,
      procedure_name: op.procedure_name,
      category: op.procedure_category,
      total: 0,
      verified: 0
    };
    pVol.total++;
    if (op.status === 'approved') {
      pVol.verified++;
    }
    procVolumeMap.set(op.procedure_id, pVol);

    const tStat = traineeStatsMap.get(op.trainee_id);
    if (tStat) {
      tStat.total_cases++;
      if (op.status === 'approved' && op.evaluated_snapshot) {
        tStat.verified_cases++;
        const snapshot = op.evaluated_snapshot as {
          steps?: Array<{ consultant_level: string }>;
        };
        for (const s of snapshot.steps || []) {
          const code = s.consultant_level;
          tStat.step_counts[code] = (tStat.step_counts[code] || 0) + 1;
          totalVerifiedSteps++;
          if (code === 'I') {
            totalIndependentSteps++;
          }
        }
      } else {
        tStat.pending_cases++;
      }
    }
  }

  const trainees = Array.from(traineeStatsMap.values()).map((t) => {
    const totalSteps = Object.values(t.step_counts).reduce((a, b) => a + b, 0);
    const indepPct =
      totalSteps > 0 ? Math.round(((t.step_counts.I || 0) / totalSteps) * 100) : 0;
    const examEligible =
      t.verified_cases >= 2 &&
      indepPct >= 40 &&
      (t.avg_entrustability === null || t.avg_entrustability >= 2);
    return {
      ...t,
      independent_pct: indepPct,
      exam_eligible: examEligible
    };
  });

  const allCbdValues = cbdRes.rows.map((r) => Number(r.entrustability_level));
  const avgCohortEntrustability =
    allCbdValues.length > 0
      ? Number(
          (allCbdValues.reduce((a, b) => a + b, 0) / allCbdValues.length).toFixed(2)
        )
      : null;

  return {
    specialty_id: specialtyId,
    specialty_name: specialtyName,
    kpis: {
      total_operations: totalOperations,
      verified_operations: verifiedOperations,
      pending_operations: pendingOperations,
      verification_rate_pct:
        totalOperations > 0 ? Math.round((verifiedOperations / totalOperations) * 100) : 0,
      independent_step_pct:
        totalVerifiedSteps > 0
          ? Math.round((totalIndependentSteps / totalVerifiedSteps) * 100)
          : 0,
      active_trainees: trainees.length,
      cbd_assessments_count: allCbdValues.length,
      avg_entrustability: avgCohortEntrustability
    },
    trainees,
    procedures: Array.from(procVolumeMap.values()),
    operations: opsRes.rows
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get('/overview', requireAuth, requireRole('chairman'), asyncHandler(async (req, res) => {
  const specialtyId =
    typeof req.query.specialty_id === 'string' && req.query.specialty_id.trim()
      ? req.query.specialty_id.trim()
      : req.user!.specialty_id;

  const data = await computeCohortOverview(specialtyId);
  res.json({
    specialty_id: data.specialty_id,
    specialty_name: data.specialty_name,
    kpis: data.kpis,
    trainees: data.trainees,
    procedures: data.procedures,
    privacyPolicy: req.privacyPolicy
  });
}));

router.get('/export/csv', requireAuth, requireRole('chairman'), asyncHandler(async (req, res) => {
  const specialtyId =
    typeof req.query.specialty_id === 'string' && req.query.specialty_id.trim()
      ? req.query.specialty_id.trim()
      : req.user!.specialty_id;

  const redactTickets = req.privacyPolicy?.redactHospitalTickets ?? false;
  const data = await computeCohortOverview(specialtyId);

  const lines: string[] = [];
  // UTF-8 BOM for clean Excel compatibility
  lines.push(
    [
      'Case Code',
      'Procedure Date',
      'Specialty',
      'Procedure Category',
      'Procedure Name',
      'Trainee Name',
      'Consultant Name',
      'Hospital Ticket Number',
      'Status',
      'Approval Mode',
      'O Steps',
      'A Steps',
      'S Steps',
      'I Steps',
      'Complications'
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const op of data.operations) {
    const { hospital_ticket_number } = applyTicketPolicy(
      op.hospital_ticket_number,
      redactTickets
    );

    const stepSummary = { O: 0, A: 0, S: 0, I: 0 } as Record<string, number>;
    let complications: string[] = [];
    if (op.status === 'approved' && op.evaluated_snapshot) {
      const snap = op.evaluated_snapshot as {
        steps?: Array<{ consultant_level: string }>;
        complications?: string[];
      };
      for (const s of snap.steps || []) {
        stepSummary[s.consultant_level] = (stepSummary[s.consultant_level] || 0) + 1;
      }
      complications = snap.complications || [];
    } else {
      const snap = op.submitted_snapshot as {
        steps?: Array<{ level: string }>;
        complications?: string[];
      };
      for (const s of snap.steps || []) {
        stepSummary[s.level] = (stepSummary[s.level] || 0) + 1;
      }
      complications = snap.complications || [];
    }

    lines.push(
      [
        op.case_code,
        formatDateOnly(op.procedure_date),
        op.specialty_name,
        op.procedure_category,
        op.procedure_name,
        op.trainee_name || '',
        op.consultant_name || '',
        hospital_ticket_number,
        op.status.toUpperCase(),
        op.approval_mode || 'pending',
        stepSummary.O || 0,
        stepSummary.A || 0,
        stepSummary.S || 0,
        stepSummary.I || 0,
        complications.join(' | ')
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const csvBody = '\uFEFF' + lines.join('\r\n');
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="kasralainy-audit-${specialtyId}-${today}.csv"`
  );
  res.send(csvBody);
}));

router.get('/export/pdf', requireAuth, requireRole('chairman'), asyncHandler(async (req, res) => {
  const specialtyId =
    typeof req.query.specialty_id === 'string' && req.query.specialty_id.trim()
      ? req.query.specialty_id.trim()
      : req.user!.specialty_id;

  const data = await computeCohortOverview(specialtyId);
  const payload: AuditReportPayload = {
    specialtyName: data.specialty_name,
    generatedAt: new Date().toISOString(),
    ticketPolicyMode: req.privacyPolicy?.mode || 'visible',
    totalOperations: data.kpis.total_operations,
    verifiedOperations: data.kpis.verified_operations,
    independentStepPct: data.kpis.independent_step_pct,
    trainees: data.trainees,
    procedures: data.procedures
  };

  const pdfBuffer = await buildAuditPdfBuffer(payload);
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="kasralainy-exam-eligibility-${specialtyId}-${today}.pdf"`
  );
  res.send(pdfBuffer);
}));

export default router;
