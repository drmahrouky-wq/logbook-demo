import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Download,
  FileJson2,
  History,
  RefreshCw,
  Upload
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import { PackAuditLog, SpecialtyPack } from '../types';

const SAMPLE_NEW_PACK_JSON = JSON.stringify(
  {
    specialty_id: 'general_surgery',
    specialty_name: 'General & Laparoscopic Surgery',
    competency_levels: [
      { code: 'O', label: 'Observed' },
      { code: 'A', label: 'Assisted' },
      { code: 'S', label: 'Operated under supervision' },
      { code: 'I', label: 'Operated independently' }
    ],
    templates: {
      laparoscopic_biliary: {
        steps: [
          { id: 1, label: 'Preoperative ultrasound & LFT review' },
          { id: 2, label: 'Hasson / optical trocar entry & pneumoperitoneum' },
          { id: 3, label: 'Calot triangle dissection & Critical View of Safety' },
          { id: 4, label: 'Cystic duct & artery clipping and division' },
          { id: 5, label: 'Gallbladder bed dissection & retrieval' },
          { id: 6, label: 'Hemostasis & port-site closure' }
        ],
        difficulties_and_complications: [
          'None (routine anatomy and course)',
          'Dense acute cholecystitis adhesions',
          'Short or wide cystic duct',
          'Cystic artery bleeding',
          'Bile spillage or stone drop',
          'Conversion to open cholecystectomy'
        ]
      }
    },
    procedures: [
      {
        id: 'lap_cholecystectomy',
        name: 'Laparoscopic Cholecystectomy',
        category: 'Hepatobiliary / Minimally Invasive',
        template: 'laparoscopic_biliary',
        active_steps: [1, 2, 3, 4, 5, 6]
      }
    ]
  },
  null,
  2
);

