import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config/env';
import { SpecialtyPack, SpecialtyPackSchema } from './schema';

export interface PackSummary {
  specialty_id: string;
  specialty_name: string;
  filename: string;
  template_count: number;
  procedure_count: number;
  competency_levels: SpecialtyPack['competency_levels'];
  updated_at: string;
}

export interface PackEntry {
  pack: SpecialtyPack;
  filename: string;
  filePath: string;
  updatedAt: string;
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export function validateSpecialtyPack(raw: unknown):
  | { valid: true; data: SpecialtyPack }
  | { valid: false; issues: ValidationIssue[] } {
  const parsed = SpecialtyPackSchema.safeParse(raw);
  if (parsed.success) {
    return { valid: true, data: parsed.data };
  }
  return {
    valid: false,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.length > 0 ? issue.path.join('.') : 'root',
      message: issue.message
    }))
  };
}

class PackManager {
  private packs = new Map<string, PackEntry>();
  private watcher: fs.FSWatcher | null = null;
  private reloadTimer: NodeJS.Timeout | null = null;
  private packsDir: string;

  constructor(packsDir: string) {
    this.packsDir = packsDir;
  }

  public init(): void {
    if (!fs.existsSync(this.packsDir)) {
      fs.mkdirSync(this.packsDir, { recursive: true });
    }
    this.reloadAll();
    this.startWatcher();
  }

  private startWatcher(): void {
    if (this.watcher) {
      return;
    }
    try {
      this.watcher = fs.watch(this.packsDir, (_eventType, filename) => {
        if (!filename || !filename.endsWith('.json')) {
          return;
        }
        if (this.reloadTimer) {
          clearTimeout(this.reloadTimer);
        }
        this.reloadTimer = setTimeout(() => {
          console.log(`[PackManager] File change detected (${filename}), hot-reloading packs...`);
          this.reloadAll();
        }, 250);
      });
    } catch (err) {
      console.warn('[PackManager] Directory watch unavailable; API uploads still hot-reload:', err);
    }
  }

  public close(): void {
    if (this.reloadTimer) {
      clearTimeout(this.reloadTimer);
      this.reloadTimer = null;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
  }

  public reloadAll(): { loaded: string[]; errors: Array<{ file: string; error: string }> } {
    if (!fs.existsSync(this.packsDir)) {
      fs.mkdirSync(this.packsDir, { recursive: true });
    }

    const files = fs
      .readdirSync(this.packsDir)
      .filter((name) => name.endsWith('.json') && !name.startsWith('.'))
      .sort();

    const nextMap = new Map<string, PackEntry>();
    const loaded: string[] = [];
    const errors: Array<{ file: string; error: string }> = [];

    for (const filename of files) {
      const fullPath = path.join(this.packsDir, filename);
      try {
        const rawText = fs.readFileSync(fullPath, 'utf-8');
        const parsedJson = JSON.parse(rawText);
        const validation = validateSpecialtyPack(parsedJson);
        if (!validation.valid) {
          const msg = validation.issues.map((i) => `${i.path}: ${i.message}`).join('; ');
          console.error(`[PackManager] Invalid pack in ${filename}: ${msg}`);
          errors.push({ file: filename, error: msg });
          continue;
        }
        const stat = fs.statSync(fullPath);
        nextMap.set(validation.data.specialty_id, {
          pack: validation.data,
          filename,
          filePath: fullPath,
          updatedAt: stat.mtime.toISOString()
        });
        loaded.push(validation.data.specialty_id);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[PackManager] Failed reading ${filename}: ${msg}`);
        errors.push({ file: filename, error: msg });
      }
    }

    this.packs = nextMap;
    console.log(`[PackManager] Loaded ${this.packs.size} specialty packs: ${loaded.join(', ')}`);
    return { loaded, errors };
  }

  public listSummaries(): PackSummary[] {
    return Array.from(this.packs.values())
      .map((entry) => ({
        specialty_id: entry.pack.specialty_id,
        specialty_name: entry.pack.specialty_name,
        filename: entry.filename,
        template_count: Object.keys(entry.pack.templates).length,
        procedure_count: entry.pack.procedures.length,
        competency_levels: entry.pack.competency_levels,
        updated_at: entry.updatedAt
      }))
      .sort((a, b) => a.specialty_name.localeCompare(b.specialty_name));
  }

  public getPack(specialtyId: string): SpecialtyPack | null {
    return this.packs.get(specialtyId)?.pack || null;
  }

  public getPackEntry(specialtyId: string): PackEntry | null {
    return this.packs.get(specialtyId) || null;
  }

  public saveAndReload(rawPayload: unknown):
    | { ok: true; pack: SpecialtyPack; action: 'created' | 'updated'; filename: string }
    | { ok: false; issues: ValidationIssue[] } {
    const validation = validateSpecialtyPack(rawPayload);
    if (!validation.valid) {
      return { ok: false, issues: validation.issues };
    }

    const pack = validation.data;
    const filename = `${pack.specialty_id}.json`;
    const targetPath = path.resolve(this.packsDir, filename);
    const resolvedDir = path.resolve(this.packsDir);
    if (!targetPath.startsWith(resolvedDir + path.sep)) {
      return {
        ok: false,
        issues: [{ path: 'specialty_id', message: 'Invalid specialty_id path' }]
      };
    }

    const existed = this.packs.has(pack.specialty_id) || fs.existsSync(targetPath);
    const tmpPath = path.join(this.packsDir, `.${pack.specialty_id}.${Date.now()}.tmp`);
    const formatted = JSON.stringify(pack, null, 2) + '\n';
    fs.writeFileSync(tmpPath, formatted, 'utf-8');
    fs.renameSync(tmpPath, targetPath);

    const stat = fs.statSync(targetPath);
    this.packs.set(pack.specialty_id, {
      pack,
      filename,
      filePath: targetPath,
      updatedAt: stat.mtime.toISOString()
    });

    return {
      ok: true,
      pack,
      action: existed ? 'updated' : 'created',
      filename
    };
  }
}

export const packManager = new PackManager(config.packsDir);
