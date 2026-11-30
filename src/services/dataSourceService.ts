import { USE_MOCK } from '@/config/env';
import { apiRequest } from '@/services/apiClient';
import { mockRequest } from '@/services/mockClient';
import type { DataSourceItem, DisasterEventRecord } from '@/types';

const MOCK_SOURCES: DataSourceItem[] = [
  {
    id: 'mock-dataset',
    name: 'SURAKSHA Hackathon Mock Prototype Datasets',
    category: 'estimated',
    sourceOrg: 'SURAKSHA Mock JSON',
    sourceUrl: 'https://github.com/suraksha',
    licence: 'Prototype Demo',
    status: 'active',
    recordCount: 25,
    lastUpdated: new Date().toISOString(),
    coverageNotes: 'Running in VITE_USE_MOCK=true simulation mode.',
    isLive: false,
    isEstimated: true,
  },
];

export async function getDataSources(): Promise<DataSourceItem[]> {
  if (USE_MOCK) return mockRequest(MOCK_SOURCES);
  return apiRequest<DataSourceItem[]>('/sources');
}

export async function getDisasterHistory(district?: string): Promise<{
  total: number;
  count: number;
  events: DisasterEventRecord[];
}> {
  if (USE_MOCK) return mockRequest({ total: 0, count: 0, events: [] });
  const path = district
    ? `/disasters/history?district=${encodeURIComponent(district)}`
    : '/disasters/history';
  return apiRequest(path);
}
