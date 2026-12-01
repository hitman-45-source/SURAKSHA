import { USE_MOCK } from '@/config/env';
import habitationsMock from '@/mocks/habitations.json';
import resourcesMock from '@/mocks/resources.json';
import sheltersMock from '@/mocks/shelters.json';
import zonesMock from '@/mocks/zones.json';
import { RegionSummarySchema, validateItem } from '@/schemas/apiSchemas';
import type {
  DistrictGeoCollection,
  DistrictGeoFeature,
  Habitation,
  HazardType,
  HazardZone,
  ProbabilityLevel,
  RecommendedAction,
  RegionHazardDetail,
  RegionResourceSummary,
  RegionSearchItem,
  RegionShelterSummary,
  RegionSummary,
  Resource,
  ResourceType,
  RiskLevel,
  Shelter,
  StateGeoCollection,
} from '@/types';
import { haversineKm } from '@/algorithms/haversine';
import { computePriorityScore } from '@/algorithms/priority';
import { AUTHORITY_REGIONS, getBackendDistrictId } from '@/config/regions';
import { scoreToRiskLevel } from '@/config/riskLevels';
import { apiClient } from './apiClient';
import { mockRequest, withMockFallback } from './mockClient';

const SEASONAL_MONTHS: Record<HazardType, string> = {
  flood: 'Jun–Sep (SW Monsoon)',
  landslide: 'Jun–Oct (Peak Rainfall)',
  cyclone: 'Apr–Jun & Oct–Dec',
  earthquake: 'Year-round (Seismic)',
  forest_fire: 'Feb–May (Dry Summer)',
  heatwave: 'Mar–Jun (Pre-Monsoon)',
  tsunami: 'Year-round (Subduction)',
};

const ALL_RESOURCE_TYPES: ResourceType[] = [
  'boat',
  'helicopter',
  'bus',
  'truck',
  'ambulance',
  'ndrf_team',
];

let cachedDistrictGeo: DistrictGeoCollection | null = null;
let cachedStateGeo: StateGeoCollection | null = null;

