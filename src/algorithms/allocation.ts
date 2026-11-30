import routeWaypoints from '@/mocks/routeWaypoints.json';
import type { Allocation, Habitation, HazardZone, Shelter, TransportMode } from '@/types';
import { haversineKm } from './haversine';
import { MODE_DEFAULTS } from './evacuationTime';

const MAX_LAND_KM = 50;
const MAX_WATER_KM = 80;
const MAX_AIR_KM = 80;

const CORRIDOR_MAP = routeWaypoints.corridors as unknown as Record<string, [number, number][]>;
const STATE_HUBS = routeWaypoints.stateHubs as Record<
  string,
  { inlandBiasLat: number; inlandBiasLng: number }
>;

/**
 * Selects the best feasible transport mode for a (zone, shelter) pair within range limits:
 * - land <= 50 km (when roads are not blocked)
 * - water <= 80 km
 * - air <= 80 km (when land & water are unavailable or roads are blocked)
 * Returns null if the shelter is out of range for all accessible modes.
 */
export function selectModeWithinRange(
  zone: HazardZone,
  shelter: Shelter,
  distanceKm: number,
): TransportMode | null {
  if (!zone.roadsBlocked && shelter.accessibleBy.includes('land') && distanceKm <= MAX_LAND_KM) {
    return 'land';
  }
  if (shelter.accessibleBy.includes('water') && distanceKm <= MAX_WATER_KM) {
    return 'water';
  }
  if (shelter.accessibleBy.includes('air') && distanceKm <= MAX_AIR_KM) {
    return 'air';
  }
  if (shelter.accessibleBy.includes('land') && !zone.roadsBlocked && distanceKm <= MAX_LAND_KM) {
    return 'land';
  }
  return null;
}

/**
 * Builds realistic road-like waypoints for land routes (preventing straight-line sea crossings),
 * river/lagoon ferry curves for water routes, and direct flight paths for air routes.
 */
export function buildAllocationRoutePath(
  hab: Pick<Habitation, 'lat' | 'lng' | 'zoneId'>,
  shelter: Pick<Shelter, 'id' | 'lat' | 'lng' | 'state'>,
  mode: TransportMode,
): [number, number][] {
  const start: [number, number] = [hab.lat, hab.lng];
  const end: [number, number] = [shelter.lat, shelter.lng];

  if (mode === 'air') {
    return [start, end];
  }

  const key = `${hab.zoneId}->${shelter.id}`;
  const corridor = CORRIDOR_MAP[key];
  if (corridor && corridor.length > 0) {
    return [start, ...corridor, end];
  }

  // Deterministic curved waypoint along inland road bias (for land) or subtle channel offset (for water)
  const midLat = (hab.lat + shelter.lat) / 2;
  const midLng = (hab.lng + shelter.lng) / 2;
  const bias = STATE_HUBS[shelter.state] ?? { inlandBiasLat: 0.01, inlandBiasLng: -0.01 };

  if (mode === 'water') {
    const wp1: [number, number] = [
      Number((hab.lat + (midLat - hab.lat) * 0.5 - 0.006).toFixed(5)),
      Number((hab.lng + (midLng - hab.lng) * 0.5 + 0.006).toFixed(5)),
    ];
    return [start, wp1, end];
  }

  // Land route: apply 2-point inland highway curve so coastal segments stay strictly on land
  const wp1: [number, number] = [
    Number((hab.lat + (shelter.lat - hab.lat) * 0.35 + bias.inlandBiasLat).toFixed(5)),
    Number((hab.lng + (shelter.lng - hab.lng) * 0.35 + bias.inlandBiasLng).toFixed(5)),
  ];
  const wp2: [number, number] = [
    Number((hab.lat + (shelter.lat - hab.lat) * 0.7 + bias.inlandBiasLat * 0.7).toFixed(5)),
    Number((hab.lng + (shelter.lng - hab.lng) * 0.7 + bias.inlandBiasLng * 0.7).toFixed(5)),
  ];
  return [start, wp1, wp2, end];
}

/**
 * Greedy nearest-with-capacity shelter allocation algorithm:
 * 1. Exclude closed shelters and shelters already > 90% capacity (no new intake).
 * 2. Prioritize habitations with highest risk & vulnerable share first.
 * 3. Only assign shelters within the same state/region and within range (land <= 50km, water <= 80km).
 * 4. Never push any shelter above 90% capacity; overflow goes to the next nearest safe shelter.
 * 5. Keep each habitation whole inside a single shelter (1 line per habitation).
 */
