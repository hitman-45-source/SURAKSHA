import { useRef, useState } from 'react';
import { StaggerContext, type StaggerContextValue } from '@/components/common/cardStaggerContext';

export function StaggerProvider({ children }: { children: React.ReactNode }) {
  const counterRef = useRef(0);
  const [providerValue] = useState<StaggerContextValue>(() => ({
    nextIndex: () => {
      const idx = counterRef.current;
      counterRef.current += 1;
      return idx;
    },
  }));

  return <StaggerContext.Provider value={providerValue}>{children}</StaggerContext.Provider>;
}
