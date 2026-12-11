import fs from 'node:fs';
import path from 'node:path';
import { pool } from './pool';

function resolveMigrationsDir(): string {
  const localDir = path.join(__dirname, 'migrations');
  if (fs.existsSync(localDir)) {
    return localDir;
  }
  return path.resolve(process.cwd(), 'src/db/migrations');
}

export async function runMigrations(): Promise<void> {
  const migrationsDir = resolveMigrationsDir();
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Migrations directory not found at ${migrationsDir}`);
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    for (const file of files) {
      const existing = await client.query(
        'SELECT version FROM schema_migrations WHERE version = $1',
        [file]
      );
      if (existing.rowCount && existing.rowCount > 0) {
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
          [file]
        );
        await client.query('COMMIT');
        console.log(`[Migrate] Applied migration ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
  }
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.log('[Migrate] All migrations up to date.');
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Migrate] Migration failed:', err);
      await pool.end();
      process.exit(1);
    });
}
