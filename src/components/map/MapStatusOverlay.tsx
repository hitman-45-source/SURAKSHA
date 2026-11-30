import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/progress';

interface MapStatusOverlayProps {
  layerName?: string;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
  position?: 'top-right' | 'center';
}

/**
 * Leaflet-safe status overlay for map layers (loading skeleton pill, retryable error card,
 * and empty-layer state). Stops pointer/wheel events from bubbling into the map canvas.
 */
export function MapStatusOverlay({
  layerName,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  isEmpty,
  emptyMessage,
  onEmptyAction,
  emptyActionLabel,
  position = 'top-right',
}: MapStatusOverlayProps) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
  }, []);

  if (!isLoading && !isError && !isEmpty) return null;

  const wrapperClass =
    position === 'center'
      ? 'pointer-events-auto absolute inset-0 z-[520] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm'
      : 'pointer-events-auto absolute right-3 top-3 z-[520] max-w-xs';

  return (
    <div ref={containerRef} className={wrapperClass}>
      {isLoading && (
        <div
          aria-busy="true"
          className="min-w-[200px] space-y-2 rounded-2xl border border-white/20 bg-slate-950/75 p-3 text-white backdrop-blur-xl shadow-lg"
        >
          <p className="text-[11px] font-medium text-white/80">
            {layerName ? `Loading ${layerName}...` : t('app.loading')}
          </p>
          <Skeleton className="h-3 w-full rounded-full" />
          <Skeleton className="h-3 w-2/3 rounded-full" />
        </div>
      )}

      {!isLoading && isError && (
        <div
          role="alert"
          className="space-y-2 rounded-2xl border border-red-400/50 bg-red-950/85 p-3.5 text-xs text-white backdrop-blur-xl shadow-xl"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-semibold text-red-100">
                {layerName ? `${layerName}: ${t('app.errorTitle')}` : t('app.errorTitle')}
              </p>
              {errorMessage && <p className="mt-0.5 text-[11px] text-red-200/85">{errorMessage}</p>}
            </div>
          </div>
          {onRetry && (
            <Button size="sm" variant="outline" onClick={onRetry} className="h-7 text-[11px]">
              <RefreshCw className="h-3 w-3" />
              {t('app.retry')}
            </Button>
          )}
        </div>
      )}

      {!isLoading && !isError && isEmpty && (
        <div className="space-y-2 rounded-2xl border border-white/25 bg-slate-950/75 p-3.5 text-xs text-white backdrop-blur-xl shadow-lg">
          <div className="flex items-center gap-2">
            <Inbox className="h-4 w-4 shrink-0 text-white/70" aria-hidden="true" />
            <span className="font-medium">
              {emptyMessage ??
                (layerName ? `No ${layerName.toLowerCase()} found` : t('app.emptyTitle'))}
            </span>
          </div>
          {onEmptyAction && emptyActionLabel && (
            <Button size="sm" variant="outline" onClick={onEmptyAction} className="h-7 text-[11px]">
              {emptyActionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