function scoreToProbability(score: number): ProbabilityLevel {
  if (score >= 70) return 'High';
  if (score >= 45) return 'Medium';
  return 'Low';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Fetches simplified India district GeoJSON (DataMeet-derived) from `/geo/districts.geojson`.
 */
export async function getDistrictBoundaries(): Promise<DistrictGeoCollection> {
  if (cachedDistrictGeo) return cachedDistrictGeo;
  const response = await fetch('/geo/districts.geojson');
  if (!response.ok) {
    throw new Error(`Failed to load districts GeoJSON (${response.status})`);
  }
  const data = (await response.json()) as DistrictGeoCollection;
  cachedDistrictGeo = data;
  return data;
}

/**
 * Fetches simplified India state GeoJSON (DataMeet) from `/geo/states.geojson`.
 */
export async function getStateBoundaries(): Promise<StateGeoCollection> {
  if (cachedStateGeo) return cachedStateGeo;
  const response = await fetch('/geo/states.geojson');
  if (!response.ok) {
    throw new Error(`Failed to load states GeoJSON (${response.status})`);
  }
  const data = (await response.json()) as StateGeoCollection;
  cachedStateGeo = data;
  return data;
}

function buildResourceSummary(
  center: [number, number],
  districtName: string,
  hospitalsNearby: number,
  schoolsCount: number,
  bridgesCount: number,
  seedKey: string,
  isEstimated: boolean,
): RegionResourceSummary {
  const allResources = resourcesMock as unknown as Resource[];
  const matching = allResources
    .filter(
      (r) =>
        r.district.toLowerCase() === districtName.toLowerCase() ||
        haversineKm(center[0], center[1], r.baseLat, r.baseLng) <= 95,
    )
    .slice(0, 12);

  const countsByType = {} as Record<ResourceType, { total: number; available: number }>;
  for (const rt of ALL_RESOURCE_TYPES) {
    countsByType[rt] = { total: 0, available: 0 };
  }

  if (matching.length > 0 && !isEstimated) {
    for (const r of matching) {
      countsByType[r.type].total += 1;
      if (r.available) countsByType[r.type].available += 1;
    }
    return {
      vehiclesAndTeams: matching,
      countsByType,
      hospitalsNearby,
      schoolsCount,
      bridgesCount,
    };
  }

  // Generate realistic regional fleet estimates when district has no dedicated mock inventory
  const seed = hashSeed(seedKey);
  const generated: Resource[] = [
    {
      id: `EST-BOAT-${seed % 900}`,
      name: `${districtName} SDRF Rescue Boats`,
      type: 'boat',
      district: districtName,
      capacity: 24,
      baseLat: center[0] + 0.02,
      baseLng: center[1] - 0.02,
      available: true,
      speedKmph: 22,
      assignedZoneId: null,
    },
    {
      id: `EST-BUS-${(seed + 1) % 900}`,
      name: `${districtName} State Transport Evac Fleet`,
      type: 'bus',
      district: districtName,
      capacity: 45,
      baseLat: center[0] - 0.015,
      baseLng: center[1] + 0.02,
      available: true,
      speedKmph: 36,
      assignedZoneId: null,
    },
    {
      id: `EST-AMB-${(seed + 2) % 900}`,
      name: `${districtName} 108 Trauma Ambulances`,
      type: 'ambulance',
      district: districtName,
      capacity: 6,
      baseLat: center[0] + 0.01,
      baseLng: center[1] + 0.015,
      available: true,
      speedKmph: 48,
      assignedZoneId: null,
    },
    {
      id: `EST-NDRF-${(seed + 3) % 900}`,
      name: `${districtName} Quick-Response NDRF/SDRF Unit`,
      type: 'ndrf_team',
      district: districtName,
      capacity: 30,
      baseLat: center[0] - 0.02,
      baseLng: center[1] - 0.015,
      available: seed % 3 !== 0,
      speedKmph: 42,
      assignedZoneId: null,
    },
    {
      id: `EST-HELI-${(seed + 4) % 900}`,
      name: `${districtName} Regional Airlift Standby`,
      type: 'helicopter',
      district: districtName,
      capacity: 14,
      baseLat: center[0] + 0.03,
      baseLng: center[1] + 0.03,
      available: seed % 4 !== 0,
      speedKmph: 175,
      assignedZoneId: null,
    },
  ];

  countsByType.boat = { total: 2 + (seed % 4), available: 2 + (seed % 3) };
  countsByType.helicopter = { total: 1, available: seed % 4 !== 0 ? 1 : 0 };
  countsByType.bus = { total: 6 + (seed % 8), available: 5 + (seed % 6) };
  countsByType.truck = { total: 4 + (seed % 5), available: 3 + (seed % 4) };
  countsByType.ambulance = { total: 5 + (seed % 7), available: 4 + (seed % 5) };
  countsByType.ndrf_team = { total: 1 + (seed % 2), available: 1 };

  return {
    vehiclesAndTeams: generated,
    countsByType,
    hospitalsNearby,
    schoolsCount,
    bridgesCount,
  };
}

function buildNearestShelterList(
  center: [number, number],
  districtName: string,
  stateName: string,
  hazards: HazardType[],
): { shelters: RegionShelterSummary[]; hasEstimatedShelters: boolean } {
  const allShelters = sheltersMock as unknown as Shelter[];
  const openNearby = allShelters
    .filter((s) => s.status !== 'closed')
    .map((s) => ({
      shelter: s,
      distanceKm: haversineKm(center[0], center[1], s.lat, s.lng),
    }))
    .filter((item) => item.distanceKm <= 160)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 5);

  if (openNearby.length > 0) {
    return {
      shelters: openNearby.map(({ shelter, distanceKm }) => ({
        shelter,
        distanceKm,
        occupancyPct: Math.round((shelter.currentOccupancy / Math.max(1, shelter.capacity)) * 100),
        availableSpaces: Math.max(0, shelter.capacity - shelter.currentOccupancy),
      })),
      hasEstimatedShelters: false,
    };
  }

  const seed = hashSeed(`${stateName}-${districtName}`);
  const estShelters: Shelter[] = [
    {
      id: `EST-SH-${seed % 900}-1`,
      name: `${districtName} Govt High School Relief Camp`,
      type: 'school',
      district: districtName,
      state: stateName,
      lat: Number((center[0] + 0.032).toFixed(4)),
      lng: Number((center[1] + 0.028).toFixed(4)),
      capacity: 4200,
      currentOccupancy: 1450 + (seed % 900),
      facilities: ['water', 'food', 'medical', 'power', 'sanitation'],
      accessibleBy: ['land', 'air'],
      isSafeFrom: hazards.length > 0 ? hazards : ['flood', 'heatwave'],
      contact: '1077 / District Control Room',
      status: 'open',
    },
    {
      id: `EST-SH-${seed % 900}-2`,
      name: `${districtName} Municipal Stadium Emergency Hub`,
      type: 'stadium',
      district: districtName,
      state: stateName,
      lat: Number((center[0] - 0.041).toFixed(4)),
      lng: Number((center[1] + 0.036).toFixed(4)),
      capacity: 5800,
      currentOccupancy: 1920 + (seed % 1100),
      facilities: ['water', 'food', 'medical', 'power', 'wheelchair_access'],
      accessibleBy: ['land', 'air'],
      isSafeFrom: ['flood', 'cyclone', 'heatwave'],
      contact: '1070 / SDMA Helpline',
      status: 'open',
    },
    {
      id: `EST-SH-${seed % 900}-3`,
      name: `${districtName} Civil Hospital Auxiliary Shelter`,
      type: 'hospital',
      district: districtName,
      state: stateName,
      lat: Number((center[0] + 0.021).toFixed(4)),
      lng: Number((center[1] - 0.048).toFixed(4)),
      capacity: 2400,
      currentOccupancy: 1120 + (seed % 600),
      facilities: ['water', 'food', 'medical', 'power', 'women_safe_space'],
      accessibleBy: ['land'],
      isSafeFrom: ['heatwave', 'flood'],
      contact: '108 / Medical Emergency',
      status: 'open',
    },
  ];

  return {
    shelters: estShelters.map((shelter) => ({
      shelter,
      distanceKm: haversineKm(center[0], center[1], shelter.lat, shelter.lng),
      occupancyPct: Math.round((shelter.currentOccupancy / Math.max(1, shelter.capacity)) * 100),
      availableSpaces: Math.max(0, shelter.capacity - shelter.currentOccupancy),
    })),
    hasEstimatedShelters: true,
  };
}

