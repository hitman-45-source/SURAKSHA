import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getDensityPoints, getHabitations } from '@/services/populationService';
import { runAllocation } from '@/services/allocationService';
import { getResources, updateResourceAssignment } from '@/services/resourceService';
import { runScenario } from '@/services/simulationService';
import {
  createRehabGroup,
  getRehabilitationRecords,
  updateRehabStage,
  type CreateRehabGroupPayload,
  type RehabQueryParams,
} from '@/services/rehabilitationService';
import type {
  BoundingBox,
  RehabStage,
  RehabilitationRecord,
  Resource,
  SimulationParams,
} from '@/types';

export function useDensityPoints(bbox?: BoundingBox) {
  return useQuery({
    queryKey: ['density-points', bbox],
    queryFn: () => getDensityPoints(bbox),
    staleTime: 60000,
  });
}

export function useHabitations(zoneId?: string) {
  return useQuery({
    queryKey: ['habitations', zoneId],
    queryFn: () => getHabitations(zoneId),
    staleTime: 30000,
  });
}

export function useAllocation() {
  return useMutation({
    mutationFn: (zoneIds?: string[]) => runAllocation(zoneIds),
  });
}

export function useSimulation() {
  return useMutation({
    mutationFn: (params: SimulationParams) => runScenario(params),
  });
}

export function useResources() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['resources'],
    queryFn: getResources,
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      patch,
    }: {
      id: string;
      patch: { available?: boolean; assignedZoneId?: string | null };
    }) => updateResourceAssignment(id, patch),
    onSuccess: (updated) => {
      queryClient.setQueryData<Resource[]>(['resources'], (prev) =>
        prev?.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)),
      );
    },
  });

  return { ...query, updateResource: updateMutation };
}

export function useRehabilitation(params?: RehabQueryParams) {
  const queryClient = useQueryClient();
  const queryKey = ['rehabilitation', params?.district ?? 'all', Boolean(params?.includeDemo)];
  const query = useQuery({
    queryKey,
    queryFn: () => getRehabilitationRecords(params),
    staleTime: 30000,
  });

  const updateStage = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: RehabStage }) => updateRehabStage(id, stage),
    onSuccess: (updated) => {
      queryClient.setQueryData<RehabilitationRecord[]>(queryKey, (prev) =>
        prev?.map((rec) =>
          rec.id === updated.id
            ? {
                ...rec,
                stage: updated.stage,
                lastUpdated: updated.lastUpdated,
                daysInCamp:
                  updated.stage === 'in_camp' && (rec.daysInCamp == null || rec.daysInCamp === 0)
                    ? 1
                    : rec.daysInCamp,
              }
            : rec,
        ),
      );
      void queryClient.invalidateQueries({ queryKey: ['rehabilitation'] });
    },
  });

  const createGroup = useMutation({
    mutationFn: (payload: CreateRehabGroupPayload) => createRehabGroup(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rehabilitation'] });
    },
  });

  return { ...query, updateStage, createGroup };
}
