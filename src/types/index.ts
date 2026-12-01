import type { MultiPolygon, Polygon } from 'geojson';

export type HazardType =
  'flood' | 'landslide' | 'earthquake' | 'cyclone' | 'forest_fire' | 'heatwave' | 'tsunami';

export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe'; // severe = RED ZONE

export type TransportMode = 'land' | 'water' | 'air';

export type RecommendedAction =
  'monitor' | 'prepare' | 'evacuate_now' | 'temporary_relocation' | 'long_term_rehabilitation';

export interface VulnerableCounts {
  elderly: number;
  children: number;
  disabled: number;
  pregnant: number;
  lowIncomeHouseholds: number;
}

export interface ZoneHazard {
  type: HazardType;
  level: RiskLevel;
  score: number; // 0-100
  lastEvent?: string | null;
  historicalEvents: number;
}

export interface ZoneInfrastructure {
  hospitals: number;
  schools: number;
  roadsKm: number;
  bridges: number;
  powerStations: number;
}

export interface PriorityFactor {
  key: string;
  label: string;
  weight: number;
  score: number; // 0-100
  contribution: number;
  rawValue?: string;
}

export interface HazardZone {
  id: string;
  name: string;
  district: string;
  state: string;
  region: string;
  center: [number, number];
  hazards: ZoneHazard[];
  compositeRiskScore: number;
  riskLevel: RiskLevel;
  geometry: Polygon | MultiPolygon;
  population: number;
  areaSqKm?: number;
  densityPerSqKm: number;
  vulnerableCounts: VulnerableCounts | null;
  infrastructure: ZoneInfrastructure | null;
  carryingCapacity: number;
  capacityStatus: 'under' | 'near' | 'over';
  recommendedAction: RecommendedAction;
  priorityRank: number;
  priorityScore?: number;
  priorityFactors?: PriorityFactor[];
  roadsBlocked?: boolean;
  rain24hMm?: number | null;
  rain48hMm?: number | null;
  rain72hMm?: number | null;
  elevationMeanM?: number | null;
  slopeMeanDeg?: number | null;
  dataSource?: string;
  disclaimer?: string;
  isEstimated?: boolean;
  lastUpdated?: string;
}

export interface Habitation {
  id: string;
  name: string;
  zoneId: string;
  lat: number;
  lng: number;
  population: number;
  households: number;
  vulnerableCounts: VulnerableCounts | null;
  elevationM?: number | null;
  slopeDeg?: number | null;
  riverDistanceKm?: number | null;
  riskScore?: number | null;
  riskLevel?: RiskLevel | null;
  source?: string;
}

export type ShelterFacility =
  | 'water'
  | 'food'
  | 'medical'
  | 'power'
  | 'sanitation'
  | 'women_safe_space'
  | 'pet_area'
  | 'wheelchair_access';

export interface Shelter {
  id: string;
  name: string;
  type: 'school' | 'community_hall' | 'relief_camp' | 'stadium' | 'hospital';
  district: string;
  state: string;
  lat: number;
  lng: number;
  capacity: number;
  currentOccupancy: number;
  facilities: ShelterFacility[];
  accessibleBy: TransportMode[];
  isSafeFrom: HazardType[];
  contact: string;
  status: 'open' | 'full' | 'closed';
}

export type AlertSource = 'IMD' | 'NDMA' | 'CWC' | 'GSI' | 'INCOIS' | 'Local';
export type AlertChannel = 'app_push' | 'sms' | 'siren' | 'radio';

export interface Alert {
  id: string;
  hazard: HazardType;
  severity: RiskLevel;
  title: string;
  message: string;
  localizedMessages?: Partial<Record<'en' | 'hi' | 'kn', string>>;
  affectedZoneIds: string[];
  issuedAt: string;
  validUntil: string;
  source: AlertSource;
  instructions: string[];
  channels?: AlertChannel[];
}

