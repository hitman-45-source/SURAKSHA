import * as React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';
import { useCardStaggerDelay } from '@/components/common/cardStaggerContext';

type CardProps = Omit<
  React.HTMLAttributes<HTMLDivElement>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
>;

export const Card = React.forwardRef<HTMLDivElement, CardProps>(({ className, ...props }, ref) => {
  const shouldReduceMotion = useReducedMotion();
  const delay = useCardStaggerDelay();

  return (
    <motion.div
      ref={ref}
      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={
        shouldReduceMotion ? undefined : { y: -2, transition: { duration: 0.16, ease: 'easeOut' } }
      }
      transition={
        shouldReduceMotion ? { duration: 0 } : { duration: 0.24, delay, ease: [0.22, 1, 0.36, 1] }
      }
      className={cn(
        'rounded-3xl border border-white/20 bg-white/10 text-white backdrop-blur-xl shadow-[0_10px_36px_rgba(0,0,0,0.28)] transition-[border-color,box-shadow] duration-200 hover:border-white/40 hover:shadow-[0_14px_42px_rgba(255,255,255,0.12),0_10px_36px_rgba(0,0,0,0.34)] will-change-transform dark:border-white/15 dark:bg-slate-950/45 dark:hover:border-white/30',
        className,
      )}
      {...(props as HTMLMotionProps<'div'>)}
    />
  );
});
Card.displayName = 'Card';

export const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex flex-col space-y-1.5 p-5', className)} {...props} />
  ),
);
CardHeader.displayName = 'CardHeader';

export const CardTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn('text-base font-semibold leading-none tracking-tight text-white', className)}
    {...props}
  />
));
CardTitle.displayName = 'CardTitle';

export const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn('text-sm text-white/75', className)} {...props} />
));
CardDescription.displayName = 'CardDescription';

export const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('p-5 pt-0', className)} {...props} />
  ),
);
CardContent.displayName = 'CardContent';
