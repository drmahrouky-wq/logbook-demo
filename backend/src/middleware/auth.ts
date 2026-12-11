import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { pool } from '../db/pool';

export type UserRole = 'trainee' | 'consultant' | 'chairman';

export interface AuthenticatedUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  specialty_id: string;
  training_level: string | null;
  employee_code: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const SESSION_COOKIE_NAME = 'ksl_session';

export function signAuthToken(user: AuthenticatedUser): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      specialty_id: user.specialty_id
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    let token: string | undefined = req.cookies?.[SESSION_COOKIE_NAME];
    if (!token && typeof req.headers.authorization === 'string') {
      const [scheme, value] = req.headers.authorization.split(' ');
      if (scheme?.toLowerCase() === 'bearer' && value) {
        token = value.trim();
      }
    }

    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const payload = jwt.verify(token, config.jwtSecret) as { sub?: string };
    if (!payload?.sub) {
      res.status(401).json({ error: 'Invalid session token' });
      return;
    }

    const result = await pool.query<AuthenticatedUser>(
      `SELECT id, email, full_name, role, specialty_id, training_level, employee_code
       FROM users
       WHERE id = $1 AND is_active = TRUE`,
      [payload.sub]
    );

    if (result.rowCount === 0) {
      res.status(401).json({ error: 'User account inactive or not found' });
      return;
    }

    req.user = result.rows[0];
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid' });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access restricted to roles: ${allowedRoles.join(', ')}`
      });
      return;
    }
    next();
  };
}
