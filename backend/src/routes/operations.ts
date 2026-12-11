import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';
import { packManager } from '../packs/packManager';
import { asyncHandler } from '../utils/asyncHandler';
import { OperationRow, serializeOperation } from '../utils/redaction';

const router = Router();
const UuidSchema = z.string().uuid();

interface SnapshotStep {
  step_id: number;
  label: string;
  level: string;
}

interface SubmittedSnapshot {
  competency_levels: Array<{ code: string; label: string }>;
  steps: SnapshotStep[];
  complications: string[];
}

const CreateOperationSchema = z.object({
  specialty_id: z.string().trim().min(1),
  procedure_id: z.string().trim().min(1),
  procedure_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'procedure_date must be YYYY-MM-DD'),
  hospital_ticket_number: z.string().trim().min(2, 'Hospital ticket number is required').max(64),
  consultant_id: z.string().uuid('Valid supervising consultant is required'),
  step_ratings: z.record(z.string(), z.string().trim().min(1)),
  complications: z.array(z.string().trim().min(1)).default([]),
  trainee_notes: z.string().trim().max(2000).optional().default('')
});

const ApproveOperationSchema = z.object({
  mode: z.enum(['as_submitted', 'modified']),
  step_overrides: z
    .array(
      z.object({
        step_id: z.number().int().positive(),
        level: z.string().trim().min(1)
      })
    )
    .optional()
    .default([]),
  feedback: z.string().trim().max(2000).optional().default('')
});