function derivePriorityReasons(
  compositeScore: number,
  riskLevel: RiskLevel,
  capacityStatus: 'under' | 'near' | 'over',
  densityPerSqKm: number,
  roadsBlocked?: boolean,
): { action: RecommendedAction; reasons: string[] } {
  const reasons: string[] = [];
  if (riskLevel === 'severe') {
    reasons.push(`Composite hazard score ${compositeScore}/100 (Severe Red Zone threshold >= 80)`);
  } else if (riskLevel === 'high') {
    reasons.push(`Elevated multi-hazard score (${compositeScore}/100) requiring active readiness`);
  } else {
    reasons.push(
      `Current multi-hazard exposure (${compositeScore}/100) within manageable threshold`,
    );
  }

  if (capacityStatus === 'over') {
    reasons.push('Population exceeds safe structural & environmental carrying capacity');
  } else if (capacityStatus === 'near') {
    reasons.push('Occupancy approaching 90% carrying capacity ceiling');
  }

  if (densityPerSqKm >= 800) {
    reasons.push(`High exposure density (${densityPerSqKm} people/km²) accelerates shelter demand`);
  }
  if (roadsBlocked) {
    reasons.push('Primary road corridors disrupted — multimodal boat/airlift recommended');
  }

  const action: RecommendedAction =
    riskLevel === 'severe' && capacityStatus === 'over'
      ? 'evacuate_now'
      : riskLevel === 'severe'
        ? 'temporary_relocation'
        : riskLevel === 'high' && capacityStatus === 'over'
          ? 'long_term_rehabilitation'
          : riskLevel === 'high'
            ? 'prepare'
            : 'monitor';

  return { action, reasons };
}

