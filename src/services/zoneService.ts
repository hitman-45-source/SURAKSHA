import { USE_MOCK } from '@/config/env';
import zonesMock from '@/mocks/zones.json';
import { HazardZoneSchema, validateArrayWithWarnings, validateItem } from '@/schemas/apiSchemas';
import type { HazardZone, ZoneFilters } from '@/types';
import { computePriorityScore } from '@/algorithms/priority';
import { ApiError, apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

function enrichZone(zone: HazardZone): HazardZone {
  if (zone.priorityScore !== undefined && zone.priorityFactors !== undefined) {
    return zone;
  }
  const { priorityScore, factors } = computePriorityScore(zone);
  return {
    ...zone,
    priorityScore: zone.priorityScore ?? priorityScore,
    priorityFactors: zone.priorityFactors ?? factors,
  };
}

function filterMockZones(filters?: ZoneFilters): HazardZone[] {
  let list = (zonesMock as unknown as HazardZone[]).map(enrichZone);

  if (filters?.hazards && filters.hazards.length > 0) {
    list = list.filter((z) => z.hazards.some((h) => filters.hazards!.includes(h.type)));
  }
  if (filters?.riskLevels && filters.riskLevels.length > 0) {
    list = list.filter((z) => filters.riskLevels!.includes(z.riskLevel));
  }
  if (filters?.state) {
    list = list.filter((z) => z.state.toLowerCase() === filters.state!.toLowerCase());
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    list = list.filter(
      (z) =>
        z.name.toLowerCase().includes(q) ||
        z.district.toLowerCase().includes(q) ||
        z.state.toLowerCase().includes(q),
    );
  }
  return list.sort((a, b) => a.priorityRank - b.priorityRank);
}

/**
 * Fetches hazard zones with optional hazard, risk-level, state, or search filters.
 * Backend endpoint: GET /zones?hazard=flood,landslide&riskLevel=severe&state=Kerala&search=...
 */
export async function getZones(filters?: ZoneFilters): Promise<HazardZone[]> {
  if (USE_MOCK) {
    return mockRequest(() => filterMockZones(filters));
  }

  const params = new URLSearchParams();
  if (filters?.hazards?.length) params.set('hazard', filters.hazards.join(','));
  if (filters?.riskLevels?.length) params.set('riskLevel', filters.riskLevels.join(','));
  if (filters?.state) params.set('state', filters.state);
  if (filters?.search) params.set('search', filters.search);
  const qs = params.toString();

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/zones${qs ? `?${qs}` : ''}`);
      return validateArrayWithWarnings(HazardZoneSchema, raw, 'zones').map(enrichZone);
    },
    () => filterMockZones(filters),
    'GET /zones',
  );
}

/**
 * Fetches a single hazard zone by ID.
 * Backend endpoint: GET /zones/:id
 */
export async function getZoneById(id: string): Promise<HazardZone | null> {
  if (USE_MOCK) {
    return mockRequest(() => {
      const found = (zonesMock as unknown as HazardZone[]).find((z) => z.id === id);
      return found ? enrichZone(found) : null;
    });
  }

  return withMockFallback(
    async () => {
      try {
        const raw = await apiClient.get<unknown>(`/zones/${encodeURIComponent(id)}`);
        if (raw === null) return null;
        return enrichZone(validateItem(HazardZoneSchema, raw, `zone:${id}`));
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    () => {
      const found = (zonesMock as unknown as HazardZone[]).find((z) => z.id === id);
      return found ? enrichZone(found) : null;
    },
    `GET /zones/${id}`,
  );
}