router.post('/', requireAuth, requireRole('trainee'), asyncHandler(async (req, res) => {
  const parsed = CreateOperationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid operation submission',
      issues: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;
  const pack = packManager.getPack(data.specialty_id);
  if (!pack) {
    res.status(400).json({ error: `Unknown specialty pack "${data.specialty_id}"` });
    return;
  }

  const procedure = pack.procedures.find((p) => p.id === data.procedure_id);
  if (!procedure) {
    res.status(400).json({
      error: `Procedure "${data.procedure_id}" does not exist in "${pack.specialty_name}"`
    });
    return;
  }

  const template = pack.templates[procedure.template];
  if (!template) {
    res.status(500).json({ error: `Template "${procedure.template}" missing in pack` });
    return;
  }

  const validLevels = new Set(pack.competency_levels.map((l) => l.code));
  const stepLabelById = new Map(template.steps.map((s) => [s.id, s.label]));

  const snapshotSteps: SnapshotStep[] = [];
  for (const activeStepId of procedure.active_steps) {
    const chosenLevel = data.step_ratings[String(activeStepId)];
    if (!chosenLevel || !validLevels.has(chosenLevel)) {
      res.status(400).json({
        error: `Missing or invalid competency level for step ${activeStepId} (${
          stepLabelById.get(activeStepId) || 'unknown'
        })`
      });
      return;
    }
    snapshotSteps.push({
      step_id: activeStepId,
      label: stepLabelById.get(activeStepId) || `Step ${activeStepId}`,
      level: chosenLevel
    });
  }

  const validComplications = new Set(template.difficulties_and_complications);
  for (const tag of data.complications) {
    if (!validComplications.has(tag)) {
      res.status(400).json({
        error: `Invalid difficulty/complication tag "${tag}" for template "${procedure.template}"`
      });
      return;
    }
  }

  const consultantCheck = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE id = $1 AND role IN ('consultant', 'chairman') AND is_active = TRUE`,
    [data.consultant_id]
  );
  if (consultantCheck.rowCount === 0) {
    res.status(400).json({ error: 'Selected supervising consultant not found or inactive' });
    return;
  }

  const submittedSnapshot: SubmittedSnapshot = {
    competency_levels: pack.competency_levels,
    steps: snapshotSteps,
    complications: data.complications
  };

  const seqRes = await pool.query<{ seq: string }>(
    `SELECT nextval('operation_case_seq')::text AS seq`
  );
  const seqNum = Number(seqRes.rows[0].seq);
  const year = new Date().getUTCFullYear();
  const caseCode = `KSL-${year}-${String(seqNum).padStart(4, '0')}`;

  const insertRes = await pool.query<OperationRow>(
    `INSERT INTO operations (
       case_code, trainee_id, consultant_id, specialty_id, specialty_name,
       procedure_id, procedure_name, procedure_category, template_id,
       procedure_date, hospital_ticket_number, status, submitted_snapshot, trainee_notes
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pending', $12::jsonb, $13)
     RETURNING *`,
    [
      caseCode,
      req.user!.id,
      data.consultant_id,
      pack.specialty_id,
      pack.specialty_name,
      procedure.id,
      procedure.name,
      procedure.category,
      procedure.template,
      data.procedure_date,
      data.hospital_ticket_number,
      JSON.stringify(submittedSnapshot),
      data.trainee_notes
    ]
  );

  const enriched = await pool.query<OperationRow>(
    `SELECT o.*,
            t.full_name AS trainee_name, t.email AS trainee_email, t.training_level AS trainee_level_label,
            c.full_name AS consultant_name, c.email AS consultant_email
     FROM operations o
     JOIN users t ON t.id = o.trainee_id
     JOIN users c ON c.id = o.consultant_id
     WHERE o.id = $1`,
    [insertRes.rows[0].id]
  );

  const redactTickets = req.privacyPolicy?.redactHospitalTickets ?? false;
  res.status(201).json({
    operation: serializeOperation(enriched.rows[0], redactTickets)
  });
}));

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const specialtyId =
    typeof req.query.specialty_id === 'string' && req.query.specialty_id.trim()
      ? req.query.specialty_id.trim()
      : null;
  const status =
    req.query.status === 'pending' || req.query.status === 'approved'
      ? req.query.status
      : null;
  const scope = req.query.scope === 'specialty' ? 'specialty' : 'assigned';
  const traineeIdParam =
    typeof req.query.trainee_id === 'string' && req.query.trainee_id.trim()
      ? req.query.trainee_id.trim()
      : null;
  if (traineeIdParam && !UuidSchema.safeParse(traineeIdParam).success) {
    res.status(400).json({ error: 'Invalid trainee_id format' });
    return;
  }
  const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 300);

  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user!.role === 'trainee') {
    params.push(req.user!.id);
    conditions.push(`o.trainee_id = $${params.length}`);
  } else if (req.user!.role === 'consultant') {
    if (scope === 'assigned') {
      params.push(req.user!.id);
      conditions.push(`o.consultant_id = $${params.length}`);
    } else if (specialtyId) {
      params.push(specialtyId);
      conditions.push(`o.specialty_id = $${params.length}`);
    } else {
      params.push(req.user!.specialty_id);
      conditions.push(`o.specialty_id = $${params.length}`);
    }
  } else if (traineeIdParam) {
    params.push(traineeIdParam);
    conditions.push(`o.trainee_id = $${params.length}`);
  }

  if (specialtyId && !(req.user!.role === 'consultant' && scope === 'specialty')) {
    params.push(specialtyId);
    conditions.push(`o.specialty_id = $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`o.status = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit);

  const result = await pool.query<OperationRow>(
    `SELECT o.*,
            t.full_name AS trainee_name, t.email AS trainee_email, t.training_level AS trainee_level_label,
            c.full_name AS consultant_name, c.email AS consultant_email
     FROM operations o
     JOIN users t ON t.id = o.trainee_id
     JOIN users c ON c.id = o.consultant_id
     ${whereSql}
     ORDER BY o.procedure_date DESC, o.created_at DESC
     LIMIT $${params.length}`,
    params
  );

  const redactTickets = req.privacyPolicy?.redactHospitalTickets ?? false;
  res.json({
    operations: result.rows.map((row) => serializeOperation(row, redactTickets)),
    privacyPolicy: req.privacyPolicy
  });
}));

router.get('/progress', requireAuth, asyncHandler(async (req, res) => {
  const specialtyId =
    typeof req.query.specialty_id === 'string' && req.query.specialty_id.trim()
      ? req.query.specialty_id.trim()
      : req.user!.specialty_id;

  const pack = packManager.getPack(specialtyId);
  if (!pack) {
    res.status(404).json({ error: `Specialty pack "${specialtyId}" not found` });
    return;
  }

  let targetTraineeId = req.user!.id;
  if (req.user!.role !== 'trainee') {
    if (typeof req.query.trainee_id === 'string' && req.query.trainee_id.trim()) {
      const candidateId = req.query.trainee_id.trim();
      if (!UuidSchema.safeParse(candidateId).success) {
        res.status(400).json({ error: 'Invalid trainee_id format' });
        return;
      }
      targetTraineeId = candidateId;
    } else {
      const firstTrainee = await pool.query<{ id: string }>(
        `SELECT id FROM users WHERE role = 'trainee' AND specialty_id = $1 ORDER BY full_name ASC LIMIT 1`,
        [specialtyId]
      );
      targetTraineeId = firstTrainee.rows[0]?.id || req.user!.id;
    }
  }

  const opsRes = await pool.query<{
    procedure_id: string;
    status: 'pending' | 'approved';
    submitted_snapshot: SubmittedSnapshot;
    evaluated_snapshot: {
      steps: Array<{
        step_id: number;
        label: string;
        trainee_level: string;
        consultant_level: string;
      }>;
    } | null;
  }>(
    `SELECT procedure_id, status, submitted_snapshot, evaluated_snapshot
     FROM operations
     WHERE trainee_id = $1 AND specialty_id = $2`,
    [targetTraineeId, specialtyId]
  );

  const levelCodes = pack.competency_levels.map((l) => l.code);
  const emptyCounts = () =>
    Object.fromEntries(levelCodes.map((code) => [code, 0])) as Record<string, number>;

  const procStatsMap = new Map<
    string,
    {
      total: number;
      verified: number;
      pending: number;
      stepVerifiedCounts: Map<number, Record<string, number>>;
      stepPendingCounts: Map<number, number>;
    }
  >();

  for (const proc of pack.procedures) {
    const stepVerifiedCounts = new Map<number, Record<string, number>>();
    const stepPendingCounts = new Map<number, number>();
    for (const stepId of proc.active_steps) {
      stepVerifiedCounts.set(stepId, emptyCounts());
      stepPendingCounts.set(stepId, 0);
    }
    procStatsMap.set(proc.id, {
      total: 0,
      verified: 0,
      pending: 0,
      stepVerifiedCounts,
      stepPendingCounts
    });
  }

  let totalLogged = 0;
  let verifiedCases = 0;
  let pendingCases = 0;
  let verifiedStepsTotal = 0;
  const overallVerifiedLevels = emptyCounts();

  for (const row of opsRes.rows) {
    totalLogged++;
    if (row.status === 'approved') {
      verifiedCases++;
    } else {
      pendingCases++;
    }

    const pStat = procStatsMap.get(row.procedure_id);
    if (!pStat) continue;

    pStat.total++;
    if (row.status === 'approved' && row.evaluated_snapshot) {
      pStat.verified++;
      for (const step of row.evaluated_snapshot.steps) {
        const counts = pStat.stepVerifiedCounts.get(step.step_id);
        if (counts && step.consultant_level in counts) {
          counts[step.consultant_level]++;
        }
        if (step.consultant_level in overallVerifiedLevels) {
          overallVerifiedLevels[step.consultant_level]++;
        }
        verifiedStepsTotal++;
      }
    } else {
      pStat.pending++;
      for (const step of row.submitted_snapshot.steps) {
        pStat.stepPendingCounts.set(
          step.step_id,
          (pStat.stepPendingCounts.get(step.step_id) || 0) + 1
        );
      }
    }
  }

  const procedures = pack.procedures.map((proc) => {
    const template = pack.templates[proc.template];
    const labelMap = new Map(template.steps.map((s) => [s.id, s.label]));
    const pStat = procStatsMap.get(proc.id)!;

    const steps = proc.active_steps.map((stepId) => {
      const counts = pStat.stepVerifiedCounts.get(stepId) || emptyCounts();
      const verifiedForStep = Object.values(counts).reduce((acc, n) => acc + n, 0);
      const independentCount = counts.I || 0;
      const supervisedCount = counts.S || 0;
      const masteryPct =
        verifiedForStep > 0
          ? Math.round(((independentCount + supervisedCount * 0.5) / verifiedForStep) * 100)
          : 0;
      return {
        step_id: stepId,
        label: labelMap.get(stepId) || `Step ${stepId}`,
        verified_counts: counts,
        verified_total: verifiedForStep,
        pending_count: pStat.stepPendingCounts.get(stepId) || 0,
        mastery_pct: Math.min(100, masteryPct)
      };
    });

    return {
      procedure_id: proc.id,
      procedure_name: proc.name,
      category: proc.category,
      total_cases: pStat.total,
      verified_cases: pStat.verified,
      pending_cases: pStat.pending,
      steps
    };
  });

  res.json({
    specialty_id: pack.specialty_id,
    specialty_name: pack.specialty_name,
    competency_levels: pack.competency_levels,
    summary: {
      total_logged: totalLogged,
      verified_cases: verifiedCases,
      pending_cases: pendingCases,
      verified_steps_total: verifiedStepsTotal,
      verified_level_totals: overallVerifiedLevels,
      independent_pct:
        verifiedStepsTotal > 0
          ? Math.round(((overallVerifiedLevels.I || 0) / verifiedStepsTotal) * 100)
          : 0
    },
    procedures
  });
}));

router.post(
  '/:id/approve',
  requireAuth,
  requireRole('consultant', 'chairman'),
  asyncHandler(async (req, res) => {
    const operationId = req.params.id;
    if (!UuidSchema.safeParse(operationId).success) {
      res.status(400).json({ error: 'Invalid operation ID' });
      return;
    }
    const parsed = ApproveOperationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid approval payload',
        issues: parsed.error.issues
      });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const opRes = await client.query<OperationRow>(
        `SELECT * FROM operations WHERE id = $1 FOR UPDATE`,
        [operationId]
      );

      if (opRes.rowCount === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'Operation not found' });
        return;
      }

      const op = opRes.rows[0];
      if (op.status === 'approved') {
        await client.query('ROLLBACK');
        res.status(409).json({
          error: 'Operation has already been evaluated and its snapshot is immutable'
        });
        return;
      }

      if (
        req.user!.role === 'consultant' &&
        op.consultant_id !== req.user!.id &&
        op.specialty_id !== req.user!.specialty_id
      ) {
        await client.query('ROLLBACK');
        res.status(403).json({
          error: 'You may only evaluate operations within your specialty or assigned queue'
        });
        return;
      }

      const submitted = op.submitted_snapshot as SubmittedSnapshot;
      const validCodes = new Set(submitted.competency_levels.map((l) => l.code));
      const overrideMap = new Map<number, string>();

      if (parsed.data.mode === 'modified') {
        for (const item of parsed.data.step_overrides) {
          if (!validCodes.has(item.level)) {
            await client.query('ROLLBACK');
            res.status(400).json({
              error: `Invalid competency code "${item.level}" for step ${item.step_id}`
            });
            return;
          }
          overrideMap.set(item.step_id, item.level);
        }
      }

      let anyOverridden = false;
      const evaluatedSteps = submitted.steps.map((step) => {
        const overriddenLevel =
          parsed.data.mode === 'modified' && overrideMap.has(step.step_id)
            ? overrideMap.get(step.step_id)!
            : step.level;
        const overridden = overriddenLevel !== step.level;
        if (overridden) {
          anyOverridden = true;
        }
        return {
          step_id: step.step_id,
          label: step.label,
          trainee_level: step.level,
          consultant_level: overriddenLevel,
          overridden
        };
      });

      const approvalMode: 'as_submitted' | 'modified' = anyOverridden
        ? 'modified'
        : 'as_submitted';
      const approvedAt = new Date().toISOString();

      const evaluatedSnapshot = {
        competency_levels: submitted.competency_levels,
        steps: evaluatedSteps,
        complications: submitted.complications,
        evaluated_by_name: req.user!.full_name,
        evaluated_at: approvedAt
      };

      await client.query(
        `UPDATE operations
         SET status = 'approved',
             approval_mode = $1,
             evaluated_snapshot = $2::jsonb,
             consultant_feedback = $3,
             approved_at = $4,
             approved_by = $5
         WHERE id = $6`,
        [
          approvalMode,
          JSON.stringify(evaluatedSnapshot),
          parsed.data.feedback,
          approvedAt,
          req.user!.id,
          operationId
        ]
      );

      await client.query('COMMIT');

      const enriched = await pool.query<OperationRow>(
        `SELECT o.*,
                t.full_name AS trainee_name, t.email AS trainee_email, t.training_level AS trainee_level_label,
                c.full_name AS consultant_name, c.email AS consultant_email
         FROM operations o
         JOIN users t ON t.id = o.trainee_id
         JOIN users c ON c.id = o.consultant_id
         WHERE o.id = $1`,
        [operationId]
      );

      const redactTickets = req.privacyPolicy?.redactHospitalTickets ?? false;
      res.json({
        operation: serializeOperation(enriched.rows[0], redactTickets)
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  })
);

export default router;
