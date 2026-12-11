import { CheckCircle2, Clock, Lock, PenLine } from 'lucide-react';

export function OperationStatusPill({
  status,
  approvalMode
}: {
  status: 'pending' | 'approved';
  approvalMode: 'as_submitted' | 'modified' | null;
}) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
        <Clock className="h-3.5 w-3.5" />
        Pending Verification
      </span>
    );
  }

  if (approvalMode === 'modified') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
        <PenLine className="h-3.5 w-3.5" />
        Verified (Adjusted)
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
      <CheckCircle2 className="h-3.5 w-3.5" />
      Consultant Verified
    </span>
  );
}

export function TicketNumberBadge({
  ticket,
  redacted
}: {
  ticket: string;
  redacted: boolean;
}) {
  if (redacted) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
        <Lock className="h-3 w-3 shrink-0 text-amber-700" />
        <span>{ticket}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-800">
      Ticket: {ticket}
    </span>
  );
}
