import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Tracks the most recent successful query timestamp across the TanStack Query cache.
 */
export function useLastDataUpdatedAt(): number | null {
  const queryClient = useQueryClient();

  const [lastUpdated, setLastUpdated] = useState<number | null>(() => {
    const timestamps = queryClient
      .getQueryCache()
      .getAll()
      .map((q) => q.state.dataUpdatedAt)
      .filter((ts) => ts > 0);
    return timestamps.length > 0 ? Math.max(...timestamps) : null;
  });

  useEffect(() => {
    const syncLatest = () => {
      const timestamps = queryClient
        .getQueryCache()
        .getAll()
        .map((q) => q.state.dataUpdatedAt)
        .filter((ts) => ts > 0);
      if (timestamps.length > 0) {
        const latest = Math.max(...timestamps);
        setLastUpdated((prev) => (prev === latest ? prev : latest));
      }
    };

    syncLatest();
    return queryClient.getQueryCache().subscribe(syncLatest);
  }, [queryClient]);

  return lastUpdated;
}
