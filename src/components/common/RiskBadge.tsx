import { motion, useReducedMotion } from 'framer-motion';
import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RISK_LEVELS } from '@/config/riskLevels';
import { cn } from '@/lib/utils';
import type { RiskLevel } from '@/types';

const RISK_ICONS: Record<RiskLevel, typeof CheckCircle2> = {
  low: CheckCircle2,
  moderate: Info,
  high: AlertTriangle,
  severe: AlertOctagon,
};

export function RiskBadge({
  level,
  score,
  className,
}: {
  level: RiskLevel;
  score?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const shouldReduceMotion = useReducedMotion();
  const cfg = RISK_LEVELS[level];
  const Icon = RISK_ICONS[level];
  const isSevere = level === 'severe';

  return (
    <motion.span
      animate={
        isSevere && !shouldReduceMotion
          ? { scale: [1, 1.03, 1], opacity: [0.9, 1, 0.9] }
          : undefined
      }
      transition={
        isSevere && !shouldReduceMotion
          ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
          : undefined
      }
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium will-change-transform',
        cfg.badgeClass,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t(cfg.labelKey)}</span>
      {score !== undefined && <span className="opacity-80">({score})</span>}
    </motion.span>
  );
}
