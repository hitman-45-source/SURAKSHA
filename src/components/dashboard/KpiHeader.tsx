import { AlertOctagon, BellRing, Building2, Clock, ShieldAlert, Truck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Alert, HazardZone, Resource, Shelter } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { cn } from '@/lib/utils';
import { StatCard } from '@/components/common/StatCard';

export function KpiHeader({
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
          value={formatIndianNumber(peopleInRedZones)}
          subtitle={`${redZones.length} severe zones`}
          icon={Users}
          tone="danger"
        />
        <StatCard
          title={t('kpi.evacuateNowZones')}
          value={evacuateNowCount}
          subtitle={`${zones.length} total monitored`}
          icon={ShieldAlert}
          tone={evacuateNowCount > 0 ? 'danger' : 'neutral'}
        />
        <StatCard
          title={t('kpi.shelterCapacity')}
          value={formatIndianNumber(availableSpaces)}
          subtitle={`Free of ${formatIndianNumber(totalShelterCap)} cap`}
          icon={Building2}
          tone={availableSpaces < peopleInRedZones ? 'warning' : 'success'}
        />
        <StatCard
          title={t('kpi.overcrowdedShelters')}
          value={overcrowdedOrFull}
          subtitle={`of ${shelters.length} shelters >90%`}
          icon={AlertOctagon}
          tone={overcrowdedOrFull > 0 ? 'warning' : 'success'}
        />
        <StatCard
          title={t('kpi.availableResources')}
          value={`${availableResources} / ${resources.length}`}
          subtitle="Boats, Helis, Buses, NDRF"
          icon={Truck}
          tone="neutral"
        />
        <StatCard
          title={t('kpi.activeAlerts')}
          value={activeSevereHighAlerts}
          subtitle={`${alerts.length} total broadcasts`}
          icon={BellRing}
          tone={activeSevereHighAlerts > 0 ? 'danger' : 'neutral'}
        />
      </div>
    </div>
  );
}
