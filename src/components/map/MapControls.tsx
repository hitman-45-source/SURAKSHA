import { Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_HAZARD_TYPES, HAZARDS } from '@/config/hazards';
import { RISK_LEVELS, RISK_ORDER } from '@/config/riskLevels';
import { TRANSPORT_COLORS } from '@/config/transportColors';
import { useAppStore } from '@/store/useAppStore';
import { Switch } from '@/components/ui/controls';
import { cn } from '@/lib/utils';

export function LayerToggle() {
  const { t } = useTranslation();
  const layerVisibility = useAppStore((s) => s.layerVisibility);
  const toggleLayer = useAppStore((s) => s.toggleLayer);

  const items: { key: keyof typeof layerVisibility; labelKey: string }[] = [
    { key: 'districts', labelKey: 'map.districts' },
    { key: 'states', labelKey: 'map.states' },
    { key: 'villages', labelKey: 'map.villages' },
    { key: 'zones', labelKey: 'map.hazardZones' },
    { key: 'hazardIcons', labelKey: 'map.hazardIcons' },
    { key: 'heatmap', labelKey: 'map.heatmap' },
    { key: 'shelters', labelKey: 'map.shelters' },
    { key: 'resources', labelKey: 'map.resources' },
    { key: 'routes', labelKey: 'map.routes' },
  ];

  return (
    <div
      className="rounded-3xl border border-white/20 bg-slate-950/75 p-3.5 text-white shadow-xl backdrop-blur-xl"
      role="region"
      aria-label={t('map.layers')}
    >
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/75">
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t('map.layers')}</span>
      </div>
      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
        {items.map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-center justify-between gap-3 text-xs text-white/90"
          >
            <span>{t(item.labelKey)}</span>
            <Switch
              checked={layerVisibility[item.key]}
              onCheckedChange={() => toggleLayer(item.key)}
              aria-label={t(item.labelKey)}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function LegendPanel() {
  const { t } = useTranslation();

  return (
    <div
      className="rounded-3xl border border-white/20 bg-slate-950/75 p-3.5 text-xs text-white shadow-xl backdrop-blur-xl"
      role="region"
      aria-label={t('map.legend')}
    >
      <p className="mb-2 font-semibold uppercase tracking-wider text-white/75">{t('map.legend')}</p>

      <div className="space-y-1.5">
        {RISK_ORDER.map((lvl) => (
          <div key={lvl} className="flex items-center gap-2 text-white/90">
            <span
              className={cn(
                'h-3 w-3 rounded-xs border border-white/30',
                lvl === 'severe' && 'animate-pulse',
              )}
              style={{ backgroundColor: RISK_LEVELS[lvl].color }}
            />
            <span>{t(RISK_LEVELS[lvl].labelKey)}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 space-y-1 border-t border-white/15 pt-2 text-white/85">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
          <span>{t('map.shelterLow')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          <span>{t('map.shelterMed')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
          <span>{t('map.shelterHigh')}</span>
        </div>
      </div>

      <div className="mt-3 space-y-1.5 border-t border-white/15 pt-2 text-white/85">
        <div className="flex items-center gap-2">
          <span
            className="h-1 w-5 rounded-full"
            style={{
              backgroundColor: TRANSPORT_COLORS.land.darkContrastColor,
              boxShadow: `0 0 6px ${TRANSPORT_COLORS.land.darkContrastColor}90`,
            }}
          />
          <span>{t('modes.land')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="h-1 w-5 rounded-full border-b-2 border-dashed"
            style={{
              borderColor: TRANSPORT_COLORS.water.darkContrastColor,
              boxShadow: `0 0 6px ${TRANSPORT_COLORS.water.darkContrastColor}90`,
            }}
          />
          <span>{t('modes.water')}</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="h-1 w-5 rounded-full border-b-2 border-dotted"
            style={{
              borderColor: TRANSPORT_COLORS.air.darkContrastColor,
              boxShadow: `0 0 6px ${TRANSPORT_COLORS.air.darkContrastColor}90`,
            }}
          />
          <span>{t('modes.air')}</span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-white/15 pt-2">
        {ALL_HAZARD_TYPES.map((hz) => {
          const Icon = HAZARDS[hz].icon;
          return (
            <span
              key={hz}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-white/90"
            >
              <span
                className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: HAZARDS[hz].color }}
              >
                <Icon className="h-2.5 w-2.5" />
              </span>
              {t(HAZARDS[hz].labelKey)}
            </span>
          );
        })}
      </div>
    </div>
  );
}
