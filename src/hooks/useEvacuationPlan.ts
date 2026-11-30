import { useQuery } from '@tanstack/react-query';
import { getEvacuationPlan, getRoutes } from '@/services/evacuationService';
import type { TransportMode } from '@/types';

export function useEvacuationPlan(zoneId: string | null, modes: TransportMode[]) {
  return useQuery({
    queryKey: ['evacuation-plan', zoneId, modes],
    queryFn: () => getEvacuationPlan(zoneId!, modes),
    enabled: Boolean(zoneId) && modes.length > 0,
    staleTime: 15000,
  });
}

export function useRouteToShelter(
  origin: [number, number] | null,
  shelterId: string | null,
  mode: TransportMode = 'land',
) {
  return useQuery({
    queryKey: ['route-to-shelter', origin, shelterId, mode],
    queryFn: () => getRoutes(origin!, shelterId!, mode),
    enabled: Boolean(origin) && Boolean(shelterId),
  });
}
