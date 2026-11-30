import { USE_MOCK } from '@/config/env';
import evacuationPlansMock from '@/mocks/evacuationPlans.json';
import sheltersMock from '@/mocks/shelters.json';
import zonesMock from '@/mocks/zones.json';
import { EvacuationPlanSchema, RouteSchema, validateItem } from '@/schemas/apiSchemas';
import type { EvacuationPlan, HazardZone, Route, Shelter, TransportMode } from '@/types';
import { estimateEvacuationTimeMinutes, MODE_DEFAULTS } from '@/algorithms/evacuationTime';
import { haversineKm } from '@/algorithms/haversine';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

function buildDynamicPlan(zone: HazardZone, modes: TransportMode[]): EvacuationPlan {
  const shelters = sheltersMock as unknown as Shelter[];
  const safeShelters = shelters
    .filter((s) => s.status === 'open' && s.capacity - s.currentOccupancy > 300)
    .map((s) => ({
      shelter: s,
      dist: haversineKm(zone.center[0], zone.center[1], s.lat, s.lng),
    }))
    .sort((a, b) => a.dist - b.dist);

  const primary = safeShelters[0] ?? { shelter: shelters[0], dist: 12 };
  const secondary = safeShelters[1] ?? primary;

  const routes: Route[] = modes.map((mode) => {
    const def = MODE_DEFAULTS[mode];
    const target = mode === 'water' ? secondary : primary;
    const dist = Math.max(3, Number((target.dist * (mode === 'land' ? 1.25 : 1.05)).toFixed(1)));
    const blocked =
      (mode === 'land' && Boolean(zone.roadsBlocked)) ||
      (mode === 'water' && zone.state === 'Uttarakhand');

    const { tripsNeeded, totalMinutes } = estimateEvacuationTimeMinutes({
      people: zone.population,
      vehicles: def.defaultVehicles,
      capacityPerTrip: def.capacityPerTrip,
      distanceKm: dist,
      speedKmph: def.speedKmph,
      loadingTimeMinutes: def.loadingMinutes,
    });

    const midLat = Number(
      ((zone.center[0] + target.shelter.lat) / 2 + (mode === 'land' ? 0.012 : -0.014)).toFixed(5),
    );
    const midLng = Number(
      ((zone.center[1] + target.shelter.lng) / 2 - (mode === 'water' ? 0.012 : 0)).toFixed(5),
    );

    return {
      mode,
      path:
        mode === 'air'
          ? [zone.center, [target.shelter.lat, target.shelter.lng]]
          : [zone.center, [midLat, midLng], [target.shelter.lat, target.shelter.lng]],
      distanceKm: dist,
      etaMinutes: Math.max(5, Math.round((dist / def.speedKmph) * 60)),
      capacityPerTrip: def.capacityPerTrip,
      vehiclesNeeded: def.defaultVehicles,
      tripsNeeded,
      totalTimeMinutes: blocked ? 9999 : totalMinutes,
      vehicleType: def.vehicleType,
      blocked,
      riskNotes: blocked
        ? mode === 'land'
          ? 'Roads/bridges blocked by hazard — fallback to water or air.'
          : 'River navigation unavailable in mountain sector.'
        : 'Corridor verified open.',
    };
  });

  const viable = routes
    .filter((r) => !r.blocked)
    .sort((a, b) => a.totalTimeMinutes - b.totalTimeMinutes);
  const bestRoute = viable[0] ?? routes[0];
  const bestMode = bestRoute?.mode ?? 'land';
  const totalTime = bestRoute?.totalTimeMinutes ?? 120;

  const vCount =
    zone.vulnerableCounts.elderly +
    zone.vulnerableCounts.disabled +
    zone.vulnerableCounts.pregnant +
    zone.vulnerableCounts.children;
  const g1 = Math.min(zone.population, vCount);
  const g2 = Math.round((zone.population - g1) * 0.5);
  const g3 = Math.max(0, zone.population - g1 - g2);

  return {
    zoneId: zone.id,
    totalPeople: zone.population,
    bestMode,
    routes,
    totalEvacuationTimeMinutes: totalTime,
    phases: [
      {
        phase: 1,
        group: 'Phase 1: Elderly, Pregnant, Disabled & Infants',
        people: g1,
        shelterId: primary.shelter.id,
        shelterName: primary.shelter.name,
        mode: modes.includes('air') ? 'air' : bestMode,
        startAt: 0,
        durationMinutes: Math.max(25, Math.round(totalTime * 0.35)),
      },
      {
        phase: 2,
        group: 'Phase 2: Low-Lying Wards & Families',
        people: g2,
        shelterId: primary.shelter.id,
        shelterName: primary.shelter.name,
        mode: bestMode,
        startAt: 20,
        durationMinutes: Math.max(35, Math.round(totalTime * 0.45)),
      },
      {
        phase: 3,
        group: 'Phase 3: Remaining Residents & Sweep Teams',
        people: g3,
        shelterId: secondary.shelter.id,
        shelterName: secondary.shelter.name,
        mode: bestMode,
        startAt: 50,
        durationMinutes: Math.max(30, Math.round(totalTime * 0.4)),
      },
    ],
  };
}

