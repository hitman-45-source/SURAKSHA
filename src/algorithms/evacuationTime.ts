import type { TransportMode } from '@/types';

export interface EvacuationTimeParams {
  people: number;
  vehicles: number;
  capacityPerTrip: number;
  distanceKm: number;
  speedKmph: number;
  loadingTimeMinutes?: number;
}

/**
 * Mock evacuation time formula specified in Section 6.12:
 * time = ceil(people / (vehicles * capacityPerTrip)) * (2 * distance / speed) + loadingTime
 * Note: Returns total minutes (round-trip fleet turnaround * trips + loading overhead).
 */
export function estimateEvacuationTimeMinutes({
  people,
  vehicles,
  capacityPerTrip,
  distanceKm,
  speedKmph,
  loadingTimeMinutes = 15,
}: EvacuationTimeParams): {
  tripsNeeded: number;
  roundTripMinutes: number;
  totalMinutes: number;
} {
  const safeVehicles = Math.max(1, vehicles);
  const safeCap = Math.max(1, capacityPerTrip);
  const safeSpeed = Math.max(5, speedKmph);

  const tripsNeeded = Math.max(1, Math.ceil(people / (safeVehicles * safeCap)));
  const roundTripMinutes = Math.round(((2 * distanceKm) / safeSpeed) * 60);
  const totalMinutes = tripsNeeded * roundTripMinutes + loadingTimeMinutes;

  return {
    tripsNeeded,
    roundTripMinutes,
    totalMinutes,
  };
}

export const MODE_DEFAULTS: Record<
  TransportMode,
  {
    speedKmph: number;
    capacityPerTrip: number;
    defaultVehicles: number;
    vehicleType: string;
    loadingMinutes: number;
  }
> = {
  land: {
    speedKmph: 32,
    capacityPerTrip: 45,
    defaultVehicles: 10,
    vehicleType: 'State Transport Evacuation Buses',
    loadingMinutes: 20,
  },
  water: {
    speedKmph: 22,
    capacityPerTrip: 28,
    defaultVehicles: 8,
    vehicleType: 'NDRF Motorized Rescue Boats',
    loadingMinutes: 18,
  },
  air: {
    speedKmph: 185,
    capacityPerTrip: 18,
    defaultVehicles: 3,
    vehicleType: 'IAF / NDRF Mi-17 Helicopters',
    loadingMinutes: 12,
  },
};
