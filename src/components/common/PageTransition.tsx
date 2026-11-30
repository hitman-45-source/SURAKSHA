import { motion, useReducedMotion } from 'framer-motion';
import { StaggerProvider } from '@/components/common/StaggerProvider';

/**
 * Wraps route outlets for a smooth 200ms fade + subtle upward slide (transform + opacity only)
 * and provides per-page card stagger timing.
 */
export function PageTransition({
  routeKey,
  children,
}: {
  routeKey: string;
  children: React.ReactNode;
}) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      key={routeKey}
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        shouldReduceMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
      }
      className="will-change-[transform,opacity]"
    >
      <StaggerProvider>{children}</StaggerProvider>
    </motion.div>
  );
}
