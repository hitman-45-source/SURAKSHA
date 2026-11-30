import { USE_MOCK } from '@/config/env';
import sheltersMock from '@/mocks/shelters.json';
import type { HazardType, Shelter } from '@/types';
import { haversineKm } from '@/algorithms/haversine';
import { apiClient } from './apiClient';
import { mockRequest } from './mockClient';

export interface NearestShelterResult {
  shelter: Shelter;
  distanceKm: number;
  etaMinutes: number;
  availableSpaces: number;
}

/**
 * Fetches all disaster relief shelters.
 * Backend endpoint: GET /api/shelters
 */
export async function getShelters(): Promise<Shelter[]> {
  if (USE_MOCK) {
    return mockRequest(() => sheltersMock as unknown as Shelter[]);
  }
  return apiClient.get<Shelter[]>('/api/shelters');
}

/**
 * Fetches single shelter by ID.
 * Backend endpoint: GET /api/shelters/:id
 */
export async function getShelterById(id: string): Promise<Shelter | null> {
  if (USE_MOCK) {
    return mockRequest(() => {
      const found = (sheltersMock as unknown as Shelter[]).find((s) => s.id === id);
      return found ?? null;
    });
  }
  return apiClient.get<Shelter>(`/api/shelters/${encodeURIComponent(id)}`);
}

/**
 * Finds the top N nearest shelters sorted by haversine distance, optionally filtering out
 * full/closed shelters and ensuring safety from active hazards.
 * Backend endpoint: GET /api/shelters/nearest?lat=...&lng=...&n=5&hazards=...&includeFull=false
 */
export async function getNearestShelters(
  lat: number,
  lng: number,
  n = 5,
  options?: { safeFromHazards?: HazardType[]; includeFull?: boolean },
): Promise<NearestShelterResult[]> {
  if (USE_MOCK) {
    return mockRequest(() => {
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
    });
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
  return apiClient.get<NearestShelterResult[]>(`/api/shelters/nearest?${params.toString()}`);
}
