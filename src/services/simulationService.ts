import { USE_MOCK } from '@/config/env';
import habitationsMock from '@/mocks/habitations.json';
import sheltersMock from '@/mocks/shelters.json';
import zonesMock from '@/mocks/zones.json';
import type { Habitation, HazardZone, Shelter, SimulationParams, SimulationResult } from '@/types';
import { haversineKm } from '@/algorithms/haversine';
import { scoreToRiskLevel } from '@/config/riskLevels';
import { apiClient } from './apiClient';
import { mockRequest } from './mockClient';

/**
 * Simulates a "What-If" disaster scenario centered at [epicenterLat, epicenterLng]
 * and calculates newly affected zones, people at risk, shelter gap, and rescue asset gaps.
 * Backend endpoint: POST /api/simulation/run
 */
export async function runScenario(params: SimulationParams): Promise<SimulationResult> {
  if (USE_MOCK) {
    return mockRequest(() => {
      const zones = zonesMock as unknown as HazardZone[];
      const habitations = habitationsMock as unknown as Habitation[];
      const shelters = sheltersMock as unknown as Shelter[];

      const intensityBoost = params.intensity * 10 + Math.min(25, params.metricValue / 15);

      const impactedZones = zones
        .map((z) => {
          const dist = haversineKm(
            params.epicenterLat,
            params.epicenterLng,
            z.center[0],
            z.center[1],
          );
          if (dist > params.radiusKm) return null;

          const proximityFactor = Math.max(0.25, 1 - dist / Math.max(1, params.radiusKm));
          const hasMatchingHazard = z.hazards.some((h) => h.type === params.hazard);
          const base = hasMatchingHazard ? z.compositeRiskScore : z.compositeRiskScore * 0.7;
          const projectedRiskScore = Math.min(
            100,
            Math.round(base + intensityBoost * proximityFactor * 0.65),
          );

          return {
            zoneId: z.id,
            name: z.name,
            district: z.district,
            projectedRiskScore,
            projectedLevel: scoreToRiskLevel(projectedRiskScore),
            population: z.population,
            distanceKm: dist,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => b.projectedRiskScore - a.projectedRiskScore);

      const impactedHabs = habitations.filter(
        (h) =>
          haversineKm(params.epicenterLat, params.epicenterLng, h.lat, h.lng) <= params.radiusKm,
      );

      // Estimate people at risk from impacted zones or impacted habitations fallback
      const peopleAtRisk =
        impactedZones.length > 0
          ? impactedZones.reduce(
              (sum, z) =>
                sum +
                Math.round(
                  z.population *
                    (z.projectedLevel === 'severe'
                      ? 0.9
                      : z.projectedLevel === 'high'
                        ? 0.65
                        : 0.35),
                ),
              0,
            )
          : impactedHabs.reduce((sum, h) => sum + h.population, 0);

      const vulnerableAtRisk = Math.round(peopleAtRisk * 0.32);

      // Available safe shelter space within radius * 1.6
      const nearbySafeShelters = shelters.filter(
        (s) =>
          s.status === 'open' &&
          s.isSafeFrom.includes(params.hazard) &&
          haversineKm(params.epicenterLat, params.epicenterLng, s.lat, s.lng) <=
            params.radiusKm * 1.6,
      );

      const availableShelterSpaces = nearbySafeShelters.reduce(
        (sum, s) => sum + Math.max(0, Math.floor(s.capacity * 0.9) - s.currentOccupancy),
        0,
      );

      const shelterCapacityGap = Math.max(0, peopleAtRisk - availableShelterSpaces);
      const sheltersNeeded = Math.max(1, Math.ceil(peopleAtRisk / 3500));

      return {
        params,
        impactedZones,
        impactedHabitationsCount: impactedHabs.length,
        peopleAtRisk,
        vulnerableAtRisk,
        sheltersNeeded,
        availableShelterSpaces,
        shelterCapacityGap,
        resourceGap: {
          boatsNeeded:
            params.hazard === 'flood' || params.hazard === 'cyclone' || params.hazard === 'tsunami'
              ? Math.max(4, Math.ceil(peopleAtRisk / 900))
              : 0,
          busesNeeded: Math.max(6, Math.ceil(peopleAtRisk / 450)),
          helicoptersNeeded: Math.max(2, Math.ceil(vulnerableAtRisk / 1800)),
          medicalTeamsNeeded: Math.max(3, Math.ceil(peopleAtRisk / 2500)),
        },
        primaryZoneId: impactedZones[0]?.zoneId ?? null,
      };
    });
  }

  return apiClient.post<SimulationResult>('/api/simulation/run', params);
}
