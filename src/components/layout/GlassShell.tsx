import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

/**
 * Full-screen fixed storm-cloud atmospheric background (/bg/storm.jpg)
 * with Ken Burns motion (30s loop), subtle diagonal rain-streak overlay,
 * rare faint lightning flash (20–40s), and dark contrast gradient.
 */
export function AtmosphericBackdrop() {
  const shouldReduceMotion = useReducedMotion();
  const [flashTick, setFlashTick] = useState(0);

  useEffect(() => {
    if (shouldReduceMotion) return;

    let timeoutId: number | undefined;
    const scheduleNextFlash = () => {
      // Faint atmospheric lightning every 20 to 40 seconds
      const delayMs = 20_000 + Math.floor(Math.random() * 20_000);
      timeoutId = window.setTimeout(() => {
        setFlashTick((n) => n + 1);
        scheduleNextFlash();
      }, delayMs);
    };

    scheduleNextFlash();
    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [shouldReduceMotion]);

  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* 30s Ken Burns pan & zoom */}
      <motion.img
        src="/bg/storm.jpg"
        alt=""
        className="h-full w-full object-cover object-center will-change-transform"
        initial={shouldReduceMotion ? false : { scale: 1.03, x: '0%', y: '0%' }}
        animate={
          shouldReduceMotion
            ? { scale: 1, x: '0%', y: '0%' }
            : {
                scale: [1.03, 1.11, 1.06, 1.03],
                x: ['0%', '-1.6%', '1.4%', '0%'],
                y: ['0%', '-1.1%', '0.9%', '0%'],
              }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : {
                duration: 30,
                repeat: Infinity,
                ease: 'easeInOut',
              }
        }
      />

      {/* Base storm readability gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/75 via-slate-900/35 to-slate-950/58 transition-colors duration-300 dark:from-slate-950/88 dark:via-slate-950/65 dark:to-slate-950/82" />

      {/* Very light atmospheric rain-streak overlay (GPU translate3d) */}
      {!shouldReduceMotion && <div className="storm-rain-overlay absolute inset-0" />}

      {/* Occasional low-opacity lightning flash (triggered every 20–40s) */}
      {!shouldReduceMotion && flashTick > 0 && (
        <motion.div
          key={flashTick}
          className="absolute inset-0 bg-[radial-gradient(circle_at_35%_18%,rgba(226,232,240,0.45),rgba(148,163,184,0.12)_55%,transparent_80%)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.22, 0.04, 0.28, 0] }}
          transition={{ duration: 0.65, times: [0, 0.14, 0.28, 0.45, 1], ease: 'easeOut' }}
        />
      )}
    </div>
  );
}

export function GlassAppFrame({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="relative min-h-screen p-2 sm:p-3 lg:p-5">
      <AtmosphericBackdrop />
      <div
        className={cn(
          'relative z-10 mx-auto flex min-h-[calc(100vh-1rem)] max-w-[1600px] overflow-hidden rounded-[28px] border border-white/25 bg-slate-950/15 shadow-[0_24px_80px_rgba(0,0,0,0.55)] sm:min-h-[calc(100vh-1.5rem)] lg:min-h-[calc(100vh-2.5rem)] dark:border-white/15 dark:bg-slate-950/35',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
