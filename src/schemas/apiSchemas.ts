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
  lastEvent: z.string().optional(),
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
  key: z.enum(['hazard', 'density', 'vulnerability', 'capacityGap', 'infrastructure']),
  label: z.string(),
  weight: z.number().finite(),
  score: z.number().finite(),
  contribution: z.number().finite(),
});

export const PolygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.array(z.number().finite()).min(2))),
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
  areaSqKm: z.number().finite(),
  densityPerSqKm: z.number().finite(),
  vulnerableCounts: VulnerableCountsSchema,
  infrastructure: ZoneInfrastructureSchema,
  carryingCapacity: z.number().finite(),
  capacityStatus: z.enum(['under', 'near', 'over']),
  recommendedAction: RecommendedActionSchema,
  priorityRank: z.number().finite(),
  priorityScore: z.number().finite().optional(),
  priorityFactors: z.array(PriorityFactorSchema).optional(),
  roadsBlocked: z.boolean().optional(),
});

export const HabitationSchema = z.object({
  id: z.string(),
  name: z.string(),
  zoneId: z.string(),
  lat: z.number().finite(),
  lng: z.number().finite(),
  population: z.number().finite(),
  households: z.number().finite(),
  vulnerableCounts: VulnerableCountsSchema,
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
  vulnerableCount: z.number().finite().optional(),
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
  vulnerableAtRisk: z.number().finite(),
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
  peopleCount: z.number().finite(),
  shelterId: z.string(),
  shelterName: z.string(),
  stage: RehabStageSchema,
  daysInCamp: z.number().finite(),
  needs: z.array(ReliefNeedSchema),
  missingPersonsCount: z.number().finite(),
  lastUpdated: z.string(),
});

export const RehabPatchResponseSchema = z.object({
  id: z.string(),
  stage: RehabStageSchema,
  lastUpdated: z.string(),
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