function buildGeographicHazards(
  district: string,
  state: string,
  center: [number, number],
  compositeScore: number,
): RegionHazardDetail[] {
  const seed = hashSeed(`${state}-${district}`);
  const [lat, lng] = center;
  const candidateTypes: HazardType[] = [];

  if (
    lat > 28.0 ||
    ['Uttarakhand', 'Himachal Pradesh', 'Sikkim', 'Arunachal Pradesh', 'Jammu & Kashmir'].includes(
      state,
    )
  ) {
    candidateTypes.push('landslide', 'earthquake', 'forest_fire');
  } else if (
    [
      'Odisha',
      'Andhra Pradesh',
      'Tamil Nadu',
      'West Bengal',
      'Kerala',
      'Goa',
      'Gujarat',
      'Maharashtra',
    ].includes(state) &&
    (lng > 82.0 || lng < 76.5)
  ) {
    candidateTypes.push('cyclone', 'flood', 'tsunami');
  } else if (['Assam', 'Bihar', 'Uttar Pradesh'].includes(state)) {
    candidateTypes.push('flood', 'heatwave', 'earthquake');
  } else {
    candidateTypes.push('heatwave', 'flood', 'earthquake');
  }

  return candidateTypes.map((type, idx) => {
    const score = Math.min(96, Math.max(22, compositeScore - idx * 14 + ((seed >> idx) % 11) - 4));
    return {
      type,
      score,
      level: scoreToRiskLevel(score),
      probability: scoreToProbability(score),
      seasonalMonths: SEASONAL_MONTHS[type],
      historicalEvents: 2 + ((seed + idx) % 7),
      lastEvent: String(2019 + ((seed + idx) % 6)),
    };
  });
}

function computeDistrictRankInState(
  geo: DistrictGeoCollection,
  stateName: string,
  districtName: string,
  score: number,
): { rank: number; total: number } {
  const inState = geo.features.filter(
    (f) => f.properties.state.toLowerCase() === stateName.toLowerCase(),
  );
  if (inState.length === 0) return { rank: 1, total: 1 };

  const sorted = [...inState].sort((a, b) => b.properties.riskScore - a.properties.riskScore);
  const idx = sorted.findIndex(
    (f) => f.properties.district.toLowerCase() === districtName.toLowerCase(),
  );
  if (idx !== -1) {
    return { rank: idx + 1, total: sorted.length };
  }
  const higherCount = sorted.filter((f) => f.properties.riskScore > score).length;
  return { rank: higherCount + 1, total: sorted.length };
}

