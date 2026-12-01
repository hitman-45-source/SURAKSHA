import { memo, useEffect, useMemo, useState } from 'react';
import { CircleMarker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { RISK_LEVELS } from '@/config/riskLevels';
import type { Habitation, HazardZone } from '@/types';
import { formatIndianNumber } from '@/utils/format';

export const VillageDotsLayer = memo(function VillageDotsLayer({
  habitations,
  zones,
  visible = true,
  selectedVillageId,
  onSelectVillage,
}: {
  habitations: Habitation[];
  zones: HazardZone[];
  visible?: boolean;
  selectedVillageId?: string | null;
  onSelectVillage?: (villageId: string, center?: [number, number]) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => map.getZoom());

  useEffect(() => {
    setZoom(map.getZoom());
  }, [map]);

  useMapEvents({
    zoomend: () => {
      setZoom(map.getZoom());
    },
  });

  const zoneById = useMemo(() => new Map(zones.map((z) => [z.id, z])), [zones]);

  if (!visible || zoom < 10) return null;

  return (
    <>
      {habitations.map((hab) => {
        const parentZone = zoneById.get(hab.zoneId);
        const riskLevel = hab.riskLevel ?? parentZone?.riskLevel ?? 'moderate';
        const color = RISK_LEVELS[riskLevel].color;
        const isSelected = selectedVillageId === hab.id;

        return (
          <CircleMarker
            key={hab.id}
            center={[hab.lat, hab.lng]}
            radius={isSelected ? 7.5 : 5}
            pathOptions={{
              color: '#ffffff',
              weight: isSelected ? 2.5 : 1.4,
              fillColor: color,
              fillOpacity: 0.94,
            }}
            eventHandlers={{
              click: (e) => {
                e.originalEvent?.stopPropagation();
                onSelectVillage?.(hab.id, [hab.lat, hab.lng]);
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -4]}>
              <div className="text-xs">
                <p className="font-bold text-slate-900">{hab.name}</p>
                <p className="text-slate-600">
                  {parentZone?.district ?? 'Village'} · {riskLevel.toUpperCase()} RISK
                </p>
                <p className="text-[11px] text-slate-500">
                  Pop: {formatIndianNumber(hab.population)}
                </p>
              </div>
            </Tooltip>
          </CircleMarker>
        );
      })}
    </>
  );
});
