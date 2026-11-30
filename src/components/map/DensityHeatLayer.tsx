import { memo, useEffect } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import { useMap } from 'react-leaflet';
import type { DensityPoint } from '@/types';
import { MapStatusOverlay } from './MapStatusOverlay';

export const DensityHeatLayer = memo(function DensityHeatLayer({
  points,
  visible,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  emptyMessage,
}: {
  points: DensityPoint[];
  visible: boolean;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
}) {
  const map = useMap();

  useEffect(() => {
    if (!visible || points.length === 0) return;

    const layer = L.heatLayer(points, {
      radius: 24,
      blur: 18,
      maxZoom: 12,
      minOpacity: 0.35,
      gradient: {
        0.2: '#22c55e',
        0.5: '#eab308',
        0.75: '#f97316',
        1.0: '#dc2626',
      },
    });

    layer.addTo(map);
    return () => {
      map.removeLayer(layer);
    };
  }, [map, points, visible]);

  if (!visible) return null;

  if (isLoading || isError || (emptyMessage && points.length === 0)) {
    return (
      <MapStatusOverlay
        layerName="Density Heatmap"
        isLoading={isLoading}
        isError={isError}
        errorMessage={errorMessage}
        onRetry={onRetry}
        isEmpty={Boolean(emptyMessage && points.length === 0)}
        emptyMessage={emptyMessage}
      />
    );
  }

  return null;
});
