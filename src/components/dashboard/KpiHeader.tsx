import { memo, useMemo } from 'react';
import { AlertOctagon, BellRing, Building2, Clock, ShieldAlert, Truck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Alert, HazardZone, Resource, Shelter } from '@/types';
import { formatCompactIndian, formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { StatCard } from '@/components/common/StatCard';

export const KpiHeader = memo(function KpiHeader({
  zones,
  shelters,
  resources,
  alerts,
  layout = 'grid',
}: {
  zones: HazardZone[];
  shelters: Shelter[];
  resources: Resource[];
  alerts: Alert[];
  layout?: 'grid' | 'vertical';
}) {
  const { t } = useTranslation();

  const metrics = useMemo(() => {
    const redZones = zones.filter((z) => z.riskLevel === 'severe');
    const peopleInRedZones = redZones.reduce((sum, z) => sum + z.population, 0);
    const evacuateNowCount = zones.filter((z) => z.recommendedAction === 'evacuate_now').length;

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
      redZonesCount: redZones.length,
      peopleInRedZones,
      evacuateNowCount,
      totalShelterCap,
      availableSpaces,
      overcrowdedOrFull,
      availableResources,
      activeSevereHighAlerts,
    };
  }, [zones, shelters, resources, alerts]);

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
          title={t('kpi.peopleInRedZones')}
          value={formatCompactIndian(metrics.peopleInRedZones)}
          subtitle={`${formatIndianNumber(metrics.peopleInRedZones)} in ${metrics.redZonesCount} severe zones`}
          icon={Users}
          tone="danger"
        />
        <StatCard
          title={t('kpi.evacuateNowZones')}
          value={formatIndianNumber(metrics.evacuateNowCount)}
          subtitle={`${formatIndianNumber(zones.length)} total monitored`}
          icon={ShieldAlert}
          tone={metrics.evacuateNowCount > 0 ? 'danger' : 'neutral'}
        />
        <StatCard
          title={t('kpi.shelterCapacity')}
          value={formatCompactIndian(metrics.availableSpaces)}
          subtitle={`Free of ${formatCompactIndian(metrics.totalShelterCap)} cap`}
          icon={Building2}
          tone={metrics.availableSpaces < metrics.peopleInRedZones ? 'warning' : 'success'}
        />
        <StatCard
          title={t('kpi.overcrowdedShelters')}
          value={formatIndianNumber(metrics.overcrowdedOrFull)}
          subtitle={`of ${formatIndianNumber(shelters.length)} shelters >90%`}
          icon={AlertOctagon}
          tone={metrics.overcrowdedOrFull > 0 ? 'warning' : 'success'}
        />
        <StatCard
          title={t('kpi.availableResources')}
          value={`${formatIndianNumber(metrics.availableResources)} / ${formatIndianNumber(resources.length)}`}
          subtitle="Boats, Helis, Buses, NDRF"
          icon={Truck}
          tone="neutral"
        />
        <StatCard
          title={t('kpi.activeAlerts')}
          value={formatIndianNumber(metrics.activeSevereHighAlerts)}
          subtitle={`${formatIndianNumber(alerts.length)} total broadcasts`}
          icon={BellRing}
          tone={metrics.activeSevereHighAlerts > 0 ? 'danger' : 'neutral'}
        />
      </div>
    </div>
  );
});
