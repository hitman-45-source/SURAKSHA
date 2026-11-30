import { Fragment, memo, useMemo } from 'react';
import { Circle, Polyline, Tooltip } from 'react-leaflet';
import { ROUTE_OUTLINE_COLOR, TRANSPORT_COLORS } from '@/config/transportColors';
import type { Allocation, Habitation, Route, Shelter, TransportMode } from '@/types';
import { formatIndianNumber } from '@/utils/format';
import { MapStatusOverlay } from './MapStatusOverlay';

const ROUTE_STYLES: Record<
  TransportMode,
  { color: string; dashArray?: string; weight: number; flowClass: string }
> = {
  land: {
    color: TRANSPORT_COLORS.land.darkContrastColor,
    dashArray: TRANSPORT_COLORS.land.dashArray,
    weight: TRANSPORT_COLORS.land.weight,
    flowClass: TRANSPORT_COLORS.land.flowClass,
  },
  water: {
    color: TRANSPORT_COLORS.water.darkContrastColor,
    dashArray: TRANSPORT_COLORS.water.dashArray,
    weight: TRANSPORT_COLORS.water.weight,
    flowClass: TRANSPORT_COLORS.water.flowClass,
  },
  air: {
    color: TRANSPORT_COLORS.air.darkContrastColor,
    dashArray: TRANSPORT_COLORS.air.dashArray,
    weight: TRANSPORT_COLORS.air.weight,
    flowClass: TRANSPORT_COLORS.air.flowClass,
  },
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
        const isLandFlow = !route.blocked && route.mode === 'land';
        return (
          <Fragment key={`${route.mode}-${idx}`}>
            {/* White outline/glow so route line stands out with high contrast */}
            <Polyline
              positions={route.path}
              pathOptions={{
                color: ROUTE_OUTLINE_COLOR,
                weight: base.weight + 3,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                interactive: false,
              }}
            />
            {/* Colored route line in Indian Flag palette */}
            <Polyline
              positions={route.path}
              pathOptions={{
                color: route.blocked ? '#dc2626' : base.color,
                dashArray: route.blocked ? '6 6' : base.dashArray,
                weight: base.weight,
                opacity: route.blocked ? 0.75 : 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                className: route.blocked || isLandFlow ? undefined : base.flowClass,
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
            {isLandFlow && (
              <Polyline
                positions={route.path}
                pathOptions={{
                  color: '#e2e8f0',
                  dashArray: '8 14',
                  weight: 1.8,
                  opacity: 0.85,
                  className: base.flowClass,
                  interactive: false,
                }}
              />
            )}
          </Fragment>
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

      {renderedLines.map(({ alloc, hab, shelter, positions, style }) => {
        const isLandFlow = alloc.mode === 'land';
        return (
          <Fragment key={alloc.habitationId}>
            {/* White outline/glow underneath */}
            <Polyline
              positions={positions}
              pathOptions={{
                color: ROUTE_OUTLINE_COLOR,
                weight: style.weight + 3,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                interactive: false,
              }}
            />
            {/* Colored route line in Indian Flag palette */}
            <Polyline
              positions={positions}
              pathOptions={{
                color: style.color,
                dashArray: style.dashArray,
                weight: style.weight,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                className: isLandFlow ? undefined : style.flowClass,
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
            {isLandFlow && (
              <Polyline
                positions={positions}
                pathOptions={{
                  color: '#e2e8f0',
                  dashArray: '8 14',
                  weight: 1.8,
                  opacity: 0.82,
                  className: style.flowClass,
                  interactive: false,
                }}
              />
            )}
          </Fragment>
        );
      })}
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
