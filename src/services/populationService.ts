import { USE_MOCK } from '@/config/env';
import densityPointsMock from '@/mocks/densityPoints.json';
import habitationsMock from '@/mocks/habitations.json';
import {
  DensityPointSchema,
  HabitationSchema,
  validateArrayWithWarnings,
} from '@/schemas/apiSchemas';
import type { BoundingBox, DensityPoint, Habitation } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

function getMockDensity(bbox?: BoundingBox): DensityPoint[] {
  const pts = densityPointsMock as unknown as DensityPoint[];
  if (!bbox) return pts;
  return pts.filter(
    ([lat, lng]) => lat <= bbox.north && lat >= bbox.south && lng <= bbox.east && lng >= bbox.west,
  );
}

function getMockHabitations(zoneId?: string): Habitation[] {
  const list = habitationsMock as unknown as Habitation[];
  return zoneId ? list.filter((h) => h.zoneId === zoneId) : list;
}

/**
 * Fetches heatmap density points [lat, lng, intensity] optionally bounded by map viewport.
 * Backend endpoint: GET /population/density?north=...&south=...&east=...&west=...
 */
export async function getDensityPoints(bbox?: BoundingBox): Promise<DensityPoint[]> {
  if (USE_MOCK) {
    return mockRequest(() => getMockDensity(bbox));
  }

  const params = new URLSearchParams();
  if (bbox) {
    params.set('north', String(bbox.north));
    params.set('south', String(bbox.south));
    params.set('east', String(bbox.east));
    params.set('west', String(bbox.west));
  }
  const qs = params.toString();

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/population/density${qs ? `?${qs}` : ''}`);
      return validateArrayWithWarnings(DensityPointSchema, raw, 'densityPoints');
    },
    () => getMockDensity(bbox),
    'GET /population/density',
  );
}

/**
 * Fetches all monitored habitations with demographic vulnerability counts.
 * Backend endpoint: GET /population/habitations?zoneId=...
 */
export async function getHabitations(zoneId?: string): Promise<Habitation[]> {
  if (USE_MOCK) {
    return mockRequest(() => getMockHabitations(zoneId));
  }

  const qs = zoneId ? `?zoneId=${encodeURIComponent(zoneId)}` : '';

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/population/habitations${qs}`);
      return validateArrayWithWarnings(HabitationSchema, raw, 'habitations');
    },
    () => getMockHabitations(zoneId),
    'GET /population/habitations',
  );
}
