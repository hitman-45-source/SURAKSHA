import type { PriorityFactor, HazardZone } from '@/types';

/**
 * Computes transparent priority score using the SURAKSHA weighted formula:
 * priority = 0.35*hazard + 0.20*density + 0.20*vulnerability + 0.15*capacityGap + 0.10*(1 - infraScore)
 */
export function computePriorityScore(zone: HazardZone): {
  priorityScore: number;
  factors: PriorityFactor[];
  topReasons: PriorityFactor[];
} {
  const hazardScore = zone.compositeRiskScore;

  // Normalize density against 3,500 / sqKm benchmark (typical dense town/floodplain cluster)
  const densityScore = Math.min(100, Math.round((zone.densityPerSqKm / 3500) * 100));

  const vulnerableTotal =
    zone.vulnerableCounts.elderly +
    zone.vulnerableCounts.children +
    zone.vulnerableCounts.disabled +
    zone.vulnerableCounts.pregnant;
  const vulnerablePct = zone.population > 0 ? (vulnerableTotal / zone.population) * 100 : 0;
  // 40% vulnerable is treated as 100/100 vulnerability index
  const vulnerabilityScore = Math.min(100, Math.round((vulnerablePct / 40) * 100));

  const capacityGapRatio =
    zone.population > zone.carryingCapacity
      ? (zone.population - zone.carryingCapacity) / Math.max(1, zone.population)
      : 0;
  const capacityGapScore = Math.min(100, Math.round(capacityGapRatio * 200));

  // Infrastructure resilience score (0-100): hospitals, bridges, power stations, roads per population
  const rawInfra =
    zone.infrastructure.hospitals * 18 +
    zone.infrastructure.schools * 4 +
    zone.infrastructure.bridges * 5 +
    zone.infrastructure.powerStations * 15 +
    Math.min(25, zone.infrastructure.roadsKm * 0.4);
  const infraResilience = Math.min(100, Math.round(rawInfra));
  const infraDeficitScore = Math.max(0, 100 - infraResilience);

  const factors: PriorityFactor[] = [
    {
      key: 'hazard',
      label: 'Hazard Severity',
      weight: 0.35,
      score: hazardScore,
      contribution: Number((0.35 * hazardScore).toFixed(1)),
    },
    {
      key: 'density',
      label: 'Population Density',
      weight: 0.2,
      score: densityScore,
      contribution: Number((0.2 * densityScore).toFixed(1)),
    },
    {
      key: 'vulnerability',
      label: 'Vulnerable Population %',
      weight: 0.2,
      score: vulnerabilityScore,
      contribution: Number((0.2 * vulnerabilityScore).toFixed(1)),
    },
    {
      key: 'capacityGap',
      label: 'Carrying Capacity Gap',
      weight: 0.15,
      score: capacityGapScore,
      contribution: Number((0.15 * capacityGapScore).toFixed(1)),
    },
    {
      key: 'infrastructure',
      label: 'Infrastructure Deficit',
      weight: 0.1,
      score: infraDeficitScore,
      contribution: Number((0.1 * infraDeficitScore).toFixed(1)),
    },
  ];

  const priorityScore = Number(factors.reduce((sum, f) => sum + f.contribution, 0).toFixed(1));
  const topReasons = [...factors].sort((a, b) => b.contribution - a.contribution).slice(0, 3);

  return { priorityScore, factors, topReasons };
}
