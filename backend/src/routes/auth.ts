import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config/env';
import { pool } from '../db/pool';
import { requireAuth, SESSION_COOKIE_NAME, signAuthToken } from '../middleware/auth';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyPassword } from '../utils/crypto';

const router = Router();

const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1)
});

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const result = await pool.query<{
      id: string;
      email: string;
      password_hash: string;
      full_name: string;
      role: 'trainee' | 'consultant' | 'chairman';
      specialty_id: string;
      training_level: string | null;
      employee_code: string | null;
      is_active: boolean;
    }>(
      `SELECT id, email, password_hash, full_name, role, specialty_id, training_level, employee_code, is_active
       FROM users
       WHERE LOWER(email) = $1`,
      [email]
    );

    if (result.rowCount === 0) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const row = result.rows[0];
    if (!row.is_active || !verifyPassword(parsed.data.password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const user = {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      specialty_id: row.specialty_id,
      training_level: row.training_level,
      employee_code: row.employee_code
    };

    const token = signAuthToken(user);
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: 12 * 60 * 60 * 1000,
      path: '/'
    });

    res.json({
      user,
      privacyPolicy: req.privacyPolicy
    });
  })
);

router.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    path: '/'
  });
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    privacyPolicy: req.privacyPolicy
  });
});

router.get('/policy-status', (req, res) => {
  res.json({
    privacyPolicy: req.privacyPolicy
  });
});

export default router;
