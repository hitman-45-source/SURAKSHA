import { memo, useMemo } from 'react';
import { AlertOctagon, BellRing, Building2, Clock, ShieldAlert, Truck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Alert, Habitation, HazardZone, Resource, Shelter } from '@/types';
import { formatCompactIndian, formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { CountUpValue } from '@/components/common/CountUpValue';
import { StatCard } from '@/components/common/StatCard';

export const KpiHeader = memo(function KpiHeader({
  zones,
  shelters,
  resources,
  alerts,
  habitations = [],
  layout = 'grid',
}: {
  zones: HazardZone[];
  shelters: Shelter[];
  resources: Resource[];
  alerts: Alert[];
  habitations?: Habitation[];
  layout?: 'grid' | 'vertical';
}) {
  const { t } = useTranslation();

  const metrics = useMemo(() => {
    let redZonesCount = 0;
    let peopleInRedZones = 0;
    let populationUnavailable = false;
    let evacuateNowCount = 0;
    let totalMonitoredUnits = zones.length;

    if (habitations.length > 0) {
      const riskCells = habitations.filter(
        (h) => h.riskLevel === 'severe' || h.riskLevel === 'high',
      );
      const severeCells = habitations.filter((h) => h.riskLevel === 'severe');
      const totalPop = riskCells.reduce((sum, h) => sum + (h.population || 0), 0);
      const hasPopData = riskCells.some((h) => typeof h.population === 'number' && h.population > 0);

      redZonesCount = riskCells.length;
      peopleInRedZones = totalPop;
      populationUnavailable = riskCells.length > 0 && !hasPopData;
      evacuateNowCount = severeCells.length;
      totalMonitoredUnits = habitations.length;
    } else {
      const redZones = zones.filter((z) => z.riskLevel === 'severe');
      const highZones = zones.filter((z) => z.riskLevel === 'high');
      const combinedRiskZones = [...redZones, ...highZones];
      const totalPop = combinedRiskZones.reduce((sum, z) => sum + (z.population || 0), 0);
      const hasPop = combinedRiskZones.some((z) => typeof z.population === 'number' && z.population > 0);

      redZonesCount = combinedRiskZones.length;
      peopleInRedZones = totalPop;
      populationUnavailable = combinedRiskZones.length > 0 && !hasPop;
      evacuateNowCount = zones.filter(
        (z) => z.recommendedAction === 'evacuate_now' || z.riskLevel === 'severe',
      ).length;
      totalMonitoredUnits = zones.length;
    }

    const totalShelterCap = shelters.reduce((sum, s) => sum + s.capacity, 0);
    const totalShelterOcc = shelters.reduce((sum, s) => sum + s.currentOccupancy, 0);
    const availableSpaces = Math.max(0, totalShelterCap - totalShelterOcc);

    const overcrowdedOrFull = shelters.filter(
      (s) => s.status === 'full' || s.currentOccupancy / Math.max(1, s.capacity) > 0.9,
    ).length;

    const availableResources = resources.filter((r) => r.available).length;
    const activeSevereHighAlerts = alerts.filter(
      (a) => a.severity === 'severe' || a.severity === 'high',
    ).length;

    return {
      redZonesCount,
      peopleInRedZones,
      populationUnavailable,
      evacuateNowCount,
      totalMonitoredUnits,
      totalShelterCap,
      availableSpaces,
      overcrowdedOrFull,
      availableResources,
      activeSevereHighAlerts,
    };
  }, [zones, shelters, resources, alerts, habitations]);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1 text-[11px] text-white/70">
        <span className="font-semibold uppercase tracking-wider">Live Telemetry</span>
        <span className="inline-flex items-center gap-1.5">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span>{t('kpi.autoRefresh')}</span>
        </span>
      </div>
      <div
        className={cn(
          'grid gap-3',
          layout === 'vertical'
            ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-1'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
        )}
      >
        <StatCard
          title={t('kpi.availableResources')}
          value={
            <>
              <CountUpValue value={metrics.availableResources} /> /{' '}
              {formatIndianNumber(resources.length)}
            </>
          }
          subtitle="Boats, Helis, Buses, NDRF"
          icon={Truck}
          tone="neutral"
        />
        <StatCard
          title={t('kpi.activeAlerts')}
          value={<CountUpValue value={metrics.activeSevereHighAlerts} />}
          subtitle={`${formatIndianNumber(alerts.length)} total broadcasts`}
          icon={BellRing}
          tone={metrics.activeSevereHighAlerts > 0 ? 'danger' : 'neutral'}
        />
        <StatCard
          title={t('kpi.peopleInRedZones')}
          value={
            metrics.populationUnavailable ? (
              <span className="text-lg font-light text-white/70">N/A (no data)</span>
            ) : (
              <CountUpValue value={metrics.peopleInRedZones} compact />
            )
          }
          subtitle={
            metrics.populationUnavailable
              ? `Population unavailable · ${metrics.redZonesCount} risk cells`
              : `${formatIndianNumber(metrics.peopleInRedZones)} in ${metrics.redZonesCount} risk cells`
          }
          icon={Users}
          tone="danger"
        />
        <StatCard
          title={t('kpi.evacuateNowZones')}
          value={<CountUpValue value={metrics.evacuateNowCount} />}
          subtitle={`${formatIndianNumber(metrics.totalMonitoredUnits)} monitored units`}
          icon={ShieldAlert}
          tone={metrics.evacuateNowCount > 0 ? 'danger' : 'neutral'}
        />
        <StatCard
          title={t('kpi.shelterCapacity')}
          value={<CountUpValue value={metrics.availableSpaces} compact />}
          subtitle={`Free of ${formatCompactIndian(metrics.totalShelterCap)} cap`}
          icon={Building2}
          tone={metrics.availableSpaces < metrics.peopleInRedZones ? 'warning' : 'success'}
        />
        <StatCard
          title={t('kpi.overcrowdedShelters')}
          value={<CountUpValue value={metrics.overcrowdedOrFull} />}
          subtitle={`of ${formatIndianNumber(shelters.length)} shelters >90%`}
          icon={AlertOctagon}
          tone={metrics.overcrowdedOrFull > 0 ? 'warning' : 'success'}
        />
      </div>
    </div>
  );
});
