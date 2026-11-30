import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl bg-white/15', className)} />;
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
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel}
      className={cn('relative h-2.5 w-full overflow-hidden rounded-full bg-white/15', className)}
    >
      <div
        className={cn(
          'h-full rounded-full transition-all duration-300',
          indicatorClassName ?? 'bg-white',
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
