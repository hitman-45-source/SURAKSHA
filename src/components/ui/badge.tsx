import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium backdrop-blur-md transition-colors',
  {
    variants: {
      variant: {
        default: 'border-white/25 bg-white/20 text-white',
        secondary: 'border-white/20 bg-white/10 text-white/90',
        destructive: 'border-red-400/60 bg-red-600/85 text-white',
        outline: 'border-white/25 bg-white/5 text-white/90',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
