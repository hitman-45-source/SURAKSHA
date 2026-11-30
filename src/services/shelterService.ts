import { USE_MOCK } from '@/config/env';
import sheltersMock from '@/mocks/shelters.json';
import {
  NearestShelterResultSchema,
  ShelterSchema,
  validateArrayWithWarnings,
  validateItem,
} from '@/schemas/apiSchemas';
import type { HazardType, Shelter } from '@/types';
import { haversineKm } from '@/algorithms/haversine';
import { ApiError, apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

export interface NearestShelterResult {
  shelter: Shelter;
  distanceKm: number;
  etaMinutes: number;
  availableSpaces: number;
}

function getMockNearestShelters(
  lat: number,
  lng: number,
  n: number,
  options?: { safeFromHazards?: HazardType[]; includeFull?: boolean },
): NearestShelterResult[] {
  const includeFull = options?.includeFull ?? false;
  const requiredSafeHazards = options?.safeFromHazards ?? [];

  return (sheltersMock as unknown as Shelter[])
    .filter((s) => {
      if (s.status === 'closed') return false;
      if (!includeFull && (s.status === 'full' || s.currentOccupancy >= s.capacity)) {
        return false;
      }
      if (requiredSafeHazards.length > 0) {
        return requiredSafeHazards.every((hz) => s.isSafeFrom.includes(hz));
      }
      return true;
    })
    .map((shelter) => {
      const distanceKm = haversineKm(lat, lng, shelter.lat, shelter.lng);
      const etaMinutes = Math.max(5, Math.round((distanceKm / 28) * 60 + 5));
      return {
        shelter,
        distanceKm,
        etaMinutes,
        availableSpaces: Math.max(0, shelter.capacity - shelter.currentOccupancy),
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, n);
}

/**
 * Fetches all disaster relief shelters.
 * Backend endpoint: GET /shelters
 */
export async function getShelters(): Promise<Shelter[]> {
  if (USE_MOCK) {
    return mockRequest(() => sheltersMock as unknown as Shelter[]);
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>('/shelters');
      return validateArrayWithWarnings(ShelterSchema, raw, 'shelters');
    },
    () => sheltersMock as unknown as Shelter[],
    'GET /shelters',
  );
}

/**
 * Fetches single shelter by ID.
 * Backend endpoint: GET /shelters/:id
 */
export async function getShelterById(id: string): Promise<Shelter | null> {
  if (USE_MOCK) {
    return mockRequest(() => {
      const found = (sheltersMock as unknown as Shelter[]).find((s) => s.id === id);
      return found ?? null;
    });
  }

  return withMockFallback(
    async () => {
      try {
        const raw = await apiClient.get<unknown>(`/shelters/${encodeURIComponent(id)}`);
        if (raw === null) return null;
        return validateItem(ShelterSchema, raw, `shelter:${id}`);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
    () => {
      const found = (sheltersMock as unknown as Shelter[]).find((s) => s.id === id);
      return found ?? null;
    },
    `GET /shelters/${id}`,
  );
}

/**
 * Finds the top N nearest shelters sorted by haversine distance, optionally filtering out
 * full/closed shelters and ensuring safety from active hazards.
 * Backend endpoint: GET /shelters/nearest?lat=...&lng=...&n=5&hazards=...&includeFull=false
 */
export async function getNearestShelters(
  lat: number,
  lng: number,
  n = 5,
  options?: { safeFromHazards?: HazardType[]; includeFull?: boolean },
): Promise<NearestShelterResult[]> {
  if (USE_MOCK) {
    return mockRequest(() => getMockNearestShelters(lat, lng, n, options));
  }

  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    n: String(n),
    includeFull: String(options?.includeFull ?? false),
  });
  if (options?.safeFromHazards?.length) {
    params.set('hazards', options.safeFromHazards.join(','));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/shelters/nearest?${params.toString()}`);
      return validateArrayWithWarnings(NearestShelterResultSchema, raw, 'nearestShelters');
    },
    () => getMockNearestShelters(lat, lng, n, options),
    'GET /shelters/nearest',
  );
}
