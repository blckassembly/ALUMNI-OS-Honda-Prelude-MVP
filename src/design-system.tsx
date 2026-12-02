import React from 'react';

export const ALUMNI_COLORS = {
  cyan: '#0891b2',
  cyanSoft: '#06b6d4',
  rail: '#ffffff',
  surface: '#ffffff',
  surfaceElevated: '#f8fafc',
  nominal: '#059669',
  caution: '#d97706',
  critical: '#dc2626',
  muted: '#64748b',
} as const;

export type StatusTone = 'nominal' | 'caution' | 'critical' | 'cyan' | 'muted' | 'default';

export function getThreatHex(threatLevel: 'LOW' | 'MEDIUM' | 'HIGH', type?: string): string {
  if (threatLevel === 'HIGH') return ALUMNI_COLORS.critical;
  if (threatLevel === 'MEDIUM') return ALUMNI_COLORS.caution;
  if (type === 'PEDESTRIAN' || type === 'CYCLIST') return ALUMNI_COLORS.caution;
  return ALUMNI_COLORS.cyan;
}

export function getProximityHex(ft: number): string {
  if (ft < 6) return ALUMNI_COLORS.critical;
  if (ft < 15) return ALUMNI_COLORS.caution;
  return ALUMNI_COLORS.nominal;
}

export const Panel: React.FC<{
  children: React.ReactNode;
  className?: string;
  padding?: 'sm' | 'md' | 'lg';
  as?: 'div' | 'section' | 'aside';
}> = ({ children, className = '', padding = 'md', as: Tag = 'div' }) => {
  const pad = padding === 'sm' ? 'p-3' : padding === 'lg' ? 'p-5' : 'p-4';
  return (
    <Tag
      className={`bg-white border border-neutral-200 rounded-xl shadow-2xs ${pad} ${className}`}
    >
      {children}
    </Tag>
  );
};

export const PanelHeader: React.FC<{
  title: string;
  right?: React.ReactNode;
  className?: string;
}> = ({ title, right, className = '' }) => (
  <div className={`flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-neutral-200 shrink-0 ${className}`}>
    <h2 className="font-display text-xs font-bold tracking-[0.12em] text-neutral-900 uppercase">
      {title}
    </h2>
    {right && <div className="flex items-center gap-1.5 shrink-0">{right}</div>}
  </div>
);

export const SubCard: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div className={`rounded-lg border border-neutral-200 bg-slate-50/80 p-3 ${className}`}>
    {children}
  </div>
);

