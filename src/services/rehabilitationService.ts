import { USE_MOCK } from '@/config/env';
import rehabilitationMock from '@/mocks/rehabilitation.json';
import {
  RehabPatchResponseSchema,
  RehabilitationRecordSchema,
  validateArrayWithWarnings,
  validateItem,
} from '@/schemas/apiSchemas';
import type { RehabStage, RehabilitationRecord, ReliefNeed } from '@/types';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

export interface RehabQueryParams {
  district?: string;
  includeDemo?: boolean;
}

export interface CreateRehabGroupPayload {
  communityName: string;
  zoneId: string;
  district: string;
  state?: string;
  peopleCount?: number | null;
  shelterId?: string;
  shelterName?: string;
  stage?: RehabStage;
  needs?: ReliefNeed[];
  familiesCount?: number | null;
  notes?: string;
  isDemo?: boolean;
}

/**
 * Fetches post-evacuation relief & long-term rehabilitation community records.
 * Backend endpoint: GET /rehabilitation
 */
export async function getRehabilitationRecords(
  params?: RehabQueryParams,
): Promise<RehabilitationRecord[]> {
  if (USE_MOCK) {
    return mockRequest(() => {
      const all = (rehabilitationMock as unknown as RehabilitationRecord[]).map((r) => ({
        ...r,
        isDemo: true,
      }));
      if (params?.district && params.district !== 'all') {
        const q = params.district.toLowerCase();
        return all.filter(
          (r) => r.district.toLowerCase().includes(q) || r.zoneId.toLowerCase().includes(q),
        );
      }
      return all;
    });
  }

  const qs = new URLSearchParams({
    include_demo: String(Boolean(params?.includeDemo)),
  });
  if (params?.district && params.district.toLowerCase() !== 'all') {
    qs.set('district', params.district);
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(`/rehabilitation?${qs.toString()}`);
      return validateArrayWithWarnings(RehabilitationRecordSchema, raw, 'rehabilitation');
    },
    () => [],
    'GET /rehabilitation',
  );
}

/**
 * Logs a new evacuated/relief community group into the rehabilitation pipeline.
 * Backend endpoint: POST /rehab/groups
 */
export async function createRehabGroup(
  payload: CreateRehabGroupPayload,
): Promise<RehabilitationRecord> {
  if (USE_MOCK) {
    return mockRequest(() => ({
      id: `mock-rehab-${Date.now()}`,
      communityName: payload.communityName,
      zoneId: payload.zoneId,
      district: payload.district,
      state: payload.state ?? 'India',
      peopleCount: payload.peopleCount ?? null,
      shelterId: payload.shelterId ?? `shelter-${payload.zoneId}`,
      shelterName: payload.shelterName ?? `${payload.district} Relief Camp`,
      stage: payload.stage ?? 'evacuated',
      daysInCamp: payload.stage === 'in_camp' ? 1 : null,
      needs: payload.needs ?? ['food', 'water'],
      missingPersonsCount: 0,
      lastUpdated: new Date().toISOString(),
      isHistorical: false,
      isDemo: Boolean(payload.isDemo),
      familiesCount: payload.familiesCount ?? null,
      actionNotes: payload.notes ?? 'Logged from evacuation pipeline',
    }));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.post<unknown>('/rehab/groups', payload);
      return validateItem(RehabilitationRecordSchema, raw, 'createRehabGroup');
    },
    () => {
      throw new Error('Failed to log rehabilitation group');
    },
    'POST /rehab/groups',
  );
}

/**
 * Updates a community's rehabilitation pipeline stage.
 * Backend endpoint: PATCH /rehab/groups/:id/stage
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
      const raw = await apiClient.patch<unknown>(
        `/rehab/groups/${encodeURIComponent(id)}/stage`,
        { stage },
      );
      return validateItem(RehabPatchResponseSchema, raw, `rehabPatch:${id}`);
    },
    () => ({ id, stage, lastUpdated: new Date().toISOString() }),
    `PATCH /rehab/groups/${id}/stage`,
  );
}
