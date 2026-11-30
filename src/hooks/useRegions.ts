import { useQuery } from '@tanstack/react-query';
import {
  getDistrictBoundaries,
  getDistrictSummary,
  getStateBoundaries,
  getVillageSummary,
} from '@/services/regionService';

export type RegionSelection =
  { kind: 'district'; id: string } | { kind: 'village'; id: string } | null;

export function useDistrictBoundaries() {
  return useQuery({
    queryKey: ['geo-districts'],
    queryFn: getDistrictBoundaries,
    staleTime: Infinity,
  });
}

export function useStateBoundaries() {
  return useQuery({
    queryKey: ['geo-states'],
    queryFn: getStateBoundaries,
    staleTime: Infinity,
  });
}

export function useRegionSummary(selection: RegionSelection) {
  return useQuery({
    queryKey: ['region-summary', selection?.kind, selection?.id],
    queryFn: () => {
      if (!selection) throw new Error('No selection');
      return selection.kind === 'village'
        ? getVillageSummary(selection.id)
        : getDistrictSummary(selection.id);
    },
    enabled: Boolean(selection),
    staleTime: 30_000,
  });
}
