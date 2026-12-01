import { z } from 'zod';

export const HazardTypeSchema = z.enum([
  'flood',
  'landslide',
  'earthquake',
  'cyclone',
  'forest_fire',
  'heatwave',
  'tsunami',
]);

export const RiskLevelSchema = z.enum(['low', 'moderate', 'high', 'severe']);

export const TransportModeSchema = z.enum(['land', 'water', 'air']);

export const RecommendedActionSchema = z.enum([
  'monitor',
  'prepare',
  'evacuate_now',
  'temporary_relocation',
  'long_term_rehabilitation',
]);

export const VulnerableCountsSchema = z.object({
  elderly: z.number().finite(),
  children: z.number().finite(),
  disabled: z.number().finite(),
  pregnant: z.number().finite(),
  lowIncomeHouseholds: z.number().finite(),
});

export const ZoneHazardSchema = z.object({
  type: HazardTypeSchema,
  level: RiskLevelSchema,
  score: z.number().finite(),
  lastEvent: z.string().nullable().optional(),
  historicalEvents: z.number().finite(),
});

export const ZoneInfrastructureSchema = z.object({
  hospitals: z.number().finite(),
  schools: z.number().finite(),
  roadsKm: z.number().finite(),
  bridges: z.number().finite(),
  powerStations: z.number().finite(),
});

export const PriorityFactorSchema = z.object({
  key: z.string(),
  label: z.string(),
  weight: z.number().finite().optional().default(0),
  score: z.number().finite().optional().default(0),
  contribution: z.number().finite().optional().default(0),
  rawValue: z.string().optional(),
});

export const PolygonSchema = z.object({
  type: z.enum(['Polygon', 'MultiPolygon']),
  coordinates: z.any(),
});

export const HazardZoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  district: z.string(),
  state: z.string(),
  region: z.string(),
  center: z.tuple([z.number().finite(), z.number().finite()]),
  hazards: z.array(ZoneHazardSchema),
  compositeRiskScore: z.number().finite(),
  riskLevel: RiskLevelSchema,
  geometry: PolygonSchema,
  population: z.number().finite(),
  areaSqKm: z.number().finite().optional().default(0),
  densityPerSqKm: z.number().finite(),
  vulnerableCounts: VulnerableCountsSchema.nullable().optional().default(null),
  infrastructure: ZoneInfrastructureSchema.nullable().optional().default(null),
  carryingCapacity: z.number().finite(),
  capacityStatus: z.enum(['under', 'near', 'over']),
  recommendedAction: RecommendedActionSchema,
  priorityRank: z.number().finite(),
  priorityScore: z.number().finite().optional(),
  priorityFactors: z.array(PriorityFactorSchema).optional(),
  roadsBlocked: z.boolean().optional(),
  rain24hMm: z.number().finite().nullable().optional(),
  rain48hMm: z.number().finite().nullable().optional(),
  rain72hMm: z.number().finite().nullable().optional(),
  elevationMeanM: z.number().finite().nullable().optional(),
  slopeMeanDeg: z.number().finite().nullable().optional(),
  dataSource: z.string().optional(),
  disclaimer: z.string().optional(),
  isEstimated: z.boolean().optional(),
  lastUpdated: z.string().optional(),
});

export const HabitationSchema = z.object({
  id: z.string(),
  name: z.string(),
  zoneId: z.string(),
  lat: z.number().finite(),
  lng: z.number().finite(),
  population: z.number().finite(),
  households: z.number().finite(),
  vulnerableCounts: VulnerableCountsSchema.nullable().optional().default(null),
  elevationM: z.number().finite().nullable().optional(),
  slopeDeg: z.number().finite().nullable().optional(),
  riverDistanceKm: z.number().finite().nullable().optional(),
  riskScore: z.number().finite().nullable().optional(),
  riskLevel: RiskLevelSchema.nullable().optional(),
  source: z.string().optional(),
});

export const DensityPointSchema = z.tuple([
  z.number().finite(),
  z.number().finite(),
  z.number().finite(),
]);

