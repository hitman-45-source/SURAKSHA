import type { Polygon } from 'geojson';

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
  lastEvent?: string;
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
  key: 'hazard' | 'density' | 'vulnerability' | 'capacityGap' | 'infrastructure';
  label: string;
  weight: number;
  score: number; // 0-100
  contribution: number;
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
  geometry: Polygon;
  population: number;
  areaSqKm: number;
  densityPerSqKm: number;
  vulnerableCounts: VulnerableCounts;
  infrastructure: ZoneInfrastructure;
  carryingCapacity: number;
  capacityStatus: 'under' | 'near' | 'over';
  recommendedAction: RecommendedAction;
  priorityRank: number;
  priorityScore?: number;
  priorityFactors?: PriorityFactor[];
  roadsBlocked?: boolean;
}

export interface Habitation {
  id: string;
  name: string;
  zoneId: string;
  lat: number;
  lng: number;
  population: number;
  households: number;
  vulnerableCounts: VulnerableCounts;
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
  vulnerableCount?: number;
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
  vulnerableAtRisk: number;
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
  peopleCount: number;
  shelterId: string;
  shelterName: string;
  stage: RehabStage;
  daysInCamp: number;
  needs: ReliefNeed[];
  missingPersonsCount: number;
  lastUpdated: string;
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
