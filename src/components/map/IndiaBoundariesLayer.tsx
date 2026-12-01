import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { GeoJSON } from 'react-leaflet';
import { RISK_LEVELS } from '@/config/riskLevels';
import { getBackendDistrictId } from '@/config/regions';
import type { DistrictGeoCollection, DistrictGeoFeature, HazardZone, StateGeoCollection } from '@/types';
import { MapStatusOverlay } from './MapStatusOverlay';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const IndiaBoundariesLayer = memo(function IndiaBoundariesLayer({
  statesData,
  districtsData,
  showStates = true,
  showDistricts = true,
  selectedDistrictId,
  zones = [],
  onSelectDistrict,
  isLoading,
  isError,
  errorMessage,
  onRetry,
}: {
  statesData?: StateGeoCollection;
  districtsData?: DistrictGeoCollection;
  showStates?: boolean;
  showDistricts?: boolean;
  selectedDistrictId?: string | null;
  zones?: HazardZone[];
  onSelectDistrict?: (districtId: string, center?: [number, number]) => void;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
}) {
  const districtGeoRef = useRef<L.GeoJSON | null>(null);

  const zoneByCanonical = useMemo(() => {
    const map = new Map<string, HazardZone>();
    zones.forEach((z) => {
      map.set(z.id, z);
      const canonical = getBackendDistrictId(z.id);
      if (canonical) map.set(canonical, z);
      map.set(z.district.toLowerCase(), z);
    });
    return map;
  }, [zones]);

  const districtStyle = useCallback(
    (feature?: GeoJSON.Feature): L.PathOptions => {
      const props = (feature as DistrictGeoFeature | undefined)?.properties;
      const canonical = props ? getBackendDistrictId(props.district, props.id) : '';
      const matched = canonical ? zoneByCanonical.get(canonical) : undefined;
      const risk = matched?.riskLevel ?? props?.riskLevel ?? 'low';
      const color = RISK_LEVELS[risk].color;
      const isSelected = Boolean(
        selectedDistrictId &&
          (props?.id === selectedDistrictId ||
            (props?.district &&
              getBackendDistrictId(props.district) === getBackendDistrictId(selectedDistrictId))),
      );

      return {
        color: isSelected ? '#ffffff' : color,
        weight: isSelected ? 2.8 : 0.85,
        opacity: isSelected ? 1 : 0.65,
        fillColor: color,
        fillOpacity: isSelected ? 0.42 : 0.18,
      };
    },
    [selectedDistrictId, zoneByCanonical],
  );

  // Sync style dynamically when selectedDistrictId changes without remounting 594 features
  useEffect(() => {
    const layerGroup = districtGeoRef.current;
    if (!layerGroup) return;
    layerGroup.setStyle(districtStyle as L.StyleFunction);
  }, [districtStyle]);

  const onEachDistrict = useCallback(
    (feature: GeoJSON.Feature, layer: L.Layer) => {
      const props = (feature as DistrictGeoFeature).properties;
      if (!props) return;

      const canonical = getBackendDistrictId(props.district, props.id);
      const matched = canonical ? zoneByCanonical.get(canonical) : undefined;
      const riskLevel = matched?.riskLevel ?? props.riskLevel ?? 'low';
      const riskScore = matched?.compositeRiskScore ?? props.riskScore ?? 35;

      const riskLabel =
        riskLevel === 'severe'
          ? 'Red Zone (Severe)'
          : riskLevel === 'high'
            ? 'High Risk'
            : riskLevel === 'moderate'
              ? 'Moderate Risk'
              : 'Low Risk';

      layer.bindTooltip(
        `<div class="text-xs">
          <div class="font-bold text-slate-900">${escapeHtml(props.district)}</div>
          <div class="text-slate-600">${escapeHtml(props.state)} · ${riskLabel} (${riskScore}/100)</div>
        </div>`,
        { sticky: true, direction: 'top' },
      );

      layer.on({
        mouseover: (e: L.LeafletMouseEvent) => {
          const pathLayer = e.target as L.Path;
          pathLayer.setStyle({
            weight: 2.5,
            color: '#ffffff',
            opacity: 0.95,
            fillOpacity: 0.4,
          });
          if ('bringToFront' in pathLayer && typeof pathLayer.bringToFront === 'function') {
            pathLayer.bringToFront();
          }
        },
        mouseout: (e: L.LeafletMouseEvent) => {
          districtGeoRef.current?.resetStyle(e.target as L.Path);
        },
        click: (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e);
          const resolvedId =
            getBackendDistrictId(props.district, props.id) || props.district || props.id;
          onSelectDistrict?.(resolvedId, props.center);
        },
      });
    },
    [onSelectDistrict, zoneByCanonical],
  );

  const stateStyle = useMemo<L.PathOptions>(
    () => ({
      color: 'rgba(226, 232, 240, 0.55)',
      weight: 1.5,
      fillOpacity: 0,
      interactive: false,
    }),
    [],
  );

  return (
    <>
      {(isLoading || isError) && (
        <MapStatusOverlay
          layerName="India District Boundaries"
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={onRetry}
        />
      )}

      {showDistricts && districtsData && (
        <GeoJSON
          ref={districtGeoRef}
          key="india-districts-layer"
          data={districtsData as unknown as GeoJSON.GeoJsonObject}
          style={districtStyle as L.StyleFunction}
          onEachFeature={onEachDistrict}
        />
      )}

      {showStates && statesData && (
        <GeoJSON
          key="india-states-layer"
          data={statesData as unknown as GeoJSON.GeoJsonObject}
          style={() => stateStyle}
          interactive={false}
        />
      )}
    </>
  );
});
