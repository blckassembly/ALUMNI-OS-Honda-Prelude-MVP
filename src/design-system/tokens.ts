/**
 * ALUMNI OS Centralized Design Tokens
 * Minimalist two-color light palette (abundant white space + cool neutral grays)
 * with restrained navigation blue reserved for active routes and trajectory cues.
 */

export const ALUMNI_COLORS = {
  canvas: '#F5F6F8',
  rail: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceElevated: '#F3F4F6',
  surfaceOverlay: 'rgba(255, 255, 255, 0.94)',

  cyan: '#2563EB',
  cyanBright: '#1D4ED8',
  cyanInk: '#FFFFFF',

  textStrong: '#111827',
  textPrimary: '#1F2937',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  textDim: '#9CA3AF',
  screenIndex: '#D1D5DB',

  nominal: '#059669',
  nominalSoft: '#047857',
  caution: '#D97706',
  cautionSoft: '#B45309',
  critical: '#DC2626',
  criticalSoft: '#B91C1C',
} as const;

export type SemanticTone = 'default' | 'cyan' | 'nominal' | 'caution' | 'critical' | 'muted';

export const TONE_TEXT_CLASS: Record<SemanticTone, string> = {
  default: 'text-alumni-text-strong',
  cyan: 'text-alumni-cyan',
  nominal: 'text-alumni-nominal',
  caution: 'text-alumni-caution',
  critical: 'text-alumni-critical',
  muted: 'text-alumni-text-muted',
};

export const TONE_TAG_CLASS: Record<SemanticTone, string> = {
  default: 'text-alumni-text border-neutral-200 bg-neutral-100',
  cyan: 'text-alumni-cyan border-alumni-cyan/25 bg-alumni-cyan/8',
  nominal: 'text-alumni-nominal-soft border-alumni-nominal/25 bg-alumni-nominal-bg',
  caution: 'text-alumni-caution-soft border-alumni-caution/30 bg-alumni-caution-bg',
  critical: 'text-alumni-critical-soft border-alumni-critical/30 bg-alumni-critical-bg',
  muted: 'text-alumni-text-muted border-neutral-200 bg-neutral-100',
};

export function getProximityHex(feet: number): string {
  if (feet < 6) return ALUMNI_COLORS.critical;
  if (feet < 14) return ALUMNI_COLORS.caution;
  return ALUMNI_COLORS.cyan;
}

export function getThreatHex(threat: 'NOMINAL' | 'CAUTION' | 'CRITICAL', objectType?: string): string {
  if (threat === 'CRITICAL') return ALUMNI_COLORS.critical;
  if (threat === 'CAUTION') return ALUMNI_COLORS.caution;
  if (objectType === 'PEDESTRIAN') return ALUMNI_COLORS.nominal;
  return ALUMNI_COLORS.cyan;
}
