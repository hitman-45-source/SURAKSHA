import type { RecommendedAction, RiskLevel } from '@/types';

export interface RiskLevelConfig {
  level: RiskLevel;
  color: string;
  fillColor: string;
  badgeClass: string;
  borderClass: string;
  textClass: string;
  labelKey: string;
  minScore: number;
  isRedZone: boolean;
}

export const RISK_LEVELS: Record<RiskLevel, RiskLevelConfig> = {
  low: {
    level: 'low',
    color: '#22c55e',
    fillColor: 'rgba(34, 197, 94, 0.25)',
    badgeClass: 'bg-emerald-500/25 text-emerald-100 border-emerald-400/50',
    borderClass: 'border-emerald-400/60',
    textClass: 'text-emerald-300',
    labelKey: 'risk.low',
    minScore: 0,
    isRedZone: false,
  },
  moderate: {
    level: 'moderate',
    color: '#eab308',
    fillColor: 'rgba(234, 179, 8, 0.28)',
    badgeClass: 'bg-yellow-500/25 text-yellow-100 border-yellow-400/50',
    borderClass: 'border-yellow-400/60',
    textClass: 'text-yellow-300',
    labelKey: 'risk.moderate',
    minScore: 40,
    isRedZone: false,
  },
  high: {
    level: 'high',
    color: '#f97316',
    fillColor: 'rgba(249, 115, 22, 0.32)',
    badgeClass: 'bg-orange-500/30 text-orange-100 border-orange-400/60',
    borderClass: 'border-orange-400/70',
    textClass: 'text-orange-300',
    labelKey: 'risk.high',
    minScore: 65,
    isRedZone: false,
  },
  severe: {
    level: 'severe',
    color: '#dc2626',
    fillColor: 'rgba(220, 38, 38, 0.36)',
    badgeClass: 'bg-red-600/40 text-red-50 border-red-400/70 font-semibold',
    borderClass: 'border-red-500/80',
    textClass: 'text-red-300',
    labelKey: 'risk.severe',
    minScore: 80,
    isRedZone: true,
  },
};

export const RISK_ORDER: RiskLevel[] = ['severe', 'high', 'moderate', 'low'];

export const RECOMMENDED_ACTION_META: Record<
  RecommendedAction,
  { labelKey: string; badgeClass: string }
> = {
  evacuate_now: {
    labelKey: 'actions.evacuate_now',
    badgeClass: 'bg-red-600/90 text-white border-red-400/70 font-semibold',
  },
  temporary_relocation: {
    labelKey: 'actions.temporary_relocation',
    badgeClass: 'bg-orange-500/30 text-orange-100 border-orange-400/60',
  },
  long_term_rehabilitation: {
    labelKey: 'actions.long_term_rehabilitation',
    badgeClass: 'bg-purple-500/30 text-purple-100 border-purple-400/60',
  },
  prepare: {
    labelKey: 'actions.prepare',
    badgeClass: 'bg-yellow-500/25 text-yellow-100 border-yellow-400/50',
  },
  monitor: {
    labelKey: 'actions.monitor',
    badgeClass: 'bg-emerald-500/25 text-emerald-100 border-emerald-400/50',
  },
};

export function scoreToRiskLevel(score: number): RiskLevel {
  if (score >= 80) return 'severe';
  if (score >= 65) return 'high';
  if (score >= 40) return 'moderate';
  return 'low';
}
