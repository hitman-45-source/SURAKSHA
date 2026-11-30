import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building,
  Hospital,
  Route as RouteIcon,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { RECOMMENDED_ACTION_META } from '@/config/riskLevels';
import { useAppStore } from '@/store/useAppStore';
import type { HazardZone } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { CapacityBar } from '@/components/common/CapacityBar';
import { HazardIcon } from '@/components/common/HazardIcon';
import { RiskBadge } from '@/components/common/RiskBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function ZoneDetailDrawer({
  zone,
  onClose,
}: {
  zone: HazardZone | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setActiveEvacZoneId = useAppStore((s) => s.setActiveEvacZoneId);

  if (!zone) return null;

  const actionMeta = RECOMMENDED_ACTION_META[zone.recommendedAction];
  const vulnTotal =
    zone.vulnerableCounts.elderly +
    zone.vulnerableCounts.children +
    zone.vulnerableCounts.disabled +
    zone.vulnerableCounts.pregnant;

  return (
    <aside
      aria-label={t('map.zoneDetails')}
      className="flex w-full flex-col overflow-y-auto rounded-3xl border border-white/25 bg-slate-950/65 p-5 text-white backdrop-blur-2xl shadow-2xl"
    >
      <div className="flex items-start justify-between gap-2 border-b border-white/15 pb-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
            {zone.id} · {zone.district}, {zone.state}
          </p>
          <h2 className="mt-0.5 text-lg font-bold leading-snug text-white">{zone.name}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close zone details"
          className="rounded-full p-1.5 text-white/70 hover:bg-white/15 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <RiskBadge level={zone.riskLevel} score={zone.compositeRiskScore} />
        <Badge className={actionMeta.badgeClass}>{t(actionMeta.labelKey)}</Badge>
        <Badge variant="outline">Priority #{zone.priorityRank}</Badge>
      </div>

      {zone.roadsBlocked && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl border border-red-400/50 bg-red-600/25 px-3 py-2 text-xs font-medium text-red-100">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{t('map.roadsBlockedBadge')}</span>
        </div>
      )}

      {/* Carrying Capacity */}
      <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-3.5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/70">
          {t('map.carryingCapacity')}
        </p>
        <CapacityBar
          current={zone.population}
          capacity={zone.carryingCapacity}
          label={`${t('map.population')} vs Safe Cap`}
        />
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-white/85">
          <div>
            <span className="text-white/65">{t('map.density')}:</span>{' '}
            <span className="font-semibold">{formatIndianNumber(zone.densityPerSqKm)} / km²</span>
          </div>
          <div>
            <span className="text-white/65">Area:</span>{' '}
            <span className="font-semibold">{zone.areaSqKm} km²</span>
          </div>
        </div>
      </div>

      {/* Hazards Breakdown */}
      <div className="mt-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-white/70">
          {t('citizen.possibleHazards')}
        </p>
        <div className="space-y-2">
          {zone.hazards.map((hz) => (
            <div
              key={hz.type}
              className="flex items-center justify-between rounded-2xl border border-white/15 bg-white/5 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <HazardIcon type={hz.type} showLabel size="sm" />
              </div>
              <div className="text-right">
                <RiskBadge level={hz.level} score={hz.score} />
                <p className="mt-0.5 text-[11px] text-white/65">
                  {hz.historicalEvents} events · Last: {hz.lastEvent ?? 'N/A'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Vulnerable Demographics */}
      <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-3.5">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70">
            <Users className="h-3.5 w-3.5" />
            {t('map.vulnerable')}
          </p>
          <span className="text-xs font-bold text-white">
            {formatIndianNumber(vulnTotal)} (
            {Math.round((vulnTotal / Math.max(1, zone.population)) * 100)}%)
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs text-white/90">
          <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
            Elderly: <strong>{formatIndianNumber(zone.vulnerableCounts.elderly)}</strong>
          </div>
          <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
            Children: <strong>{formatIndianNumber(zone.vulnerableCounts.children)}</strong>
          </div>
          <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
            Disabled: <strong>{formatIndianNumber(zone.vulnerableCounts.disabled)}</strong>
          </div>
          <div className="rounded-xl bg-white/10 px-2.5 py-1.5">
            Pregnant: <strong>{formatIndianNumber(zone.vulnerableCounts.pregnant)}</strong>
          </div>
        </div>
      </div>

      {/* Infrastructure */}
      <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-3.5">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white/70">
          <Building className="h-3.5 w-3.5" />
          {t('map.infrastructure')}
        </p>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-xl bg-white/10 p-2">
            <Hospital className="mx-auto h-3.5 w-3.5 text-red-300" />
            <p className="mt-0.5 font-bold">{zone.infrastructure.hospitals}</p>
            <p className="text-[10px] text-white/65">Hospitals</p>
          </div>
          <div className="rounded-xl bg-white/10 p-2">
            <ShieldAlert className="mx-auto h-3.5 w-3.5 text-blue-300" />
            <p className="mt-0.5 font-bold">{zone.infrastructure.schools}</p>
            <p className="text-[10px] text-white/65">Schools</p>
          </div>
          <div className="rounded-xl bg-white/10 p-2">
            <RouteIcon className="mx-auto h-3.5 w-3.5 text-amber-300" />
            <p className="mt-0.5 font-bold">{zone.infrastructure.bridges}</p>
            <p className="text-[10px] text-white/65">Bridges</p>
          </div>
        </div>
      </div>

      <Button
        className="mt-4 w-full"
        onClick={() => {
          setActiveEvacZoneId(zone.id);
          navigate('/authority/evacuation');
        }}
      >
        <RouteIcon className="h-4 w-4" />
        {t('map.openEvacPlanner')}
      </Button>
    </aside>
  );
}
