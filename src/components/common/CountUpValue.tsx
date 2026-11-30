import { useEffect, useState } from 'react';
import { animate, useMotionValue, useReducedMotion } from 'framer-motion';
import { formatCompactIndian, formatIndianNumber } from '@/utils/format';

/**
 * Smoothly counts a KPI number up from 0 on mount using Indian number formatting
 * (either `en-IN` grouping or compact Lakhs / Crores).
 */
export function CountUpValue({
  value,
  compact = false,
  duration = 0.75,
}: {
  value: number;
  compact?: boolean;
  duration?: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const safeTarget = Number.isFinite(value) ? value : 0;
  const motionVal = useMotionValue(shouldReduceMotion ? safeTarget : 0);
  const [displayValue, setDisplayValue] = useState(shouldReduceMotion ? safeTarget : 0);

  useEffect(() => {
    if (shouldReduceMotion) {
      motionVal.set(safeTarget);
      setDisplayValue(safeTarget);
      return;
    }

    const controls = animate(motionVal, safeTarget, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplayValue(latest),
    });

    return () => controls.stop();
  }, [motionVal, safeTarget, duration, shouldReduceMotion]);

  if (compact) {
    return <>{formatCompactIndian(Math.round(displayValue))}</>;
  }
  return <>{formatIndianNumber(Math.round(displayValue))}</>;
}
