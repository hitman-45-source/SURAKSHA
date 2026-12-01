import { useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, HelpCircle, Send, Zap } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { useEvacuationPlan } from '@/hooks/useEvacuationPlan';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import { createRehabGroup } from '@/services/rehabilitationService';
import { getBackendDistrictId, isAuthorityRegionKey, matchesAuthorityRegion } from '@/config/regions';
import { TRANSPORT_COLORS } from '@/config/transportColors';
import { useAppStore } from '@/store/useAppStore';
import type { TransportMode } from '@/types';
import { formatIndianNumber, formatMinutesAsDuration } from '@/utils/format';
import { cn } from '@/lib/utils';
import { RiskBadge } from '@/components/common/RiskBadge';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { BaseMap } from '@/components/map/BaseMap';
import { HazardZoneLayer } from '@/components/map/HazardZoneLayer';
import { RouteLayer } from '@/components/map/RouteLayer';
import { ShelterMarkers } from '@/components/map/ShelterMarkers';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/controls';

const ALL_MODES: TransportMode[] = ['land', 'water', 'air'];

export function AuthorityEvacuationPage() {
  const { t } = useTranslation();
  const shouldReduceMotion = useReducedMotion();
  const activeEvacZoneId = useAppStore((s) => s.activeEvacZoneId);
  const setActiveEvacZoneId = useAppStore((s) => s.setActiveEvacZoneId);
  const selectedRegion = useAppStore((s) => s.selectedRegion);
  const setSelectedRegion = useAppStore((s) => s.setSelectedRegion);

  const [enabledModes, setEnabledModes] = useState<TransportMode[]>(['land', 'water', 'air']);
  const [isDispatching, setIsDispatching] = useState(false);
  const [dispatchMessage, setDispatchMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const zonesQuery = useZones();
  const sheltersQuery = useShelters();

  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const shelters = useMemo(() => sheltersQuery.data ?? [], [sheltersQuery.data]);

  const filteredZones = useMemo(() => {
    if (!selectedRegion || selectedRegion === 'ALL' || selectedRegion.toLowerCase() === 'all') {
      return zones;
    }
    const matching = zones.filter((z) => matchesAuthorityRegion(z, selectedRegion));
    return matching.length > 0 ? matching : zones;
  }, [zones, selectedRegion]);

  const selectedZone = useMemo(() => {
    const list = filteredZones.length > 0 ? filteredZones : zones;
    if (activeEvacZoneId) {
      const found = list.find((z) => z.id === activeEvacZoneId);
      if (found) return found;
    }
    if (list.length === 0) return null;
    return [...list].sort((a, b) => b.compositeRiskScore - a.compositeRiskScore)[0];
  }, [filteredZones, zones, activeEvacZoneId]);

  const evacQuery = useEvacuationPlan(selectedZone?.id ?? null, enabledModes);

  const toggleMode = (mode: TransportMode) => {
    setEnabledModes((prev) => {
      if (prev.includes(mode)) {
        return prev.length > 1 ? prev.filter((m) => m !== mode) : prev;
      }
      return [...prev, mode];
    });
  };

  if (zonesQuery.isLoading || sheltersQuery.isLoading || evacQuery.isLoading) {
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
  if (evacQuery.isError) {
    return <ErrorState message={evacQuery.error.message} onRetry={() => evacQuery.refetch()} />;
  }
  if (!selectedZone || !evacQuery.data) {
    return (
      <EmptyState
        title="No evacuation plan available"
        description="Select a monitored zone with enabled transport modes to compute evacuation routes."
      />
    );
  }

  const plan = evacQuery.data;

  const handleConfirmEvacuation = async () => {
    if (!selectedZone || !plan || plan.phases.length === 0) return;
    setIsDispatching(true);
    setDispatchMessage(null);
    try {
      let createdCount = 0;
      for (const p of plan.phases.slice(0, 3)) {
        await createRehabGroup({
          communityName: `${selectedZone.name} — ${p.group}`,
          zoneId: selectedZone.id,
          district: selectedZone.district,
          state: selectedZone.state,
          peopleCount: p.people,
          shelterId: p.shelterId,
          shelterName: p.shelterName ?? `${selectedZone.district} Relief Shelter`,
          stage: 'evacuated',
          needs: ['food', 'water', 'medicine'],
          notes: `Dispatched from Evacuation Planner (${p.mode.toUpperCase()}, ETA ${p.durationMinutes} min)`,
        });
        createdCount += 1;
      }
      await queryClient.invalidateQueries({ queryKey: ['rehabilitation'] });
      setDispatchMessage(
        `Evacuation confirmed: ${createdCount} group(s) logged as "Evacuated" in Relief & Rehab.`,
      );
    } catch (err) {
      setDispatchMessage(
        err instanceof Error ? `Failed to log evacuation: ${err.message}` : 'Failed to log evacuation',
      );
    } finally {
      setIsDispatching(false);
    }
  };

  // Gantt-style timeline data (startAt transparent offset + durationMinutes visible bar)
  const ganttData = plan.phases.map((p) => ({
    name: `Phase ${p.phase}`,
    group: p.group,
    people: p.people,
    mode: p.mode,
    shelterName: p.shelterName ?? p.shelterId,
    startAt: p.startAt,
    duration: p.durationMinutes,
  }));

  const modeColors: Record<TransportMode, string> = {
    land: TRANSPORT_COLORS.land.darkContrastColor,
    water: TRANSPORT_COLORS.water.darkContrastColor,
    air: TRANSPORT_COLORS.air.darkContrastColor,
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl font-light tracking-tight">
                {t('authority.evacuationTitle')}
              </CardTitle>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Evacuation time formula"
                      className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="font-mono text-[11px]">
                      time = ceil(people / (vehicles × capPerTrip)) × (2 × dist / speed) +
                      loadingTime
                    </p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
            <CardDescription>
              Evacuating {formatIndianNumber(plan.totalPeople)} residents from {selectedZone.name} (
              {selectedZone.district})
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label={t('authority.selectRedZone')}
              value={selectedZone.id}
              onChange={(e) => {
                const nextId = e.target.value;
                setActiveEvacZoneId(nextId);
                const nextZone = zones.find((z) => z.id === nextId);
                if (nextZone) {
                  const canonicalDistrict = getBackendDistrictId(nextZone.district);
                  if (isAuthorityRegionKey(canonicalDistrict)) {
                    setSelectedRegion(canonicalDistrict);
                  }
                }
              }}
              className="h-10 rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white backdrop-blur-md"
            >
              {filteredZones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.riskLevel === 'severe' ? '[RED] ' : ''}
                  {z.name} ({z.district})
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5">
              {ALL_MODES.map((m) => {
                const active = enabledModes.includes(m);
                const cfg = TRANSPORT_COLORS[m];
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMode(m)}
                    aria-pressed={active}
                    style={
                      active
                        ? {
                            borderColor: cfg.darkContrastColor,
                            backgroundColor: `${cfg.darkContrastColor}28`,
                            color: '#FFFFFF',
                            boxShadow: `0 0 10px ${cfg.darkContrastColor}40`,
                          }
                        : undefined
                    }
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold uppercase transition-colors',
                      active
                        ? 'border-white font-bold'
                        : 'border-white/20 bg-white/10 text-white/75 hover:bg-white/20',
                    )}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cfg.darkContrastColor }}
                    />
                    {m}
                  </button>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-0">
          <div className="flex flex-wrap items-center gap-3">
            <RiskBadge level={selectedZone.riskLevel} score={selectedZone.compositeRiskScore} />
            <Badge className="border-emerald-400/50 bg-emerald-500/25 text-emerald-100">
              <Zap className="h-3.5 w-3.5" />
              {t('authority.fastestBadge')}: {plan.bestMode.toUpperCase()} (
              {formatMinutesAsDuration(plan.totalEvacuationTimeMinutes)})
            </Badge>
            {selectedZone.roadsBlocked && (
              <Badge variant="destructive">
                <AlertTriangle className="h-3.5 w-3.5" />
                Roads Severed — Water/Air Fallback Active
              </Badge>
            )}
          </div>
          <button
            type="button"
            disabled={isDispatching || plan.phases.length === 0}
            onClick={handleConfirmEvacuation}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/25 px-4 py-2 text-xs font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/35 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {isDispatching ? 'Logging Evacuation...' : 'Confirm & Dispatch Evacuation'}
          </button>
        </CardContent>
        {dispatchMessage && (
          <div className="mx-6 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-xs text-emerald-100">
            <span className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
              {dispatchMessage}
            </span>
            <Link
              to="/authority/rehab"
              className="rounded-lg border border-white/25 bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
            >
              View in Relief & Rehab →
            </Link>
          </div>
        )}
      </Card>

      {/* Route Map + Mode Comparison Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <BaseMap center={selectedZone.center} zoom={10} className="h-[420px]">
            <HazardZoneLayer
              zones={[selectedZone]}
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
            <RouteLayer
              routes={plan.routes}
              isLoading={evacQuery.isLoading}
              isError={evacQuery.isError}
              onRetry={() => evacQuery.refetch()}
              emptyMessage={plan.routes.length === 0 ? 'No evacuation routes found' : undefined}
            />
          </BaseMap>
        </div>

        <div className="space-y-3 lg:col-span-5">
          {plan.routes.map((route) => {
            const isFastest = route.mode === plan.bestMode && !route.blocked;
            return (
              <Card
                key={route.mode}
                className={cn(
                  isFastest && 'border-emerald-400/60 bg-emerald-950/25',
                  route.blocked && 'border-red-400/50 bg-red-950/30',
                )}
              >
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{
                          backgroundColor: modeColors[route.mode],
                          boxShadow: `0 0 6px ${modeColors[route.mode]}90`,
                        }}
                      />
                      <span className="text-sm font-bold uppercase text-white">
                        {t(`modes.${route.mode}`)}
                      </span>
                    </div>
                    {route.blocked ? (
                      <Badge variant="destructive">BLOCKED</Badge>
                    ) : isFastest ? (
                      <Badge className="border-emerald-400/50 bg-emerald-500/30 text-emerald-100">
                        <CheckCircle2 className="h-3 w-3" /> Fastest Viable
                      </Badge>
                    ) : (
                      <Badge variant="outline">Secondary</Badge>
                    )}
                  </div>

                  <p className="mt-1 text-xs text-white/70">{route.vehicleType}</p>

                  <div className="mt-3 grid grid-cols-4 gap-2 rounded-2xl border border-white/15 bg-white/10 p-2.5 text-center text-xs">
                    <div>
                      <p className="text-[10px] text-white/65">Distance</p>
                      <p className="font-bold">{route.distanceKm} km</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-white/65">Trip ETA</p>
                      <p className="font-bold">{route.etaMinutes}m</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-white/65">Fleet / Trips</p>
                      <p className="font-bold">
                        {route.vehiclesNeeded}v · {route.tripsNeeded}t
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-white/65">Total Time</p>
                      <p className="font-bold">
                        {route.blocked ? 'N/A' : formatMinutesAsDuration(route.totalTimeMinutes)}
                      </p>
                    </div>
                  </div>

                  {route.riskNotes && (
                    <p
                      className={cn(
                        'mt-2 text-xs',
                        route.blocked ? 'font-semibold text-red-200' : 'text-white/75',
                      )}
                    >
                      {route.riskNotes}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Phased Gantt-Style Departure Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4" />
            {t('authority.phasedTimeline')}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={ganttData}
                layout="vertical"
                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.12)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.8)' }}
                  stroke="rgba(255,255,255,0.25)"
                  unit="m"
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.85)' }}
                  stroke="rgba(255,255,255,0.25)"
                  width={70}
                />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '14px',
                    color: '#fff',
                  }}
                  formatter={(value: number, name: string) =>
                    name === 'startAt' ? [`T+${value} min`, 'Start'] : [`${value} min`, 'Duration']
                  }
                />
                <Bar
                  dataKey="startAt"
                  stackId="gantt"
                  fill="transparent"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="duration"
                  stackId="gantt"
                  radius={[6, 6, 6, 6]}
                  isAnimationActive={!shouldReduceMotion}
                  animationDuration={750}
                >
                  {ganttData.map((entry, idx) => (
                    <Cell key={idx} fill={modeColors[entry.mode]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {plan.phases.map((p) => (
              <div
                key={p.phase}
                className="rounded-2xl border border-white/15 bg-white/10 p-3.5 text-xs text-white"
              >
                <div className="flex items-center justify-between font-bold">
                  <span>{p.group}</span>
                  <Badge
                    variant="outline"
                    className="uppercase font-bold"
                    style={{
                      borderColor: `${modeColors[p.mode]}90`,
                      backgroundColor: `${modeColors[p.mode]}25`,
                      color: '#FFFFFF',
                    }}
                  >
                    <span
                      className="mr-1 h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: modeColors[p.mode] }}
                    />
                    {p.mode}
                  </Badge>
                </div>
                <p className="mt-1 text-white/75">
                  {formatIndianNumber(p.people)} people → {p.shelterName ?? p.shelterId}
                </p>
                <p className="mt-1 font-medium">
                  Window: T+{p.startAt}m to T+{p.startAt + p.durationMinutes}m
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
