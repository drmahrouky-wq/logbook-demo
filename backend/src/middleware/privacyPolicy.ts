import { NextFunction, Request, Response } from 'express';
import { config } from '../config/env';

export interface PrivacyPolicyContext {
  redactHospitalTickets: boolean;
  mode: 'visible' | 'redacted';
  appEnv: string;
}

declare global {
  namespace Express {
    interface Request {
      privacyPolicy?: PrivacyPolicyContext;
    }
  }
}

export function privacyPolicyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const redactHospitalTickets = config.redactHospitalTickets;
  const mode: 'visible' | 'redacted' = redactHospitalTickets ? 'redacted' : 'visible';

  req.privacyPolicy = {
    redactHospitalTickets,
    mode,
    appEnv: config.appEnv
  };

  res.setHeader('X-Kasralainy-Ticket-Policy', mode);
  next();
}