export const ShelterFacilitySchema = z.enum([
  'water',
  'food',
  'medical',
  'power',
  'sanitation',
  'women_safe_space',
  'pet_area',
  'wheelchair_access',
]);

export const ShelterSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['school', 'community_hall', 'relief_camp', 'stadium', 'hospital']),
  district: z.string(),
  state: z.string(),
  lat: z.number().finite(),
  lng: z.number().finite(),
  capacity: z.number().finite(),
  currentOccupancy: z.number().finite(),
  facilities: z.array(ShelterFacilitySchema),
  accessibleBy: z.array(TransportModeSchema),
  isSafeFrom: z.array(HazardTypeSchema),
  contact: z.string(),
  status: z.enum(['open', 'full', 'closed']),
  capacityIsEstimated: z.boolean().optional(),
  footprintSqm: z.number().finite().nullable().optional(),
  elevationM: z.number().finite().nullable().optional(),
  source: z.string().optional(),
});

export const NearestShelterResultSchema = z.object({
  shelter: ShelterSchema,
  distanceKm: z.number().finite(),
  etaMinutes: z.number().finite(),
  availableSpaces: z.number().finite(),
});

export const AlertSourceSchema = z.enum(['IMD', 'NDMA', 'CWC', 'GSI', 'INCOIS', 'Local']);
export const AlertChannelSchema = z.enum(['app_push', 'sms', 'siren', 'radio']);

export const AlertSchema = z.object({
  id: z.string(),
  hazard: HazardTypeSchema,
  severity: RiskLevelSchema,
  title: z.string(),
  message: z.string(),
  localizedMessages: z
    .object({
      en: z.string().optional(),
      hi: z.string().optional(),
      kn: z.string().optional(),
    })
    .optional(),
  affectedZoneIds: z.array(z.string()),
  issuedAt: z.string(),
  validUntil: z.string(),
  source: AlertSourceSchema,
  instructions: z.array(z.string()),
  channels: z.array(AlertChannelSchema).optional(),
});

export const RouteSchema = z.object({
  mode: TransportModeSchema,
  path: z.array(z.tuple([z.number().finite(), z.number().finite()])),
  distanceKm: z.number().finite(),
  etaMinutes: z.number().finite(),
  capacityPerTrip: z.number().finite(),
  tripsNeeded: z.number().finite(),
  vehiclesNeeded: z.number().finite(),
  totalTimeMinutes: z.number().finite(),
  vehicleType: z.string(),
  blocked: z.boolean().optional(),
  riskNotes: z.string().optional(),
});

export const EvacuationPhaseSchema = z.object({
  phase: z.number().finite(),
  group: z.string(),
  people: z.number().finite(),
  shelterId: z.string(),
  shelterName: z.string().optional(),
  mode: TransportModeSchema,
  startAt: z.number().finite(),
  durationMinutes: z.number().finite(),
});

export const EvacuationPlanSchema = z.object({
  zoneId: z.string(),
  totalPeople: z.number().finite(),
  bestMode: TransportModeSchema,
  routes: z.array(RouteSchema),
  totalEvacuationTimeMinutes: z.number().finite(),
  phases: z.array(EvacuationPhaseSchema),
});

export const AllocationSchema = z.object({
  groupId: z.string(),
  habitationId: z.string(),
  habitationName: z.string().optional(),
  zoneId: z.string().optional(),
  people: z.number().finite(),
  vulnerableFirst: z.boolean(),
  vulnerableCount: z.number().finite().nullable().optional(),
  shelterId: z.string(),
  shelterName: z.string().optional(),
  distanceKm: z.number().finite(),
  mode: TransportModeSchema,
  etaMinutes: z.number().finite(),
  routePath: z.array(z.tuple([z.number().finite(), z.number().finite()])).optional(),
});

export const ResourceTypeSchema = z.enum([
  'boat',
  'helicopter',
  'bus',
  'truck',
  'ambulance',
  'ndrf_team',
]);

export const ResourceSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: ResourceTypeSchema,
  district: z.string(),
  capacity: z.number().finite(),
  baseLat: z.number().finite(),
  baseLng: z.number().finite(),
  available: z.boolean(),
  speedKmph: z.number().finite(),
  assignedZoneId: z.string().nullable().optional(),
});