export function runGreedyShelterAllocation(
  zones: HazardZone[],
  habitations: Habitation[],
  shelters: Shelter[],
): Allocation[] {
  const zoneMap = new Map(zones.map((z) => [z.id, z]));

  // Track remaining safe headroom up to 90% capacity; shelters already > 90% or full get 0 intake
  const shelterState = shelters
    .filter((s) => {
      if (s.status === 'closed' || s.status === 'full') return false;
      const ratio = s.currentOccupancy / Math.max(1, s.capacity);
      return ratio <= 0.9;
    })
    .map((s) => {
      const maxSafe = Math.floor(s.capacity * 0.9);
      return {
        shelter: s,
        remainingSafe: Math.max(0, maxSafe - s.currentOccupancy),
      };
    });

  // Sort habitations: highest-risk zones & highest vulnerable % first
  const sortedHabitations = [...habitations].sort((a, b) => {
    const zoneA = zoneMap.get(a.zoneId);
    const zoneB = zoneMap.get(b.zoneId);
    const riskDiff = (zoneB?.compositeRiskScore ?? 0) - (zoneA?.compositeRiskScore ?? 0);
    if (Math.abs(riskDiff) > 5) return riskDiff;

    const vulnA = a.vulnerableCounts
      ? a.vulnerableCounts.elderly +
        a.vulnerableCounts.children +
        a.vulnerableCounts.disabled +
        a.vulnerableCounts.pregnant
      : 0;
    const vulnB = b.vulnerableCounts
      ? b.vulnerableCounts.elderly +
        b.vulnerableCounts.children +
        b.vulnerableCounts.disabled +
        b.vulnerableCounts.pregnant
      : 0;
    return vulnB / Math.max(1, b.population) - vulnA / Math.max(1, a.population);
  });

  const allocations: Allocation[] = [];

  for (const hab of sortedHabitations) {
    const zone = zoneMap.get(hab.zoneId);
    if (!zone) continue;

    const activeHazards = zone.hazards.filter((h) => h.score >= 55).map((h) => h.type);
    const vulnerableCount = hab.vulnerableCounts
      ? hab.vulnerableCounts.elderly +
        hab.vulnerableCounts.children +
        hab.vulnerableCounts.disabled +
        hab.vulnerableCounts.pregnant
      : 0;

    // Candidate shelters: same state, hazard-safe, remaining capacity > 0, and within range
    const candidates = shelterState
      .filter((st) => {
        if (st.shelter.state !== zone.state) return false;
        if (st.remainingSafe <= 0) return false;
        return activeHazards.every((hz) => st.shelter.isSafeFrom.includes(hz));
      })
      .map((st) => {
        const distanceKm = haversineKm(hab.lat, hab.lng, st.shelter.lat, st.shelter.lng);
        const mode = selectModeWithinRange(zone, st.shelter, distanceKm);
        return {
          state: st,
          distanceKm,
          mode,
        };
      })
      .filter(
        (
          c,
        ): c is { state: (typeof shelterState)[number]; distanceKm: number; mode: TransportMode } =>
          c.mode !== null,
      )
      .sort((a, b) => a.distanceKm - b.distanceKm);

    // Prefer keeping the entire habitation together in the nearest shelter with enough safe headroom
    const wholeGroupMatch = candidates.find((c) => c.state.remainingSafe >= hab.population);
    if (wholeGroupMatch) {
      const { mode, distanceKm, state: st } = wholeGroupMatch;
      const speed = MODE_DEFAULTS[mode].speedKmph;
      allocations.push({
        groupId: `${hab.id}-G1`,
        habitationId: hab.id,
        habitationName: hab.name,
        zoneId: hab.zoneId,
        people: hab.population,
        vulnerableFirst: vulnerableCount > 0,
        vulnerableCount,
        shelterId: st.shelter.id,
        shelterName: st.shelter.name,
        distanceKm,
        mode,
        etaMinutes: Math.max(8, Math.round((distanceKm / speed) * 60 + 10)),
        routePath: buildAllocationRoutePath(hab, st.shelter, mode),
      });
      st.remainingSafe -= hab.population;
      continue;
    }

    // Fallback: if no single shelter can hold all of hab.population, split across nearest shelters <= 90%
    let remainingPeople = hab.population;
    let groupCounter = 1;
    for (const candidate of candidates) {
      if (remainingPeople <= 0) break;
      const take = Math.min(remainingPeople, candidate.state.remainingSafe);
      if (take <= 0) continue;

      const { mode, distanceKm, state: st } = candidate;
      const speed = MODE_DEFAULTS[mode].speedKmph;

      allocations.push({
        groupId: `${hab.id}-G${groupCounter}`,
        habitationId: hab.id,
        habitationName: hab.name,
        zoneId: hab.zoneId,
        people: take,
        vulnerableFirst: groupCounter === 1 && vulnerableCount > 0,
        vulnerableCount: groupCounter === 1 ? Math.min(take, vulnerableCount) : 0,
        shelterId: st.shelter.id,
        shelterName: st.shelter.name,
        distanceKm,
        mode,
        etaMinutes: Math.max(8, Math.round((distanceKm / speed) * 60 + 10)),
        routePath: buildAllocationRoutePath(hab, st.shelter, mode),
      });

      st.remainingSafe -= take;
      remainingPeople -= take;
      groupCounter += 1;
    }
  }

  return allocations;
}