export function buildSummaryFromZone(
  zone: HazardZone,
  geo?: DistrictGeoCollection | null,
): RegionSummary {
  const { priorityScore, factors } = computePriorityScore(zone);
  const stateStats = geo
    ? computeDistrictRankInState(geo, zone.state, zone.district, zone.compositeRiskScore)
    : { rank: zone.priorityRank, total: 14 };

  const hazards: RegionHazardDetail[] = zone.hazards.map((h) => ({
    type: h.type,
    probability: scoreToProbability(h.score),
    level: h.level,
    score: h.score,
    seasonalMonths: SEASONAL_MONTHS[h.type],
    historicalEvents: h.historicalEvents,
    lastEvent: h.lastEvent,
  }));

  const { shelters } = buildNearestShelterList(
    zone.center,
    zone.district,
    zone.state,
    hazards.map((h) => h.type),
  );

  const resources = buildResourceSummary(
    zone.center,
    zone.district,
    zone.infrastructure?.hospitals ?? 0,
    zone.infrastructure?.schools ?? 0,
    zone.infrastructure?.bridges ?? 0,
    zone.id,
    false,
  );

  const { reasons } = derivePriorityReasons(
    zone.compositeRiskScore,
    zone.riskLevel,
    zone.capacityStatus,
    zone.densityPerSqKm,
    zone.roadsBlocked,
  );

  return {
    id: zone.id,
    kind: 'zone',
    name: zone.name,
    district: zone.district,
    state: zone.state,
    center: zone.center,
    population: zone.population,
    areaSqKm: zone.areaSqKm ?? 1,
    densityPerSqKm: zone.densityPerSqKm,
    carryingCapacity: zone.carryingCapacity,
    capacityStatus: zone.capacityStatus,
    riskLevel: zone.riskLevel,
    compositeRiskScore: zone.compositeRiskScore,
    isEstimated: false,
    hazards,
    priority: {
      score: Math.round(priorityScore),
      stateRank: stateStats.rank,
      stateTotalDistricts: stateStats.total,
      recommendedAction: zone.recommendedAction,
      reasons,
      factors,
    },
    shelters,
    resources,
    vulnerableCounts: zone.vulnerableCounts,
    zoneId: zone.id,
    roadsBlocked: zone.roadsBlocked,
  };
}