function getMockPlan(zoneId: string, modes: TransportMode[]): EvacuationPlan {
  const existing = (evacuationPlansMock as unknown as EvacuationPlan[]).find(
    (p) => p.zoneId === zoneId,
  );
  if (existing) {
    const filteredRoutes = existing.routes.filter((r) => modes.includes(r.mode));
    const viable = filteredRoutes
      .filter((r) => !r.blocked)
      .sort((a, b) => a.totalTimeMinutes - b.totalTimeMinutes);
    const best = viable[0] ?? filteredRoutes[0];
    return {
      ...existing,
      routes: filteredRoutes,
      bestMode: best?.mode ?? existing.bestMode,
      totalEvacuationTimeMinutes: best?.totalTimeMinutes ?? existing.totalEvacuationTimeMinutes,
      phases: existing.phases.map((p) => ({
        ...p,
        mode: modes.includes(p.mode) ? p.mode : (best?.mode ?? p.mode),
      })),
    };
  }

  const zone =
    (zonesMock as unknown as HazardZone[]).find((z) => z.id === zoneId) ??
    (zonesMock as unknown as HazardZone[])[0];
  return buildDynamicPlan(zone, modes.length > 0 ? modes : ['land']);
}

function getMockRoute(origin: [number, number], shelterId: string, mode: TransportMode): Route {
  const shelter =
    (sheltersMock as unknown as Shelter[]).find((s) => s.id === shelterId) ??
    (sheltersMock as unknown as Shelter[])[0];
  const dist = Math.max(1.2, haversineKm(origin[0], origin[1], shelter.lat, shelter.lng));
  const def = MODE_DEFAULTS[mode];
  const midLat = Number(((origin[0] + shelter.lat) / 2 + 0.008).toFixed(5));
  const midLng = Number(((origin[1] + shelter.lng) / 2 - 0.008).toFixed(5));
  return {
    mode,
    path: [origin, [midLat, midLng], [shelter.lat, shelter.lng]],
    distanceKm: dist,
    etaMinutes: Math.max(4, Math.round((dist / def.speedKmph) * 60)),
    capacityPerTrip: def.capacityPerTrip,
    vehiclesNeeded: 1,
    tripsNeeded: 1,
    totalTimeMinutes: Math.max(4, Math.round((dist / def.speedKmph) * 60)),
    vehicleType: def.vehicleType,
  };
}

/**
 * Generates or fetches a multimodal evacuation plan for a zone.
 * Backend endpoint: GET /evacuation/plan?zoneId=...&modes=land,water,air
 */
export async function getEvacuationPlan(
  zoneId: string,
  modes: TransportMode[] = ['land', 'water', 'air'],
): Promise<EvacuationPlan> {
  if (USE_MOCK) {
    return mockRequest(() => getMockPlan(zoneId, modes));
  }

  const params = new URLSearchParams({
    zoneId,
    modes: modes.join(','),
  });

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/evacuation/plan?${params.toString()}`);
      return validateItem(EvacuationPlanSchema, raw, `evacuationPlan:${zoneId}`);
    },
    () => getMockPlan(zoneId, modes),
    'GET /evacuation/plan',
  );
}

/**
 * Computes direct evacuation route polyline from an origin coordinate to a specific shelter.
 * Backend endpoint: GET /evacuation/routes?lat=...&lng=...&shelterId=...&mode=land
 */
export async function getRoutes(
  origin: [number, number],
  shelterId: string,
  mode: TransportMode = 'land',
): Promise<Route> {
  if (USE_MOCK) {
    return mockRequest(() => getMockRoute(origin, shelterId, mode));
  }

  const params = new URLSearchParams({
    lat: String(origin[0]),
    lng: String(origin[1]),
    shelterId,
    mode,
  });

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/evacuation/routes?${params.toString()}`);
      return validateItem(RouteSchema, raw, `route:${shelterId}`);
    },
    () => getMockRoute(origin, shelterId, mode),
    'GET /evacuation/routes',
  );
}
