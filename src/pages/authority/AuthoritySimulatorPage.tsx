import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, Route as RouteIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_HAZARD_TYPES, HAZARDS } from '@/config/hazards';
import { useSimulation } from '@/hooks/useOperations';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { useAppStore } from '@/store/useAppStore';
import type { HazardType } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { ComputeButton } from '@/components/common/ComputeButton';
import { CountUpValue } from '@/components/common/CountUpValue';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { BaseMap } from '@/components/map/BaseMap';
import { HazardZoneLayer } from '@/components/map/HazardZoneLayer';
import { SimulationCircleLayer } from '@/components/map/RouteLayer';
import { ShelterMarkers } from '@/components/map/ShelterMarkers';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/controls';

function getMetricMeta(hazard: HazardType): {
  label: string;
  unit: string;
  min: number;
  max: number;
  def: number;
} {
  if (hazard === 'flood' || hazard === 'landslide') {
    return { label: '24h Cumulative Rainfall', unit: 'mm', min: 50, max: 450, def: 240 };
  }
  if (hazard === 'cyclone') {
    return { label: 'Sustained Wind Speed', unit: 'km/h', min: 60, max: 240, def: 150 };
  }
  if (hazard === 'earthquake') {
    return { label: 'Seismic Magnitude (x10)', unit: 'M/10', min: 35, max: 80, def: 62 };
  }
  if (hazard === 'heatwave') {
    return { label: 'Peak Heat Index', unit: '°C', min: 40, max: 52, def: 47 };
  }
  if (hazard === 'tsunami') {
    return { label: 'Wave Run-Up Surge', unit: 'm', min: 2, max: 18, def: 8 };
  }
  return { label: 'Fire Spread Rate', unit: 'ha/h', min: 20, max: 300, def: 120 };
}