async function computeMockDistrictSummary(districtId: string): Promise<RegionSummary> {
  const geo = await getDistrictBoundaries();
  const normalizedQuery = decodeURIComponent(districtId).trim().toLowerCase();
  const canonicalId = getBackendDistrictId(normalizedQuery);

  const feature: DistrictGeoFeature | undefined = geo.features.find(
    (f) =>
      f.properties.id.toLowerCase() === normalizedQuery ||
      f.properties.district.toLowerCase() === normalizedQuery ||
      getBackendDistrictId(f.properties.district) === canonicalId ||
      getBackendDistrictId(f.properties.id) === canonicalId,
  );

  const districtName = feature?.properties.district ?? districtId;
  const stateName = feature?.properties.state ?? 'India';
  const center: [number, number] = feature?.properties.center ?? [22.0, 79.0];

  const allZones = zonesMock as unknown as HazardZone[];
  // Match zones in this district (and include Majuli inside Jorhat boundary)
  const matchingZones = allZones.filter(
    (z) =>
      (z.district.toLowerCase() === districtName.toLowerCase() ||
        (districtName === 'Jorhat' && z.district === 'Majuli')) &&
      z.state.toLowerCase() === stateName.toLowerCase(),
  );

  if (matchingZones.length > 0) {
    const primary = [...matchingZones].sort(
      (a, b) => b.compositeRiskScore - a.compositeRiskScore,
    )[0];
    const totalPop = matchingZones.reduce((s, z) => s + z.population, 0);
    const totalArea = Number(matchingZones.reduce((s, z) => s + (z.areaSqKm ?? 0), 0).toFixed(1));
    const totalCap = matchingZones.reduce((s, z) => s + z.carryingCapacity, 0);
    const density = Math.round(totalPop / Math.max(1, totalArea));
    const capacityStatus: 'under' | 'near' | 'over' =
      totalPop > totalCap ? 'over' : totalPop >= totalCap * 0.85 ? 'near' : 'under';

    const hazardMap = new Map<HazardType, RegionHazardDetail>();
    for (const z of matchingZones) {
      for (const h of z.hazards) {
        const prev = hazardMap.get(h.type);
        if (!prev || h.score > prev.score) {
          hazardMap.set(h.type, {
            type: h.type,
            probability: scoreToProbability(h.score),
            level: h.level,
            score: h.score,
            seasonalMonths: SEASONAL_MONTHS[h.type],
            historicalEvents: h.historicalEvents,
            lastEvent: h.lastEvent,
          });
        }
      }
    }

    const hazards = Array.from(hazardMap.values()).sort((a, b) => b.score - a.score);
    const { shelters } = buildNearestShelterList(
      center,
      districtName,
      stateName,
      hazards.map((h) => h.type),
    );

    const hosp = matchingZones.reduce((s, z) => s + (z.infrastructure?.hospitals ?? 0), 0);
    const schools = matchingZones.reduce((s, z) => s + (z.infrastructure?.schools ?? 0), 0);
    const bridges = matchingZones.reduce((s, z) => s + (z.infrastructure?.bridges ?? 0), 0);
    const resources = buildResourceSummary(
      center,
      districtName,
      hosp,
      schools,
      bridges,
      districtName,
      false,
    );

    const vuln = matchingZones.reduce(
      (acc, z) => ({
        elderly: acc.elderly + (z.vulnerableCounts?.elderly ?? 0),
        children: acc.children + (z.vulnerableCounts?.children ?? 0),
        disabled: acc.disabled + (z.vulnerableCounts?.disabled ?? 0),
        pregnant: acc.pregnant + (z.vulnerableCounts?.pregnant ?? 0),
        lowIncomeHouseholds: acc.lowIncomeHouseholds + (z.vulnerableCounts?.lowIncomeHouseholds ?? 0),
      }),
      { elderly: 0, children: 0, disabled: 0, pregnant: 0, lowIncomeHouseholds: 0 },
    );

    const { priorityScore, factors } = computePriorityScore(primary);
    const stateStats = computeDistrictRankInState(
      geo,
      stateName,
      districtName,
      primary.compositeRiskScore,
    );
    const { reasons } = derivePriorityReasons(
      primary.compositeRiskScore,
      primary.riskLevel,
      capacityStatus,
      density,
      matchingZones.some((z) => z.roadsBlocked),
    );

    return {
      id: feature?.properties.id ?? primary.id,
      kind: 'district',
      name: districtName,
      district: districtName,
      state: stateName,
      center,
      population: totalPop,
      areaSqKm: totalArea,
      densityPerSqKm: density,
      carryingCapacity: totalCap,
      capacityStatus,
      riskLevel: primary.riskLevel,
      compositeRiskScore: primary.compositeRiskScore,
      isEstimated: false,
      hazards,
      priority: {
        score: Math.round(priorityScore),
        stateRank: stateStats.rank,
        stateTotalDistricts: stateStats.total,
        recommendedAction: primary.recommendedAction,
        reasons,
        factors,
      },
      shelters,
      resources,
      vulnerableCounts: vuln,
      zoneId: primary.id,
      roadsBlocked: matchingZones.some((z) => z.roadsBlocked),
    };
  }

  // Fallback synthetic baseline estimate for any of India's other districts
  const seed = hashSeed(`${stateName}-${districtName}`);
  const riskScore = feature?.properties.riskScore ?? 45;
  const riskLevel: RiskLevel = feature?.properties.riskLevel ?? scoreToRiskLevel(riskScore);

  const population = 380_000 + (seed % 1_650_000);
  const areaSqKm = 1150 + (seed % 3400);
  const densityPerSqKm = Math.round(population / areaSqKm);
  const capFactor =
    riskLevel === 'severe'
      ? 0.84
      : riskLevel === 'high'
        ? 0.94
        : riskLevel === 'moderate'
          ? 1.12
          : 1.32;
  const carryingCapacity = Math.round(population * capFactor);
  const capacityStatus: 'under' | 'near' | 'over' =
    population > carryingCapacity
      ? 'over'
      : population >= carryingCapacity * 0.88
        ? 'near'
        : 'under';

  const hazards = buildGeographicHazards(districtName, stateName, center, riskScore);
  const { shelters } = buildNearestShelterList(
    center,
    districtName,
    stateName,
    hazards.map((h) => h.type),
  );
  const resources = buildResourceSummary(
    center,
    districtName,
    4 + (seed % 14),
    45 + (seed % 90),
    8 + (seed % 22),
    `${stateName}-${districtName}`,
    true,
  );

  const stateStats = computeDistrictRankInState(geo, stateName, districtName, riskScore);
  const { action, reasons } = derivePriorityReasons(
    riskScore,
    riskLevel,
    capacityStatus,
    densityPerSqKm,
    riskLevel === 'severe' && seed % 2 === 0,
  );

  return {
    id: feature?.properties.id ?? districtId,
    kind: 'district',
    name: districtName,
    district: districtName,
    state: stateName,
    center,
    population,
    areaSqKm,
    densityPerSqKm,
    carryingCapacity,
    capacityStatus,
    riskLevel,
    compositeRiskScore: riskScore,
    isEstimated: true,
    hazards,
    priority: {
      score: Math.min(98, Math.round(riskScore * 0.92 + (capacityStatus === 'over' ? 8 : 0))),
      stateRank: stateStats.rank,
      stateTotalDistricts: stateStats.total,
      recommendedAction: action,
      reasons,
    },
    shelters,
    resources,
    vulnerableCounts: {
      elderly: Math.round(population * 0.102),
      children: Math.round(population * 0.184),
      disabled: Math.round(population * 0.023),
      pregnant: Math.round(population * 0.015),
      lowIncomeHouseholds: Math.round((population / 4.3) * 0.34),
    },
    roadsBlocked: riskLevel === 'severe' && seed % 2 === 0,
  };
}

