import { USE_MOCK } from '@/config/env';
import rehabilitationMock from '@/mocks/rehabilitation.json';
import type { RehabStage, RehabilitationRecord } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest } from './mockClient';

/**
 * Fetches post-evacuation relief & long-term rehabilitation community records.
 * Backend endpoint: GET /api/rehabilitation
 */
export async function getRehabilitationRecords(): Promise<RehabilitationRecord[]> {
  if (USE_MOCK) {
    return mockRequest(() => rehabilitationMock as unknown as RehabilitationRecord[]);
  }
  return apiClient.get<RehabilitationRecord[]>('/api/rehabilitation');
}

/**
 * Updates a community's rehabilitation pipeline stage.
 * Backend endpoint: PATCH /api/rehabilitation/:id
 */
export async function updateRehabStage(
  id: string,
  stage: RehabStage,
): Promise<{ id: string; stage: RehabStage; lastUpdated: string }> {
  if (USE_MOCK) {
    return mockRequest(() => ({ id, stage, lastUpdated: new Date().toISOString() }));
  }
  return apiClient.patch(`/api/rehabilitation/${encodeURIComponent(id)}`, { stage });
}
