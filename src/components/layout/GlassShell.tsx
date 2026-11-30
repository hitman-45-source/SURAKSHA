import { cn } from '@/lib/utils';

/**
 * Full-screen fixed storm-cloud atmospheric background (/bg/storm.jpg)
 * with a top-left darker gradient overlay so white glass typography stays readable.
 */
export function AtmosphericBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <img src="/bg/storm.jpg" alt="" className="h-full w-full object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/75 via-slate-900/35 to-slate-950/58 transition-colors duration-300 dark:from-slate-950/88 dark:via-slate-950/65 dark:to-slate-950/82" />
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
