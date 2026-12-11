import { Globe2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function PolicyBanner() {
  const { privacyPolicy } = useAuth();
  if (!privacyPolicy) return null;

  const redacted = privacyPolicy.redactHospitalTickets;

  return (
    <div
      className={`no-print border-b px-3 py-1.5 text-xs font-medium ${
        redacted
          ? 'border-amber-200 bg-amber-50 text-amber-900'
          : 'border-slate-200 bg-slate-900 text-slate-100'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {redacted ? (
            <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" />
          ) : (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-teal-400" />
          )}
          <span>
            {redacted
              ? 'Institutional Policy: Hospital Ticket Numbers Redacted (REDACT_HOSPITAL_TICKETS=true)'
              : 'Kasralainy Institutional Access · Reachable From Any Authorized Network · Law 151/2020 Compliant'}
          </span>
        </div>

        <span className="hidden items-center gap-1 font-mono text-[11px] opacity-80 sm:inline-flex">
          <Globe2 className="h-3 w-3" />
          <span>{privacyPolicy.appEnv === 'development' ? 'DEV' : 'HTTPS SELF-HOSTED'}</span>
        </span>
      </div>
    </div>
  );
}
