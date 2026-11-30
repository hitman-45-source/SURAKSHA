import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/progress';

export function EmptyState({
  title,
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-white/25 bg-white/10 p-8 text-center text-white backdrop-blur-xl">
      <Inbox className="h-10 w-10 text-white/60" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold">{title ?? t('app.emptyTitle')}</h3>
      <p className="mt-1 max-w-sm text-xs text-white/75">
        {description ?? t('app.emptyDescription')}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-3xl border border-red-400/50 bg-red-950/50 p-8 text-center text-white backdrop-blur-xl"
    >
      <AlertCircle className="h-10 w-10 text-red-300" aria-hidden="true" />
      <h3 className="mt-3 text-sm font-semibold text-red-100">{t('app.errorTitle')}</h3>
      {message && <p className="mt-1 max-w-md text-xs text-red-200/85">{message}</p>}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-3.5 w-3.5" />
          {t('app.retry')}
        </Button>
      )}
    </div>
  );
}

export function Loader({ rows = 4, label }: { rows?: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4 p-2" aria-busy="true" aria-label={label ?? t('app.loading')}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-3xl border border-white/20 bg-white/10 p-4 backdrop-blur-xl shadow-[0_10px_36px_rgba(0,0,0,0.28)] dark:border-white/15 dark:bg-slate-950/45"
          >
            <Skeleton className="h-3 w-24 rounded-full" />
            <Skeleton className="h-8 w-32 rounded-xl" />
            <Skeleton className="h-3 w-40 rounded-full" />
          </div>
        ))}
      </div>
      <div className="space-y-2.5 rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl shadow-[0_10px_36px_rgba(0,0,0,0.28)] dark:border-white/15 dark:bg-slate-950/45">
        <Skeleton className="h-4 w-48 rounded-full" />
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-11 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
