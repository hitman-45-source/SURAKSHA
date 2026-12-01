import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, MapPin, ShieldCheck, X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { buildAllocationRoutePath, selectModeWithinRange } from '@/algorithms/allocation';
import { MODE_DEFAULTS } from '@/algorithms/evacuationTime';
import { haversineKm } from '@/algorithms/haversine';
import {
  AUTHORITY_REGIONS,
  AUTHORITY_REGION_KEYS,
  matchesAuthorityRegion,
  type AuthorityRegionKey,
} from '@/config/regions';
import { TRANSPORT_COLORS } from '@/config/transportColors';
import { useHabitations } from '@/hooks/useOperations';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { runAllocation } from '@/services/allocationService';
import { createRehabGroup } from '@/services/rehabilitationService';
import { useAppStore } from '@/store/useAppStore';
import type { Allocation, Shelter } from '@/types';
import { formatCompactIndian, formatIndianAxisTick, formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { ComputeButton } from '@/components/common/ComputeButton';
import { CountUpValue } from '@/components/common/CountUpValue';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { BaseMap } from '@/components/map/BaseMap';
import { HazardZoneLayer } from '@/components/map/HazardZoneLayer';
import { AllocationLinesLayer } from '@/components/map/RouteLayer';
import { ShelterMarkers, type ShelterProjectedStat } from '@/components/map/ShelterMarkers';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/controls';

interface ToastMessage {
  type: 'success' | 'error';
  text: string;
}

export function AuthorityAllocationPage() {
  const { t } = useTranslation();
  const shouldReduceMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const selectedRegion = useAppStore((s) => s.selectedRegion);
  const setSelectedRegion = useAppStore((s) => s.setSelectedRegion);
  const zonesQuery = useZones();
  const sheltersQuery = useShelters();
  const habsQuery = useHabitations();

  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [allocSuccessFlash, setAllocSuccessFlash] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const successTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
    };
  }, []);

  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const shelters = useMemo(() => sheltersQuery.data ?? [], [sheltersQuery.data]);
  const habitations = useMemo(() => habsQuery.data ?? [], [habsQuery.data]);

  const regionMeta = AUTHORITY_REGIONS[selectedRegion];

  // Filter zones, habitations, and shelters strictly by selectedRegion
  const regionZones = useMemo(
    () =>
      zones.filter(
        (z) =>
          matchesAuthorityRegion(z, selectedRegion) &&
          (z.riskLevel === 'severe' || z.riskLevel === 'high'),
      ),
    [zones, selectedRegion],
  );

  const regionZoneIds = useMemo(() => regionZones.map((z) => z.id), [regionZones]);
  const regionZoneIdSet = useMemo(() => new Set(regionZoneIds), [regionZoneIds]);

  const regionHabitations = useMemo(
    () => habitations.filter((h) => regionZoneIdSet.has(h.zoneId)),
    [habitations, regionZoneIdSet],
  );

  const regionShelters = useMemo(
    () => shelters.filter((s) => matchesAuthorityRegion(s, selectedRegion)),
    [shelters, selectedRegion],
  );

  const regionShelterIdSet = useMemo(
    () => new Set(regionShelters.map((s) => s.id)),
    [regionShelters],
  );

  // Guard allocations to strictly match active region habitations & shelters
  const regionAllocations = useMemo(
    () =>
      allocations.filter(
        (a) => (!a.zoneId || regionZoneIdSet.has(a.zoneId)) && regionShelterIdSet.has(a.shelterId),
      ),
    [allocations, regionZoneIdSet, regionShelterIdSet],
  );

  const showToast = useCallback((next: ToastMessage) => {
    setToast(next);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Execute async allocation with guaranteed try/finally loading reset
  const executeAllocation = useCallback(
    async (zoneIds: string[], notifySuccess: boolean) => {
      if (zoneIds.length === 0) {
        setAllocations([]);
        setIsRunning(false);
        return;
      }
      setIsRunning(true);
      try {
        const result = await runAllocation(zoneIds);
        setAllocations(result);
        if (notifySuccess) {
          const totalPax = result.reduce((s, a) => s + a.people, 0);
          let loggedMsg = '';
          if (result.length > 0) {
            const topAlloc = result[0];
            const matchingZone = zones.find((z) => z.id === topAlloc.zoneId);
            const matchingShelter = shelters.find((s) => s.id === topAlloc.shelterId);
            try {
              await createRehabGroup({
                communityName: topAlloc.habitationName ?? `${matchingZone?.name ?? 'Sector'} Evacuee Group`,
                zoneId: topAlloc.zoneId ?? matchingZone?.id ?? 'all',
                district: matchingZone?.district ?? matchingShelter?.district ?? 'District',
                state: matchingZone?.state ?? matchingShelter?.state ?? 'India',
                peopleCount: topAlloc.people,
                shelterId: topAlloc.shelterId,
                shelterName: topAlloc.shelterName,
                stage: 'evacuated',
                needs: ['food', 'water', 'medicine'],
                notes: `Logged automatically from Shelter Allocation (${topAlloc.mode.toUpperCase()})`,
              });
              await queryClient.invalidateQueries({ queryKey: ['rehabilitation'] });
              loggedMsg = ' & logged to Relief & Rehab';
            } catch {
              // Non-blocking: allocation still succeeds if rehab log endpoint is busy
            }
          }
          setAllocSuccessFlash(true);
          if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
          successTimerRef.current = window.setTimeout(() => setAllocSuccessFlash(false), 2200);
          showToast({
            type: 'success',
            text: `Allocation complete: ${result.length} groups (${formatIndianNumber(totalPax)} evacuees) assigned${loggedMsg}.`,
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unexpected allocation error';
        showToast({
          type: 'error',
          text: `Allocation failed: ${msg}`,
        });
      } finally {
        setIsRunning(false);
      }
    },
    [showToast, zones, shelters, queryClient],
  );

  // Automatically compute fresh allocation whenever selectedRegion (or initial zone load) changes
  useEffect(() => {
    if (zonesQuery.isLoading || sheltersQuery.isLoading || habsQuery.isLoading) return;
    if (regionZoneIds.length === 0) {
      setAllocations([]);
      return;
    }
    let cancelled = false;
    setIsRunning(true);
    runAllocation(regionZoneIds)
      .then((result) => {
        if (!cancelled) setAllocations(result);
      })
      .catch((err) => {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to compute regional allocation';
          showToast({ type: 'error', text: `Allocation failed: ${msg}` });
        }
      })
      .finally(() => {
        if (!cancelled) setIsRunning(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedRegion,
    regionZoneIds,
    zonesQuery.isLoading,
    sheltersQuery.isLoading,
    habsQuery.isLoading,
    showToast,
  ]);

  const handleRunClick = () => {
    void executeAllocation(regionZoneIds, true);
  };

  // Single shared source of truth for map markers, chart, status badge, and table
  const shelterStats = useMemo(() => {
    const addedMap = new Map<string, number>();
    for (const a of regionAllocations) {
      addedMap.set(a.shelterId, (addedMap.get(a.shelterId) ?? 0) + a.people);
    }

    return regionShelters.map((s) => {
      const existingOccupancy = s.currentOccupancy;
      const newlyAllocated = addedMap.get(s.id) ?? 0;
      const projectedOccupancy = existingOccupancy + newlyAllocated;
      const safeCap90 = Math.floor(s.capacity * 0.9);
      const existingPct = Math.round((existingOccupancy / Math.max(1, s.capacity)) * 100);
      const projectedPct = Math.round((projectedOccupancy / Math.max(1, s.capacity)) * 100);
      const isPreExistingOver90 =
        s.status === 'full' ||
        s.status === 'closed' ||
        existingOccupancy / Math.max(1, s.capacity) > 0.9;
      const isOver90 = s.status === 'full' || projectedOccupancy / Math.max(1, s.capacity) > 0.9;

      return {
        shelter: s,
        existingOccupancy,
        newlyAllocated,
        projectedOccupancy,
        safeCap90,
        existingPct,
        projectedPct,
        isPreExistingOver90,
        isOver90,
      };
    });
  }, [regionShelters, regionAllocations]);

  const projectedStatsMap = useMemo(() => {
    const map = new Map<string, ShelterProjectedStat>();
    for (const st of shelterStats) {
      map.set(st.shelter.id, {
        existingOccupancy: st.existingOccupancy,
        newlyAllocated: st.newlyAllocated,
        projectedOccupancy: st.projectedOccupancy,
        projectedPct: st.projectedPct,
        isPreExistingOver90: st.isPreExistingOver90,
        isOver90: st.isOver90,
      });
    }
    return map;
  }, [shelterStats]);

  const sheltersOver90 = useMemo(() => shelterStats.filter((st) => st.isOver90), [shelterStats]);

  const chartData = useMemo(() => {
    const sorted =
      shelterStats.length > 15
        ? [...shelterStats].sort((a, b) => b.projectedPct - a.projectedPct).slice(0, 15)
        : shelterStats;
    return sorted.map((st) => ({
      name: st.shelter.name.split(' ').slice(0, 2).join(' '),
      fullName: st.shelter.name,
      existing: st.existingOccupancy,
      allocated: st.newlyAllocated,
      safeLimit90: st.safeCap90,
      projectedPct: st.projectedPct,
    }));
  }, [shelterStats]);

  const shelterStatById = useMemo(
    () => new Map(shelterStats.map((st) => [st.shelter.id, st])),
    [shelterStats],
  );

  const handleReassign = (groupId: string, newShelterId: string) => {
    const targetShelter: Shelter | undefined = regionShelters.find((s) => s.id === newShelterId);
    if (!targetShelter) return;

    setAllocations((prev) =>
      prev.map((a) => {
        if (a.groupId !== groupId) return a;
        const hab = regionHabitations.find((h) => h.id === a.habitationId);
        const zone = regionZones.find((z) => z.id === a.zoneId);
        const distanceKm = hab
          ? haversineKm(hab.lat, hab.lng, targetShelter.lat, targetShelter.lng)
          : a.distanceKm;
        const feasibleMode =
          zone && hab ? (selectModeWithinRange(zone, targetShelter, distanceKm) ?? a.mode) : a.mode;
        const speed = MODE_DEFAULTS[feasibleMode].speedKmph;

        return {
          ...a,
          shelterId: targetShelter.id,
          shelterName: targetShelter.name,
          distanceKm,
          mode: feasibleMode,
          etaMinutes: Math.max(8, Math.round((distanceKm / speed) * 60 + 10)),
          routePath: hab ? buildAllocationRoutePath(hab, targetShelter, feasibleMode) : a.routePath,
        };
      }),
    );
  };

  if (zonesQuery.isLoading || sheltersQuery.isLoading || habsQuery.isLoading) {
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
  if (habsQuery.isError) {
    return <ErrorState message={habsQuery.error.message} onRetry={() => habsQuery.refetch()} />;
  }

  const totalAllocatedPeople = regionAllocations.reduce((s, a) => s + a.people, 0);
  const totalRegionPop = regionHabitations.reduce((s, h) => s + h.population, 0);
  const unallocatedPeople = Math.max(0, totalRegionPop - totalAllocatedPeople);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-4">
        <Card>
          <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-xl font-light tracking-tight">
                  {t('authority.allocationTitle')}
                </CardTitle>
                <Badge variant="outline" className="font-semibold">
                  <MapPin className="h-3 w-3" />
                  {regionMeta.stateLabel} · {regionMeta.districtsLabel}
                </Badge>
              </div>
              <CardDescription>{t('authority.allocationRules')}</CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select region for allocation"
                value={selectedRegion}
                onChange={(e) => {
                  const nextRegion = e.target.value as AuthorityRegionKey;
                  setSelectedRegion(nextRegion);
                  setAllocations([]);
                }}
                className="h-10 rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white backdrop-blur-md"
              >
                {AUTHORITY_REGION_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key === 'ALL' ? 'All India (High/Severe Zones)' : AUTHORITY_REGIONS[key].label}
                  </option>
                ))}
              </select>
              <ComputeButton
                isComputing={isRunning}
                isSuccess={allocSuccessFlash}
                idleLabel={t('authority.runAllocation')}
                computingLabel="Computing..."
                onClick={handleRunClick}
              />
            </div>
          </CardHeader>

          <CardContent className="flex flex-wrap items-center gap-3 text-xs">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              Groups Allocated:{' '}
              <strong>
                <CountUpValue value={regionAllocations.length} duration={0.45} />
              </strong>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              Total Evacuees Assigned:{' '}
              <strong title={formatIndianNumber(totalAllocatedPeople)}>
                <CountUpValue value={totalAllocatedPeople} compact duration={0.55} />
              </strong>
              <span className="text-white/65" title={formatIndianNumber(totalRegionPop)}>
                {' '}
                / {formatCompactIndian(totalRegionPop)}
              </span>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              Vulnerable-First Groups:{' '}
              <strong>{regionAllocations.filter((a) => a.vulnerableFirst).length}</strong>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 backdrop-blur-md">
              Regional Shelters: <strong>{regionShelters.length}</strong>
            </div>

            {unallocatedPeople > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-400/50 bg-amber-500/25 px-3 py-2 font-semibold text-amber-100">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {formatIndianNumber(unallocatedPeople)} evacuees need additional capacity within
                  range
                </span>
              </div>
            )}

            {sheltersOver90.length === 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-2 text-emerald-100">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                All shelters under 90%
              </div>
            ) : (
              <div
                role="alert"
                className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-400/60 bg-amber-500/25 px-3 py-2 font-semibold text-amber-100"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  Shelters over 90% limit:{' '}
                  {sheltersOver90
                    .map(
                      (st) =>
                        `${st.shelter.name} (${st.projectedPct}%${
                          st.isPreExistingOver90 ? ' – excluded' : ''
                        })`,
                    )
                    .join(', ')}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Map with 1 Line per Habitation -> Assigned Shelter + 3-Mode Legend */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Habitation-to-Shelter Assignment Map ({regionMeta.stateLabel})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <BaseMap
                center={regionMeta.center}
                zoom={regionMeta.zoom}
                className="h-[360px]"
                isEmpty={regionZones.length === 0 && regionShelters.length === 0}
                emptyMessage="No high/severe hazard zones or shelters found in this region"
              >
                <HazardZoneLayer
                  zones={regionZones}
                  showIcons={false}
                  isLoading={zonesQuery.isLoading}
                  isError={zonesQuery.isError}
                  onRetry={() => zonesQuery.refetch()}
                />
                <ShelterMarkers
                  shelters={regionShelters}
                  projectedStats={projectedStatsMap}
                  isLoading={sheltersQuery.isLoading}
                  isError={sheltersQuery.isError}
                  onRetry={() => sheltersQuery.refetch()}
                  emptyMessage={regionShelters.length === 0 ? 'No regional shelters' : undefined}
                />
                <AllocationLinesLayer
                  allocations={regionAllocations}
                  habitations={regionHabitations}
                  shelters={regionShelters}
                  isLoading={isRunning}
                />
              </BaseMap>

              {/* Small 3-Mode Route & Capacity Legend */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs text-white/90">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-1 w-5 rounded-full"
                      style={{
                        backgroundColor: TRANSPORT_COLORS.land.darkContrastColor,
                        boxShadow: `0 0 6px ${TRANSPORT_COLORS.land.darkContrastColor}90`,
                      }}
                    />
                    <span>Land (≤ 50 km)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-1 w-5 rounded-full border-b-2 border-dashed"
                      style={{
                        borderColor: TRANSPORT_COLORS.water.darkContrastColor,
                        boxShadow: `0 0 6px ${TRANSPORT_COLORS.water.darkContrastColor}90`,
                      }}
                    />
                    <span>Water (≤ 80 km)</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-1 w-5 rounded-full border-b-2 border-dotted"
                      style={{
                        borderColor: TRANSPORT_COLORS.air.darkContrastColor,
                        boxShadow: `0 0 6px ${TRANSPORT_COLORS.air.darkContrastColor}90`,
                      }}
                    />
                    <span>Air (≤ 80 km)</span>
                  </span>
                </div>
                <span className="font-medium text-red-300">
                  Red marker: &gt; 90% / Over capacity – no new intake
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Stacked Bar Chart of Shelter Load vs 90% Safe Cap */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Shelter Load Summary ({regionMeta.stateLabel}: Existing + Allocated)
              </CardTitle>
            </CardHeader>
            <CardContent className="h-[404px]">
              {chartData.length === 0 ? (
                <EmptyState
                  title="No regional shelters"
                  description="Switch region or verify shelter inventory."
                />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 28 }}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="rgba(255,255,255,0.12)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 10, fill: 'rgba(255,255,255,0.8)' }}
                      stroke="rgba(255,255,255,0.25)"
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.8)' }}
                      stroke="rgba(255,255,255,0.25)"
                      tickFormatter={formatIndianAxisTick}
                    />
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        border: '1px solid rgba(255,255,255,0.2)',
                        borderRadius: '14px',
                        color: '#fff',
                      }}
                      formatter={(val: number) => formatIndianNumber(val)}
                      labelFormatter={(_, payload) =>
                        payload?.[0]?.payload
                          ? `${payload[0].payload.fullName} (${payload[0].payload.projectedPct}%)`
                          : ''
                      }
                    />
                    <Legend wrapperStyle={{ color: '#fff', fontSize: '12px' }} />
                    <Bar
                      dataKey="existing"
                      stackId="a"
                      name="Existing Occupancy"
                      fill="rgba(255,255,255,0.35)"
                      isAnimationActive={!shouldReduceMotion}
                      animationDuration={750}
                    />
                    <Bar
                      dataKey="allocated"
                      stackId="a"
                      name="Newly Allocated"
                      fill="rgba(56, 189, 248, 0.88)"
                      isAnimationActive={!shouldReduceMotion}
                      animationDuration={750}
                      animationBegin={100}
                    />
                    <Bar
                      dataKey="safeLimit90"
                      name="90% Safe Cap"
                      fill="rgba(52, 211, 153, 0.85)"
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={!shouldReduceMotion}
                      animationDuration={750}
                      animationBegin={200}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Regional Shelter Over-Capacity Banner / Quick Status Strip */}
        {shelterStats.some((st) => st.isPreExistingOver90) && (
          <Card className="border-red-400/50 bg-red-950/35">
            <CardContent className="flex flex-wrap items-center gap-2 p-3.5 text-xs">
              <span className="font-bold text-red-200">Excluded Shelters (&gt;90%):</span>
              {shelterStats
                .filter((st) => st.isPreExistingOver90)
                .map((st) => (
                  <Badge key={st.shelter.id} variant="destructive">
                    {st.shelter.name} ({st.existingPct}%) — Over capacity – no new intake
                  </Badge>
                ))}
            </CardContent>
          </Card>
        )}

        {/* Allocation Table with Manual Reassign */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Group-to-Shelter Assignment & Manual Override ({regionMeta.stateLabel})
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {regionAllocations.length === 0 ? (
              isRunning ? (
                <Loader rows={4} label="Computing overcrowding-free shelter allocations..." />
              ) : (
                <EmptyState
                  title="No allocations generated yet"
                  description="Select a region with high/severe zones or click Run Smart Allocation."
                />
              )
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/15 bg-white/5">
                <table className="w-full border-collapse text-left text-xs text-white">
                  <thead>
                    <tr className="border-b border-white/15 bg-white/10 text-white/80">
                      <th className="p-2.5 font-semibold">Group ID</th>
                      <th className="p-2.5 font-semibold">Habitation</th>
                      <th className="p-2.5 font-semibold">People</th>
                      <th className="p-2.5 font-semibold">Priority</th>
                      <th className="p-2.5 font-semibold">Mode / Distance</th>
                      <th className="min-w-[360px] p-2.5 font-semibold">
                        Assigned Shelter (Editable)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {regionAllocations.map((alloc) => {
                      const st = shelterStatById.get(alloc.shelterId);
                      const fullAssignedLabel = st
                        ? `${st.shelter.name} (${st.shelter.district} · ${formatIndianNumber(
                            st.projectedOccupancy,
                          )}/${formatIndianNumber(st.shelter.capacity)} · ${st.projectedPct}%)`
                        : (alloc.shelterName ?? alloc.shelterId);

                      return (
                        <tr key={alloc.groupId} className="transition-colors hover:bg-white/10">
                          <td className="whitespace-nowrap p-2.5 font-mono font-semibold">
                            {alloc.groupId}
                          </td>
                          <td className="p-2.5 font-medium">
                            {alloc.habitationName ?? alloc.habitationId}
                          </td>
                          <td className="whitespace-nowrap p-2.5 font-bold">
                            {formatIndianNumber(alloc.people)}
                          </td>
                          <td className="whitespace-nowrap p-2.5">
                            {alloc.vulnerableFirst ? (
                              <Badge className="border-red-400/50 bg-red-500/25 text-red-100">
                                <ShieldCheck className="h-3 w-3" /> Vulnerable First
                              </Badge>
                            ) : (
                              <Badge variant="outline">Standard</Badge>
                            )}
                          </td>
                          <td className="whitespace-nowrap p-2.5">
                            <span
                              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase"
                              style={{
                                borderColor: `${TRANSPORT_COLORS[alloc.mode].darkContrastColor}90`,
                                backgroundColor: `${TRANSPORT_COLORS[alloc.mode].darkContrastColor}25`,
                                color: TRANSPORT_COLORS[alloc.mode].darkContrastColor,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: TRANSPORT_COLORS[alloc.mode].darkContrastColor }}
                              />
                              {alloc.mode}
                            </span>
                            <span className="ml-1.5 text-xs text-white/75">
                              {alloc.distanceKm} km ({alloc.etaMinutes}m)
                            </span>
                          </td>
                          <td className="min-w-[360px] p-2.5">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <select
                                      aria-label={`Assign shelter for ${alloc.groupId}`}
                                      title={fullAssignedLabel}
                                      value={alloc.shelterId}
                                      onChange={(e) =>
                                        handleReassign(alloc.groupId, e.target.value)
                                      }
                                      className="min-h-[38px] w-full rounded-xl border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs text-white backdrop-blur-md"
                                    >
                                      {shelterStats.map((opt) => (
                                        <option
                                          key={opt.shelter.id}
                                          value={opt.shelter.id}
                                          disabled={opt.isPreExistingOver90}
                                        >
                                          {opt.shelter.name} ({opt.shelter.district} ·{' '}
                                          {formatIndianNumber(opt.projectedOccupancy)}/
                                          {formatIndianNumber(opt.shelter.capacity)} ·{' '}
                                          {opt.isPreExistingOver90
                                            ? 'Over capacity – no new intake'
                                            : `${opt.projectedPct}%`}
                                          )
                                        </option>
                                      ))}
                                    </select>
                                  </TooltipTrigger>
                                  <TooltipContent className="max-w-md">
                                    <p className="font-semibold">{st?.shelter.name}</p>
                                    <p className="text-[11px] text-white/75">
                                      {st?.shelter.district}, {st?.shelter.state} · Occupancy:{' '}
                                      {st
                                        ? `${formatIndianNumber(st.projectedOccupancy)} / ${formatIndianNumber(st.shelter.capacity)} (${st.projectedPct}%)`
                                        : ''}
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                                {st && (
                                  <span
                                    className={cn(
                                      'shrink-0 text-xs font-bold',
                                      st.isOver90
                                        ? 'text-red-300'
                                        : st.projectedPct >= 70
                                          ? 'text-amber-300'
                                          : 'text-emerald-300',
                                    )}
                                  >
                                    {st.projectedPct}%
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] leading-snug text-white/70">
                                {fullAssignedLabel}
                              </p>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Success / Error Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.text}
              role="status"
              aria-live="polite"
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, x: 80 }}
              animate={{ opacity: 1, x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, x: 80 }}
              transition={
                shouldReduceMotion
                  ? { duration: 0.1 }
                  : { type: 'spring', stiffness: 320, damping: 28 }
              }
              className={cn(
                'fixed bottom-5 right-5 z-[1250] flex max-w-md items-start gap-2.5 rounded-3xl border px-4 py-3 text-xs font-medium backdrop-blur-2xl shadow-2xl will-change-transform',
                toast.type === 'success'
                  ? 'border-emerald-400/60 bg-slate-950/90 text-emerald-100'
                  : 'border-red-400/60 bg-slate-950/90 text-red-100',
              )}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              )}
              <span className="flex-1">{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Close toast"
                className="rounded-full p-0.5 hover:bg-white/15"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </TooltipProvider>
  );
}
