import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ComputeButton({
  isComputing,
  isSuccess,
  idleLabel,
  computingLabel,
  onClick,
  disabled,
}: {
  isComputing: boolean;
  isSuccess: boolean;
  idleLabel: string;
  computingLabel: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <Button
      onClick={onClick}
      disabled={disabled || isComputing}
      className="relative overflow-hidden"
    >
      {isComputing && !shouldReduceMotion && (
        <motion.span
          aria-hidden="true"
          initial={{ x: '-120%' }}
          animate={{ x: '220%' }}
          transition={{ duration: 1.05, repeat: Infinity, ease: 'linear' }}
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-slate-900/20 to-transparent will-change-transform"
        />
      )}

      <span className="relative z-10 inline-flex items-center gap-2">
        <AnimatePresence mode="wait" initial={false}>
          {isSuccess && !isComputing ? (
            <motion.span
              key="success"
              initial={shouldReduceMotion ? { opacity: 1 } : { scale: 0, rotate: -25 }}
              animate={{ scale: 1, rotate: 0 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 450, damping: 20 }}
              className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white"
            >
              <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              initial={shouldReduceMotion ? false : { scale: 0.9, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="inline-flex"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
        <span>{isComputing ? computingLabel : idleLabel}</span>
      </span>
    </Button>
  );
}
