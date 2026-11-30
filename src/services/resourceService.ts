import { USE_MOCK } from '@/config/env';
import resourcesMock from '@/mocks/resources.json';
import {
  ResourcePatchResponseSchema,
  ResourceSchema,
  validateArrayWithWarnings,
  validateItem,
} from '@/schemas/apiSchemas';
import type { Resource } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

/**
 * Fetches all disaster response resources (boats, helicopters, buses, ambulances, NDRF teams).
 * Backend endpoint: GET /resources
 */
export async function getResources(): Promise<Resource[]> {
  if (USE_MOCK) {
    return mockRequest(() => resourcesMock as unknown as Resource[]);
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>('/resources');
      return validateArrayWithWarnings(ResourceSchema, raw, 'resources');
    },
    () => resourcesMock as unknown as Resource[],
    'GET /resources',
  );
}

/**
 * Updates resource availability or zone assignment.
 * Backend endpoint: PATCH /resources/:id
 */
export async function updateResourceAssignment(
  resourceId: string,
  patch: { available?: boolean; assignedZoneId?: string | null },
): Promise<{ id: string; available?: boolean; assignedZoneId?: string | null }> {
  if (USE_MOCK) {
    return mockRequest(() => ({ id: resourceId, ...patch }));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.patch<unknown>(
        `/resources/${encodeURIComponent(resourceId)}`,
        patch,
      );
      return validateItem(ResourcePatchResponseSchema, raw, `resourcePatch:${resourceId}`);
    },
    () => ({ id: resourceId, ...patch }),
    `PATCH /resources/${resourceId}`,
  );
}
