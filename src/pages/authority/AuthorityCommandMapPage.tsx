import { useEffect, useMemo, useState } from 'react';
import { Compass, FilterX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_HAZARD_TYPES, HAZARDS } from '@/config/hazards';
import { AUTHORITY_REGIONS, AUTHORITY_REGION_KEYS } from '@/config/regions';
import { useAlerts } from '@/hooks/useAlerts';
import { useEvacuationPlan } from '@/hooks/useEvacuationPlan';
import { useDensityPoints, useResources } from '@/hooks/useOperations';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { useAppStore } from '@/store/useAppStore';
import { formatCompactIndian, formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { ErrorState, Loader } from '@/components/common/States';
import { KpiHeader } from '@/components/dashboard/KpiHeader';
import { ZoneDetailDrawer } from '@/components/dashboard/ZoneDetailDrawer';
import { BaseMap } from '@/components/map/BaseMap';
import { DensityHeatLayer } from '@/components/map/DensityHeatLayer';
import { HazardZoneLayer } from '@/components/map/HazardZoneLayer';
import { LayerToggle, LegendPanel } from '@/components/map/MapControls';
import { ResourceMarkers } from '@/components/map/ResourceMarkers';
import { RouteLayer } from '@/components/map/RouteLayer';
import { ShelterMarkers } from '@/components/map/ShelterMarkers';

export function AuthorityCommandMapPage() {
  const { t } = useTranslation();
  const selectedRegion = useAppStore((s) => s.selectedRegion);
  const setSelectedRegion = useAppStore((s) => s.setSelectedRegion);
  const selectedHazardFilters = useAppStore((s) => s.selectedHazardFilters);
  const toggleHazardFilter = useAppStore((s) => s.toggleHazardFilter);
  const clearHazardFilters = useAppStore((s) => s.clearHazardFilters);
  const selectedZoneId = useAppStore((s) => s.selectedZoneId);
  const setSelectedZoneId = useAppStore((s) => s.setSelectedZoneId);
  const layerVisibility = useAppStore((s) => s.layerVisibility);

  const [viewport, setViewport] = useState<{ center: [number, number]; zoom: number }>(() => {
    const meta = AUTHORITY_REGIONS[selectedRegion];
    return { center: meta.center, zoom: meta.zoom };
  });

  useEffect(() => {
    const meta = AUTHORITY_REGIONS[selectedRegion];
    setViewport({ center: meta.center, zoom: meta.zoom });
  }, [selectedRegion]);

  const zonesQuery = useZones(
    selectedHazardFilters.length > 0 ? { hazards: selectedHazardFilters } : undefined,
  );
  const allZonesQuery = useZones();
  const sheltersQuery = useShelters();
  const resourcesQuery = useResources();
  const alertsQuery = useAlerts();
  const densityQuery = useDensityPoints();

  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const allZones = useMemo(() => allZonesQuery.data ?? [], [allZonesQuery.data]);
  const shelters = useMemo(() => sheltersQuery.data ?? [], [sheltersQuery.data]);
  const resources = useMemo(() => resourcesQuery.data ?? [], [resourcesQuery.data]);
  const alerts = useMemo(() => alertsQuery.data ?? [], [alertsQuery.data]);
  const densityPoints = useMemo(() => densityQuery.data ?? [], [densityQuery.data]);

  const selectedZone = useMemo(
    () => allZones.find((z) => z.id === selectedZoneId) ?? null,
    [allZones, selectedZoneId],
  );

  const evacRouteZoneId = selectedZone?.id ?? 'Z-KER-01';
  const evacQuery = useEvacuationPlan(evacRouteZoneId, ['land', 'water', 'air']);

  // Most severe active hazard & advisory for the atmospheric Hero section
  const heroSevereAlert = useMemo(
    () => alerts.find((a) => a.severity === 'severe') ?? alerts[0] ?? null,
    [alerts],
  );
  const topRedZone = useMemo(
    () => allZones.find((z) => z.riskLevel === 'severe') ?? allZones[0] ?? null,
    [allZones],
  );
  const redZonePeopleTotal = useMemo(
    () =>
      allZones.filter((z) => z.riskLevel === 'severe').reduce((sum, z) => sum + z.population, 0),
    [allZones],
  );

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

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left Main Command Workspace: Atmospheric Hero + Filters + Glass Map */}
      <div className="space-y-4 xl:col-span-9">
        {/* Atmospheric Severe Hazard Hero Banner */}
        <section className="rounded-3xl border border-white/20 bg-white/10 p-5 text-white backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.3)] sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {heroSevereAlert && <HazardIcon type={heroSevereAlert.hazard} size="md" />}
                <span className="text-xs font-semibold uppercase tracking-widest text-white/75">
                  Active Severe Hazard · {heroSevereAlert?.source ?? 'NDMA'}
                </span>
                {topRedZone && (
                  <RiskBadge level={topRedZone.riskLevel} score={topRedZone.compositeRiskScore} />
                )}
              </div>
              <h2 className="text-2xl font-light tracking-tight text-white sm:text-3xl">
                {heroSevereAlert?.title ?? 'Multi-Hazard Red-Zone Emergency Watch'}
              </h2>
              <p className="max-w-3xl text-sm text-white/80">
                {heroSevereAlert?.message ??
                  'Monitoring red-zone habitations, carrying capacities, and multimodal evacuation readiness.'}
              </p>
            </div>

            <div className="shrink-0 rounded-3xl border border-white/20 bg-white/10 px-5 py-3.5 text-left backdrop-blur-md lg:text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/70">
                {t('kpi.peopleInRedZones')}
              </p>
              <p
                className="mt-0.5 text-4xl font-extralight tracking-tight text-white sm:text-5xl"
                title={formatIndianNumber(redZonePeopleTotal)}
              >
                {formatCompactIndian(redZonePeopleTotal)}
              </p>
              <p className="mt-0.5 text-xs text-white/70">
                {formatIndianNumber(redZonePeopleTotal)} residents ·{' '}
                {allZones.filter((z) => z.riskLevel === 'severe').length} active red zones
              </p>
            </div>
          </div>
        </section>

        {/* Region Presets + Hazard Filter Chips */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-white/75">
              <Compass className="h-3.5 w-3.5" />
              Focus:
            </span>
            {AUTHORITY_REGION_KEYS.map((key) => {
              const preset = AUTHORITY_REGIONS[key];
              const isSelected = selectedRegion === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedRegion(key);
                    setViewport({ center: preset.center, zoom: preset.zoom });
                  }}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    isSelected
                      ? 'border-white bg-white text-slate-950 shadow-sm'
                      : 'border-white/20 bg-white/10 text-white/85 hover:bg-white/20',
                  )}
                >
                  {preset.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={clearHazardFilters}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                selectedHazardFilters.length === 0
                  ? 'border-white bg-white text-slate-950 shadow-sm'
                  : 'border-white/20 bg-white/10 text-white/85 hover:bg-white/20',
              )}
            >
              {selectedHazardFilters.length > 0 && <FilterX className="h-3 w-3" />}
              {t('map.allHazards')}
            </button>
            {ALL_HAZARD_TYPES.map((hz) => {
              const meta = HAZARDS[hz];
              const Icon = meta.icon;
              const active = selectedHazardFilters.includes(hz);
              return (
                <button
                  key={hz}
                  type="button"
                  onClick={() => toggleHazardFilter(hz)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-white bg-white text-slate-950 shadow-sm'
                      : 'border-white/20 bg-white/10 text-white/90 hover:bg-white/20',
                  )}
                >
                  <span
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white"
                    style={{ backgroundColor: meta.color }}
                  >
                    <Icon className="h-2.5 w-2.5" />
                  </span>
                  {t(meta.labelKey)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Command Map + Floating Glass Overlays */}
        <div className="relative">
          <BaseMap
            center={viewport.center}
            zoom={viewport.zoom}
            className="h-[520px] lg:h-[600px]"
            isEmpty={zones.length === 0 && !zonesQuery.isLoading && !zonesQuery.isError}
            emptyMessage="No hazard zones match active filters"
            emptyActionLabel={selectedHazardFilters.length > 0 ? 'Clear Hazard Filters' : undefined}
            onEmptyAction={selectedHazardFilters.length > 0 ? clearHazardFilters : undefined}
          >
            <HazardZoneLayer
              zones={zones}
              showPolygons={layerVisibility.zones}
              showIcons={layerVisibility.hazardIcons}
              selectedZoneId={selectedZoneId}
              onSelectZone={(id) => {
                setSelectedZoneId(id);
                const z = allZones.find((item) => item.id === id);
                if (z) setViewport({ center: z.center, zoom: 11 });
              }}
              isLoading={zonesQuery.isLoading}
            />
            <DensityHeatLayer
              points={densityPoints}
              visible={layerVisibility.heatmap}
              isLoading={densityQuery.isLoading}
              isError={densityQuery.isError}
              errorMessage={densityQuery.error?.message}
              onRetry={() => densityQuery.refetch()}
              emptyMessage={
                layerVisibility.heatmap && densityPoints.length === 0
                  ? 'No population density points available'
                  : undefined
              }
            />
            <ShelterMarkers
              shelters={shelters}
              visible={layerVisibility.shelters}
              isLoading={sheltersQuery.isLoading}
              emptyMessage={
                layerVisibility.shelters && shelters.length === 0
                  ? 'No shelters returned'
                  : undefined
              }
            />
            <ResourceMarkers
              resources={resources}
              visible={layerVisibility.resources}
              isLoading={resourcesQuery.isLoading}
              isError={resourcesQuery.isError}
              errorMessage={resourcesQuery.error?.message}
              onRetry={() => resourcesQuery.refetch()}
              emptyMessage={
                layerVisibility.resources && resources.length === 0
                  ? 'No response assets available'
                  : undefined
              }
            />
            <RouteLayer
              routes={evacQuery.data?.routes ?? []}
              visible={layerVisibility.routes}
              isLoading={evacQuery.isLoading}
              isError={evacQuery.isError}
              errorMessage={evacQuery.error?.message}
              onRetry={() => evacQuery.refetch()}
            />
          </BaseMap>

          {/* Overlay Controls */}
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:pointer-events-none xl:absolute xl:bottom-4 xl:left-4 xl:right-4 xl:z-[450] xl:mt-0 xl:flex xl:items-end xl:justify-between">
            <div className="xl:pointer-events-auto xl:w-64">
              <LayerToggle />
            </div>
            <div className="xl:pointer-events-auto xl:w-64">
              <LegendPanel />
            </div>
          </div>

          <p className="mt-2 px-1 text-xs text-white/70">{t('map.clickZoneHint')}</p>
        </div>
      </div>

      {/* Right Column: Zone Details (if selected) + Vertical Glass KPI Stat Stack */}
      <div className="space-y-4 xl:col-span-3">
        {selectedZone && (
          <ZoneDetailDrawer zone={selectedZone} onClose={() => setSelectedZoneId(null)} />
        )}
        <KpiHeader
          zones={allZones}
          shelters={shelters}
          resources={resources}
          alerts={alerts}
          layout="vertical"
        />
      </div>
    </div>
  );
}
