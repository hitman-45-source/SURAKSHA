import { memo, useMemo } from 'react';
import { Circle, Polyline, Tooltip } from 'react-leaflet';
import type { Allocation, Habitation, Route, Shelter } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { MapStatusOverlay } from './MapStatusOverlay';

const ROUTE_STYLES = {
  land: { color: '#334155', dashArray: undefined, weight: 3.5 },
  water: { color: '#2563eb', dashArray: '8 6', weight: 3.5 },
  air: { color: '#7c3aed', dashArray: '2 6', weight: 3.5 },
};

export const RouteLayer = memo(function RouteLayer({
  routes,
  visible = true,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  emptyMessage,
}: {
  routes: Route[];
  visible?: boolean;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
}) {
  if (!visible) return null;

  return (
    <>
      {(isLoading || isError || (emptyMessage && routes.length === 0)) && (
        <MapStatusOverlay
          layerName="Evacuation Routes"
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isEmpty={Boolean(emptyMessage && routes.length === 0)}
          emptyMessage={emptyMessage}
        />
      )}

      {routes.map((route, idx) => {
        const base = ROUTE_STYLES[route.mode];
        return (
          <Polyline
            key={`${route.mode}-${idx}`}
            positions={route.path}
            pathOptions={{
              color: route.blocked ? '#dc2626' : base.color,
              dashArray: route.blocked ? '6 6' : base.dashArray,
              weight: base.weight,
              opacity: route.blocked ? 0.65 : 0.9,
            }}
          >
            <Tooltip sticky>
              <div className="text-xs">
                <p className="font-bold uppercase">
                  {route.mode} route {route.blocked ? '(BLOCKED)' : ''}
                </p>
                <p>
                  {route.distanceKm} km · ETA {route.etaMinutes}m · {route.vehicleType}
                </p>
                {route.riskNotes && <p className="text-slate-600">{route.riskNotes}</p>}
              </div>
            </Tooltip>
          </Polyline>
        );
      })}
    </>
  );
});

/**
 * Renders exactly ONE route line per habitation to its primary assigned shelter,
 * following road/water/air waypoints so land lines never cross open sea.
 */
export const AllocationLinesLayer = memo(function AllocationLinesLayer({
  allocations,
  habitations,
  shelters,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  emptyMessage,
}: {
  allocations: Allocation[];
  habitations: Habitation[];
  shelters: Shelter[];
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyMessage?: string;
}) {
  const renderedLines = useMemo(() => {
    const habMap = new Map(habitations.map((h) => [h.id, h]));
    const shelterMap = new Map(shelters.map((s) => [s.id, s]));

    // Deduplicate to strictly one line per habitation (picking the primary / largest allocation)
    const primaryByHab = new Map<string, Allocation>();
    for (const alloc of allocations) {
      const existing = primaryByHab.get(alloc.habitationId);
      if (!existing || alloc.people > existing.people) {
        primaryByHab.set(alloc.habitationId, alloc);
      }
    }

    const lines: {
      alloc: Allocation;
      hab: Habitation;
      shelter: Shelter;
      positions: [number, number][];
      style: (typeof ROUTE_STYLES)[keyof typeof ROUTE_STYLES];
    }[] = [];

    for (const alloc of primaryByHab.values()) {
      const hab = habMap.get(alloc.habitationId);
      const shelter = shelterMap.get(alloc.shelterId);
      if (!hab || !shelter) continue;

      const positions: [number, number][] =
        alloc.routePath && alloc.routePath.length >= 2
          ? alloc.routePath
          : [
              [hab.lat, hab.lng],
              [shelter.lat, shelter.lng],
            ];
      lines.push({
        alloc,
        hab,
        shelter,
        positions,
        style: ROUTE_STYLES[alloc.mode],
      });
    }

    return lines;
  }, [allocations, habitations, shelters]);

  return (
    <>
      {(isLoading || isError || (emptyMessage && renderedLines.length === 0)) && (
        <MapStatusOverlay
          layerName="Allocation Routes"
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          onRetry={onRetry}
          isEmpty={Boolean(emptyMessage && renderedLines.length === 0)}
          emptyMessage={emptyMessage}
        />
      )}

      {renderedLines.map(({ alloc, hab, shelter, positions, style }) => (
        <Polyline
          key={alloc.habitationId}
          positions={positions}
          pathOptions={{
            color: style.color,
            dashArray: style.dashArray,
            weight: style.weight,
            opacity: 0.85,
          }}
        >
          <Tooltip sticky>
            <div className="text-xs">
              <p className="font-semibold">
                {hab.name} → {shelter.name}
              </p>
              <p>
                {formatIndianNumber(alloc.people)} people · {alloc.distanceKm} km ·{' '}
                {alloc.mode.toUpperCase()}
                {alloc.vulnerableFirst ? ' · Priority: Vulnerable First' : ''}
              </p>
            </div>
          </Tooltip>
        </Polyline>
      ))}
    </>
  );
});

export const SimulationCircleLayer = memo(function SimulationCircleLayer({
  lat,
  lng,
  radiusKm,
}: {
  lat: number;
  lng: number;
  radiusKm: number;
}) {
  return (
    <Circle
      center={[lat, lng]}
      radius={radiusKm * 1000}
      pathOptions={{
        color: '#dc2626',
        fillColor: '#ef4444',
        fillOpacity: 0.22,
        weight: 2.5,
        className: 'sim-impact-ring',
      }}
    />
  );
});
