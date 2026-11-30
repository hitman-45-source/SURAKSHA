import { createContext, useContext, useState } from 'react';

export interface StaggerContextValue {
  nextIndex: () => number;
}

export const StaggerContext = createContext<StaggerContextValue | null>(null);

export function useCardStaggerDelay(): number {
  const ctx = useContext(StaggerContext);
  const [index] = useState(() => (ctx ? ctx.nextIndex() : 0));
  // 50ms apart per card, capped cleanly at 350ms so long lists remain snappy
  return Math.min(index, 7) * 0.05;
}
