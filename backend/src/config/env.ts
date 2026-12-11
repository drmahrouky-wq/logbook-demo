import path from 'node:path';

export interface AppConfig {
  appEnv: 'development' | 'production' | 'test';
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  cookieSecure: boolean;
  corsOrigin: string | null;
  trustProxyHops: number;
  packsDir: string;
  redactHospitalTickets: boolean;
  autoMigrate: boolean;
  seedDemoData: boolean;
  demoUserPassword: string;
}

const rawEnv = (process.env.APP_ENV || process.env.NODE_ENV || 'development').toLowerCase();
const appEnv: AppConfig['appEnv'] =
  rawEnv === 'production' ? 'production' : rawEnv === 'test' ? 'test' : 'development';

const defaultDbUrl = `postgresql://${process.env.POSTGRES_USER || 'kasralainy_app'}:${encodeURIComponent(
  process.env.POSTGRES_PASSWORD || 'kasralainy_secure_db_pass_2026'
)}@${process.env.POSTGRES_HOST || 'postgres'}:${process.env.POSTGRES_PORT || '5432'}/${
  process.env.POSTGRES_DB || 'kasralainy_elogbook'
}`;

const rawProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
const trustProxyHops = Number.isInteger(rawProxyHops) && rawProxyHops >= 0 ? rawProxyHops : 1;

export const config: AppConfig = {
  appEnv,
  port: Number(process.env.BACKEND_PORT || process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || defaultDbUrl,
  jwtSecret:
    process.env.JWT_SECRET ||
    'dev-only-kasralainy-elogbook-jwt-secret-replace-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  corsOrigin: process.env.CORS_ORIGIN?.trim() || null,
  trustProxyHops,
  packsDir: path.resolve(
    process.env.PACKS_DIR || path.join(process.cwd(), '..', 'packs')
  ),
  redactHospitalTickets: process.env.REDACT_HOSPITAL_TICKETS === 'true',
  autoMigrate: process.env.AUTO_MIGRATE !== 'false',
  seedDemoData: process.env.SEED_DEMO_DATA !== 'false',
  demoUserPassword: process.env.DEMO_USER_PASSWORD || 'Kasralainy2026!'
};
