import { useState } from 'react';
import { AlertOctagon, CheckCircle2, MessageSquare, Minus, Plus, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useZones } from '@/hooks/useZones';
import { useAppStore } from '@/store/useAppStore';
import { buildSmsHref, formatRelativeTime } from '@/utils/format';
import { ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';

export function CitizenSosPage() {
  const { t } = useTranslation();
  const citizenZoneId = useAppStore((s) => s.citizenZoneId);
  const citizenLocation = useAppStore((s) => s.citizenLocation);
  const setCitizenLocation = useAppStore((s) => s.setCitizenLocation);
  const safetySubmissions = useAppStore((s) => s.safetySubmissions);
  const addSafetySubmission = useAppStore((s) => s.addSafetySubmission);

  const zonesQuery = useZones();
  const zones = zonesQuery.data;
  const activeZone = zones?.find((z) => z.id === citizenZoneId);

  const [familyCount, setFamilyCount] = useState(4);
  const [elderly, setElderly] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [pregnant, setPregnant] = useState(false);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'sos' | 'safe'; text: string } | null>(null);

  const submitStatus = (status: 'sos' | 'safe') => {
    const recordSubmission = (lat?: number, lng?: number) => {
      addSafetySubmission({
        status,
        timestamp: new Date().toISOString(),
        lat: lat ?? activeZone?.center[0],
        lng: lng ?? activeZone?.center[1],
        district: activeZone ? `${activeZone.name}, ${activeZone.district}` : citizenZoneId,
        familyCount,
        specialNeeds: { elderly, disabled, pregnant },
        notes: notes.trim() || undefined,
      });
      setFeedback({
        type: status,
        text: status === 'sos' ? t('citizen.sosConfirmed') : t('citizen.safeConfirmed'),
      });
    };

    if (navigator.geolocation && !citizenLocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCitizenLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          recordSubmission(pos.coords.latitude, pos.coords.longitude);
        },
        () => recordSubmission(),
        { timeout: 3000 },
      );
    } else {
      recordSubmission(citizenLocation?.lat, citizenLocation?.lng);
    }
  };

  const smsMessage = `SURAKSHA SOS: Family=${familyCount}, SpecialNeeds=${
    [elderly && 'Elderly', disabled && 'Disabled', pregnant && 'Pregnant']
      .filter(Boolean)
      .join('/') || 'None'
  }, Zone=${activeZone?.name ?? citizenZoneId}${
    citizenLocation
      ? `, GPS=${citizenLocation.lat.toFixed(4)},${citizenLocation.lng.toFixed(4)}`
      : ''
  }`;

  return (
    <div className="space-y-4">
      {zonesQuery.isLoading && <Loader rows={1} label="Syncing local hazard sector..." />}
      {zonesQuery.isError && (
        <ErrorState message={zonesQuery.error.message} onRetry={() => zonesQuery.refetch()} />
      )}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg font-light tracking-tight">
            {t('citizen.sosTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Family Count Stepper */}
          <div className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/10 p-3.5">
            <span className="text-sm font-medium text-white">{t('citizen.familyMembers')}</span>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Decrease family count"
                onClick={() => setFamilyCount((c) => Math.max(1, c - 1))}
                className="h-11 w-11"
              >
                <Minus className="h-4 w-4" />
              </Button>
              <span className="w-8 text-center text-xl font-light text-white">{familyCount}</span>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Increase family count"
                onClick={() => setFamilyCount((c) => Math.min(25, c + 1))}
                className="h-11 w-11"
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Special Needs */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
              {t('citizen.specialNeeds')}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                {
                  label: t('citizen.elderly'),
                  checked: elderly,
                  toggle: () => setElderly(!elderly),
                },
                {
                  label: t('citizen.disabled'),
                  checked: disabled,
                  toggle: () => setDisabled(!disabled),
                },
                {
                  label: t('citizen.pregnant'),
                  checked: pregnant,
                  toggle: () => setPregnant(!pregnant),
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.toggle}
                  aria-pressed={item.checked}
                  className={`min-h-[44px] rounded-2xl border px-3 py-2 text-xs font-medium transition-colors ${
                    item.checked
                      ? 'border-white bg-white text-slate-950'
                      : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('citizen.notesPlaceholder')}
            aria-label="Emergency notes"
          />

          {/* Big Action Buttons (>=52px height) */}
          <div className="space-y-2.5">
            <Button
              type="button"
              variant="destructive"
              onClick={() => submitStatus('sos')}
              className="min-h-[56px] w-full text-base font-bold shadow-lg"
            >
              <AlertOctagon className="h-5 w-5" />
              {t('citizen.sosButton')}
            </Button>

            <Button
              type="button"
              onClick={() => submitStatus('safe')}
              className="min-h-[52px] w-full border border-emerald-400/50 bg-emerald-600/85 text-base font-semibold text-white hover:bg-emerald-600"
            >
              <ShieldCheck className="h-5 w-5" />
              {t('citizen.safeButton')}
            </Button>

            <a
              href={buildSmsHref(smsMessage)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-md hover:bg-white/20"
            >
              <MessageSquare className="h-4 w-4" />
              {t('app.offlineSmsButton')}
            </a>
          </div>

          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-2xl border p-3.5 text-xs font-medium backdrop-blur-md ${
                feedback.type === 'sos'
                  ? 'border-red-400/60 bg-red-950/60 text-red-100'
                  : 'border-emerald-400/60 bg-emerald-950/60 text-emerald-100'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Local Check-In History */}
      {safetySubmissions.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t('citizen.recentCheckins')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {safetySubmissions.map((entry, idx) => (
              <div
                key={`${entry.timestamp}-${idx}`}
                className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {entry.district} · Family of {entry.familyCount}
                  </p>
                  <p className="text-[11px] text-white/70">
                    {formatRelativeTime(entry.timestamp)}
                    {entry.notes ? ` · ${entry.notes}` : ''}
                  </p>
                </div>
                <Badge variant={entry.status === 'sos' ? 'destructive' : 'outline'}>
                  {entry.status.toUpperCase()}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
