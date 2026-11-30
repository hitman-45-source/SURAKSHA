import { MessageSquare, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '@/store/useAppStore';
import { buildSmsHref } from '@/utils/format';

export function OfflineBanner({ locationLabel }: { locationLabel?: string }) {
  const { t } = useTranslation();
  const isOffline = useAppStore((s) => s.isOffline);
  const citizenLocation = useAppStore((s) => s.citizenLocation);

  if (!isOffline) return null;

  const coordsText = citizenLocation
    ? `${citizenLocation.lat.toFixed(4)},${citizenLocation.lng.toFixed(4)}`
    : (locationLabel ?? 'Location pending');
  const smsHref = buildSmsHref(
    `SURAKSHA SOS: Need urgent rescue/shelter info. Zone/GPS: ${coordsText}.`,
  );

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/40 bg-amber-500/25 px-4 py-2 text-xs font-medium text-amber-100 backdrop-blur-md"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t('app.offlineBanner')}</span>
      </div>
      <a
        href={smsHref}
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-500/40 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500/60"
      >
        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
        {t('app.offlineSmsButton')}
      </a>
    </div>
  );
}
