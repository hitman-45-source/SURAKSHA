import { useEffect, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { USE_MOCK } from '@/config/env';
import {
  broadcastAlert,
  getActiveAlerts,
  subscribeAlerts,
  type BroadcastAlertInput,
} from '@/services/alertService';
import { useAppStore } from '@/store/useAppStore';
import type { Alert } from '@/types';

const ALERTS_CACHE_KEY = 'suraksha_cached_alerts';

export function useAlerts(onPushAlert?: (alert: Alert) => void) {
  const customAlerts = useAppStore((s) => s.customAlerts);
  const addCustomAlert = useAppStore((s) => s.addCustomAlert);
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['alerts'],
    queryFn: async () => {
      try {
        const data = await getActiveAlerts();
        localStorage.setItem(ALERTS_CACHE_KEY, JSON.stringify(data));
        return data;
      } catch (err) {
        const cached = localStorage.getItem(ALERTS_CACHE_KEY);
        if (cached) return JSON.parse(cached) as Alert[];
        throw err;
      }
    },
    refetchInterval: 30000,
    staleTime: 15000,
  });

  useEffect(() => {
    const unsubscribe = subscribeAlerts((incoming) => {
      addCustomAlert(incoming);
      onPushAlert?.(incoming);
    }, 60000);
    return unsubscribe;
  }, [addCustomAlert, onPushAlert]);

  const combinedAlerts = useMemo(() => {
    const base = query.data ?? [];
    const seen = new Set<string>();
    const merged: Alert[] = [];
    const validCustom = USE_MOCK
      ? customAlerts
      : customAlerts.filter(
          (a) =>
            !a.id.startsWith('ALT-LIVE-') &&
            !a.title.includes('Jiadhal') &&
            !a.affectedZoneIds.some((z) => z.startsWith('Z-')),
        );
    for (const a of [...validCustom, ...base]) {
      if (!seen.has(a.id)) {
        seen.add(a.id);
        merged.push(a);
      }
    }
    return merged.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
  }, [customAlerts, query.data]);

  const broadcastMutation = useMutation({
    mutationFn: (input: BroadcastAlertInput) => broadcastAlert(input),
    onSuccess: (newAlert) => {
      addCustomAlert(newAlert);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
    },
  });

  return {
    ...query,
    data: combinedAlerts,
    broadcastAlert: broadcastMutation,
  };
}
