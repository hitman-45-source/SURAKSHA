import type { HazardZone } from '@/types';

/**
 * Evaluates zone carrying capacity utilization and returns status & shortfall.
 */
export function evaluateCarryingCapacity(
  zone: Pick<HazardZone, 'population' | 'carryingCapacity'>,
): {
  utilizationPct: number;
  status: 'under' | 'near' | 'over';
  excessPopulation: number;
} {
  const safeCap = Math.max(1, zone.carryingCapacity);
  const utilizationPct = Math.round((zone.population / safeCap) * 100);
  const status: 'under' | 'near' | 'over' =
    utilizationPct > 100 ? 'over' : utilizationPct >= 85 ? 'near' : 'under';
  const excessPopulation = Math.max(0, zone.population - zone.carryingCapacity);
  return { utilizationPct, status, excessPopulation };
}