export interface Route {
  mode: TransportMode;
  path: [number, number][];
  distanceKm: number;
  etaMinutes: number;
  capacityPerTrip: number;
  tripsNeeded: number;
  vehiclesNeeded: number;
  totalTimeMinutes: number;
  vehicleType: string;
  blocked?: boolean;
  riskNotes?: string;
}

export interface EvacuationPhase {
  phase: number;
  group: string;
  people: number;
  shelterId: string;
  shelterName?: string;
  mode: TransportMode;
  startAt: number; // minutes from T=0
  durationMinutes: number;
}

export interface EvacuationPlan {
  zoneId: string;
  totalPeople: number;
  bestMode: TransportMode;
  routes: Route[];
  totalEvacuationTimeMinutes: number;
  phases: EvacuationPhase[];
}

export interface Allocation {
  groupId: string;
  habitationId: string;
  habitationName?: string;
  zoneId?: string;
  people: number;
  vulnerableFirst: boolean;
  vulnerableCount?: number | null;
  shelterId: string;
  shelterName?: string;
  distanceKm: number;
  mode: TransportMode;
  etaMinutes: number;
  routePath?: [number, number][];
}

export type ResourceType = 'boat' | 'helicopter' | 'bus' | 'truck' | 'ambulance' | 'ndrf_team';

export interface Resource {
  id: string;
  name: string;
  type: ResourceType;
  district: string;
  capacity: number;
  baseLat: number;
  baseLng: number;
  available: boolean;
  speedKmph: number;
  assignedZoneId?: string | null;
}

export type DensityPoint = [number, number, number]; // [lat, lng, intensity]

export interface ZoneFilters {
  hazards?: HazardType[];
  riskLevels?: RiskLevel[];
  state?: string;
  search?: string;
}