export function AuthoritySimulatorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setActiveEvacZoneId = useAppStore((s) => s.setActiveEvacZoneId);

  const zonesQuery = useZones();
  const sheltersQuery = useShelters();
  const simMutation = useSimulation();

  const [hazard, setHazard] = useState<HazardType>('flood');
  const [intensity, setIntensity] = useState(4);
  const [metricValue, setMetricValue] = useState(240);
  const [radiusKm, setRadiusKm] = useState(35);
  const [epicenter, setEpicenter] = useState<[number, number]>([11.552, 76.135]);
  const [simSuccessFlash, setSimSuccessFlash] = useState(false);
  const successTimerRef = useRef<number | null>(null);

  const metricMeta = getMetricMeta(hazard);

  const triggerSuccessCheck = () => {
    setSimSuccessFlash(true);
    if (successTimerRef.current !== null) {
      window.clearTimeout(successTimerRef.current);
    }
    successTimerRef.current = window.setTimeout(() => setSimSuccessFlash(false), 2200);
  };

  useEffect(() => {
    return () => {
      if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    };
  }, []);

  const runSim = (ep: [number, number] = epicenter, notifyButton = false) => {
    simMutation.mutate(
      {
        hazard,
        intensity,
        metricValue,
        epicenterLat: ep[0],
        epicenterLng: ep[1],
        radiusKm,
      },
      {
        onSuccess: () => {
          if (notifyButton) triggerSuccessCheck();
        },
      },
    );
  };

  useEffect(() => {
    runSim(epicenter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (zonesQuery.isLoading || sheltersQuery.isLoading) {
    return <Loader rows={5} />;
  }
  if (zonesQuery.isError) {
    return <ErrorState message={zonesQuery.error.message} onRetry={() => zonesQuery.refetch()} />;
  }
  if (sheltersQuery.isError) {
    return (
      <ErrorState message={sheltersQuery.error.message} onRetry={() => sheltersQuery.refetch()} />
    );
  }

  const zones = zonesQuery.data ?? [];
  const shelters = sheltersQuery.data ?? [];
  const result = simMutation.data;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl font-light tracking-tight">
              <Activity className="h-5 w-5 text-red-400" />
              {t('authority.simulatorTitle')}
            </CardTitle>
            <CardDescription>{t('authority.simulatorHint')}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <ComputeButton
              isComputing={simMutation.isPending}
              isSuccess={simSuccessFlash}
              idleLabel={t('authority.runSimulation')}
              computingLabel="Simulating..."
              onClick={() => runSim(epicenter, true)}
            />
            {result?.primaryZoneId && (
              <Button
                variant="outline"
                onClick={() => {
                  setActiveEvacZoneId(result.primaryZoneId!);
                  navigate('/authority/evacuation');
                }}
              >
                <RouteIcon className="h-4 w-4" />
                {t('authority.generateEvacPlan')}
              </Button>
            )}
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Controls Panel */}
        <Card className="lg:col-span-4">
          <CardContent className="space-y-5 p-5">
            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-white/70">
                Hazard Type
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {ALL_HAZARD_TYPES.map((hz) => (
                  <button
                    key={hz}
                    type="button"
                    onClick={() => {
                      setHazard(hz);
                      setMetricValue(getMetricMeta(hz).def);
                    }}
                    className={`flex items-center gap-2 rounded-2xl border px-2.5 py-2 text-xs font-medium transition-colors ${
                      hazard === hz
                        ? 'border-white bg-white text-slate-950 shadow-sm'
                        : 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <HazardIcon type={hz} size="sm" />
                    <span className="truncate">{t(HAZARDS[hz].labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-white/85">Intensity Scale (1–5)</span>
                <span className="font-bold text-white">Level {intensity}</span>
              </div>
              <Slider
                value={[intensity]}
                min={1}
                max={5}
                step={1}
                onValueChange={([v]) => setIntensity(v)}
                aria-label="Disaster intensity"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-white/85">{metricMeta.label}</span>
                <span className="font-bold text-white">
                  {metricValue} {metricMeta.unit}
                </span>
              </div>
              <Slider
                value={[metricValue]}
                min={metricMeta.min}
                max={metricMeta.max}
                step={1}
                onValueChange={([v]) => setMetricValue(v)}
                aria-label={metricMeta.label}
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-white/85">Impact Radius</span>
                <span className="font-bold text-white">{radiusKm} km</span>
              </div>
              <Slider
                value={[radiusKm]}
                min={5}
                max={90}
                step={5}
                onValueChange={([v]) => setRadiusKm(v)}
                aria-label="Impact radius in kilometers"
              />
            </div>

            <div className="space-y-2 rounded-2xl border border-white/15 bg-white/10 p-3.5 text-xs">
              <p className="font-semibold text-white">
                Epicenter: {epicenter[0].toFixed(3)}, {epicenter[1].toFixed(3)}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Wayanad', coords: [11.552, 76.135] as [number, number] },
                  { label: 'Majuli', coords: [26.955, 94.165] as [number, number] },
                  { label: 'Puri', coords: [19.805, 85.831] as [number, number] },
                  { label: 'Joshimath', coords: [30.555, 79.564] as [number, number] },
                  { label: 'Kodagu', coords: [12.387, 75.532] as [number, number] },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setEpicenter(preset.coords);
                      runSim(preset.coords);
                    }}
                    className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] text-white hover:bg-white/20"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Interactive Click-to-Place Map */}
        <div className="space-y-4 lg:col-span-8">
          <BaseMap
            center={epicenter}
            zoom={9}
            className="h-[380px]"
            onMapClick={(lat, lng) => {
              const next: [number, number] = [lat, lng];
              setEpicenter(next);
              runSim(next);
            }}
          >
            <HazardZoneLayer
              zones={zones}
              showIcons={false}
              isLoading={zonesQuery.isLoading}
              isError={zonesQuery.isError}
              onRetry={() => zonesQuery.refetch()}
            />
            <ShelterMarkers
              shelters={shelters}
              isLoading={sheltersQuery.isLoading}
              isError={sheltersQuery.isError}
              onRetry={() => sheltersQuery.refetch()}
            />
            <SimulationCircleLayer lat={epicenter[0]} lng={epicenter[1]} radiusKm={radiusKm} />
          </BaseMap>

          {simMutation.isPending && !result && <Loader rows={2} />}
          {simMutation.isError && (
            <ErrorState message={simMutation.error.message} onRetry={() => runSim()} />
          )}

          {/* Simulation Impact Readout */}
          {result && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Card className="border-red-400/50 bg-red-950/30">
                <CardContent className="p-4">
                  <p className="text-[11px] uppercase tracking-wider text-white/70">
                    People At Risk
                  </p>
                  <p
                    className="mt-1 text-3xl font-light tracking-tight text-red-100"
                    title={formatIndianNumber(result.peopleAtRisk)}
                  >
                    <CountUpValue value={result.peopleAtRisk} compact />
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/70">
                    {result.vulnerableAtRisk != null
                      ? `${formatIndianNumber(result.vulnerableAtRisk)} vulnerable`
                      : 'Vulnerable breakdown unavailable'}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <p className="text-[11px] uppercase tracking-wider text-white/70">
                    Impacted Zones / Habs
                  </p>
                  <p className="mt-1 text-3xl font-light tracking-tight text-white">
                    <CountUpValue value={result.impactedZones.length} /> /{' '}
                    <CountUpValue value={result.impactedHabitationsCount} />
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/70">Inside {radiusKm}km radius</p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <p className="text-[11px] uppercase tracking-wider text-white/70">
                    Shelter Capacity Gap
                  </p>
                  <p className="mt-1 text-3xl font-light tracking-tight text-white">
                    {result.shelterCapacityGap > 0 ? (
                      <>
                        -<CountUpValue value={result.shelterCapacityGap} compact />
                      </>
                    ) : (
                      'Sufficient'
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/70">
                    {result.sheltersNeeded} shelters needed
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <p className="text-[11px] uppercase tracking-wider text-white/70">
                    Asset Requirement
                  </p>
                  <p className="mt-1 text-base font-semibold text-white">
                    {result.resourceGap.busesNeeded} Buses · {result.resourceGap.helicoptersNeeded}{' '}
                    Helis
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/70">
                    {result.resourceGap.boatsNeeded} Boats · {result.resourceGap.medicalTeamsNeeded}{' '}
                    Med Teams
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {result && result.impactedZones.length === 0 && (
            <EmptyState
              title="No hazard zones within impact radius"
              description="Increase impact radius or click closer to a monitored district to view projected zone risks."
            />
          )}

          {result && result.impactedZones.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Projected Zone Impact</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {result.impactedZones.map((iz) => (
                  <div
                    key={iz.zoneId}
                    className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-white">{iz.name}</p>
                      <p className="text-white/70">
                        {iz.distanceKm} km from epicenter · Pop {formatIndianNumber(iz.population)}
                      </p>
                    </div>
                    <RiskBadge level={iz.projectedLevel} score={iz.projectedRiskScore} />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
