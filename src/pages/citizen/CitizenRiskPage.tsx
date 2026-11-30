import { useMemo, useState } from 'react';
import { CheckSquare, Crosshair, History, MapPin, ShieldAlert, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { haversineKm, isPointInPolygon } from '@/algorithms/haversine';
import { HAZARDS } from '@/config/hazards';
import { RECOMMENDED_ACTION_META } from '@/config/riskLevels';
import { useZones } from '@/hooks/useZones';
import { useAppStore } from '@/store/useAppStore';
import { formatIndianNumber } from '@/utils/format';
import { CapacityBar } from '@/components/common/CapacityBar';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function CitizenRiskPage() {
  const { t } = useTranslation();
  const citizenZoneId = useAppStore((s) => s.citizenZoneId);
  const setCitizenZoneId = useAppStore((s) => s.setCitizenZoneId);
  const citizenLocation = useAppStore((s) => s.citizenLocation);
  const setCitizenLocation = useAppStore((s) => s.setCitizenLocation);

  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  const zonesQuery = useZones();
  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);

  const activeZone = useMemo(
    () => zones.find((z) => z.id === citizenZoneId) ?? zones[0] ?? null,
    [zones, citizenZoneId],
  );

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGeoMessage('Geolocation is not supported on this device. Please select your district.');
      return;
    }
    setGeoLoading(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCitizenLocation({ lat, lng });

        const exactMatch = zones.find((z) => {
          const ring =
            z.geometry.type === 'MultiPolygon'
              ? (z.geometry.coordinates as number[][][][])[0]?.[0]
              : (z.geometry.coordinates as number[][][])[0];
          return ring ? isPointInPolygon(lat, lng, ring) : false;
        });
        if (exactMatch) {
          setCitizenZoneId(exactMatch.id);
          setGeoMessage(`GPS verified inside ${exactMatch.name}, ${exactMatch.district}.`);
        } else {
          const nearest = [...zones]
            .map((z) => ({ z, d: haversineKm(lat, lng, z.center[0], z.center[1]) }))
            .sort((a, b) => a.d - b.d)[0];
          if (nearest && nearest.d <= 60) {
            setCitizenZoneId(nearest.z.id);
            setGeoMessage(`Nearest monitored zone: ${nearest.z.name} (${nearest.d} km).`);
          } else {
            setGeoMessage(t('citizen.outsideRegionNote'));
          }
        }
        setGeoLoading(false);
      },
      () => {
        setGeoMessage('Location permission denied — please select a district from the list below.');
        setGeoLoading(false);
      },
      { timeout: 6000 },
    );
  };

  const toggleChecklist = (key: string) => {
    setCheckedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (zonesQuery.isLoading) return <Loader rows={4} />;
  if (zonesQuery.isError) {
    return <ErrorState message={zonesQuery.error.message} onRetry={() => zonesQuery.refetch()} />;
  }
  if (!activeZone) {
    return (
      <EmptyState
        title="No monitored zones available"
        description="Check connectivity or retry fetching hazard zones."
      />
    );
  }

  const actionMeta = RECOMMENDED_ACTION_META[activeZone.recommendedAction];

  return (
    <div className="space-y-4">
      {/* Location Selector Card */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              onClick={handleDetectGps}
              disabled={geoLoading}
              className="min-h-[44px] flex-1"
            >
              <Crosshair className="h-4 w-4" />
              {geoLoading ? 'Detecting GPS...' : t('citizen.detectLocation')}
            </Button>
          </div>

          <div className="space-y-1">
            <label htmlFor="citizen-district-select" className="text-xs font-medium text-white/75">
              {t('citizen.selectDistrict')}
            </label>
            <select
              id="citizen-district-select"
              value={activeZone.id}
              onChange={(e) => {
                setCitizenZoneId(e.target.value);
                setGeoMessage(null);
              }}
              className="min-h-[44px] w-full rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white backdrop-blur-md"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.state} · {z.district} — {z.name} ({z.riskLevel.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {geoMessage && (
            <p className="rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white/85">
              {geoMessage}
            </p>
          )}
          {citizenLocation && (
            <p className="text-[11px] text-white/65">
              Captured GPS: {citizenLocation.lat.toFixed(4)}, {citizenLocation.lng.toFixed(4)}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Current Zone Overview */}
      <Card className={activeZone.riskLevel === 'severe' ? 'border-red-400/60 bg-red-950/25' : ''}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-white/70">
                <MapPin className="h-3.5 w-3.5" />
                {t('citizen.yourZone')}
              </p>
              <CardTitle className="mt-1 text-2xl font-light tracking-tight">
                {activeZone.name}
              </CardTitle>
              <CardDescription>
                {activeZone.district}, {activeZone.state} · {activeZone.region}
              </CardDescription>
            </div>
            <RiskBadge level={activeZone.riskLevel} score={activeZone.compositeRiskScore} />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={actionMeta.badgeClass}>
              <ShieldAlert className="h-3.5 w-3.5" />
              {t(actionMeta.labelKey)}
            </Badge>
            <span className="text-xs text-white/75">
              Population: {formatIndianNumber(activeZone.population)}
            </span>
          </div>

          <CapacityBar
            current={activeZone.population}
            capacity={activeZone.carryingCapacity}
            label={t('map.carryingCapacity')}
          />
        </CardContent>
      </Card>

      {/* Possible Hazards & History */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('citizen.possibleHazards')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {activeZone.hazards.map((hz) => (
            <div
              key={hz.type}
              className="flex flex-col gap-2 rounded-2xl border border-white/15 bg-white/10 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <HazardIcon type={hz.type} size="lg" />
                <div>
                  <p className="text-sm font-semibold text-white">{t(HAZARDS[hz.type].labelKey)}</p>
                  <p className="flex items-center gap-1 text-xs text-white/70">
                    <History className="h-3 w-3" />
                    {t('citizen.historicalNote', { count: hz.historicalEvents })}
                    {hz.lastEvent && ` · ${t('citizen.lastEvent', { year: hz.lastEvent })}`}
                  </p>
                </div>
              </div>
              <RiskBadge level={hz.level} score={hz.score} />
            </div>
          ))}
        </CardContent>
      </Card>

      {/* What To Do Preparedness Checklist per Hazard */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('citizen.whatToDo')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {activeZone.hazards.map((hz) => {
            const meta = HAZARDS[hz.type];
            return (
              <div key={hz.type} className="space-y-2">
                <div className="flex items-center gap-2 border-b border-white/15 pb-1.5">
                  <HazardIcon type={hz.type} size="sm" showLabel />
                </div>
                <div className="space-y-1.5">
                  {meta.checklistKeys.map((key) => {
                    const checked = Boolean(checkedSteps[key]);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleChecklist(key)}
                        className="flex min-h-[44px] w-full items-start gap-2.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-left text-xs text-white transition-colors hover:bg-white/15"
                      >
                        {checked ? (
                          <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        ) : (
                          <Square className="mt-0.5 h-4 w-4 shrink-0 text-white/60" />
                        )}
                        <span className={checked ? 'line-through text-white/55' : ''}>
                          {t(key)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
