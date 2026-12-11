const LEVEL_STYLES: Record<string, string> = {
  O: 'border-slate-300 bg-slate-100 text-slate-700',
  A: 'border-sky-300 bg-sky-100 text-sky-900',
  S: 'border-amber-300 bg-amber-100 text-amber-900',
  I: 'border-emerald-300 bg-emerald-100 text-emerald-900'
};

const LEVEL_ACTIVE_STYLES: Record<string, string> = {
  O: 'border-slate-700 bg-slate-700 text-white shadow-sm',
  A: 'border-sky-600 bg-sky-600 text-white shadow-sm',
  S: 'border-amber-600 bg-amber-600 text-white shadow-sm',
  I: 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
};

export function getCompetencyButtonClasses(code: string, active: boolean): string {
  if (active) {
    return (
      LEVEL_ACTIVE_STYLES[code] ||
      'border-teal-700 bg-teal-700 text-white shadow-sm'
    );
  }
  return (
    'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
  );
}

export function CompetencyBadge({
  code,
  label,
  size = 'sm'
}: {
  code: string;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
}) {
  const color =
    LEVEL_STYLES[code] || 'border-teal-300 bg-teal-50 text-teal-900';
  const sizeClass =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[11px]'
      : size === 'md'
        ? 'px-2.5 py-1 text-sm'
        : 'px-2 py-0.5 text-xs';

  return (
    <span
      title={label}
      className={`inline-flex items-center gap-1 rounded-md border font-mono font-bold ${color} ${sizeClass}`}
    >
      <span>{code}</span>
      {label ? <span className="font-sans font-medium">{label}</span> : null}
    </span>
  );
}