async function computeMockVillageSummary(villageId: string): Promise<RegionSummary> {
  const allHabs = habitationsMock as unknown as Habitation[];
  const allZones = zonesMock as unknown as HazardZone[];
  const geo = await getDistrictBoundaries().catch(() => null);

  const hab = allHabs.find((h) => h.id === villageId) ?? allHabs[0];
  const zone = allZones.find((z) => z.id === hab.zoneId) ?? allZones[0];

  const capRatio = zone.carryingCapacity / Math.max(1, zone.population);
  const carryingCapacity = Math.max(250, Math.round(hab.population * capRatio));
  const densityPerSqKm = Math.max(180, Math.round(zone.densityPerSqKm * 1.12));
  const areaSqKm = Number((hab.population / densityPerSqKm).toFixed(2));
  const capacityStatus: 'under' | 'near' | 'over' =
    hab.population > carryingCapacity
      ? 'over'
      : hab.population >= carryingCapacity * 0.85
        ? 'near'
        : 'under';

  const hazards: RegionHazardDetail[] = zone.hazards.map((h) => ({
    type: h.type,
    probability: scoreToProbability(h.score),
    level: h.level,
    score: h.score,
    seasonalMonths: SEASONAL_MONTHS[h.type],
    historicalEvents: h.historicalEvents,
    lastEvent: h.lastEvent,
  }));

  const { shelters } = buildNearestShelterList(
    [hab.lat, hab.lng],
    zone.district,
    zone.state,
    hazards.map((h) => h.type),
  );

  const resources = buildResourceSummary(
    [hab.lat, hab.lng],
    zone.district,
    Math.max(1, zone.infrastructure?.hospitals ?? 1),
    Math.max(1, Math.round((zone.infrastructure?.schools ?? 2) / 2)),
    Math.max(1, zone.infrastructure?.bridges ?? 1),
    hab.id,
    false,
  );

  const { priorityScore, factors } = computePriorityScore(zone);
  const stateStats = geo
    ? computeDistrictRankInState(geo, zone.state, zone.district, zone.compositeRiskScore)
    : { rank: zone.priorityRank, total: 14 };
  const { reasons } = derivePriorityReasons(
    zone.compositeRiskScore,
    zone.riskLevel,
    capacityStatus,
    densityPerSqKm,
    zone.roadsBlocked,
  );

  return {
    id: hab.id,
    kind: 'village',
    name: hab.name,
    district: zone.district,
    state: zone.state,
    center: [hab.lat, hab.lng],
    population: hab.population,
    areaSqKm,
    densityPerSqKm,
    carryingCapacity,
    capacityStatus,
    riskLevel: zone.riskLevel,
    compositeRiskScore: zone.compositeRiskScore,
    isEstimated: false,
    hazards,
    priority: {
      score: Math.round(priorityScore),
      stateRank: stateStats.rank,
      stateTotalDistricts: stateStats.total,
      recommendedAction: zone.recommendedAction,
      reasons,
      factors,
    },
    shelters,
    resources,
    vulnerableCounts: hab.vulnerableCounts,
    zoneId: zone.id,
    roadsBlocked: zone.roadsBlocked,
  };
}

