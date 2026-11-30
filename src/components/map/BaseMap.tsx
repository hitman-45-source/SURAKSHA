import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { cn } from '@/lib/utils';
import { MapStatusOverlay } from './MapStatusOverlay';

function ViewportController({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(center, zoom, { duration: 0.65 });
  }, [map, center, zoom]);
  return null;
}

function MapClickListener({ onClick }: { onClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onClick?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export function BaseMap({
  center = [21.5, 81.5],
  zoom = 5,
  className,
  onMapClick,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  isEmpty,
  emptyMessage,
  onEmptyAction,
  emptyActionLabel,
  children,
}: {
  center?: [number, number];
  zoom?: number;
  className?: string;
  onMapClick?: (lat: number, lng: number) => void;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  onEmptyAction?: () => void;
  emptyActionLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-3xl border border-white/20 bg-slate-950/40 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.35)]',
        className,
      )}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        scrollWheelZoom
        className="h-full w-full"
        attributionControl
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ViewportController center={center} zoom={zoom} />
        {onMapClick && <MapClickListener onClick={onMapClick} />}
        {children}
      </MapContainer>

      <MapStatusOverlay
        isLoading={isLoading}
        isError={isError}
        errorMessage={errorMessage}
        onRetry={onRetry}
        isEmpty={isEmpty}
        emptyMessage={emptyMessage}
        onEmptyAction={onEmptyAction}
        emptyActionLabel={emptyActionLabel}
        position="center"
      />
    </div>
  );
}
