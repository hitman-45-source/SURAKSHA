import { memo, useMemo } from 'react';
import L from 'leaflet';
import { Marker, Popup } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import type { Shelter } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { MapStatusOverlay } from './MapStatusOverlay';

export interface ShelterProjectedStat {
  existingOccupancy: number;
  newlyAllocated: number;
  projectedOccupancy: number;
  projectedPct: number;
  isPreExistingOver90: boolean;
  isOver90: boolean;
}

const shelterIconCache = new Map<string, L.DivIcon>();

function getShelterColor(shelter: Shelter, stat?: ShelterProjectedStat): string {
  if (shelter.status === 'full' || shelter.status === 'closed') return '#dc2626';
  const occ = stat ? stat.projectedOccupancy : shelter.currentOccupancy;
  const ratio = occ / Math.max(1, shelter.capacity);
  if (ratio > 0.9) return '#dc2626';
  if (ratio >= 0.7) return '#d97706';
  return '#16a34a';
}

function getShelterDivIcon(shelter: Shelter, stat?: ShelterProjectedStat): L.DivIcon {
  const color = getShelterColor(shelter, stat);
  const occ = stat ? stat.projectedOccupancy : shelter.currentOccupancy;
  const pct = stat ? stat.projectedPct : Math.round((occ / Math.max(1, shelter.capacity)) * 100);
  const overCap = stat ? stat.isOver90 : pct > 90 || shelter.status === 'full';
  const key = `${color}|${pct}|${overCap}`;
  const cached = shelterIconCache.get(key);
  if (cached) return cached;

  const label = overCap ? `S · ${pct}% FULL` : `S · ${pct}%`;
  const width = overCap ? 84 : 56;

  const icon = L.divIcon({
    className: 'suraksha-shelter-marker',
    html: `<div style="background:${color};color:#fff;border:2px solid #fff;border-radius:8px;padding:2px 6px;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.35);white-space:nowrap;text-align:center;">${label}</div>`,
    iconSize: [width, 24],
    iconAnchor: [width / 2, 12],
  });
  shelterIconCache.set(key, icon);
  return icon;
}

export const ShelterMarkers = memo(function ShelterMarkers({
  shelters,
  visible = true,
  projectedStats,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  emptyMessage,
}: {
  shelters: Shelter[];
  visible?: boolean;
  projectedStats?: Map<string, ShelterProjectedStat>;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
}) {
  const renderedShelters = useMemo(
    () =>
      shelters.map((shelter) => {
        const stat = projectedStats?.get(shelter.id);
        const existingOcc = stat ? stat.existingOccupancy : shelter.currentOccupancy;
        const added = stat ? stat.newlyAllocated : 0;
        const projectedOcc = stat ? stat.projectedOccupancy : shelter.currentOccupancy;
        const pct = stat
          ? stat.projectedPct
          : Math.round((projectedOcc / Math.max(1, shelter.capacity)) * 100);
        const remaining = Math.max(0, shelter.capacity - projectedOcc);
        const isOverCap = stat
          ? stat.isPreExistingOver90 || stat.isOver90
          : pct > 90 || shelter.status === 'full';
        const icon = getShelterDivIcon(shelter, stat);

        return {
          shelter,
          stat,
          existingOcc,
          added,
          projectedOcc,
          pct,
          remaining,
          isOverCap,
          icon,
        };
      }),
    [shelters, projectedStats],
  );

  if (!visible) return null;

  return (
    <>
      {(isLoading || isError || (emptyMessage && shelters.length === 0)) && (
        <MapStatusOverlay
          layerName="Shelters"
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isEmpty={Boolean(emptyMessage && shelters.length === 0)}
          emptyMessage={emptyMessage}
        />
      )}

      {renderedShelters.length > 0 && (
        <MarkerClusterGroup chunkedLoading chunkInterval={100} maxClusterRadius={45}>
          {renderedShelters.map(
            ({
              shelter,
              stat,
              existingOcc,
              added,
              projectedOcc,
              pct,
              remaining,
              isOverCap,
              icon,
            }) => (
              <Marker
                key={`${shelter.id}-${projectedOcc}`}
                position={[shelter.lat, shelter.lng]}
                icon={icon}
              >
                <Popup>
                  <div className="min-w-[215px] space-y-1.5 text-xs">
                    <p className="font-bold text-slate-900">{shelter.name}</p>
                    <p className="capitalize text-slate-600">
                      {shelter.type.replace('_', ' ')} · {shelter.district}, {shelter.state}
                    </p>
                    {isOverCap && (
                      <p className="rounded bg-red-100 px-2 py-1 font-bold text-red-700">
                        Over capacity – no new intake
                      </p>
                    )}
                    <div className="rounded bg-slate-100 p-1.5">
                      <p className="font-semibold text-slate-900">
                        Total: {formatIndianNumber(projectedOcc)} /{' '}
                        {formatIndianNumber(shelter.capacity)} ({pct}%)
                      </p>
                      {stat && (
                        <p className="text-slate-700">
                          Existing: {formatIndianNumber(existingOcc)} · Newly Allocated:{' '}
                          {formatIndianNumber(added)}
                        </p>
                      )}
                      <p className="text-slate-600">
                        Spaces left: {formatIndianNumber(remaining)} · Status:{' '}
                        <span className="font-semibold uppercase">{shelter.status}</span>
                      </p>
                    </div>
                    <p className="text-slate-600">Safe from: {shelter.isSafeFrom.join(', ')}</p>
                    <p className="text-slate-600">Contact: {shelter.contact}</p>
                  </div>
                </Popup>
              </Marker>
            ),
          )}
        </MarkerClusterGroup>
      )}
    </>
  );
});
