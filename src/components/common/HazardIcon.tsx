import { useTranslation } from 'react-i18next';
import { HAZARDS } from '@/config/hazards';
import { cn } from '@/lib/utils';
import type { HazardType } from '@/types';

export function HazardIcon({
  type,
  showLabel = false,
  size = 'md',
  className,
}: {
  type: HazardType;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const { t } = useTranslation();
  const meta = HAZARDS[type];
  const Icon = meta.icon;

  const boxSize = size === 'sm' ? 'h-6 w-6' : size === 'lg' ? 'h-9 w-9' : 'h-7 w-7';
  const iconSize = size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <span
        className={cn(
          'relative inline-flex shrink-0 items-center justify-center rounded-full text-white shadow-xs ring-2',
          boxSize,
          meta.bgClass,
          meta.ringClass,
        )}
        title={t(meta.labelKey)}
      >
        <Icon className={iconSize} aria-hidden="true" />
        {meta.isTsunamiVariant && (
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-cyan-400"
            aria-hidden="true"
          />
        )}
      </span>
      {showLabel && <span className="text-xs font-medium">{t(meta.labelKey)}</span>}
    </span>
  );
}
