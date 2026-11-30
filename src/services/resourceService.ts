import { USE_MOCK } from '@/config/env';
import resourcesMock from '@/mocks/resources.json';
import type { Resource } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest } from './mockClient';

/**
 * Fetches all disaster response resources (boats, helicopters, buses, ambulances, NDRF teams).
 * Backend endpoint: GET /api/resources
 */
export async function getResources(): Promise<Resource[]> {
  if (USE_MOCK) {
    return mockRequest(() => resourcesMock as unknown as Resource[]);
  }
  return apiClient.get<Resource[]>('/api/resources');
}

/**
 * Updates resource availability or zone assignment.
 * Backend endpoint: PATCH /api/resources/:id
 */
export async function updateResourceAssignment(
  resourceId: string,
  patch: { available?: boolean; assignedZoneId?: string | null },
): Promise<{ id: string; available?: boolean; assignedZoneId?: string | null }> {
  if (USE_MOCK) {
    return mockRequest(() => ({ id: resourceId, ...patch }));
  }
  return apiClient.patch(`/api/resources/${encodeURIComponent(resourceId)}`, patch);
}