export const ResourcePatchResponseSchema = z.object({
  id: z.string(),
  available: z.boolean().optional(),
  assignedZoneId: z.string().nullable().optional(),
});

export const SimulationParamsSchema = z.object({
  hazard: HazardTypeSchema,
  intensity: z.number().finite(),
  metricValue: z.number().finite(),
  epicenterLat: z.number().finite(),
  epicenterLng: z.number().finite(),
  radiusKm: z.number().finite(),
});

export const SimulationResultSchema = z.object({
  params: SimulationParamsSchema,
  impactedZones: z.array(
    z.object({
      zoneId: z.string(),
      name: z.string(),
      district: z.string(),
      projectedRiskScore: z.number().finite(),
      projectedLevel: RiskLevelSchema,
      population: z.number().finite(),
      distanceKm: z.number().finite(),
    }),
  ),
  impactedHabitationsCount: z.number().finite(),
  peopleAtRisk: z.number().finite(),
  vulnerableAtRisk: z.number().finite().nullable().optional().default(0),
  sheltersNeeded: z.number().finite(),
  availableShelterSpaces: z.number().finite(),
  shelterCapacityGap: z.number().finite(),
  resourceGap: z.object({
    boatsNeeded: z.number().finite(),
    busesNeeded: z.number().finite(),
    helicoptersNeeded: z.number().finite(),
    medicalTeamsNeeded: z.number().finite(),
  }),
  primaryZoneId: z.string().nullable(),
});

export const RehabStageSchema = z.enum([
  'evacuated',
  'in_camp',
  'temporary_housing',
  'permanent_rehabilitation',
]);

export const ReliefNeedSchema = z.enum([
  'food',
  'medicine',
  'water',
  'sanitation',
  'blankets',
  'counseling',
]);

export const RehabilitationRecordSchema = z.object({
  id: z.string(),
  communityName: z.string(),
  zoneId: z.string(),
  district: z.string(),
  state: z.string(),
  peopleCount: z.number().finite().nullable().optional().default(null),
  shelterId: z.string(),
  shelterName: z.string(),
  stage: RehabStageSchema,
  daysInCamp: z.number().finite().nullable().optional().default(null),
  needs: z.array(ReliefNeedSchema).optional().default(['food', 'water']),
  missingPersonsCount: z.number().finite().nullable().optional().default(null),
  lastUpdated: z.string(),
  event: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  source: z.string().nullable().optional(),
  sourceUrl: z.string().nullable().optional(),
  isHistorical: z.boolean().optional().default(false),
  isDemo: z.boolean().optional().default(false),
  familiesCount: z.number().finite().nullable().optional(),
  actionNotes: z.string().nullable().optional(),
});

export const RehabPatchResponseSchema = z.object({
  id: z.string(),
  stage: RehabStageSchema,
  lastUpdated: z.string(),
});

export const ProbabilityLevelSchema = z.enum(['High', 'Medium', 'Low']);

export const RegionHazardDetailSchema = z.object({
  type: HazardTypeSchema,
  probability: ProbabilityLevelSchema,
  level: RiskLevelSchema,
  score: z.number().finite(),
  seasonalMonths: z.string(),
  historicalEvents: z.number().finite(),
  lastEvent: z.string().nullable().optional(),
});

export const RegionShelterSummarySchema = z.object({
  shelter: ShelterSchema,
  distanceKm: z.number().finite(),
  occupancyPct: z.number().finite(),
  availableSpaces: z.number().finite(),
});

export const ResourceTypeCountSchema = z.object({
  total: z.number().finite(),
  available: z.number().finite(),
});

