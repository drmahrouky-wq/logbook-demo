import { Router } from 'express';
import multer from 'multer';
import { pool } from '../db/pool';
import { requireAuth, requireRole } from '../middleware/auth';
import { packManager } from '../packs/packManager';
import { asyncHandler } from '../utils/asyncHandler';

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }
});

router.get('/', requireAuth, (_req, res) => {
  res.json({ packs: packManager.listSummaries() });
});

router.get('/audit/logs', requireAuth, requireRole('chairman'), asyncHandler(async (_req, res) => {
  const result = await pool.query(
    `SELECT l.id, l.specialty_id, l.specialty_name, l.action, l.filename, l.created_at,
            u.full_name AS uploaded_by_name, u.email AS uploaded_by_email
     FROM pack_audit_logs l
     LEFT JOIN users u ON u.id = l.uploaded_by
     ORDER BY l.created_at DESC
     LIMIT 30`
  );
  res.json({ logs: result.rows });
}));

router.get('/:specialtyId', requireAuth, (req, res) => {
  const pack = packManager.getPack(req.params.specialtyId);
  if (!pack) {
    res.status(404).json({ error: `Specialty pack "${req.params.specialtyId}" not found` });
    return;
  }
  res.json({ pack });
});

router.get('/:specialtyId/download', requireAuth, requireRole('chairman'), (req, res) => {
  const entry = packManager.getPackEntry(req.params.specialtyId);
  if (!entry) {
    res.status(404).json({ error: `Specialty pack "${req.params.specialtyId}" not found` });
    return;
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${entry.filename}"`);
  res.send(JSON.stringify(entry.pack, null, 2) + '\n');
});

router.post(
  '/upload',
  requireAuth,
  requireRole('chairman'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    let rawJsonPayload: unknown;

    if (req.file) {
      try {
        rawJsonPayload = JSON.parse(req.file.buffer.toString('utf-8'));
      } catch (err) {
        res.status(400).json({
          error: 'Uploaded file is not valid JSON',
          issues: [
            {
              path: 'file',
              message: err instanceof Error ? err.message : 'JSON parse error'
            }
          ]
        });
        return;
      }
    } else if (req.body && typeof req.body === 'object') {
      if ('pack' in req.body) {
        rawJsonPayload = req.body.pack;
      } else if (typeof req.body.jsonText === 'string') {
        try {
          rawJsonPayload = JSON.parse(req.body.jsonText);
        } catch (err) {
          res.status(400).json({
            error: 'Provided text is not valid JSON',
            issues: [
              {
                path: 'jsonText',
                message: err instanceof Error ? err.message : 'JSON parse error'
              }
            ]
          });
          return;
        }
      } else {
        rawJsonPayload = req.body;
      }
    }

    if (!rawJsonPayload) {
      res.status(400).json({
        error: 'Provide a .json file or JSON pack payload',
        issues: [{ path: 'root', message: 'Empty payload' }]
      });
      return;
    }

    const result = packManager.saveAndReload(rawJsonPayload);
    if (!result.ok) {
      res.status(422).json({
        error: 'Specialty pack schema validation failed',
        issues: result.issues
      });
      return;
    }

    await pool.query(
      `INSERT INTO pack_audit_logs (specialty_id, specialty_name, action, filename, uploaded_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        result.pack.specialty_id,
        result.pack.specialty_name,
        result.action,
        result.filename,
        req.user?.id || null
      ]
    );

    res.status(result.action === 'created' ? 201 : 200).json({
      message: `Specialty pack "${result.pack.specialty_name}" ${result.action} and hot-reloaded`,
      action: result.action,
      filename: result.filename,
      pack: result.pack,
      packs: packManager.listSummaries()
    });
  })
);

router.post('/reload', requireAuth, requireRole('chairman'), asyncHandler(async (req, res) => {
  const result = packManager.reloadAll();
  await pool.query(
    `INSERT INTO pack_audit_logs (specialty_id, specialty_name, action, filename, uploaded_by)
     VALUES ($1, $2, 'reloaded', $3, $4)`,
    ['all', 'All Specialty Packs', `${result.loaded.length} files`, req.user?.id || null]
  );
  res.json({
    loaded: result.loaded,
    errors: result.errors,
    packs: packManager.listSummaries()
  });
}));

export default router;
