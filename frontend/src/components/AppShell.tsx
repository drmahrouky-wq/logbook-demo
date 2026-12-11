import {
  Activity,
  BarChart3,
  CheckSquare,
  ClipboardCheck,
  FileJson2,
  LogOut,
  PlusCircle,
  Stethoscope
} from 'lucide-react';
import React from 'react';
import { useAuth } from '../context/AuthContext';
import { PolicyBanner } from './PolicyBanner';

export type NavTabId =
  | 'log_operation'
  | 'trainee_dashboard'
  | 'consultant_approvals'
  | 'cbd_grader'
  | 'chairman_overview'
  | 'pack_manager';

export interface NavItem {
  id: NavTabId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_LABELS: Record<string, string> = {
  trainee: 'Surgical Trainee',
  consultant: 'Consultant Surgeon',
  chairman: 'Chairman / Admin'
};

export function KasralainyMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#0D9488" />
      <path
        d="M20 8L30 12.5V20.5C30 26.8 25.7 31.9 20 33.5C14.3 31.9 10 26.8 10 20.5V12.5L20 8Z"
        stroke="white"
        strokeWidth="2.2"
      />
      <path d="M20 14V26M14 20H26" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function getNavItemsForRole(role: string): NavItem[] {
  if (role === 'trainee') {
    return [
      {
        id: 'log_operation',
        label: 'Log Operation',
        shortLabel: 'Log Op',
        icon: PlusCircle
      },
      {
        id: 'trainee_dashboard',
        label: 'Competency Progress',
        shortLabel: 'Progress',
        icon: Activity
      }
    ];
  }

  if (role === 'consultant') {
    return [
      {
        id: 'consultant_approvals',
        label: 'Approvals Queue',
        shortLabel: 'Approvals',
        icon: CheckSquare
      },
      {
        id: 'cbd_grader',
        label: 'Monthly CBD Grader',
        shortLabel: 'CBD Day',
        icon: ClipboardCheck
      }
    ];
  }

  return [
    {
      id: 'chairman_overview',
      label: 'Cohort Overview & Export',
      shortLabel: 'Overview',
      icon: BarChart3
    },
    {
      id: 'pack_manager',
      label: 'Specialty JSON Packs',
      shortLabel: 'Packs',
      icon: FileJson2
    },
    {
      id: 'consultant_approvals',
      label: 'Case Audit Queue',
      shortLabel: 'Cases',
      icon: CheckSquare
    },
    {
      id: 'cbd_grader',
      label: 'CBD Assessments',
      shortLabel: 'CBD',
      icon: ClipboardCheck
    }
  ];
}

export function AppShell({
  activeTab,
  onSelectTab,
  children
}: {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  children: React.ReactNode;
}) {
  const { user, privacyPolicy, packs, activeSpecialtyId, setActiveSpecialtyId, logout } = useAuth();
  if (!user) return null;

  const navItems = getNavItemsForRole(user.role);
  const canSwitchSpecialty =
    user.role === 'chairman' || privacyPolicy?.appEnv === 'development';

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-0">
      <PolicyBanner />

      {/* Mobile Top Header */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="flex items-center justify-between px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <KasralainyMark className="h-8 w-8 shrink-0" />
            <div className="leading-tight">
              <div className="text-sm font-bold text-slate-900">Kasralainy eLogbook</div>
              <div className="text-[11px] font-medium text-slate-500">
                {user.full_name} · {ROLE_LABELS[user.role]}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        {canSwitchSpecialty && packs.length > 0 && (
          <div className="border-t border-slate-100 bg-slate-50/90 px-3 py-2">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <Stethoscope className="h-3.5 w-3.5 shrink-0 text-teal-700" />
              <span className="shrink-0">Specialty:</span>
              <select
                value={activeSpecialtyId}
                onChange={(e) => setActiveSpecialtyId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {packs.map((p) => (
                  <option key={p.specialty_id} value={p.specialty_id}>
                    {p.specialty_name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </header>

      <div className="mx-auto flex max-w-7xl">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden min-h-[calc(100vh-44px)] w-72 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-5 md:flex">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <KasralainyMark className="h-10 w-10 shrink-0" />
              <div>
                <div className="text-sm font-extrabold tracking-tight text-slate-900">
                  Kasralainy eLogbook
                </div>
                <div className="text-xs font-medium text-teal-700">
                  Cairo University · Faculty of Medicine
                </div>
              </div>
            </div>

            {/* Active Specialty Pack Switcher */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Active Specialty Pack
                </span>
                <span className="rounded bg-teal-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-teal-800">
                  JSON Engine
                </span>
              </div>
              {canSwitchSpecialty ? (
                <select
                  value={activeSpecialtyId}
                  onChange={(e) => setActiveSpecialtyId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  {packs.map((p) => (
                    <option key={p.specialty_id} value={p.specialty_id}>
                      {p.specialty_name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-xs font-semibold text-slate-900">
                  {packs.find((p) => p.specialty_id === activeSpecialtyId)?.specialty_name ||
                    activeSpecialtyId}
                </div>
              )}
            </div>

            {/* Navigation */}
            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-semibold transition ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? 'text-teal-400' : 'text-slate-500'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs font-bold text-slate-900">{user.full_name}</div>
              <div className="text-[11px] font-medium text-slate-500">{user.email}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-teal-800">
                  {ROLE_LABELS[user.role]}
                </span>
                {user.employee_code && (
                  <span className="font-mono text-[10px] text-slate-500">
                    {user.employee_code}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void logout()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-3.5 sm:p-6 lg:p-8">{children}</main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div
          className="grid gap-1 px-2 py-1.5"
          style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
