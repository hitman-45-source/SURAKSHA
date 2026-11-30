import { USE_MOCK } from '@/config/env';
import rehabilitationMock from '@/mocks/rehabilitation.json';
import {
  RehabPatchResponseSchema,
  RehabilitationRecordSchema,
  validateArrayWithWarnings,
  validateItem,
} from '@/schemas/apiSchemas';
import type { RehabStage, RehabilitationRecord } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

/**
 * Fetches post-evacuation relief & long-term rehabilitation community records.
 * Backend endpoint: GET /rehabilitation
 */
export async function getRehabilitationRecords(): Promise<RehabilitationRecord[]> {
  if (USE_MOCK) {
    return mockRequest(() => rehabilitationMock as unknown as RehabilitationRecord[]);
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>('/rehabilitation');
      return validateArrayWithWarnings(RehabilitationRecordSchema, raw, 'rehabilitation');
    },
    () => rehabilitationMock as unknown as RehabilitationRecord[],
    'GET /rehabilitation',
  );
}

/**
 * Updates a community's rehabilitation pipeline stage.
 * Backend endpoint: PATCH /rehabilitation/:id
 */
export async function updateRehabStage(
  id: string,
  stage: RehabStage,
): Promise<{ id: string; stage: RehabStage; lastUpdated: string }> {
  if (USE_MOCK) {
    return mockRequest(() => ({ id, stage, lastUpdated: new Date().toISOString() }));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.patch<unknown>(`/rehabilitation/${encodeURIComponent(id)}`, {
        stage,
      });
      return validateItem(RehabPatchResponseSchema, raw, `rehabPatch:${id}`);
    },
    () => ({ id, stage, lastUpdated: new Date().toISOString() }),
    `PATCH /rehabilitation/${id}`,
  );
}
