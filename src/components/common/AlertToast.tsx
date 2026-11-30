import { useEffect } from 'react';
import { BellRing, X } from 'lucide-react';
import type { Alert } from '@/types';
import { HazardIcon } from './HazardIcon';
import { RiskBadge } from './RiskBadge';

export function AlertToast({ alert, onDismiss }: { alert: Alert | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!alert) return;
    const timer = window.setTimeout(onDismiss, 9000);
    return () => window.clearTimeout(timer);
  }, [alert, onDismiss]);

  if (!alert) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed bottom-24 right-5 z-[1200] w-[min(92vw,390px)] rounded-3xl border border-red-400/60 bg-slate-950/85 p-4 text-white backdrop-blur-2xl shadow-2xl md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <HazardIcon type={alert.hazard} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-red-300">
              <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
              Live Alert · {alert.source}
            </span>
            <RiskBadge level={alert.severity} />
          </div>
          <p className="mt-1 text-sm font-semibold leading-snug text-white">{alert.title}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-white/75">{alert.message}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
