import { useCallback, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  AlertTriangle,
  Ambulance,
  Anchor,
  BellRing,
  Building2,
  Bus,
  CloudRain,
  Crosshair,
  FileDown,
  History,
  Hospital,
  ListOrdered,
  Navigation,
  Plane,
  Route as RouteIcon,
  Shield,
  ShieldAlert,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { RECOMMENDED_ACTION_META } from '@/config/riskLevels';
import { getResourceModeColor } from '@/config/transportColors';
import { useAppStore } from '@/store/useAppStore';
import type { RegionSummary, ResourceType, Shelter } from '@/types';
import { formatCompactIndian, formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { CapacityBar } from '@/components/common/CapacityBar';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { ErrorState } from '@/components/common/States';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const RESOURCE_META: { key: ResourceType; label: string; icon: typeof Anchor }[] = [
  { key: 'boat', label: 'Rescue Boats', icon: Anchor },
  { key: 'helicopter', label: 'Helicopters', icon: Plane },
  { key: 'bus', label: 'Evac Buses', icon: Bus },
  { key: 'ndrf_team', label: 'NDRF / SDRF', icon: Shield },
  { key: 'ambulance', label: 'Ambulances', icon: Ambulance },
  { key: 'truck', label: 'Relief Trucks', icon: Truck },
];

function CapacityGauge({ population, capacity }: { population: number; capacity: number }) {
  const ratio = population / Math.max(1, capacity);
  const pct = Math.round(ratio * 100);
  const clampedFraction = Math.min(1, ratio / 1.35);
  const arcColor = pct > 100 ? '#ef4444' : pct >= 85 ? '#f97316' : '#22c55e';
  const radius = 52;
  const circumference = Math.PI * radius;
  const offset = circumference * (1 - clampedFraction);

  return (
    <div className="flex flex-col items-center rounded-2xl border border-white/15 bg-white/5 p-3">
      <svg viewBox="0 0 130 75" className="h-20 w-36 overflow-visible" aria-hidden="true">
        <path
          d="M 13 65 A 52 52 0 0 1 117 65"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 13 65 A 52 52 0 0 1 117 65"
          fill="none"
          stroke={arcColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
        <text
          x="65"
          y="55"
          textAnchor="middle"
          className="fill-white text-lg font-light"
          style={{ fontSize: '18px' }}
        >
          {pct}%
        </text>
        <text
          x="65"
          y="70"
          textAnchor="middle"
          className="fill-white/65"
          style={{ fontSize: '9px' }}
        >
          of Safe Cap
        </text>
      </svg>
    </div>
  );
}

export function ZoneDetailDrawer({
  summary,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  onClose,
  onZoomTo,
  onShowRouteToShelter,
  activeRouteShelterId,
}: {
  summary: RegionSummary | null;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  onClose: () => void;
  onZoomTo?: (center: [number, number], zoom: number) => void;
  onShowRouteToShelter?: (origin: [number, number], shelter: Shelter) => void;
  activeRouteShelterId?: string | null;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const setActiveEvacZoneId = useAppStore((s) => s.setActiveEvacZoneId);
  const [activeTab, setActiveTab] = useState('hazards');

  const handleExportPdf = useCallback(() => {
    document.body.classList.add('printing-drawer');
    const cleanup = () => {
      document.body.classList.remove('printing-drawer');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1500);
  }, []);

  if (isLoading) {
    return (
      <aside
        aria-label="Loading region summary"
        className="w-full space-y-3 rounded-3xl border border-white/25 bg-slate-950/65 p-5 text-white backdrop-blur-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-40 rounded-full" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close region details"
            className="rounded-full p-1.5 text-white/70 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <Skeleton className="h-8 w-56 rounded-xl" />
        <Skeleton className="h-9 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
      </aside>
    );
  }

  if (isError) {
    return (
      <aside className="w-full rounded-3xl border border-white/25 bg-slate-950/65 p-4 backdrop-blur-2xl">
        <div className="mb-2 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close region details"
            className="rounded-full p-1.5 text-white/70 hover:bg-white/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ErrorState message={errorMessage} onRetry={onRetry} />
      </aside>
    );
  }

  if (!summary) return null;

  const actionMeta = RECOMMENDED_ACTION_META[summary.priority.recommendedAction];
  const vc = summary.vulnerableCounts;
  const vulnTotal = vc ? vc.elderly + vc.children + vc.disabled + vc.pregnant : null;
  const zoomTarget = summary.kind === 'village' ? 12 : summary.kind === 'zone' ? 11 : 8;

  return (
    <motion.aside
      key={summary.id}
      aria-label={t('map.zoneDetails')}
      initial={shouldReduceMotion ? false : { opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeOut' }}
      className="flex w-full flex-col overflow-hidden rounded-3xl border border-white/25 bg-slate-950/70 p-4 text-white backdrop-blur-2xl shadow-2xl sm:p-5"
    >
      {/* Header: Name, District, State, Population, Source & Last Updated */}
      <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/70">
            <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5">
              {summary.kind === 'village'
                ? 'Village / Settlement'
                : summary.kind === 'district'
                  ? 'District'
                  : 'Hazard Zone'}
            </span>
            <span>
              {summary.district}, {summary.state}
            </span>
          </div>
          <h2 className="mt-1 text-lg font-semibold leading-snug text-white">{summary.name}</h2>
          <p
            className="mt-0.5 text-xs text-white/75"
            title={formatIndianNumber(summary.population)}
          >
            Population: <strong>{formatCompactIndian(summary.population)}</strong> (
            {formatIndianNumber(summary.population)})
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-white/60">
            <span>
              Source: <strong className="text-white/80">{summary.dataSource || 'NDMA / WorldPop'}</strong>
            </span>
            {summary.lastUpdated && (
              <span>
                · Updated:{' '}
                <strong className="text-white/80">
                  {new Date(summary.lastUpdated).toLocaleDateString('en-IN', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </strong>
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close region details"
          className="rounded-full p-1.5 text-white/70 hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <RiskBadge level={summary.riskLevel} score={summary.compositeRiskScore} />
        {summary.isEstimated ? (
          <Badge
            className="border-amber-400/50 bg-amber-500/20 text-amber-100"
            title="Generated regional baseline estimate where fine-grain field sensors are not yet onboarded"
          >
            Estimated
          </Badge>
        ) : (
          <Badge
            className="border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
            title="Verified sensor & ground telemetry data"
          >
            Real Telemetry
          </Badge>
        )}
      </div>

      {/* Quick Action Bar: Zoom to + Send Alert + Export summary (PDF) */}
      <div className="no-print mt-3 grid grid-cols-3 gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onZoomTo?.(summary.center, zoomTarget)}
          className="h-8 px-2 text-xs"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Zoom to
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate('/authority/alerts')}
          className="h-8 px-2 text-xs border-amber-400/40 text-amber-200 hover:bg-amber-500/20"
        >
          <BellRing className="h-3.5 w-3.5" />
          Send Alert
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleExportPdf}
          className="h-8 px-2 text-xs"
        >
          <FileDown className="h-3.5 w-3.5" />
          Export
        </Button>
      </div>

      {summary.roadsBlocked && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-red-400/50 bg-red-600/25 px-3 py-2 text-xs font-medium text-red-100">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t('map.roadsBlockedBadge')}</span>
        </div>
      )}

      {/* 5 Glass Drill-Down Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="no-print mt-3.5">
        <TabsList>
          <TabsTrigger value="hazards">Hazards</TabsTrigger>
          <TabsTrigger value="shelters">Shelters</TabsTrigger>
          <TabsTrigger value="priority">Priority</TabsTrigger>
          <TabsTrigger value="resources">Resources</TabsTrigger>
          <TabsTrigger value="capacity">Capacity</TabsTrigger>
        </TabsList>

        {/* Tab 1: Hazard Risk */}
        <TabsContent value="hazards" className="max-h-[380px] space-y-2.5 overflow-y-auto pr-0.5">
          {summary.liveRainfall && (
            <div className="rounded-2xl border border-sky-400/30 bg-sky-950/20 p-2.5 text-xs text-sky-100">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-[11px] uppercase tracking-wider text-sky-200">
                  <CloudRain className="h-3.5 w-3.5 text-sky-400" />
                  Live Rainfall (Open-Meteo)
                </span>
                <span className="text-[10px] text-sky-300">Live</span>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
                <div className="rounded-xl bg-white/5 p-1.5">
                  <p className="text-[10px] text-white/60">24h Rain</p>
                  <p className="font-semibold text-white">
                    {summary.liveRainfall.rain24hMm === 0
                      ? '0 mm (last 24h)'
                      : `${summary.liveRainfall.rain24hMm} mm`}
                  </p>
                </div>
                <div className="rounded-xl bg-white/5 p-1.5">
                  <p className="text-[10px] text-white/60">72h Accum</p>
                  <p className="font-semibold text-white">{summary.liveRainfall.rain72hMm} mm</p>
                </div>
                <div className="rounded-xl bg-white/5 p-1.5">
                  <p className="text-[10px] text-white/60">Temp</p>
                  <p className="font-semibold text-white">
                    {summary.liveRainfall.temperatureC ?? 24}°C
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-white/70">
              Likely Calamities &amp; Seasonal Exposure
            </p>
            {summary.hazards.map((hz) => {
              const probClass =
                hz.probability === 'High'
                  ? 'border-red-400/60 bg-red-500/25 text-red-100'
                  : hz.probability === 'Medium'
                    ? 'border-amber-400/60 bg-amber-500/25 text-amber-100'
                    : 'border-emerald-400/60 bg-emerald-500/25 text-emerald-100';
              return (
                <div
                  key={hz.type}
                  className="rounded-2xl border border-white/15 bg-white/5 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <HazardIcon type={hz.type} showLabel size="sm" />
                    <span
                      className={cn(
                        'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                        probClass,
                      )}
                    >
                      {hz.probability} Prob.
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-white/75">
                    <span>Season: {hz.seasonalMonths}</span>
                    <span>
                      {hz.historicalEvents} past events
                      {hz.lastEvent ? ` (Last: ${hz.lastEvent})` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/5 p-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                Risk Score &amp; Primary Factors
              </span>
              <span className="font-bold text-white">{summary.compositeRiskScore}/100</span>
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-white/85">
              {summary.priority.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>

          {summary.pastEvents && summary.pastEvents.length > 0 && (
            <div className="space-y-1.5 rounded-2xl border border-white/15 bg-white/5 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  <History className="h-3.5 w-3.5 text-amber-400" />
                  Past Disaster Events (IIT Delhi / NASA)
                </span>
                <span className="text-[10px] text-white/60">
                  {summary.pastEvents.length} events
                </span>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto pr-0.5">
                {summary.pastEvents.map((pe) => (
                  <div
                    key={pe.id}
                    className="flex items-center justify-between rounded-xl bg-white/5 px-2 py-1 text-[10px] text-white/80"
                  >
                    <span className="font-medium capitalize text-white">
                      {pe.type} · {pe.date}
                    </span>
                    <span
                      className="max-w-[130px] truncate text-white/60"
                      title={pe.source ?? undefined}
                    >
                      {pe.severity || 'Catalogued'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Shelters */}
        <TabsContent value="shelters" className="max-h-[340px] space-y-2.5 overflow-y-auto pr-0.5">
          {summary.shelters.map(({ shelter, distanceKm, occupancyPct, availableSpaces }) => {
            const isRoutingHere = activeRouteShelterId === shelter.id;
            return (
              <div
                key={shelter.id}
                className={cn(
                  'space-y-2 rounded-2xl border p-3 text-xs transition-colors',
                  isRoutingHere ? 'border-sky-400/60 bg-sky-950/35' : 'border-white/15 bg-white/5',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug text-white">{shelter.name}</p>
                    <p className="text-[11px] text-white/70">
                      {distanceKm} km away · {formatIndianNumber(availableSpaces)} spaces free
                    </p>
                  </div>
                  <Badge
                    variant={
                      occupancyPct > 90
                        ? 'destructive'
                        : occupancyPct >= 70
                          ? 'secondary'
                          : 'outline'
                    }
                    className="shrink-0 text-[10px]"
                  >
                    {occupancyPct}%
                  </Badge>
                </div>
                <CapacityBar
                  current={shelter.currentOccupancy}
                  capacity={shelter.capacity}
                  showCounts={false}
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-white/70">
                    {formatIndianNumber(shelter.currentOccupancy)} /{' '}
                    {formatIndianNumber(shelter.capacity)} occupied
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={isRoutingHere ? 'default' : 'outline'}
                    onClick={() => onShowRouteToShelter?.(summary.center, shelter)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    <Navigation className="h-3 w-3" />
                    Show route
                  </Button>
                </div>
              </div>
            );
          })}
        </TabsContent>

        {/* Tab 3: Red-Zone Priority */}
        <TabsContent value="priority" className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65">
                Priority Score
              </p>
              <p className="mt-1 text-2xl font-light text-white">
                {summary.priority.score}
                <span className="text-xs text-white/60"> / 100</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/65">
                Rank in {summary.state}
              </p>
              <p className="mt-1 flex items-baseline gap-1 text-2xl font-light text-white">
                <span>#{summary.priority.stateRank}</span>
                <span className="text-xs text-white/60">
                  of {summary.priority.stateTotalDistricts}
                </span>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/5 p-3 text-xs">
            <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/70">
              <ListOrdered className="h-3.5 w-3.5" />
              Recommended Action
            </p>
            <Badge className={actionMeta.badgeClass}>{t(actionMeta.labelKey)}</Badge>
            <ul className="mt-2.5 list-disc space-y-1 pl-4 text-white/85">
              {summary.priority.reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>

          {summary.priority.factors && summary.priority.factors.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {summary.priority.factors.map((f) => (
                <span
                  key={f.key}
                  className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] text-white/90"
                >
                  {f.label}: +{f.contribution}
                </span>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Tab 4: Resources */}
        <TabsContent value="resources" className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            {RESOURCE_META.map(({ key, label, icon: Icon }) => {
              const cnt = summary.resources.countsByType[key];
              const modeColor = getResourceModeColor(key);
              return (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/5 px-3 py-2"
                >
                  <span className="flex items-center gap-1.5 text-white/85">
                    <Icon
                      className="h-3.5 w-3.5"
                      style={{ color: modeColor.darkContrastColor }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  <strong className="text-white">
                    {cnt.available}/{cnt.total}
                  </strong>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-2xl border border-white/15 bg-white/5 p-2">
              <Hospital className="mx-auto h-3.5 w-3.5 text-red-300" />
              <p className="mt-0.5 font-bold">{summary.resources.hospitalsNearby}</p>
              <p className="text-[10px] text-white/65">Hospitals</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 p-2">
              <ShieldAlert className="mx-auto h-3.5 w-3.5 text-blue-300" />
              <p className="mt-0.5 font-bold">{summary.resources.schoolsCount}</p>
              <p className="text-[10px] text-white/65">Schools</p>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 p-2">
              <Building2 className="mx-auto h-3.5 w-3.5 text-amber-300" />
              <p className="mt-0.5 font-bold">{summary.resources.bridgesCount}</p>
              <p className="text-[10px] text-white/65">Bridges</p>
            </div>
          </div>

          <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
            {summary.resources.vehiclesAndTeams.map((res) => (
              <div
                key={res.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px]"
              >
                <span className="truncate font-medium text-white">{res.name}</span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                    res.available
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-amber-500/25 text-amber-200',
                  )}
                >
                  {res.available ? 'Ready' : 'Deployed'}
                </span>
              </div>
            ))}
          </div>
        </TabsContent>

        {/* Tab 5: Carrying Capacity */}
        <TabsContent value="capacity" className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CapacityGauge population={summary.population} capacity={summary.carryingCapacity} />
            <div className="flex flex-col justify-center space-y-1.5 rounded-2xl border border-white/15 bg-white/5 p-3 text-xs">
              <p className="text-white/70">
                Density:{' '}
                <strong className="text-white">
                  {formatIndianNumber(summary.densityPerSqKm)} / km²
                </strong>
              </p>
              <p className="text-white/70">
                Area: <strong className="text-white">{summary.areaSqKm} km²</strong>
              </p>
              <p className="text-white/70">
                Gap (without shelter):{' '}
                <strong
                  className={cn(
                    (summary.capacityGap && summary.capacityGap > 0) ||
                      summary.population > summary.carryingCapacity
                      ? 'text-red-300 font-bold'
                      : 'text-emerald-300',
                  )}
                >
                  {formatIndianNumber(
                    summary.capacityGap ?? Math.max(0, summary.population - summary.carryingCapacity),
                  )}
                </strong>
              </p>
              <p className="text-white/70">
                Status:{' '}
                <strong
                  className={cn(
                    'uppercase',
                    summary.capacityStatus === 'over'
                      ? 'text-red-300'
                      : summary.capacityStatus === 'near'
                        ? 'text-orange-300'
                        : 'text-emerald-300',
                  )}
                >
                  {summary.capacityStatus} cap
                </strong>
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
            <CapacityBar
              current={summary.population}
              capacity={summary.carryingCapacity}
              label={`${t('map.population')} vs Safe Cap`}
            />
          </div>

          {summary.vulnerableCounts ? (
            <div className="rounded-2xl border border-white/15 bg-white/5 p-3">
              <div className="flex items-center justify-between text-xs">
                <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-white/70">
                  <Users className="h-3.5 w-3.5" />
                  {t('map.vulnerable')}
                </p>
                <span className="font-bold text-white">
                  {formatCompactIndian(vulnTotal ?? 0)} (
                  {Math.round(((vulnTotal ?? 0) / Math.max(1, summary.population)) * 100)}%)
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-white/90">
                <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
                  Elderly: <strong>{formatIndianNumber(summary.vulnerableCounts.elderly)}</strong>
                </div>
                <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
                  Children: <strong>{formatIndianNumber(summary.vulnerableCounts.children)}</strong>
                </div>
                <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
                  Disabled: <strong>{formatIndianNumber(summary.vulnerableCounts.disabled)}</strong>
                </div>
                <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
                  Pregnant: <strong>{formatIndianNumber(summary.vulnerableCounts.pregnant)}</strong>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/15 bg-white/5 p-3 text-xs text-white/75">
              <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-white/80">
                <Users className="h-3.5 w-3.5" />
                {t('map.vulnerable')}
              </p>
              <p className="mt-1">
                Unavailable — granular demographic breakdown is not published in open public datasets.
              </p>
            </div>
          )}

          {(summary.dataSource || summary.disclaimer || summary.lastUpdated) && (
            <div className="rounded-2xl border border-white/15 bg-white/5 p-3 text-[11px] text-white/70 space-y-1">
              {summary.dataSource && <p>Source: {summary.dataSource}</p>}
              {summary.lastUpdated && (
                <p>Last updated: {new Date(summary.lastUpdated).toLocaleString('en-IN')}</p>
              )}
              {summary.disclaimer && <p className="text-amber-200/90">{summary.disclaimer}</p>}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Button
        className="no-print mt-4 w-full"
        onClick={() => {
          const targetZone = summary.zoneId || summary.id;
          setActiveEvacZoneId(targetZone);
          navigate('/authority/evacuation');
        }}
      >
        <RouteIcon className="h-4 w-4" />
        Plan Evacuation
      </Button>

      {/* Hidden Complete Printable Sheet for Export Summary (PDF) */}
      <div className="print-drawer-sheet hidden space-y-3 pt-4 text-xs text-black">
        <p className="font-bold uppercase">SURAKSHA Region Intelligence Summary</p>
        <p>
          <strong>{summary.name}</strong> ({summary.kind.toUpperCase()}) · {summary.district},{' '}
          {summary.state} · Pop: {formatIndianNumber(summary.population)} · Safe Cap:{' '}
          {formatIndianNumber(summary.carryingCapacity)} · Priority #{summary.priority.stateRank} of{' '}
          {summary.priority.stateTotalDistricts} ({summary.priority.score}/100)
          {summary.isEstimated ? ' [Estimated]' : ''}
        </p>
        <p>
          <strong>Hazards:</strong>{' '}
          {summary.hazards
            .map((h) => `${h.type} (${h.probability}, ${h.seasonalMonths})`)
            .join('; ')}
        </p>
        <p>
          <strong>Nearest Open Shelters:</strong>{' '}
          {summary.shelters
            .map((s) => `${s.shelter.name} (${s.distanceKm} km, ${s.occupancyPct}% occ)`)
            .join('; ')}
        </p>
        <p>
          <strong>Priority Action:</strong> {t(actionMeta.labelKey)} —{' '}
          {summary.priority.reasons.join(' · ')}
        </p>
      </div>
    </motion.aside>
  );
}