export function PackManagerPage() {
  const { packs, activeSpecialtyId, setActiveSpecialtyId, refreshPacks } = useAuth();
  const [inspectedPack, setInspectedPack] = useState<SpecialtyPack | null>(null);
  const [auditLogs, setAuditLogs] = useState<PackAuditLog[]>([]);
  const [jsonEditorText, setJsonEditorText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<Array<{ path: string; message: string }>>([]);

  const loadAuditLogs = async () => {
    try {
      const res = await apiFetch<{ logs: PackAuditLog[] }>('/api/packs/audit/logs');
      setAuditLogs(res.logs);
    } catch {
      // ignore if unavailable
    }
  };

  useEffect(() => {
    void loadAuditLogs();
  }, []);

  const handleInspect = async (specialtyId: string) => {
    if (inspectedPack?.specialty_id === specialtyId) {
      setInspectedPack(null);
      return;
    }
    const res = await apiFetch<{ pack: SpecialtyPack }>(`/api/packs/${specialtyId}`);
    setInspectedPack(res.pack);
  };

  const handleLoadIntoEditor = async (specialtyId: string) => {
    const res = await apiFetch<{ pack: SpecialtyPack }>(`/api/packs/${specialtyId}`);
    setJsonEditorText(JSON.stringify(res.pack, null, 2));
    setSelectedFile(null);
    setError(null);
    setIssues([]);
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIssues([]);
    setMessage(null);

    if (!selectedFile && !jsonEditorText.trim()) {
      setError('Select a .json file or paste specialty JSON into the editor.');
      return;
    }

    setBusy(true);
    try {
      let res: { message: string; pack: SpecialtyPack };
      if (selectedFile) {
        const formData = new FormData();
        formData.append('file', selectedFile);
        res = await apiFetch<{ message: string; pack: SpecialtyPack }>('/api/packs/upload', {
          method: 'POST',
          body: formData
        });
      } else {
        res = await apiFetch<{ message: string; pack: SpecialtyPack }>('/api/packs/upload', {
          method: 'POST',
          body: JSON.stringify({ jsonText: jsonEditorText })
        });
      }

      setMessage(res.message);
      setSelectedFile(null);
      await refreshPacks(res.pack.specialty_id);
      await loadAuditLogs();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setIssues(err.issues || []);
      } else {
        setError('Pack upload failed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReloadDisk = async () => {
    setBusy(true);
    setError(null);
    setIssues([]);
    setMessage(null);
    try {
      const res = await apiFetch<{ loaded: string[]; errors: Array<{ file: string; error: string }> }>(
        '/api/packs/reload',
        { method: 'POST' }
      );
      await refreshPacks();
      await loadAuditLogs();
      setMessage(`Hot-reloaded ${res.loaded.length} specialty packs from /packs directory.`);
      if (res.errors.length > 0) {
        setError(`Some files failed validation: ${res.errors.map((e) => e.file).join(', ')}`);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
            Specialty JSON Packs Manager
          </h1>
          <p className="text-xs text-slate-500">
            Zero-code multi-specialty extensibility — switch active specialties, download
            packs, or upload validated JSON schemas with instant hot-reload.
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReloadDisk()}
          className="tap-target inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 text-teal-700 ${busy ? 'animate-spin' : ''}`} />
          <span>Hot-Reload /packs Folder</span>
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            <span>{error}</span>
          </div>
          {issues.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-[11px]">
              {issues.map((iss, idx) => (
                <li key={idx}>
                  <strong>{iss.path}:</strong> {iss.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Installed Packs Grid */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {packs.map((pack) => {
          const isActive = pack.specialty_id === activeSpecialtyId;
          const isInspecting = inspectedPack?.specialty_id === pack.specialty_id;

          return (
            <div
              key={pack.specialty_id}
              className={`rounded-2xl border bg-white p-4 shadow-sm transition sm:p-5 ${
                isActive ? 'border-teal-600 ring-2 ring-teal-500/15' : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <FileJson2 className="h-4 w-4 text-teal-700" />
                    <span className="font-mono text-xs font-bold text-slate-500">
                      /packs/{pack.filename}
                    </span>
                  </div>
                  <h2 className="mt-1 text-base font-extrabold text-slate-900">
                    {pack.specialty_name}
                  </h2>
                </div>

                {isActive && (
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800">
                    Active View
                  </span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                  {pack.procedure_count} Procedures
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                  {pack.template_count} Operative Templates
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                  Levels: {pack.competency_levels.map((l) => l.code).join('/')}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveSpecialtyId(pack.specialty_id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isActive ? 'Selected' : 'Switch to Specialty'}
                </button>

                <a
                  href={`/api/packs/${encodeURIComponent(pack.specialty_id)}/download`}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download .json</span>
                </a>

                <button
                  type="button"
                  onClick={() => void handleInspect(pack.specialty_id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{isInspecting ? 'Hide Schema' : 'Inspect'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLoadIntoEditor(pack.specialty_id)}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  Edit in JSON Studio
                </button>
              </div>

              {isInspecting && inspectedPack && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-950 p-3 text-slate-100">
                  <div className="mb-1.5 text-[11px] font-bold text-teal-400">
                    Installed Procedures ({inspectedPack.procedures.length})
                  </div>
                  <ul className="space-y-1 text-xs">
                    {inspectedPack.procedures.map((pr) => (
                      <li key={pr.id} className="flex items-center justify-between gap-2">
                        <span>
                          {pr.name}{' '}
                          <span className="text-slate-400">[{pr.category}]</span>
                        </span>
                        <span className="font-mono text-[11px] text-teal-300">
                          {pr.template} · {pr.active_steps.length} steps
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Upload / Hot-Reload New or Edited Pack */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Upload className="h-4 w-4 text-teal-700" />
              <span>Upload or Edit Specialty JSON Pack (Instant Hot-Reload)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a <code>.json</code> file or edit schema JSON directly. Validated via Zod
              cross-reference checks before writing to <code>/packs</code>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedFile(null);
              setJsonEditorText(SAMPLE_NEW_PACK_JSON);
              setError(null);
              setIssues([]);
            }}
            className="w-fit rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
          >
            Load Sample General Surgery Pack
          </button>
        </div>

        <form onSubmit={handleFileUpload} className="mt-4 space-y-4">
          <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 text-center">
              <Upload className="h-5 w-5 text-teal-700" />
              <span className="text-xs font-bold text-slate-800">
                {selectedFile
                  ? `Selected file: ${selectedFile.name}`
                  : 'Choose a specialty .json file from disk'}
              </span>
              <span className="text-[11px] text-slate-500">
                Or paste / edit raw JSON below
              </span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setSelectedFile(file);
                }}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                JSON Schema Editor
              </label>
              {jsonEditorText && (
                <button
                  type="button"
                  onClick={() => setJsonEditorText('')}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Clear Editor
                </button>
              )}
            </div>
            <textarea
              rows={10}
              value={jsonEditorText}
              onChange={(e) => {
                setJsonEditorText(e.target.value);
                if (selectedFile) setSelectedFile(null);
              }}
              placeholder='{ "specialty_id": "...", "specialty_name": "...", ... }'
              className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-emerald-200 focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="tap-target inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              <span>{busy ? 'Validating & Hot-Reloading...' : 'Validate, Save & Hot-Reload'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Pack Audit Log */}
      {auditLogs.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
            <History className="h-4 w-4 text-teal-700" />
            <span>Pack Management Audit Log</span>
          </h2>
          <div className="space-y-2 text-xs">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center"
              >
                <div>
                  <span className="font-bold uppercase text-teal-800">{log.action}</span>{' '}
                  <span className="font-semibold text-slate-900">{log.specialty_name}</span>{' '}
                  <span className="font-mono text-[11px] text-slate-500">({log.filename})</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {log.uploaded_by_name || 'System'} ·{' '}
                  {log.created_at.slice(0, 19).replace('T', ' ')}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