export const StatusLabel: React.FC<{
  children: React.ReactNode;
  tone?: StatusTone;
  boxed?: boolean;
  className?: string;
}> = ({ children, tone = 'muted', boxed = false, className = '' }) => {
  const toneClasses: Record<StatusTone, string> = {
    nominal: boxed
      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
      : 'text-emerald-700',
    caution: boxed
      ? 'bg-amber-50 border-amber-200 text-amber-700'
      : 'text-amber-700',
    critical: boxed
      ? 'bg-red-50 border-red-200 text-red-700'
      : 'text-red-700',
    cyan: boxed
      ? 'bg-cyan-50 border-cyan-200 text-cyan-800'
      : 'text-cyan-700',
    muted: boxed
      ? 'bg-neutral-100 border-neutral-200 text-neutral-600'
      : 'text-neutral-500',
    default: boxed
      ? 'bg-neutral-100 border-neutral-200 text-neutral-600'
      : 'text-neutral-500',
  };

  return (
    <span
      className={`inline-flex items-center font-mono-num text-[10px] font-bold tracking-wider ${
        boxed ? 'px-2 py-0.5 rounded border' : ''
      } ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

export const MetricRow: React.FC<{
  label: string;
  value: React.ReactNode;
  tone?: StatusTone;
  compact?: boolean;
}> = ({ label, value, tone = 'muted', compact = false }) => {
  const valueTone: Record<StatusTone, string> = {
    nominal: 'text-emerald-700',
    caution: 'text-amber-700',
    critical: 'text-red-700',
    cyan: 'text-cyan-700',
    muted: 'text-neutral-900',
    default: 'text-neutral-900',
  };
  return (
    <div
      className={`flex items-center justify-between gap-3 border-b border-neutral-100 last:border-b-0 ${
        compact ? 'py-1.5' : 'py-2'
      }`}
    >
      <span className="text-[11px] font-medium text-neutral-500 truncate">{label}</span>
      <span className={`font-mono-num text-[11px] font-semibold text-right truncate ${valueTone[tone]}`}>
        {value}
      </span>
    </div>
  );
};

export const ActionButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'caution' | 'danger';
    size?: 'xs' | 'sm' | 'md';
    pill?: boolean;
    active?: boolean;
    fullWidth?: boolean;
  }
> = ({
  children,
  variant = 'secondary',
  size = 'sm',
  pill = false,
  active = false,
  fullWidth = false,
  className = '',
  disabled,
  ...rest
}) => {
  const sizeCls =
    size === 'xs'
      ? 'px-2.5 py-1 text-[10px]'
      : size === 'md'
        ? 'px-4 py-2 text-xs'
        : 'px-3 py-1.5 text-[11px]';

  const radiusCls = pill ? 'rounded-full' : 'rounded-lg';

  let variantCls = '';
  if (active) {
    variantCls = 'bg-neutral-900 border-neutral-900 text-white';
  } else if (variant === 'primary') {
    variantCls = 'bg-neutral-900 border-neutral-900 text-white hover:bg-neutral-800';
  } else if (variant === 'caution') {
    variantCls = 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100';
  } else if (variant === 'danger') {
    variantCls = 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100';
  } else if (variant === 'ghost') {
    variantCls = 'bg-transparent border-neutral-200 text-neutral-700 hover:bg-neutral-100';
  } else {
    variantCls = 'bg-white border-neutral-300 text-neutral-800 hover:border-neutral-500';
  }

  return (
    <button
      type="button"
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 border font-mono-num font-semibold tracking-wider transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${sizeCls} ${radiusCls} ${variantCls} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export const CalloutBox: React.FC<{
  title?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ title, children, className = '' }) => (
  <div className={`rounded-lg border border-neutral-200 bg-slate-50 px-3 py-2.5 text-[11px] text-neutral-600 leading-relaxed ${className}`}>
    {title && (
      <div className="font-mono-num text-[10px] font-bold tracking-wider text-neutral-800 mb-1">
        {title}
      </div>
    )}
    <div>{children}</div>
  </div>
);

export const ProgressBar: React.FC<{
  value?: number;
  max?: number;
  percent?: number;
  heightClass?: string;
  markers?: Array<{ percent: number; colorClass: string; title?: string }>;
  tone?: StatusTone;
  className?: string;
}> = ({
  value = 0,
  max = 100,
  percent,
  heightClass = 'h-2',
  markers = [],
  tone = 'cyan',
  className = '',
}) => {
  const pct =
    percent !== undefined
      ? Math.max(0, Math.min(100, percent))
      : Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  const barTone: Record<StatusTone, string> = {
    nominal: 'bg-emerald-600',
    caution: 'bg-amber-500',
    critical: 'bg-red-600',
    cyan: 'bg-cyan-600',
    muted: 'bg-neutral-700',
    default: 'bg-neutral-700',
  };
  return (
    <div className={`relative w-full ${heightClass} rounded-full bg-neutral-200 overflow-hidden ${className}`}>
      <div className={`h-full transition-all duration-200 ${barTone[tone]}`} style={{ width: `${pct}%` }} />
      {markers.map((mk, idx) => (
        <div
          key={idx}
          title={mk.title}
          className={`absolute top-0 bottom-0 w-0.5 ${mk.colorClass}`}
          style={{ left: `${Math.max(0, Math.min(100, mk.percent))}%` }}
        />
      ))}
    </div>
  );
};
