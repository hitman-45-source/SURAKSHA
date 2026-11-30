import { USE_MOCK } from '@/config/env';
import habitationsMock from '@/mocks/habitations.json';
import sheltersMock from '@/mocks/shelters.json';
import zonesMock from '@/mocks/zones.json';
import { AllocationSchema, validateArrayWithWarnings } from '@/schemas/apiSchemas';
import type { Allocation, Habitation, HazardZone, Shelter } from '@/types';
import { runGreedyShelterAllocation } from '@/algorithms/allocation';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

function computeMockAllocation(zoneIds?: string[]): Allocation[] {
  const allZones = zonesMock as unknown as HazardZone[];
  const targetZones =
    zoneIds && zoneIds.length > 0
      ? allZones.filter((z) => zoneIds.includes(z.id))
      : allZones.filter((z) => z.riskLevel === 'severe' || z.riskLevel === 'high');

  const targetIds = new Set(targetZones.map((z) => z.id));
  const targetHabs = (habitationsMock as unknown as Habitation[]).filter((h) =>
    targetIds.has(h.zoneId),
  );
  const shelters = sheltersMock as unknown as Shelter[];

  return runGreedyShelterAllocation(targetZones, targetHabs, shelters);
}

/**
 * Runs overcrowding-free greedy nearest-with-capacity allocation for selected zone IDs.
 * Backend endpoint: POST /allocation/run
 */
export async function runAllocation(zoneIds?: string[]): Promise<Allocation[]> {
  if (USE_MOCK) {
    return mockRequest(() => computeMockAllocation(zoneIds));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.post<unknown>('/allocation/run', { zoneIds });
      return validateArrayWithWarnings(AllocationSchema, raw, 'allocation');
    },
    () => computeMockAllocation(zoneIds),
    'POST /allocation/run',
  );
}
