import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';
import { formatDateOnly, formatIsoDate } from '../utils/redaction';

const router = Router();

const RubricGradeSchema = z.enum(['Excellent', 'Satisfactory', 'Development Required']);

const CreateCbdSchema = z.object({
  trainee_id: z.string().uuid('Valid trainee is required'),
  specialty_id: z.string().trim().min(1),
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'session_date must be YYYY-MM-DD'),
  academic_month: z.string().regex(/^\d{4}-\d{2}$/, 'academic_month must be YYYY-MM'),
  case_topic: z.string().trim().min(3, 'Case discussion topic is required').max(300),
  presentation_topic: z.string().trim().min(3, 'Presentation topic is required').max(300),
  section_a_scores: z.object({
    clinical_history_and_examination: RubricGradeSchema,
    diagnostic_workup_and_imaging: RubricGradeSchema,
    differential_and_decision_making: RubricGradeSchema,
    perioperative_and_complication_plan: RubricGradeSchema,
    overall_section_a: RubricGradeSchema
  }),
  section_b_scores: z.object({
    literature_synthesis_and_evidence: RubricGradeSchema,
    slide_clarity_and_structure: RubricGradeSchema,
    time_management_10min: RubricGradeSchema,
    qa_defense_and_critical_thinking: RubricGradeSchema,
    overall_section_b: RubricGradeSchema
  }),
  entrustability_level: z.number().int().min(0).max(3),
  feedback: z.string().trim().max(2500).optional().default('')
});

router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const specialtyId =
    typeof req.query.specialty_id === 'string' && req.query.specialty_id.trim()
      ? req.query.specialty_id.trim()
      : null;

  const conditions: string[] = [];
  const params: string[] = [];

  if (req.user!.role === 'trainee') {
    params.push(req.user!.id);
    conditions.push(`c.trainee_id = $${params.length}`);
  } else if (specialtyId) {
    params.push(specialtyId);
    conditions.push(`c.specialty_id = $${params.length}`);
  } else if (req.user!.role === 'consultant') {
    params.push(req.user!.specialty_id);
    conditions.push(`c.specialty_id = $${params.length}`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const result = await pool.query(
    `SELECT c.*,
            t.full_name AS trainee_name, t.email AS trainee_email, t.training_level AS trainee_training_level,
            con.full_name AS consultant_name, con.email AS consultant_email
     FROM cbd_assessments c
     JOIN users t ON t.id = c.trainee_id
     JOIN users con ON con.id = c.consultant_id
     ${whereSql}
     ORDER BY c.session_date DESC, c.created_at DESC
     LIMIT 100`,
    params
  );

  const assessments = result.rows.map((row) => ({
    ...row,
    session_date: formatDateOnly(row.session_date),
    created_at: formatIsoDate(row.created_at)
  }));

  res.json({ assessments });
}));

router.post('/', requireAuth, requireRole('consultant', 'chairman'), asyncHandler(async (req, res) => {
  const parsed = CreateCbdSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Invalid CBD & Presentation assessment payload',
      issues: parsed.error.issues
    });
    return;
  }

  const data = parsed.data;
  const traineeCheck = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE id = $1 AND role = 'trainee' AND is_active = TRUE`,
    [data.trainee_id]
  );
  if (traineeCheck.rowCount === 0) {
    res.status(400).json({ error: 'Trainee account not found or inactive' });
    return;
  }

  const seqRes = await pool.query<{ seq: string }>(
    `SELECT nextval('cbd_assessment_seq')::text AS seq`
  );
  const seqNum = Number(seqRes.rows[0].seq);
  const year = new Date().getUTCFullYear();
  const assessmentCode = `KSL-CBD-${year}-${String(seqNum).padStart(4, '0')}`;

  const insertRes = await pool.query(
    `INSERT INTO cbd_assessments (
       assessment_code, trainee_id, consultant_id, specialty_id,
       session_date, academic_month, case_topic, presentation_topic,
       section_a_scores, section_b_scores, entrustability_level, feedback
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, $11, $12)
     RETURNING id`,
    [
      assessmentCode,
      data.trainee_id,
      req.user!.id,
      data.specialty_id,
      data.session_date,
      data.academic_month,
      data.case_topic,
      data.presentation_topic,
      JSON.stringify(data.section_a_scores),
      JSON.stringify(data.section_b_scores),
      data.entrustability_level,
      data.feedback
    ]
  );

  const enriched = await pool.query(
    `SELECT c.*,
            t.full_name AS trainee_name, t.email AS trainee_email, t.training_level AS trainee_training_level,
            con.full_name AS consultant_name, con.email AS consultant_email
     FROM cbd_assessments c
     JOIN users t ON t.id = c.trainee_id
     JOIN users con ON con.id = c.consultant_id
     WHERE c.id = $1`,
    [insertRes.rows[0].id]
  );

  const row = enriched.rows[0];
  res.status(201).json({
    assessment: {
      ...row,
      session_date: formatDateOnly(row.session_date),
      created_at: formatIsoDate(row.created_at)
    }
  });
}));

export default router;
