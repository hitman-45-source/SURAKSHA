import { useEffect, useRef, useState } from 'react';
import { AlertOctagon, Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAlerts } from '@/hooks/useAlerts';
import { useAppStore } from '@/store/useAppStore';
import { formatRelativeTime } from '@/utils/format';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function CitizenAlertsPage() {
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const citizenZoneId = useAppStore((s) => s.citizenZoneId);
  const { data: alerts, isLoading, isError, error, refetch } = useAlerts();

  const [sirenActive, setSirenActive] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);

  const stopSiren = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    if (navigator.vibrate) {
      navigator.vibrate(0);
    }
    setSirenActive(false);
  };

  const startSiren = () => {
    if (sirenActive) {
      stopSiren();
      return;
    }
    if (navigator.vibrate) {
      navigator.vibrate([300, 150, 300, 150, 500]);
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 640;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      let high = true;
      intervalRef.current = window.setInterval(() => {
        osc.frequency.setValueAtTime(high ? 880 : 620, ctx.currentTime);
        high = !high;
      }, 450);

      setSirenActive(true);
      window.setTimeout(() => stopSiren(), 6000);
    } catch {
      setSirenActive(false);
    }
  };

  useEffect(() => () => stopSiren(), []);

  if (isLoading) return <Loader rows={4} />;
  if (isError) return <ErrorState message={error.message} onRetry={() => refetch()} />;

  const list = alerts ?? [];
  const severeLocalAlert =
    list.find((a) => a.severity === 'severe' && a.affectedZoneIds.includes(citizenZoneId)) ??
    list.find((a) => a.severity === 'severe');

  return (
    <div className="space-y-4">
      {/* Severe Red Zone Emergency Banner */}
      {severeLocalAlert && (
        <div
          role="alert"
          className="rounded-3xl border border-red-400/70 bg-red-600/85 p-5 text-white backdrop-blur-xl shadow-2xl"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
              <AlertOctagon className="h-5 w-5 animate-pulse" />
              <span>{t('citizen.severeBannerTitle')}</span>
            </div>
            <Badge className="bg-white text-red-700">{severeLocalAlert.source}</Badge>
          </div>
          <h2 className="mt-2 text-lg font-bold leading-snug">{severeLocalAlert.title}</h2>
          <p className="mt-1 text-sm text-red-50">
            {severeLocalAlert.localizedMessages?.[language] ?? severeLocalAlert.message}
          </p>
          <div className="mt-3">
            <Button
              type="button"
              variant="secondary"
              onClick={startSiren}
              className="min-h-[44px] w-full bg-white text-red-700 hover:bg-red-50"
            >
              {sirenActive ? (
                <>
                  <VolumeX className="h-4 w-4" />
                  {t('citizen.stopSiren')}
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" />
                  {t('citizen.playSiren')}
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between px-1">
        <h1 className="text-lg font-light tracking-tight text-white">
          {t('citizen.liveAlertsTitle')}
        </h1>
        <span className="text-xs text-white/70">Live updates (~60s cycle)</span>
      </div>

      {list.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-3">
          {list.map((alert) => {
            const affectsUser = alert.affectedZoneIds.includes(citizenZoneId);
            return (
              <Card key={alert.id} className={affectsUser ? 'border-red-400/60 bg-red-950/25' : ''}>
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HazardIcon type={alert.hazard} size="md" />
                      <div>
                        <p className="text-[11px] font-semibold text-white/70">
                          {alert.source} · {formatRelativeTime(alert.issuedAt)}
                          {affectsUser && ' · YOUR ZONE'}
                        </p>
                        <h3 className="text-sm font-bold leading-snug text-white">{alert.title}</h3>
                      </div>
                    </div>
                    <RiskBadge level={alert.severity} />
                  </div>

                  <p className="text-xs leading-relaxed text-white/90">
                    {alert.localizedMessages?.[language] ?? alert.message}
                  </p>

                  {alert.instructions.length > 0 && (
                    <ul className="list-disc space-y-1 pl-4 text-xs text-white/75">
                      {alert.instructions.map((inst, idx) => (
                        <li key={idx}>{inst}</li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
