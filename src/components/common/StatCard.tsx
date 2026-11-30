import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'neutral',
  className,
}: {
  title: string;
  value: ReactNode;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'neutral' | 'danger' | 'warning' | 'success';
  className?: string;
}) {
  const toneClasses = {
    neutral: 'border-white/20 bg-white/15 text-white',
    danger: 'border-red-400/50 bg-red-500/25 text-red-200',
    warning: 'border-amber-400/50 bg-amber-500/25 text-amber-200',
    success: 'border-emerald-400/50 bg-emerald-500/25 text-emerald-200',
  }[tone];

  const borderAccent = tone === 'danger' ? 'border-red-400/40 bg-red-950/20' : '';

  return (
    <Card className={cn(borderAccent, className)}>
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium uppercase tracking-wider text-white/70">
            {title}
          </p>
          <p
            className={cn(
              'mt-1 text-3xl font-light tracking-tight text-white',
              tone === 'danger' && 'text-red-100',
            )}
          >
            {value}
          </p>
          {subtitle && <p className="mt-0.5 truncate text-xs text-white/70">{subtitle}</p>}
        </div>
        <div className={cn('shrink-0 rounded-2xl border p-2.5 backdrop-blur-md', toneClasses)}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      </CardContent>
    </Card>
  );
}
