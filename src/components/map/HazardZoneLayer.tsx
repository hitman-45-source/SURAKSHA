import { Fragment, memo, useMemo } from 'react';
import L from 'leaflet';
import { CircleMarker, GeoJSON, Marker, Tooltip } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { HAZARDS } from '@/config/hazards';
import { RISK_LEVELS } from '@/config/riskLevels';
import type { HazardType, HazardZone } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { MapStatusOverlay } from './MapStatusOverlay';

// Inline crisp SVG glyphs matching Lucide icons for Leaflet DivIcon markers
const HAZARD_SVG_PATH: Record<HazardType, string> = {
  flood:
    '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  landslide: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  earthquake: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  cyclone:
    '<path d="M21 4H3"/><path d="M18 8H6"/><path d="M19 12H9"/><path d="M16 16h-6"/><path d="M11 20H9"/>',
  forest_fire:
    '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  heatwave:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  tsunami:
    '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
};

const hazardIconCache = new Map<string, L.DivIcon>();

function getHazardStackIcon(hazards: HazardType[]): L.DivIcon {
  const unique = hazards.slice(0, 3);
  const cacheKey = unique.join('|');
  const cached = hazardIconCache.get(cacheKey);
  if (cached) return cached;

  const badges = unique
    .map((type, idx) => {
      const color = HAZARDS[type].color;
      const offset = idx * -6;
      const tsunamiDot =
        type === 'tsunami'
          ? '<span style="position:absolute;bottom:-1px;right:-1px;width:7px;height:7px;border-radius:9999px;background:#22d3ee;border:1px solid #fff;"></span>'
          : '';
      return `<div style="position:relative;margin-left:${idx === 0 ? 0 : offset}px;width:24px;height:24px;border-radius:9999px;background:${color};border:2px solid #ffffff;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(0,0,0,0.35);">
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${HAZARD_SVG_PATH[type]}</svg>
        ${tsunamiDot}
      </div>`;
    })
    .join('');

  const width = 24 + (unique.length - 1) * 18;
  const icon = L.divIcon({
    className: 'suraksha-hazard-stack',
    html: `<div style="display:flex;align-items:center;">${badges}</div>`,
    iconSize: [width, 24],
    iconAnchor: [width / 2, 12],
  });
  hazardIconCache.set(cacheKey, icon);
  return icon;
}

export const HazardZoneLayer = memo(function HazardZoneLayer({
  zones,
  showPolygons = true,
  showIcons = true,
  selectedZoneId,
  onSelectZone,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  emptyMessage,
}: {
  zones: HazardZone[];
  showPolygons?: boolean;
  showIcons?: boolean;
  selectedZoneId?: string | null;
  onSelectZone?: (zoneId: string) => void;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
}) {
  const zoneEntries = useMemo(
    () =>
      zones.map((zone) => ({
        zone,
        feature: {
          type: 'Feature',
          properties: { id: zone.id },
          geometry: zone.geometry,
        } as GeoJSON.Feature,
        icon: getHazardStackIcon(zone.hazards.map((h) => h.type)),
      })),
    [zones],
  );

  const showOverlay = Boolean(
    isLoading || isError || (emptyMessage && !isLoading && !isError && zones.length === 0),
  );

  return (
    <>
      {showOverlay && (
        <MapStatusOverlay
          layerName="Hazard Zones"
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isEmpty={Boolean(emptyMessage && zones.length === 0)}
          emptyMessage={emptyMessage}
        />
      )}

      {showPolygons &&
        zoneEntries.map(({ zone, feature }) => {
          const cfg = RISK_LEVELS[zone.riskLevel];
          const isSelected = selectedZoneId === zone.id;
          const isSevere = zone.riskLevel === 'severe';

          return (
            <Fragment key={`${zone.id}-${zone.riskLevel}-${isSelected}`}>
              {isSevere && (
                <CircleMarker
                  center={zone.center}
                  radius={26}
                  pathOptions={{
                    color: '#ef4444',
                    fillColor: '#ef4444',
                    fillOpacity: 0.04,
                    weight: 2,
                    className: 'red-zone-ring-pulse',
                    interactive: false,
                  }}
                />
              )}
              <GeoJSON
                data={feature}
                style={() => ({
                  color: isSelected ? '#0f172a' : cfg.color,
                  weight: isSelected ? 4 : isSevere ? 3 : 2,
                  fillColor: cfg.color,
                  fillOpacity: isSevere ? 0.36 : 0.25,
                  className: isSevere ? 'red-zone-pulse' : '',
                })}
                eventHandlers={{
                  click: () => onSelectZone?.(zone.id),
                }}
              >
                <Tooltip sticky>
                  <div className="text-xs">
                    <p className="font-bold">{zone.name}</p>
                    <p className="text-slate-600">
                      {zone.district}, {zone.state} · Score: {zone.compositeRiskScore}/100
                    </p>
                    <p className="font-medium">
                      Pop: {formatIndianNumber(zone.population)} · Cap:{' '}
                      {formatIndianNumber(zone.carryingCapacity)}
                    </p>
                  </div>
                </Tooltip>
              </GeoJSON>
            </Fragment>
          );
        })}

      {showIcons && zoneEntries.length > 0 && (
        <MarkerClusterGroup chunkedLoading chunkInterval={100} maxClusterRadius={40}>
          {zoneEntries.map(({ zone, icon }) => (
            <Marker
              key={`icon-${zone.id}`}
              position={zone.center}
              icon={icon}
              eventHandlers={{
                click: () => onSelectZone?.(zone.id),
              }}
            />
          ))}
        </MarkerClusterGroup>
      )}
    </>
  );
});
