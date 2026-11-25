import React from 'react';
import { TONE_TAG_CLASS, TONE_TEXT_CLASS, type SemanticTone } from './tokens';

/* =========================================================================
   1. PANEL CONTAINER
   ========================================================================= */
interface PanelProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'section' | 'aside' | 'div';
  variant?: 'default' | 'subtle';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PANEL_PAD: Record<NonNullable<PanelProps['padding']>, string> = {
  none: '',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-5',
};

export const Panel: React.FC<PanelProps> = ({
  as = 'section',
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  const Tag = as;
  const base = variant === 'subtle' ? 'alumni-panel-subtle' : 'alumni-panel';
  return (
    <Tag className={`${base} ${PANEL_PAD[padding]} ${className}`} {...rest}>
      {children}
    </Tag>
  );
};

/* =========================================================================
   2. PANEL HEADER (Clean Two-Color Neutral Heading)
   ========================================================================= */
interface PanelHeaderProps {
  title: string;
  right?: React.ReactNode;
  className?: string;
}

export const PanelHeader: React.FC<PanelHeaderProps> = ({ title, right, className = '' }) => (
  <div
    className={`flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-neutral-200 shrink-0 ${className}`}
  >
    <div className="min-w-0">
      <h2 className="font-display text-xs font-semibold tracking-[0.08em] text-alumni-text-strong uppercase truncate">
        {title}
      </h2>
    </div>
    {right && <div className="shrink-0 flex items-center gap-1.5">{right}</div>}
  </div>
);

/* =========================================================================
   3. METRIC ROW (Tabular Telemetry Key-Value Row)
   ========================================================================= */
interface MetricRowProps {
  label: string;
  value: string;
  tone?: SemanticTone;
  compact?: boolean;
}

export const MetricRow: React.FC<MetricRowProps> = ({
  label,
  value,
  tone = 'default',
  compact = false,
}) => (
  <div
    className={`flex items-center justify-between gap-3 border-b border-neutral-100 text-xs ${
      compact ? 'py-1.5' : 'py-2'
    }`}
  >
    <span className="text-alumni-text-muted font-medium truncate">{label}</span>
    <span className={`font-mono-num font-semibold text-right truncate ${TONE_TEXT_CLASS[tone]}`}>
      {value}
    </span>
  </div>
);

/* =========================================================================
   4. ACTION BUTTON (Minimalist Two-Color Interactive Controls)
   ========================================================================= */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'caution' | 'danger';
export type ButtonSize = 'xs' | 'sm' | 'md';

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  pill?: boolean;
  active?: boolean;
  fullWidth?: boolean;
}

const BTN_VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-alumni-text-strong hover:bg-neutral-800 text-white border-alumni-text-strong font-semibold',
  secondary:
    'bg-alumni-cyan/10 hover:bg-alumni-cyan/15 text-alumni-cyan border-alumni-cyan/30 font-semibold',
  ghost:
    'bg-white hover:bg-neutral-100 text-alumni-text border-neutral-200 font-medium',
  caution:
    'bg-alumni-caution-bg hover:bg-amber-100 text-alumni-caution-soft border-alumni-caution/40 font-semibold',
  danger:
    'bg-alumni-critical-bg hover:bg-red-100 text-alumni-critical-soft border-alumni-critical/40 font-semibold',
};

const BTN_SIZE: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1 text-[11px]',
  sm: 'px-3.5 py-1.5 text-xs',
  md: 'px-4 py-2 text-xs',
};

export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = 'ghost',
  size = 'sm',
  pill = false,
  active = false,
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const effectiveVariant: ButtonVariant = active ? 'primary' : variant;
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 font-display tracking-wide border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        pill ? 'rounded-full' : 'rounded-lg'
      } ${BTN_VARIANT[effectiveVariant]} ${BTN_SIZE[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

/* =========================================================================
   5. STATUS LABEL (Clean Semantic State Readout)
   ========================================================================= */
interface StatusLabelProps {
  tone?: SemanticTone;
  boxed?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const StatusLabel: React.FC<StatusLabelProps> = ({
  tone = 'muted',
  boxed = false,
  className = '',
  children,
}) => {
  if (boxed) {
    return (
      <span
        className={`inline-flex items-center font-mono-num text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${TONE_TAG_CLASS[tone]} ${className}`}
      >
        {children}
      </span>
    );
  }
  return (
    <span
      className={`font-mono-num text-[10px] font-semibold tracking-wide whitespace-nowrap shrink-0 ${TONE_TEXT_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

/* =========================================================================
   6. CALLOUT BOX (Clean Hairline Surface — No Thick Left Accent Bars)
   ========================================================================= */
interface CalloutBoxProps {
  title?: string;
  tone?: 'default' | 'caution';
  className?: string;
  children: React.ReactNode;
}

export const CalloutBox: React.FC<CalloutBoxProps> = ({
  title,
  tone = 'default',
  className = '',
  children,
}) => {
  const style =
    tone === 'caution'
      ? 'bg-alumni-caution-bg border-alumni-caution/35 text-alumni-caution-soft'
      : 'bg-neutral-50 border-neutral-200 text-alumni-text-secondary';

  return (
    <div className={`p-3 rounded-lg border text-[11px] leading-relaxed ${style} ${className}`}>
      {title && (
        <div
          className={`font-display font-semibold text-[11px] tracking-wide mb-0.5 ${
            tone === 'caution' ? 'text-alumni-caution' : 'text-alumni-text-strong'
          }`}
        >
          {title}
        </div>
      )}
      {children}
    </div>
  );
};

/* =========================================================================
   7. SUB-CARD (Inner Tile Surface)
   ========================================================================= */
interface SubCardProps extends React.HTMLAttributes<HTMLDivElement> {
  selected?: boolean;
}

export const SubCard: React.FC<SubCardProps> = ({
  selected = false,
  className = '',
  children,
  ...rest
}) => (
  <div
    className={`p-3 rounded-lg border transition-colors ${
      selected
        ? 'bg-alumni-cyan/6 border-alumni-cyan text-alumni-text-strong'
        : 'bg-neutral-50 border-neutral-200 text-alumni-text'
    } ${className}`}
    {...rest}
  >
    {children}
  </div>
);

/* =========================================================================
   8. PROGRESS BAR (Corridor Progress & $10 Budget Gauge)
   ========================================================================= */
interface ProgressBarProps {
  percent: number;
  markers?: Array<{ percent: number; colorClass: string; title: string }>;
  heightClass?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  percent,
  markers = [],
  heightClass = 'h-2',
}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={`relative w-full ${heightClass} rounded-full bg-neutral-200 overflow-hidden`}
    >
      <div
        className="h-full bg-alumni-cyan transition-all duration-150"
        style={{ width: `${clamped}%` }}
      />
      {markers.map((m) => (
        <div
          key={m.title}
          className={`absolute top-0 bottom-0 w-[2px] ${m.colorClass}`}
          style={{ left: `${m.percent}%` }}
          title={m.title}
        />
      ))}
    </div>
  );
};
