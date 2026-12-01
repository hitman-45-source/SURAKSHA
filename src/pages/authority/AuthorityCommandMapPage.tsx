import { useCallback, useEffect, useMemo, useState } from 'react';
import { Compass, FilterX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MODE_DEFAULTS } from '@/algorithms/evacuationTime';
import { haversineKm } from '@/algorithms/haversine';
import { ALL_HAZARD_TYPES, HAZARDS } from '@/config/hazards';
import { USE_MOCK } from '@/config/env';
import {
  AUTHORITY_REGIONS,
  AUTHORITY_REGION_KEYS,
  getBackendDistrictId,
  isAuthorityRegionKey,
  matchesAuthorityRegion,
} from '@/config/regions';
import { useAlerts } from '@/hooks/useAlerts';
import { useEvacuationPlan } from '@/hooks/useEvacuationPlan';
import { useDensityPoints, useHabitations, useResources } from '@/hooks/useOperations';
import {
  type RegionSelection,
  useDistrictBoundaries,
  useRegionSummary,
  useStateBoundaries,
} from '@/hooks/useRegions';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { getRoutes } from '@/services/evacuationService';
import { buildRegionSearchIndex, buildSummaryFromZone } from '@/services/regionService';
import { useAppStore } from '@/store/useAppStore';
import type { RegionSearchItem, Route, Shelter } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { CountUpValue } from '@/components/common/CountUpValue';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { ErrorState, Loader } from '@/components/common/States';
import { KpiHeader } from '@/components/dashboard/KpiHeader';
import { ZoneDetailDrawer } from '@/components/dashboard/ZoneDetailDrawer';
import { BaseMap } from '@/components/map/BaseMap';
import { DensityHeatLayer } from '@/components/map/DensityHeatLayer';
import { HazardZoneLayer } from '@/components/map/HazardZoneLayer';
import { IndiaBoundariesLayer } from '@/components/map/IndiaBoundariesLayer';
import { LayerToggle, LegendPanel } from '@/components/map/MapControls';
import { RegionSearchBox } from '@/components/map/RegionSearchBox';
import { ResourceMarkers } from '@/components/map/ResourceMarkers';
import { RouteLayer } from '@/components/map/RouteLayer';
import { ShelterMarkers } from '@/components/map/ShelterMarkers';
import { VillageDotsLayer } from '@/components/map/VillageDotsLayer';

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

  const [regionSelection, setRegionSelection] = useState<RegionSelection>(null);
  const [customRoute, setCustomRoute] = useState<Route | null>(null);
  const [activeRouteShelterId, setActiveRouteShelterId] = useState<string | null>(null);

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
  const habitationsQuery = useHabitations();
  const districtsGeoQuery = useDistrictBoundaries();
  const statesGeoQuery = useStateBoundaries();
  const regionSummaryQuery = useRegionSummary(regionSelection);

  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const allZones = useMemo(() => allZonesQuery.data ?? [], [allZonesQuery.data]);
  const shelters = useMemo(() => sheltersQuery.data ?? [], [sheltersQuery.data]);
  const resources = useMemo(() => resourcesQuery.data ?? [], [resourcesQuery.data]);
  const alerts = useMemo(() => alertsQuery.data ?? [], [alertsQuery.data]);
  const densityPoints = useMemo(() => densityQuery.data ?? [], [densityQuery.data]);
  const habitations = useMemo(() => habitationsQuery.data ?? [], [habitationsQuery.data]);

  const selectedZone = useMemo(
    () => allZones.find((z) => z.id === selectedZoneId) ?? null,
    [allZones, selectedZoneId],
  );

  const zoneSummary = useMemo(
    () => (selectedZone ? buildSummaryFromZone(selectedZone, districtsGeoQuery.data) : null),
    [selectedZone, districtsGeoQuery.data],
  );

  const activeSummary = regionSelection ? (regionSummaryQuery.data ?? null) : zoneSummary;
  const searchItems = useMemo(
    () => buildRegionSearchIndex(districtsGeoQuery.data, allZones, habitations),
    [districtsGeoQuery.data, allZones, habitations],
  );

  const evacRouteZoneId = useMemo(() => {
    if (selectedZone?.id && allZones.some((z) => z.id === selectedZone.id)) {
      return selectedZone.id;
    }
    if (
      regionSummaryQuery.data?.zoneId &&
      allZones.some((z) => z.id === regionSummaryQuery.data?.zoneId)
    ) {
      return regionSummaryQuery.data.zoneId;
    }
    if (selectedRegion && selectedRegion !== 'ALL' && selectedRegion.toLowerCase() !== 'all') {
      const canonical = getBackendDistrictId(selectedRegion);
      const matched = allZones.find(
        (z) => z.id === canonical || matchesAuthorityRegion(z, selectedRegion),
      );
      if (matched) return matched.id;
    }
    if (allZones.length > 0) {
      return [...allZones].sort(
        (a, b) => (b.compositeRiskScore || 0) - (a.compositeRiskScore || 0),
      )[0].id;
    }
    return null;
  }, [selectedZone, regionSummaryQuery.data?.zoneId, allZones, selectedRegion]);
  const evacQuery = useEvacuationPlan(evacRouteZoneId, ['land', 'water', 'air']);

  const displayedRoutes = useMemo(() => {
    const planRoutes = evacQuery.data?.routes ?? [];
    return customRoute ? [customRoute, ...planRoutes] : planRoutes;
  }, [customRoute, evacQuery.data?.routes]);

  const selectedDistrictZone = useMemo(
    () => allZones.find((z) => matchesAuthorityRegion(z, selectedRegion)) ?? null,
    [allZones, selectedRegion],
  );

  const heroSevereAlert = useMemo(() => {
    const matching = alerts.filter((a) => {
      if (!USE_MOCK) {
        if (
          a.id.startsWith('ALT-LIVE-') ||
          a.id.startsWith('ALT-00') ||
          a.title.toLowerCase().includes('jiadhal')
        ) {
          return false;
        }
      }
      if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
        return true;
      }
      const canonical = getBackendDistrictId(selectedRegion);
      const meta = isAuthorityRegionKey(selectedRegion)
        ? AUTHORITY_REGIONS[selectedRegion]
        : isAuthorityRegionKey(canonical)
          ? AUTHORITY_REGIONS[canonical]
          : undefined;
      const inAffected = a.affectedZoneIds?.some((id) => getBackendDistrictId(id) === canonical);
      const inTitleOrMsg = meta?.districtName
        ? a.title.toLowerCase().includes(meta.districtName.toLowerCase()) ||
          a.message?.toLowerCase().includes(meta.districtName.toLowerCase())
        : false;
      return Boolean(inAffected || inTitleOrMsg);
    });
    return (
      matching.find((a) => a.severity === 'severe') ??
      matching.find((a) => a.severity === 'high') ??
      matching.find((a) => a.severity === 'moderate') ??
      matching.find((a) => a.severity === 'low') ??
      null
    );
  }, [alerts, selectedRegion]);

  const rain24h = selectedDistrictZone?.rain24hMm ?? 0;
  const hasSevereOrHigh = Boolean(
    heroSevereAlert &&
      (heroSevereAlert.severity === 'severe' || heroSevereAlert.severity === 'high'),
  );

  const heroTitle = heroSevereAlert
    ? heroSevereAlert.title
    : (!USE_MOCK ? 'No active alerts' : 'No active severe hazard');

  const rainText = rain24h === 0 ? '0 mm (last 24h)' : `${rain24h.toFixed(1)} mm`;
  const heroMessage = heroSevereAlert
    ? heroSevereAlert.message
    : `Current 24h rainfall is ${rainText}. Monitored drainage basins and terrain slope cells remain within normal baseline thresholds.`;

  const topRedZone = useMemo(() => {
    const list = selectedDistrictZone ? [selectedDistrictZone] : allZones;
    return (
      list.find((z) => z.riskLevel === 'severe') ??
      list.find((z) => z.riskLevel === 'high') ??
      list[0] ??
      null
    );
  }, [selectedDistrictZone, allZones]);

  const { redZonePeopleTotal, activeRedUnitsCount, populationUnavailable } = useMemo(() => {
    const canonical = getBackendDistrictId(selectedRegion);
    const relevantHabs = habitations.filter((h) => {
      if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
        return true;
      }
      return (
        getBackendDistrictId(h.zoneId) === canonical ||
        matchesAuthorityRegion({ zoneId: h.zoneId }, selectedRegion)
      );
    });

    if (relevantHabs.length > 0) {
      const riskCells = relevantHabs.filter(
        (h) => h.riskLevel === 'severe' || h.riskLevel === 'high',
      );
      const totalPop = riskCells.reduce((sum, h) => sum + (h.population || 0), 0);
      const hasPopData = riskCells.some((h) => typeof h.population === 'number' && h.population > 0);

      return {
        redZonePeopleTotal: totalPop,
        activeRedUnitsCount: riskCells.length,
        populationUnavailable: riskCells.length > 0 && !hasPopData,
      };
    }

    const relevantZones = allZones.filter((z) => {
      if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
        return true;
      }
      return matchesAuthorityRegion(z, selectedRegion);
    });
    const severeZones = relevantZones.filter(
      (z) => z.riskLevel === 'severe' || z.riskLevel === 'high',
    );
    const totalPop = severeZones.reduce((sum, z) => sum + (z.population || 0), 0);
    const hasPopData = severeZones.some((z) => typeof z.population === 'number' && z.population > 0);

    return {
      redZonePeopleTotal: totalPop,
      activeRedUnitsCount: severeZones.length,
      populationUnavailable: severeZones.length > 0 && !hasPopData,
    };
  }, [habitations, allZones, selectedRegion]);

  const filteredZonesForRegion = useMemo(() => {
    if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
      return allZones;
    }
    return allZones.filter((z) => matchesAuthorityRegion(z, selectedRegion));
  }, [allZones, selectedRegion]);

  const filteredSheltersForRegion = useMemo(() => {
    if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
      return shelters;
    }
    return shelters.filter((s) => matchesAuthorityRegion(s, selectedRegion));
  }, [shelters, selectedRegion]);

  const filteredResourcesForRegion = useMemo(() => {
    if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
      return resources;
    }
    return resources.filter((r) => matchesAuthorityRegion(r, selectedRegion));
  }, [resources, selectedRegion]);

  const filteredAlertsForRegion = useMemo(() => {
    if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
      return alerts;
    }
    const canonical = getBackendDistrictId(selectedRegion);
    return alerts.filter(
      (a) =>
        a.affectedZoneIds?.some((id) => getBackendDistrictId(id) === canonical) ||
        matchesAuthorityRegion({ district: a.title, zoneId: a.id }, selectedRegion),
    );
  }, [alerts, selectedRegion]);

  const filteredHabitationsForRegion = useMemo(() => {
    if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
      return habitations;
    }
    const canonical = getBackendDistrictId(selectedRegion);
    return habitations.filter((h) => getBackendDistrictId(h.zoneId) === canonical);
  }, [habitations, selectedRegion]);

  const handleSelectDistrict = useCallback(
    (districtId: string, center?: [number, number]) => {
      setSelectedZoneId(null);
      setCustomRoute(null);
      setActiveRouteShelterId(null);
      setRegionSelection({ kind: 'district', id: districtId });
      if (center) {
        setViewport({ center, zoom: 9 });
      } else {
        const canonical = getBackendDistrictId(districtId);
        const feat = districtsGeoQuery.data?.features.find(
          (f) => getBackendDistrictId(f.properties.district, f.properties.id) === canonical,
        );
        if (feat?.properties.center) {
          setViewport({ center: feat.properties.center, zoom: 9 });
        }
      }
    },
    [setSelectedZoneId, districtsGeoQuery.data],
  );

  const handleSelectVillage = useCallback(
    (villageId: string, center?: [number, number]) => {
      setSelectedZoneId(null);
      setCustomRoute(null);
      setActiveRouteShelterId(null);
      setRegionSelection({ kind: 'village', id: villageId });
      if (center) {
        setViewport({ center, zoom: 12 });
      } else {
        const hab = habitations.find((h) => h.id === villageId);
        if (hab) {
          setViewport({ center: [hab.lat, hab.lng], zoom: 12 });
        }
      }
    },
    [setSelectedZoneId, habitations],
  );

  const handleSelectSearch = useCallback(
    (item: RegionSearchItem) => {
      setCustomRoute(null);
      setActiveRouteShelterId(null);
      if (item.kind === 'district') {
        setSelectedZoneId(null);
        setRegionSelection({ kind: 'district', id: item.id });
        setViewport({ center: item.center, zoom: 8 });
      } else if (item.kind === 'village') {
        setSelectedZoneId(null);
        setRegionSelection({ kind: 'village', id: item.id });
        setViewport({ center: item.center, zoom: 12 });
      } else {
        setRegionSelection(null);
        setSelectedZoneId(item.id);
        setViewport({ center: item.center, zoom: 11 });
      }
    },
    [setSelectedZoneId],
  );

  const handleShowRouteToShelter = useCallback(
    async (origin: [number, number], shelter: Shelter) => {
      setActiveRouteShelterId(shelter.id);
      if (shelter.id.startsWith('EST-SH-')) {
        const dist = Math.max(1.5, haversineKm(origin[0], origin[1], shelter.lat, shelter.lng));
        const def = MODE_DEFAULTS.land;
        const midLat = Number(((origin[0] + shelter.lat) / 2 + 0.008).toFixed(5));
        const midLng = Number(((origin[1] + shelter.lng) / 2 - 0.008).toFixed(5));
        setCustomRoute({
          mode: 'land',
          path: [origin, [midLat, midLng], [shelter.lat, shelter.lng]],
          distanceKm: dist,
          etaMinutes: Math.max(5, Math.round((dist / def.speedKmph) * 60)),
          capacityPerTrip: def.capacityPerTrip,
          vehiclesNeeded: 2,
          tripsNeeded: 1,
          totalTimeMinutes: Math.max(5, Math.round((dist / def.speedKmph) * 60)),
          vehicleType: def.vehicleType,
          riskNotes: `Evacuation route to ${shelter.name}`,
        });
      } else {
        const route = await getRoutes(origin, shelter.id, 'land');
        setCustomRoute(route);
      }
      setViewport({
        center: [
          Number(((origin[0] + shelter.lat) / 2).toFixed(4)),
          Number(((origin[1] + shelter.lng) / 2).toFixed(4)),
        ],
        zoom: 11,
      });
    },
    [],
  );

  const handleCloseDrawer = useCallback(() => {
    setRegionSelection(null);
    setSelectedZoneId(null);
    setCustomRoute(null);
    setActiveRouteShelterId(null);
  }, [setSelectedZoneId]);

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

  const showDrawer = Boolean(regionSelection || selectedZone);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      {/* Left Main Command Workspace: Atmospheric Hero + Search/Filters + Glass Map */}
      <div className="print-hide-when-drawer space-y-4 xl:col-span-9">
        {/* Atmospheric Severe Hazard Hero Banner */}
        <section className="rounded-3xl border border-white/20 bg-white/10 p-5 text-white backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.3)] sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {heroSevereAlert && <HazardIcon type={heroSevereAlert.hazard} size="md" />}
                <span className="text-xs font-semibold uppercase tracking-widest text-white/75">
                  {hasSevereOrHigh
                    ? `Active ${heroSevereAlert?.severity === 'severe' ? 'Severe' : 'High'} Hazard · ${heroSevereAlert?.source ?? 'NDMA'}`
                    : 'Hazard Status · Live Weather Telemetry'}
                </span>
                {topRedZone && (
                  <RiskBadge level={topRedZone.riskLevel} score={topRedZone.compositeRiskScore} />
                )}
              </div>
              <h2 className="text-2xl font-light tracking-tight text-white sm:text-3xl">
                {heroTitle}
              </h2>
              <p className="max-w-3xl text-sm text-white/80">
                {heroMessage}
              </p>
            </div>

            <div className="shrink-0 rounded-3xl border border-white/20 bg-white/10 px-5 py-3.5 text-left backdrop-blur-md lg:text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-white/70">
                {t('kpi.peopleInRedZones')}
              </p>
              <div
                className="mt-0.5 text-4xl font-extralight tracking-tight text-white sm:text-5xl"
                title={
                  populationUnavailable
                    ? 'Population unavailable'
                    : formatIndianNumber(redZonePeopleTotal)
                }
              >
                {populationUnavailable ? (
                  <span className="text-2xl font-light text-white/70">N/A (no data)</span>
                ) : (
                  <CountUpValue value={redZonePeopleTotal} compact />
                )}
              </div>
              <p className="mt-0.5 text-xs text-white/70">
                {populationUnavailable
                  ? `${activeRedUnitsCount} active risk cells · No pop data`
                  : `${formatIndianNumber(redZonePeopleTotal)} residents · ${activeRedUnitsCount} active risk cells`}
              </p>
            </div>
          </div>
        </section>

        {/* Region Search + Presets + Hazard Filter Chips */}
        <div className="space-y-2.5 rounded-3xl border border-white/20 bg-white/10 p-3.5 backdrop-blur-xl">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <RegionSearchBox items={searchItems} onSelect={handleSelectSearch} />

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
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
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
            isEmpty={
              zones.length === 0 &&
              selectedHazardFilters.length > 0 &&
              !zonesQuery.isLoading &&
              !zonesQuery.isError
            }
            emptyMessage="No hazard zones match active filters"
            emptyActionLabel={selectedHazardFilters.length > 0 ? 'Clear Hazard Filters' : undefined}
            onEmptyAction={selectedHazardFilters.length > 0 ? clearHazardFilters : undefined}
          >
            <IndiaBoundariesLayer
              statesData={statesGeoQuery.data}
              districtsData={districtsGeoQuery.data}
              zones={allZones}
              showStates={layerVisibility.states}
              showDistricts={layerVisibility.districts}
              selectedDistrictId={regionSelection?.kind === 'district' ? regionSelection.id : null}
              onSelectDistrict={handleSelectDistrict}
              isLoading={districtsGeoQuery.isLoading || statesGeoQuery.isLoading}
              isError={districtsGeoQuery.isError}
              errorMessage={districtsGeoQuery.error?.message}
              onRetry={() => districtsGeoQuery.refetch()}
            />
            <HazardZoneLayer
              zones={zones}
              showPolygons={layerVisibility.zones}
              showIcons={layerVisibility.hazardIcons}
              selectedZoneId={selectedZoneId}
              onSelectZone={(id) => {
                setRegionSelection(null);
                setCustomRoute(null);
                setActiveRouteShelterId(null);
                setSelectedZoneId(id);
                const z = allZones.find((item) => item.id === id);
                if (z) setViewport({ center: z.center, zoom: 11 });
              }}
              isLoading={zonesQuery.isLoading}
            />
            <VillageDotsLayer
              habitations={habitations}
              zones={allZones}
              visible={layerVisibility.villages}
              selectedVillageId={regionSelection?.kind === 'village' ? regionSelection.id : null}
              onSelectVillage={handleSelectVillage}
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
              routes={displayedRoutes}
              visible={layerVisibility.routes || Boolean(customRoute)}
              isLoading={evacQuery.isLoading && !customRoute}
              isError={evacQuery.isError && !customRoute}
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

          <p className="mt-2 px-1 text-xs text-white/70">
            Click any Indian district, focus zone, or village dot (zoom ≥ 10) for multi-tab
            intelligence, shelters, resources &amp; carrying capacity.
          </p>
        </div>
      </div>

      {/* Right Column: District / Village / Zone Detail Panel + Vertical Glass KPI Stack */}
      <div className="space-y-4 xl:col-span-3">
        {showDrawer && (
          <ZoneDetailDrawer
            summary={activeSummary}
            isLoading={Boolean(regionSelection) && regionSummaryQuery.isLoading}
            isError={Boolean(regionSelection) && regionSummaryQuery.isError}
            errorMessage={regionSummaryQuery.error?.message}
            onRetry={() => regionSummaryQuery.refetch()}
            onClose={handleCloseDrawer}
            onZoomTo={(center, zoom) => setViewport({ center, zoom })}
            onShowRouteToShelter={handleShowRouteToShelter}
            activeRouteShelterId={activeRouteShelterId}
          />
        )}
        <div className="print-hide-when-drawer">
          <KpiHeader
            zones={filteredZonesForRegion}
            shelters={filteredSheltersForRegion}
            resources={filteredResourcesForRegion}
            alerts={filteredAlertsForRegion}
            habitations={filteredHabitationsForRegion}
            layout="vertical"
          />
        </div>
      </div>
    </div>
  );
}
