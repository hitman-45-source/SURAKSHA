import { memo, useMemo } from 'react';
import L from 'leaflet';
import { Marker, Popup } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { getResourceModeColor } from '@/config/transportColors';
import type { Resource, ResourceType } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { MapStatusOverlay } from './MapStatusOverlay';

const RESOURCE_BADGE: Record<ResourceType, { short: string; color: string }> = {
  boat: { short: 'BOAT', color: getResourceModeColor('boat').darkContrastColor },
  helicopter: { short: 'HELI', color: getResourceModeColor('helicopter').darkContrastColor },
  bus: { short: 'BUS', color: getResourceModeColor('bus').darkContrastColor },
  truck: { short: 'TRK', color: getResourceModeColor('truck').darkContrastColor },
  ambulance: { short: 'AMB', color: getResourceModeColor('ambulance').darkContrastColor },
  ndrf_team: { short: 'NDRF', color: getResourceModeColor('ndrf_team').darkContrastColor },
};

const resourceIconCache = new Map<string, L.DivIcon>();

function getResourceIcon(resource: Resource): L.DivIcon {
  const key = `${resource.type}|${resource.available}`;
  const cached = resourceIconCache.get(key);
  if (cached) return cached;

  const meta = RESOURCE_BADGE[resource.type];
  const opacity = resource.available ? '1' : '0.55';
  const icon = L.divIcon({
    className: 'suraksha-resource-marker',
    html: `<div style="opacity:${opacity};background:${meta.color};color:#fff;border:1.5px solid #fff;border-radius:4px;padding:1px 5px;font-size:10px;font-weight:700;box-shadow:0 1px 4px rgba(0,0,0,0.35);white-space:nowrap;">${meta.short}</div>`,
    iconSize: [42, 18],
    iconAnchor: [21, 9],
  });
  resourceIconCache.set(key, icon);
  return icon;
}

export const ResourceMarkers = memo(function ResourceMarkers({
  resources,
  visible = true,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  emptyMessage,
}: {
  resources: Resource[];
  visible?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
}) {
  const entries = useMemo(
    () =>
      resources.map((res) => ({
        res,
        icon: getResourceIcon(res),
      })),
    [resources],
  );

  if (!visible) return null;

  return (
    <>
      {(isLoading || isError || (emptyMessage && resources.length === 0)) && (
        <MapStatusOverlay
          layerName="Response Assets"
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isEmpty={Boolean(emptyMessage && resources.length === 0)}
          emptyMessage={emptyMessage}
        />
      )}

      {entries.length > 0 && (
        <MarkerClusterGroup chunkedLoading chunkInterval={100} maxClusterRadius={40}>
          {entries.map(({ res, icon }) => (
            <Marker key={res.id} position={[res.baseLat, res.baseLng]} icon={icon}>
              <Popup>
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-slate-900">{res.name}</p>
                  <p className="text-slate-600">
                    Type: {res.type.replace('_', ' ')} · Cap: {formatIndianNumber(res.capacity)} ·
                    Speed: {res.speedKmph} km/h
                  </p>
                  <p
                    className={
                      res.available
                        ? 'font-semibold text-emerald-700'
                        : 'font-semibold text-amber-700'
                    }
                  >
                    {res.available
                      ? 'Available for Dispatch'
                      : `Deployed (${res.assignedZoneId ?? 'Active Task'})`}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}
        </MarkerClusterGroup>
      )}
    </>
  );
});