/**
 * Fetches full 5-tab summary for any India district (detailed mock for monitored sectors,
 * generated estimates marked `isEstimated: true` for all other districts).
 * Backend endpoint: GET /regions/districts/:id/summary
 */
export async function getDistrictSummary(districtId: string): Promise<RegionSummary> {
  if (USE_MOCK) {
    return mockRequest(() => computeMockDistrictSummary(districtId));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(
        `/regions/districts/${encodeURIComponent(districtId)}/summary`,
      );
      return validateItem(RegionSummarySchema, raw, `districtSummary:${districtId}`);
    },
    () => computeMockDistrictSummary(districtId),
    `GET /regions/districts/${districtId}/summary`,
  );
}

/**
 * Fetches full 5-tab summary for a village / habitation settlement.
 * Backend endpoint: GET /regions/villages/:id/summary
 */
export async function getVillageSummary(villageId: string): Promise<RegionSummary> {
  if (USE_MOCK) {
    return mockRequest(() => computeMockVillageSummary(villageId));
  }

  return withMockFallback(
    async () => {
      const raw = await apiClient.get<unknown>(
        `/regions/villages/${encodeURIComponent(villageId)}/summary`,
      );
      return validateItem(RegionSummarySchema, raw, `villageSummary:${villageId}`);
    },
    () => computeMockVillageSummary(villageId),
    `GET /regions/villages/${villageId}/summary`,
  );
}

/**
 * Builds combined searchable index across India districts, focus zones, and villages.
 */
export function buildRegionSearchIndex(
  districts: DistrictGeoCollection | undefined,
  zones: HazardZone[],
  habitations: Habitation[],
): RegionSearchItem[] {
  const items: RegionSearchItem[] = [];
  const zoneById = new Map(zones.map((z) => [z.id, z]));

  if (districts) {
    for (const f of districts.features) {
      const canonicalDistrictId =
        getBackendDistrictId(f.properties.district, f.properties.id) ||
        f.properties.district ||
        f.properties.id;
      items.push({
        id: canonicalDistrictId,
        kind: 'district',
        name: f.properties.district,
        district: f.properties.district,
        state: f.properties.state,
        center: f.properties.center,
        riskLevel: f.properties.riskLevel,
        riskScore: f.properties.riskScore,
      });
    }
  }

  for (const hab of habitations) {
    const parent = zoneById.get(hab.zoneId);
    const authMeta =
      !parent && hab.zoneId in AUTHORITY_REGIONS
        ? AUTHORITY_REGIONS[hab.zoneId as keyof typeof AUTHORITY_REGIONS]
        : undefined;
    const district = parent?.district ?? authMeta?.districtName ?? 'Monitored Sector';
    const state = parent?.state ?? authMeta?.stateLabel ?? 'India';
    const riskLevel = hab.riskLevel ?? parent?.riskLevel ?? 'moderate';
    const riskScore = hab.riskScore ?? parent?.compositeRiskScore ?? 55;

    items.push({
      id: hab.id,
      kind: 'village',
      name: hab.name,
      district,
      state,
      center: [hab.lat, hab.lng],
      riskLevel,
      riskScore,
    });
  }

  for (const z of zones) {
    items.push({
      id: z.id,
      kind: 'zone',
      name: z.name,
      district: z.district,
      state: z.state,
      center: z.center,
      riskLevel: z.riskLevel,
      riskScore: z.compositeRiskScore,
    });
  }

  return items;
}
