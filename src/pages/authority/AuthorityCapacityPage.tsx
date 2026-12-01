import { useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { CheckCircle2, UserCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { useHabitations, useRehabilitation } from '@/hooks/useOperations';
import { useShelters } from '@/hooks/useShelters';
import { useZones } from '@/hooks/useZones';
import {
  isAuthorityRegionKey,
  matchesAuthorityRegion,
  type AuthorityRegionKey,
} from '@/config/regions';
import { useAppStore } from '@/store/useAppStore';
import { formatCompactIndian, formatIndianAxisTick, formatIndianNumber } from '@/utils/format';
import { CapacityBar } from '@/components/common/CapacityBar';
import { EmptyState, ErrorState, Loader } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AuthorityCapacityPage() {
  const { t } = useTranslation();
  const shouldReduceMotion = useReducedMotion();
  const selectedRegion = useAppStore((s) => s.selectedRegion);
  const setSelectedRegion = useAppStore((s) => s.setSelectedRegion);
  const [selectedZoneFilter, setSelectedZoneFilter] = useState<string>('ALL');
  const [showAllShelters, setShowAllShelters] = useState(false);
  const [intakeMessage, setIntakeMessage] = useState<string | null>(null);
  const [intakingId, setIntakingId] = useState<string | null>(null);

  const zonesQuery = useZones();
  const sheltersQuery = useShelters();
  const habsQuery = useHabitations();
  const rehabQuery = useRehabilitation({ district: selectedRegion });

  const zones = useMemo(() => zonesQuery.data ?? [], [zonesQuery.data]);
  const shelters = useMemo(() => sheltersQuery.data ?? [], [sheltersQuery.data]);
  const habitations = useMemo(() => habsQuery.data ?? [], [habsQuery.data]);

  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);
  const states = useMemo(() => Array.from(new Set(zones.map((z) => z.state))), [zones]);

  const filteredZones = useMemo(
    () => zones.filter((z) => matchesAuthorityRegion(z, selectedRegion)),
    [zones, selectedRegion],
  );

  const chartData = useMemo(
    () =>
      filteredZones.slice(0, 12).map((z) => ({
        name: z.name.split('–')[0].split(' ')[0],
        fullName: z.name,
        population: z.population,
        carryingCapacity: z.carryingCapacity,
        overCapacity: z.capacityStatus === 'over',
      })),
    [filteredZones],
  );

  const filteredShelters = useMemo(
    () => shelters.filter((s) => matchesAuthorityRegion(s, selectedRegion)),
    [shelters, selectedRegion],
  );

  const filteredHabs = useMemo(
    () =>
      selectedZoneFilter === 'ALL'
        ? habitations.slice(0, 16)
        : habitations.filter((h) => h.zoneId === selectedZoneFilter),
    [habitations, selectedZoneFilter],
  );

  if (zonesQuery.isLoading || sheltersQuery.isLoading || habsQuery.isLoading) {
    return <Loader rows={6} />;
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

  const visibleShelters = showAllShelters ? filteredShelters : filteredShelters.slice(0, 50);

  const evacuatedWaiting = (rehabQuery.data ?? []).filter(
    (r) => !r.isHistorical && r.stage === 'evacuated',
  );

  const handleCampIntake = async (shelter: typeof shelters[number]) => {
    setIntakingId(shelter.id);
    setIntakeMessage(null);
    try {
      const matchingEvac = evacuatedWaiting.find(
        (r) =>
          r.shelterId === shelter.id ||
          r.district.toLowerCase() === shelter.district.toLowerCase(),
      );
      if (matchingEvac) {
        await rehabQuery.updateStage.mutateAsync({ id: matchingEvac.id, stage: 'in_camp' });
        setIntakeMessage(
          `Camp intake complete: moved "${matchingEvac.communityName}" to "In Relief Camp" at ${shelter.name}.`,
        );
      } else {
        await rehabQuery.createGroup.mutateAsync({
          communityName: `${shelter.district} Shelter Check-in (${shelter.name})`,
          zoneId: filteredZones.find((z) => z.district.toLowerCase() === shelter.district.toLowerCase())?.id ?? shelter.district.toLowerCase(),
          district: shelter.district,
          state: shelter.state,
          peopleCount: Math.min(80, Math.max(15, shelter.capacity - shelter.currentOccupancy)),
          shelterId: shelter.id,
          shelterName: shelter.name,
          stage: 'in_camp',
          needs: ['food', 'water', 'medicine'],
          notes: `Direct camp intake recorded at ${shelter.name}`,
        });
        setIntakeMessage(
          `Logged new camp intake at ${shelter.name} — added to "In Relief Camp" in Relief & Rehab.`,
        );
      }
    } catch (err) {
      setIntakeMessage(
        err instanceof Error ? `Intake failed: ${err.message}` : 'Failed to log camp intake',
      );
    } finally {
      setIntakingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/20 bg-white/10 p-5 backdrop-blur-xl">
        <div>
          <h1 className="text-xl font-light tracking-tight text-white">
            {t('authority.capacityTitle')}
          </h1>
          <p className="text-sm text-white/75">{t('authority.capacitySubtitle')}</p>
        </div>

        <select
          aria-label="Filter by state"
          value={selectedRegion}
          onChange={(e) => {
            const val = e.target.value;
            if (isAuthorityRegionKey(val)) {
              setSelectedRegion(val as AuthorityRegionKey);
            }
            setSelectedZoneFilter('ALL');
          }}
          className="h-10 rounded-xl border border-white/25 bg-white/10 px-3 text-sm text-white backdrop-blur-md"
        >
          <option value="ALL">All India ({zones.length} Zones)</option>
          {states.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Zone Population vs Carrying Capacity Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Zone Population vs Safe Carrying Capacity</CardTitle>
          <CardDescription>
            Red zones exceeding carrying capacity require immediate decongestion / evacuation.
          </CardDescription>
        </CardHeader>
        <CardContent className="h-[340px]">
          {chartData.length === 0 ? (
            <EmptyState
              title="No zones in selected region"
              description="Switch to All India or select another state to inspect carrying capacity."
            />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(255,255,255,0.12)"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.8)' }}
                  stroke="rgba(255,255,255,0.25)"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'rgba(255,255,255,0.8)' }}
                  stroke="rgba(255,255,255,0.25)"
                  tickFormatter={formatIndianAxisTick}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.9)',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: '14px',
                    color: '#fff',
                  }}
                  formatter={(value: number) =>
                    `${formatIndianNumber(value)}${value >= 100000 ? ` (${formatCompactIndian(value)})` : ''}`
                  }
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.fullName ?? ''}
                />
                <Legend wrapperStyle={{ color: '#fff', fontSize: '12px' }} />
                <Bar
                  dataKey="population"
                  name="Current Population"
                  fill="rgba(248, 113, 113, 0.88)"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={!shouldReduceMotion}
                  animationDuration={750}
                />
                <Bar
                  dataKey="carryingCapacity"
                  name="Safe Carrying Capacity"
                  fill="rgba(255, 255, 255, 0.45)"
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={!shouldReduceMotion}
                  animationDuration={750}
                  animationBegin={120}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Habitation-Level Capacity Breakdown */}
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Habitation-Level Population & Vulnerable Load</CardTitle>
            <CardDescription>
              Inspect individual settlements inside monitored zones.
            </CardDescription>
          </div>
          <select
            aria-label="Filter habitations by zone"
            value={selectedZoneFilter}
            onChange={(e) => setSelectedZoneFilter(e.target.value)}
            className="h-9 rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs text-white backdrop-blur-md"
          >
            <option value="ALL">Top 16 Habitations (All Zones)</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} ({z.district})
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent>
          {filteredHabs.length === 0 ? (
            <EmptyState
              title="No habitations found"
              description="Select another zone or show all habitations."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
              {filteredHabs.map((hab) => {
                const parentZone = zoneById.get(hab.zoneId);
                const vc = hab.vulnerableCounts;
                const vuln = vc
                  ? vc.elderly + vc.children + vc.disabled + vc.pregnant
                  : null;
                return (
                  <div
                    key={hab.id}
                    className="rounded-2xl border border-white/15 bg-white/10 p-3.5 text-xs text-white backdrop-blur-md"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{hab.name}</span>
                      {parentZone?.capacityStatus === 'over' && (
                        <Badge variant="destructive" className="text-[10px]">
                          Over Cap
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 text-white/70">{parentZone?.name}</p>
                    <div className="mt-2 flex justify-between font-medium">
                      <span>Pop: {formatIndianNumber(hab.population)}</span>
                      <span>Households: {formatIndianNumber(hab.households)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-amber-300">
                      Vulnerable: {vuln !== null ? formatIndianNumber(vuln) : 'Unavailable (no public census)'}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Shelter Capacity Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>
            Shelter Capacity & Occupancy Matrix ({formatIndianNumber(filteredShelters.length)})
          </CardTitle>
          {filteredShelters.length > 50 && (
            <Button size="sm" variant="outline" onClick={() => setShowAllShelters((v) => !v)}>
              {showAllShelters
                ? 'Show top 50'
                : `Show all ${formatIndianNumber(filteredShelters.length)}`}
            </Button>
          )}
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {intakeMessage && (
            <div className="mb-3 flex items-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-xs text-emerald-100">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              <span>{intakeMessage}</span>
            </div>
          )}
          {filteredShelters.length === 0 ? (
            <EmptyState
              title="No shelters in this region"
              description="Select All India or another state to view shelter capacity."
            />
          ) : (
            <div className="rounded-2xl border border-white/15 bg-white/5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs text-white">
                <thead>
                  <tr className="border-b border-white/15 bg-white/10 text-white/80">
                    <th className="p-2.5 font-semibold">Shelter Name</th>
                    <th className="p-2.5 font-semibold">District / State</th>
                    <th className="w-56 p-2.5 font-semibold">Occupancy Bar</th>
                    <th className="p-2.5 font-semibold">Remaining Space</th>
                    <th className="p-2.5 font-semibold">Safe From Hazards</th>
                    <th className="p-2.5 font-semibold">Status</th>
                    <th className="p-2.5 font-semibold text-right">Camp Intake</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {visibleShelters.map((s) => {
                    const remaining = Math.max(0, s.capacity - s.currentOccupancy);
                    const pct = Math.round((s.currentOccupancy / Math.max(1, s.capacity)) * 100);
                    return (
                      <tr key={s.id} className="transition-colors hover:bg-white/10">
                        <td className="p-2.5 font-semibold">
                          {s.name}
                          <p className="text-[10px] font-normal capitalize text-white/65">
                            {s.type.replace('_', ' ')} · {s.accessibleBy.join(', ')}
                          </p>
                        </td>
                        <td className="p-2.5 text-white/85">
                          {s.district}, {s.state}
                        </td>
                        <td className="p-2.5">
                          <CapacityBar current={s.currentOccupancy} capacity={s.capacity} />
                        </td>
                        <td className="p-2.5 font-semibold">{formatIndianNumber(remaining)}</td>
                        <td className="p-2.5 text-[11px] text-white/70">
                          {s.isSafeFrom.join(', ')}
                        </td>
                        <td className="p-2.5">
                          <Badge
                            variant={
                              s.status === 'full' || pct > 90
                                ? 'destructive'
                                : pct >= 70
                                  ? 'secondary'
                                  : 'outline'
                            }
                            className="text-[10px] uppercase"
                          >
                            {s.status}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right">
                          <button
                            type="button"
                            disabled={intakingId === s.id}
                            onClick={() => void handleCampIntake(s)}
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-emerald-500/35 disabled:opacity-50"
                          >
                            <UserCheck className="h-3 w-3" />
                            {intakingId === s.id ? 'Checking in...' : 'Log Camp Intake'}
                          </button>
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
    </div>
  );
}
