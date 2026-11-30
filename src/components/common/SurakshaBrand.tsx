import { cn } from '@/lib/utils';

export function SurakshaBrand({
  size = 'lg',
  showUnderline = true,
  className,
}: {
  size?: 'md' | 'lg';
  showUnderline?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex flex-col leading-none select-none', className)}>
      <span
        className={cn(
          'inline-flex items-baseline whitespace-nowrap font-bold uppercase leading-none',
          size === 'lg' ? 'text-3xl' : 'text-2xl sm:text-3xl',
        )}
        style={{
          fontFamily: "'Rajdhani', 'Inter', sans-serif",
          fontWeight: 700,
          letterSpacing: '0.08em',
          textShadow: '0 2px 10px rgba(0, 0, 0, 0.78), 0 1px 2px rgba(0, 0, 0, 0.92)',
        }}
        aria-label="SURAKSHA"
      >
        <span style={{ color: '#FF9933' }}>SUR</span>
        <span style={{ color: '#FFFFFF' }}>AK</span>
        <span style={{ color: '#138808' }}>SHA</span>
      </span>
      {showUnderline && (
        <span
          aria-hidden="true"
          className="mt-1 grid h-[2px] w-full grid-cols-3 overflow-hidden rounded-full opacity-90 shadow-xs"
        >
          <span style={{ backgroundColor: '#FF9933' }} />
          <span style={{ backgroundColor: '#FFFFFF' }} />
          <span style={{ backgroundColor: '#138808' }} />
        </span>
      )}
    </span>
  );
}
