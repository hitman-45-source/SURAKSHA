import { useQuery } from '@tanstack/react-query';
import { getZoneById, getZones } from '@/services/zoneService';
import type { ZoneFilters } from '@/types';

export function useZones(filters?: ZoneFilters) {
  return useQuery({
    queryKey: ['zones', filters],
    queryFn: () => getZones(filters),
    refetchInterval: 30000,
    staleTime: 15000,
  });
}

export function useZone(id: string | null) {
  return useQuery({
    queryKey: ['zone', id],
    queryFn: () => (id ? getZoneById(id) : Promise.resolve(null)),
    enabled: Boolean(id),
    staleTime: 15000,
  });
}