export const RegionSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(['district', 'village', 'zone']).optional().default('district'),
  name: z.string(),
  district: z.string(),
  state: z.string(),
  center: z.tuple([z.number().finite(), z.number().finite()]),
  population: z.number().finite().nullish().transform((v) => v ?? 0),
  areaSqKm: z.number().finite().nullish().transform((v) => v ?? 0),
  densityPerSqKm: z.number().finite().nullish().transform((v) => v ?? 0),
  carryingCapacity: z.number().finite().nullish().transform((v) => v ?? 0),
  capacityStatus: z.enum(['under', 'near', 'over']).nullish().transform((v) => v ?? 'under'),
  riskLevel: RiskLevelSchema.nullish().transform((v) => v ?? 'moderate'),
  compositeRiskScore: z.number().finite().nullish().transform((v) => v ?? 50),
  isEstimated: z.boolean().nullish().transform((v) => v ?? true),
  hazards: z.array(RegionHazardDetailSchema).optional().default([]),
  priority: z.object({
    score: z.number().finite().nullish().transform((v) => v ?? 50),
    stateRank: z.number().finite().nullish().transform((v) => v ?? 1),
    stateTotalDistricts: z.number().finite().nullish().transform((v) => v ?? 1),
    recommendedAction: RecommendedActionSchema.nullish().transform((v) => v ?? 'monitor'),
    reasons: z.array(z.string()).optional().default([]),
    factors: z.array(PriorityFactorSchema).optional(),
  }),
  shelters: z.array(RegionShelterSummarySchema).optional().default([]),
  resources: z.object({
    vehiclesAndTeams: z.array(ResourceSchema).optional().default([]),
    countsByType: z.object({
      boat: ResourceTypeCountSchema,
      helicopter: ResourceTypeCountSchema,
      bus: ResourceTypeCountSchema,
      truck: ResourceTypeCountSchema,
      ambulance: ResourceTypeCountSchema,
      ndrf_team: ResourceTypeCountSchema,
    }),
    hospitalsNearby: z.number().finite().nullish().transform((v) => v ?? 0),
    schoolsCount: z.number().finite().nullish().transform((v) => v ?? 0),
    bridgesCount: z.number().finite().nullish().transform((v) => v ?? 0),
  }),
  vulnerableCounts: VulnerableCountsSchema.nullable().optional().default(null),
  zoneId: z.string().optional(),
  roadsBlocked: z.boolean().optional(),
  dataSource: z.string().optional(),
  disclaimer: z.string().optional(),
  lastUpdated: z.string().nullable().optional(),
  capacityGap: z.number().finite().nullable().optional(),
  pastEvents: z
    .array(
      z.object({
        id: z.string().optional(),
        date: z.string().nullable().optional(),
        type: z.string().nullable().optional(),
        severity: z.string().nullable().optional(),
        source: z.string().nullable().optional(),
        rainfallMm: z.number().finite().nullable().optional(),
      }),
    )
    .optional(),
  liveRainfall: z
    .object({
      rain24hMm: z.number().finite().nullish().transform((v) => v ?? 0),
      rain72hMm: z.number().finite().nullish().transform((v) => v ?? 0),
      temperatureC: z.number().finite().nullable().optional(),
      source: z.string().optional(),
    })
    .optional(),
});

/**
 * Validates an array response item-by-item using a Zod schema.
 * Invalid entries are skipped with a console warning instead of failing the whole list.
 */
export function validateArrayWithWarnings<T>(
  schema: z.ZodType<T>,
  raw: unknown,
  label: string,
): T[] {
  if (!Array.isArray(raw)) {
    throw new Error(`[SURAKSHA Validation] Expected array for ${label}`);
  }
  const valid: T[] = [];
  raw.forEach((item, index) => {
    const parsed = schema.safeParse(item);
    if (parsed.success) {
      valid.push(parsed.data);
    } else {
      console.warn(
        `[SURAKSHA Validation] Skipping invalid ${label}[${index}]:`,
        parsed.error.issues,
      );
    }
  });
  return valid;
}

/**
 * Validates a single API response object against a Zod schema.
 */
export function validateItem<T>(schema: z.ZodType<T>, raw: unknown, label: string): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    console.warn(`[SURAKSHA Validation] Invalid ${label} payload:`, parsed.error.issues);
    throw new Error(`[SURAKSHA Validation] Invalid ${label} payload`);
  }
  return parsed.data;
}
