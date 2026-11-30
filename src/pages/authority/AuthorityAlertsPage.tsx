import { useEffect, useState } from 'react';
import { BellRing, Radio, Send, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_HAZARD_TYPES, HAZARDS } from '@/config/hazards';
import { RISK_ORDER } from '@/config/riskLevels';
import { useAlerts } from '@/hooks/useAlerts';
import { useZones } from '@/hooks/useZones';
import type { AlertChannel, AppLanguage, HazardType, RiskLevel } from '@/types';
import { formatRelativeTime } from '@/utils/format';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';

const CHANNELS: { id: AlertChannel; label: string }[] = [
  { id: 'app_push', label: 'App Push' },
  { id: 'sms', label: 'SMS Cell Broadcast' },
  { id: 'siren', label: 'Village Siren' },
  { id: 'radio', label: 'AIR / Community Radio' },
];

export function AuthorityAlertsPage() {
  const { t } = useTranslation();
  const zonesQuery = useZones();
  const alertsQuery = useAlerts();
  const zones = zonesQuery.data;
  const alerts = alertsQuery.data;
  const { broadcastAlert } = alertsQuery;

  const [hazard, setHazard] = useState<HazardType>('flood');
  const [severity, setSeverity] = useState<RiskLevel>('severe');
  const [selectedZones, setSelectedZones] = useState<string[]>([]);

  useEffect(() => {
    if (zones && zones.length > 0 && selectedZones.length === 0) {
      setSelectedZones([zones[0].id]);
    }
  }, [zones, selectedZones.length]);
  const [title, setTitle] = useState('Urgent Flood Evacuation Order — Meppadi Sector');
  const [msgEn, setMsgEn] = useState(
    'Water levels rising rapidly. Move immediately to Kalpetta High School Relief Camp.',
  );
  const [msgHi, setMsgHi] = useState('जलस्तर तेज़ी से बढ़ रहा है। तुरंत कलपेट्टा हाई स्कूल राहत शिविर में जाएँ।');
  const [msgKn, setMsgKn] = useState('ನೀರಿನ ಮಟ್ಟ ವೇಗವಾಗಿ ಏರುತ್ತಿದೆ. ತಕ್ಷಣ ಕಲ್ಪೆಟ್ಟಾ ಪರಿಹಾರ ಶಿಬಿರಕ್ಕೆ ತೆರಳಿ.');
  const [channels, setChannels] = useState<AlertChannel[]>(['app_push', 'sms', 'siren']);
  const [previewLang, setPreviewLang] = useState<AppLanguage>('en');
  const [sentNotice, setSentNotice] = useState(false);

  const toggleZone = (id: string) =>
    setSelectedZones((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleChannel = (ch: AlertChannel) =>
    setChannels((prev) => (prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]));

  const handleBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    const targetZones = selectedZones.length
      ? selectedZones
      : zones?.[0]?.id
        ? [zones[0].id]
        : ['kl-wayanad'];
    broadcastAlert.mutate(
      {
        hazard,
        severity,
        title,
        message: msgEn,
        localizedMessages: { en: msgEn, hi: msgHi, kn: msgKn },
        affectedZoneIds: targetZones,
        channels,
      },
      {
        onSuccess: () => {
          setSentNotice(true);
          window.setTimeout(() => setSentNotice(false), 4000);
        },
      },
    );
  };

  if (alertsQuery.isLoading || zonesQuery.isLoading) return <Loader rows={5} />;
  if (alertsQuery.isError) {
    return <ErrorState message={alertsQuery.error.message} onRetry={() => alertsQuery.refetch()} />;
  }
  if (zonesQuery.isError) {
    return <ErrorState message={zonesQuery.error.message} onRetry={() => zonesQuery.refetch()} />;
  }

  const previewText = previewLang === 'hi' ? msgHi : previewLang === 'kn' ? msgKn : msgEn;

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-white/20 bg-white/10 px-5 py-4 backdrop-blur-xl">
        <h1 className="text-xl font-light tracking-tight text-white">
          {t('authority.alertsConsoleTitle')}
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Broadcast Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Radio className="h-4 w-4 text-red-400" />
              Compose Multi-Channel Alert
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBroadcast} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-white/80">Hazard</label>
                  <select
                    value={hazard}
                    onChange={(e) => setHazard(e.target.value as HazardType)}
                    className="h-10 w-full rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white backdrop-blur-md"
                  >
                    {ALL_HAZARD_TYPES.map((hz) => (
                      <option key={hz} value={hz}>
                        {t(HAZARDS[hz].labelKey)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-white/80">Severity</label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as RiskLevel)}
                    className="h-10 w-full rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white backdrop-blur-md"
                  >
                    {RISK_ORDER.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-white/80">Alert Headline</label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-white/80">Target Zones</label>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-white/20 bg-white/5 p-2.5">
                  {(zones ?? []).map((z) => {
                    const active = selectedZones.includes(z.id);
                    return (
                      <button
                        key={z.id}
                        type="button"
                        onClick={() => toggleZone(z.id)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-white bg-white text-slate-950'
                            : 'border-white/20 bg-white/10 text-white/85 hover:bg-white/20'
                        }`}
                      >
                        {z.name} ({z.district})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-white/80">English (EN)</label>
                  <Textarea value={msgEn} onChange={(e) => setMsgEn(e.target.value)} rows={3} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-white/80">Hindi (HI)</label>
                  <Textarea value={msgHi} onChange={(e) => setMsgHi(e.target.value)} rows={3} />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-white/80">Kannada (KN)</label>
                  <Textarea value={msgKn} onChange={(e) => setMsgKn(e.target.value)} rows={3} />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-white/80">Broadcast Channels</label>
                <div className="flex flex-wrap gap-2">
                  {CHANNELS.map((ch) => {
                    const active = channels.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => toggleChannel(ch.id)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-white bg-white text-slate-950'
                            : 'border-white/20 bg-white/10 text-white/85 hover:bg-white/20'
                        }`}
                      >
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Button type="submit" variant="destructive" disabled={broadcastAlert.isPending}>
                  <Send className="h-4 w-4" />
                  {broadcastAlert.isPending ? 'Broadcasting...' : t('authority.broadcastAlert')}
                </Button>
                {sentNotice && (
                  <span className="text-xs font-semibold text-emerald-300">
                    Alert broadcasted to citizen apps!
                  </span>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Citizen Phone Preview */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Smartphone className="h-4 w-4" />
              {t('authority.phonePreview')}
            </CardTitle>
            <div className="flex gap-1 text-xs">
              {(['en', 'hi', 'kn'] as AppLanguage[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setPreviewLang(l)}
                  className={`rounded-full px-2.5 py-0.5 font-semibold uppercase ${
                    previewLang === l ? 'bg-white text-slate-950' : 'bg-white/15 text-white'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="flex justify-center pt-2">
            <div className="w-[290px] rounded-[32px] border-4 border-white/25 bg-slate-950/90 p-3.5 text-white shadow-2xl backdrop-blur-xl">
              <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-white/25" />
              <div
                className={`rounded-2xl p-3.5 ${
                  severity === 'severe' ? 'bg-red-600/90' : 'bg-amber-600/90'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                  <span className="flex items-center gap-1">
                    <BellRing className="h-3 w-3" /> SURAKSHA ALERT
                  </span>
                  <span>{severity.toUpperCase()}</span>
                </div>
                <p className="mt-2 text-sm font-bold leading-snug">{title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-white/95">{previewText}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {channels.map((c) => (
                    <span
                      key={c}
                      className="rounded-full bg-black/25 px-2 py-0.5 text-[9px] uppercase"
                    >
                      {c.replace('_', ' ')}
                    </span>
                  ))}
                </div>
              </div>
              <div className="mt-3 rounded-xl bg-white/10 p-2.5 text-[11px] text-white/80">
                Target zones: {selectedZones.join(', ') || 'None'}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Alert History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Broadcast & Agency Alert History ({alerts?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {(alerts ?? []).length === 0 ? (
            <EmptyState
              title="No active or historical alerts"
              description="Broadcast a new emergency alert using the form above."
            />
          ) : (
            (alerts ?? []).map((a) => (
              <div
                key={a.id}
                className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/10 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <HazardIcon type={a.hazard} size="md" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{a.title}</span>
                      <Badge variant="outline">{a.source}</Badge>
                      <span className="text-[11px] text-white/65">
                        {formatRelativeTime(a.issuedAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/80">{a.message}</p>
                  </div>
                </div>
                <RiskBadge level={a.severity} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
