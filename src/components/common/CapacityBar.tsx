import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { formatIndianNumber } from '@/utils/format';

export function CapacityBar({
  current,
  capacity,
  label,
  showCounts = true,
  className,
}: {
  current: number;
  capacity: number;
  label?: string;
  showCounts?: boolean;
  className?: string;
}) {
  const safeCap = Math.max(1, capacity);
  const pct = Math.round((current / safeCap) * 100);
  const barColor = pct > 90 ? 'bg-red-500' : pct >= 70 ? 'bg-orange-400' : 'bg-emerald-400';
  const textTone =
    pct > 90
      ? 'text-red-200 font-semibold'
      : pct >= 70
        ? 'text-orange-200 font-medium'
        : 'text-emerald-200 font-medium';

  return (
    <div className={cn('space-y-1.5', className)}>
      {(label || showCounts) && (
        <div className="flex items-center justify-between text-xs">
          <span className="text-white/75">{label ?? 'Occupancy'}</span>
          {showCounts && (
            <span className={textTone}>
              {formatIndianNumber(current)} / {formatIndianNumber(capacity)} ({pct}%)
            </span>
          )}
        </div>
      )}
      <Progress
        value={Math.min(100, pct)}
        indicatorClassName={barColor}
        aria-label={label ?? `Capacity ${pct}%`}
      />
    </div>
  );
}
