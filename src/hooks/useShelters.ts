import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getNearestShelters, getShelterById, getShelters } from '@/services/shelterService';
import { useAppStore } from '@/store/useAppStore';
import type { HazardType, Shelter } from '@/types';

const SHELTERS_CACHE_KEY = 'suraksha_cached_shelters';

export function useShelters() {
  const setCachedSheltersUpdatedAt = useAppStore((s) => s.setCachedSheltersUpdatedAt);

  const query = useQuery({
    queryKey: ['shelters'],
    queryFn: async () => {
      try {
        const data = await getShelters();
        localStorage.setItem(SHELTERS_CACHE_KEY, JSON.stringify(data));
        return data;
      } catch (err) {
        const cached = localStorage.getItem(SHELTERS_CACHE_KEY);
        if (cached) return JSON.parse(cached) as Shelter[];
        throw err;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  useEffect(() => {
    if (query.data) {
      setCachedSheltersUpdatedAt(new Date().toISOString());
    }
  }, [query.data, setCachedSheltersUpdatedAt]);

  return query;
}

export function useShelter(id: string | null) {
  return useQuery({
    queryKey: ['shelter', id],
    queryFn: () => (id ? getShelterById(id) : Promise.resolve(null)),
    enabled: Boolean(id),
  });
}

export function useNearestShelters(
  lat?: number,
  lng?: number,
  n = 5,
  options?: { safeFromHazards?: HazardType[]; includeFull?: boolean },
) {
  return useQuery({
    queryKey: ['nearest-shelters', lat, lng, n, options],
    queryFn: () => getNearestShelters(lat!, lng!, n, options),
    enabled: lat !== undefined && lng !== undefined,
    staleTime: 15000,
  });
}
