import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-white/15 bg-white/10 backdrop-blur-md',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="skeleton-shimmer-bar pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent"
      />
    </div>
  );
}

export function Progress({
  value,
  indicatorClassName,
  className,
  'aria-label': ariaLabel,
}: {
  value: number;
  indicatorClassName?: string;
  className?: string;
  'aria-label'?: string;
}) {
  const shouldReduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, value));
  const targetScale = clamped / 100;

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      className={cn('relative h-2.5 w-full overflow-hidden rounded-full bg-white/15', className)}
    >
      <motion.div
        initial={shouldReduceMotion ? false : { scaleX: 0 }}
        animate={{ scaleX: targetScale }}
        transition={
          shouldReduceMotion ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
        }
        style={{ transformOrigin: 'left' }}
        className={cn(
          'h-full w-full rounded-full transition-colors duration-500 will-change-transform',
          indicatorClassName ?? 'bg-white',
        )}
      />
    </div>
  );
}
