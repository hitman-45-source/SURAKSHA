import { useEffect } from 'react';
import L from 'leaflet';
import 'leaflet.heat';
import { useMap } from 'react-leaflet';
import type { DensityPoint } from '@/types';

export function DensityHeatLayer({
  points,
  visible,
}: {
  points: DensityPoint[];
  visible: boolean;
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

  return null;
}