export interface BoundingBox {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface SimulationParams {
  hazard: HazardType;
  intensity: number; // 1 to 5
  metricValue: number; // rainfall mm, wind km/h, or magnitude*10
  epicenterLat: number;
  epicenterLng: number;
  radiusKm: number;
}

export interface SimulationResult {
  params: SimulationParams;
  impactedZones: {
    zoneId: string;
    name: string;
    district: string;
    projectedRiskScore: number;
    projectedLevel: RiskLevel;
    population: number;
    distanceKm: number;
  }[];
  impactedHabitationsCount: number;
  peopleAtRisk: number;
  vulnerableAtRisk: number | null;
  sheltersNeeded: number;
  availableShelterSpaces: number;
  shelterCapacityGap: number;
  resourceGap: {
    boatsNeeded: number;
    busesNeeded: number;
    helicoptersNeeded: number;
    medicalTeamsNeeded: number;
  };
  primaryZoneId: string | null;
}

export type RehabStage = 'evacuated' | 'in_camp' | 'temporary_housing' | 'permanent_rehabilitation';

export type ReliefNeed = 'food' | 'medicine' | 'water' | 'sanitation' | 'blankets' | 'counseling';

export interface RehabilitationRecord {
  id: string;
  communityName: string;
  zoneId: string;
  district: string;
  state: string;
  peopleCount: number | null;
  shelterId: string;
  shelterName: string;
  stage: RehabStage;
  daysInCamp: number | null;
  needs: ReliefNeed[];
  missingPersonsCount: number | null;
  lastUpdated: string;
  event?: string | null;
  date?: string | null;
  source?: string | null;
  sourceUrl?: string | null;
  isHistorical?: boolean;
  isDemo?: boolean;
  familiesCount?: number | null;
  actionNotes?: string | null;
}

export interface CitizenSafetySubmission {
  status: 'sos' | 'safe';
  timestamp: string;
  lat?: number;
  lng?: number;
  district?: string;
  familyCount: number;
  specialNeeds: {
    elderly: boolean;
    disabled: boolean;
    pregnant: boolean;
  };
  notes?: string;
}

export type AppLanguage = 'en' | 'hi' | 'kn';
export type UserRole = 'citizen' | 'authority' | null;
export type ThemeMode = 'light' | 'dark';

export type ProbabilityLevel = 'High' | 'Medium' | 'Low';

export interface RegionHazardDetail {
  type: HazardType;
  probability: ProbabilityLevel;
  level: RiskLevel;
  score: number;
  seasonalMonths: string;
  historicalEvents: number;
  lastEvent?: string | null;
}

export interface RegionShelterSummary {
  shelter: Shelter;
  distanceKm: number;
  occupancyPct: number;
  availableSpaces: number;
}

export interface RegionResourceSummary {
  vehiclesAndTeams: Resource[];
  countsByType: Record<ResourceType, { total: number; available: number }>;
  hospitalsNearby: number;
  schoolsCount: number;
  bridgesCount: number;
}

export interface RegionPastEvent {
  id?: string;
  date?: string | null;
  type?: string | null;
  severity?: string | null;
  source?: string | null;
  rainfallMm?: number | null;
}

export interface RegionLiveRainfall {
  rain24hMm: number;
  rain72hMm: number;
  temperatureC?: number | null;
  source?: string;
}

export interface RegionSummary {
  id: string;
  kind: 'district' | 'village' | 'zone';
  name: string;
  district: string;
  state: string;
  center: [number, number];
  population: number;
  areaSqKm: number;
  densityPerSqKm: number;
  carryingCapacity: number;
  capacityStatus: 'under' | 'near' | 'over';
  riskLevel: RiskLevel;
  compositeRiskScore: number;
  isEstimated: boolean;
  hazards: RegionHazardDetail[];
  priority: {
    score: number;
    stateRank: number;
    stateTotalDistricts: number;
    recommendedAction: RecommendedAction;
    reasons: string[];
    factors?: PriorityFactor[];
  };
  shelters: RegionShelterSummary[];
  resources: RegionResourceSummary;
  vulnerableCounts: VulnerableCounts | null;
  zoneId?: string;
  roadsBlocked?: boolean;
  dataSource?: string;
  disclaimer?: string;
  lastUpdated?: string | null;
  pastEvents?: RegionPastEvent[];
  liveRainfall?: RegionLiveRainfall;
  capacityGap?: number | null;
}

export interface DataSourceItem {
  id: string;
  name: string;
  category: 'live' | 'historical' | 'estimated' | 'boundary';
  sourceOrg: string;
  sourceUrl: string;
  licence: string;
  status: string;
  recordCount: number;
  lastUpdated: string | null;
  coverageNotes: string | null;
  isLive: boolean;
  isEstimated: boolean;
}

export interface DisasterEventRecord {
  id: string;
  district: string;
  state: string;
  disaster_type: string;
  event_date: string | null;
  latitude: number | null;
  longitude: number | null;
  severity: string | null;
  rainfall_mm: number | null;
  affected_area: number | null;
  source: string;
  source_url: string;
  data_timestamp: string;
  confidence: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface DistrictGeoProperties {
  id: string;
  district: string;
  state: string;
  center: [number, number];
  riskScore: number;
  riskLevel: RiskLevel;
  hasDetailedMock: boolean;
}

export interface DistrictGeoFeature {
  type: 'Feature';
  properties: DistrictGeoProperties;
  geometry: Polygon | MultiPolygon;
}

export interface DistrictGeoCollection {
  type: 'FeatureCollection';
  features: DistrictGeoFeature[];
}

export interface StateGeoFeature {
  type: 'Feature';
  properties: {
    state: string;
    center: [number, number];
  };
  geometry: Polygon | MultiPolygon;
}

export interface StateGeoCollection {
  type: 'FeatureCollection';
  features: StateGeoFeature[];
}

export interface RegionSearchItem {
  id: string;
  kind: 'district' | 'village' | 'zone';
  name: string;
  district: string;
  state: string;
  center: [number, number];
  riskLevel: RiskLevel;
  riskScore: number;
}
