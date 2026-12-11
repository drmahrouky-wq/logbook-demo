import { Router } from 'express';
import { pool } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();

router.get('/consultants', requireAuth, asyncHandler(async (req, res) => {
  const specialtyId = typeof req.query.specialty_id === 'string' ? req.query.specialty_id : null;

  const result = await pool.query(
    `SELECT id, full_name, email, role, specialty_id, training_level, employee_code
     FROM users
     WHERE is_active = TRUE
       AND role IN ('consultant', 'chairman')
       AND ($1::text IS NULL OR specialty_id = $1 OR role = 'chairman')
     ORDER BY CASE WHEN specialty_id = $1 THEN 0 ELSE 1 END, full_name ASC`,
    [specialtyId]
  );

  res.json({ consultants: result.rows });
}));

router.get('/trainees', requireAuth, requireRole('consultant', 'chairman'), asyncHandler(async (req, res) => {
  const specialtyId = typeof req.query.specialty_id === 'string' ? req.query.specialty_id : null;

  const result = await pool.query(
    `SELECT id, full_name, email, role, specialty_id, training_level, employee_code
     FROM users
     WHERE is_active = TRUE
       AND role = 'trainee'
       AND ($1::text IS NULL OR specialty_id = $1)
     ORDER BY full_name ASC`,
    [specialtyId]
  );

  res.json({ trainees: result.rows });
}));

export default router;
