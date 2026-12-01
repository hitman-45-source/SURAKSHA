# SURAKSHA Backend API Contract

This document defines the REST and WebSocket endpoints expected by `src/services/*` when `VITE_USE_MOCK=false`.
All requests attach `Authorization: Bearer <token>` if `localStorage.getItem('suraksha_auth_token')` is set.

- **Base URL**: `VITE_API_BASE_URL` (default: `http://localhost:8000/api`)
- **Timeout & Retry**: `10s` request timeout; 1 automatic retry for transient network/timeout errors.
- **Validation & Fallback**: Every response is validated against `src/schemas/apiSchemas.ts` (matching `src/types/index.ts`). Invalid array items are skipped with `console.warn`; failed requests fall back to mock data with `console.warn`.
- **Error Format**: Non-2xx responses return JSON `{ "detail": "..." }` or `{ "message": "..." }` (or `{ "error": "..." }`).

---

## 1. Hazard Zones (`src/services/zoneService.ts`)

### `GET /zones`
Full default URL: `GET http://localhost:8000/api/zones`
Query parameters (optional):
- `hazard`: comma-separated `HazardType` (`flood,landslide,earthquake,cyclone,forest_fire,heatwave,tsunami`)
- `riskLevel`: comma-separated `RiskLevel` (`low,moderate,high,severe`)
- `state`: string (e.g., `Kerala`)
- `search`: string

Response `200 OK`: `HazardZone[]` (see `src/types/index.ts`; optional `priorityScore` and `priorityFactors` are computed client-side if omitted).

### `GET /zones/:id`
Full default URL: `GET http://localhost:8000/api/zones/:id`
Response `200 OK`: `HazardZone` | `404 Not Found` (resolves to `null`).

---

## 2. Population & Habitations (`src/services/populationService.ts`)

### `GET /population/density`
Full default URL: `GET http://localhost:8000/api/population/density`
Query parameters (optional bounding box):
- `north`, `south`, `east`, `west`: float coordinates

Response `200 OK`: `DensityPoint[]` (`[lat, lng, intensity][]`, intensity `0.0–1.0`).

### `GET /population/habitations`
Full default URL: `GET http://localhost:8000/api/population/habitations`
Query parameters (optional):
- `zoneId`: string

Response `200 OK`: `Habitation[]`

---

## 3. Shelters (`src/services/shelterService.ts`)

### `GET /shelters`
Full default URL: `GET http://localhost:8000/api/shelters`
Response `200 OK`: `Shelter[]`

### `GET /shelters/:id`
Full default URL: `GET http://localhost:8000/api/shelters/:id`
Response `200 OK`: `Shelter` | `404 Not Found` (resolves to `null`).

### `GET /shelters/nearest`
Full default URL: `GET http://localhost:8000/api/shelters/nearest`
Query parameters:
- `lat`: float (required)
- `lng`: float (required)
- `n`: integer (default `5`)
- `hazards`: comma-separated `HazardType` (filter shelters safe from these active hazards)
- `includeFull`: `"true" | "false"` (default `"false"`)

Response `200 OK`:
```json
[
  {
    "shelter": { "...Shelter" },
    "distanceKm": 6.4,
    "etaMinutes": 19,
    "availableSpaces": 1750
  }
]
```

---

## 4. Alerts & Real-Time Stream (`src/services/alertService.ts`)

### `GET /alerts`
Full default URL: `GET http://localhost:8000/api/alerts`
Response `200 OK`: `Alert[]`

### `POST /alerts`
Full default URL: `POST http://localhost:8000/api/alerts`
Request body:
```json
{
  "hazard": "flood",
  "severity": "severe",
  "title": "Urgent Flood Evacuation Order",
  "message": "English alert message",
  "localizedMessages": {
    "en": "...",
    "hi": "...",
    "kn": "..."
  },
  "affectedZoneIds": ["Z-KER-01"],
  "channels": ["app_push", "sms", "siren"],
  "instructions": ["Move to high ground"]
}
```
Response `201 Created`: `Alert`

### `WS /ws/alerts`
Full default URL: `ws://localhost:8000/ws/alerts` (derived from `VITE_API_BASE_URL` origin).
Server pushes JSON-serialized `Alert` objects whenever a new alert is issued.

---

## 5. Multimodal Evacuation (`src/services/evacuationService.ts`)

### `GET /evacuation/plan`
Full default URL: `GET http://localhost:8000/api/evacuation/plan`
Query parameters:
- `zoneId`: string (required)
- `modes`: comma-separated `TransportMode` (`land,water,air`)

Response `200 OK`: `EvacuationPlan` (`{ zoneId, totalPeople, bestMode, routes: Route[], totalEvacuationTimeMinutes, phases: EvacuationPhase[] }`).

### `GET /evacuation/routes`
Full default URL: `GET http://localhost:8000/api/evacuation/routes`
Query parameters:
- `lat`: float (origin latitude)
- `lng`: float (origin longitude)
- `shelterId`: string
- `mode`: `land | water | air`

Response `200 OK`: `Route`:
```json
{
  "mode": "land",
  "path": [[11.555, 76.135], [11.585, 76.112], [11.615, 76.085]],
  "distanceKm": 11.4,
  "etaMinutes": 24,
  "capacityPerTrip": 45,
  "tripsNeeded": 68,
  "vehiclesNeeded": 6,
  "totalTimeMinutes": 148,
  "vehicleType": "State Transport Evacuation Buses",
  "blocked": false,
  "riskNotes": "Corridor verified open."
}
```

---

## 6. Smart Shelter Allocation (`src/services/allocationService.ts`)

### `POST /allocation/run`
Full default URL: `POST http://localhost:8000/api/allocation/run`
Request body:
```json
{
  "zoneIds": ["Z-KER-01", "Z-KER-02"]
}
```
Response `200 OK`: `Allocation[]`:
```json
[
  {
    "groupId": "GRP-H-KER-01-1",
    "habitationId": "H-KER-01",
    "habitationName": "Chooralmala Ward 10",
    "zoneId": "Z-KER-01",
    "people": 950,
    "vulnerableFirst": true,
    "vulnerableCount": 310,
    "shelterId": "SH-KER-01",
    "shelterName": "Kalpetta Govt Higher Secondary School",
    "distanceKm": 11.4,
    "mode": "land",
    "etaMinutes": 25,
    "routePath": [[11.555, 76.135], [11.582, 76.110], [11.615, 76.085]]
  }
]
```

---

## 7. Scenario Simulator (`src/services/simulationService.ts`)

### `POST /simulation/run`
Full default URL: `POST http://localhost:8000/api/simulation/run`
Request body: `SimulationParams`
```json
{
  "hazard": "cyclone",
  "intensity": 4,
  "metricValue": 160,
  "epicenterLat": 19.805,
  "epicenterLng": 85.831,
  "radiusKm": 40
}
```
Response `200 OK`: `SimulationResult`

---

## 8. Resources & NDRF Teams (`src/services/resourceService.ts`)

### `GET /resources`
Full default URL: `GET http://localhost:8000/api/resources`
Response `200 OK`: `Resource[]`

### `PATCH /resources/:id`
Full default URL: `PATCH http://localhost:8000/api/resources/:id`
Request body:
```json
{
  "available": false,
  "assignedZoneId": "Z-KER-01"
}
```
Response `200 OK`: `{ "id": "RES-001", "available": false, "assignedZoneId": "Z-KER-01" }`

---

## 9. Relief & Rehabilitation (`src/services/rehabilitationService.ts`)

### `GET /rehabilitation`
Full default URL: `GET http://localhost:8000/api/rehabilitation`
Query parameters:
- `district` (optional): Filter by canonical district ID or name (e.g., `ka-kodagu`, `mh-kolhapur`, `kl-wayanad`, `uk-rudraprayag`, or `all`)
- `include_demo` (optional, default `false`): Include synthetic demo scenario records (`isDemo: true`) for presentation walkthroughs
- `stage` (optional): Filter by pipeline stage (`evacuated` | `in_camp` | `temporary_housing` | `permanent_rehabilitation`)

Response `200 OK`: `RehabilitationRecord[]`
```json
[
  {
    "id": "rehab-kl-wayanad-historical-camp",
    "communityName": "Chooralmala & Mundakkai Displaced Hamlets",
    "zoneId": "kl-wayanad",
    "district": "Wayanad",
    "state": "Kerala",
    "peopleCount": 10486,
    "familiesCount": 2569,
    "shelterId": "osm-shelter-wayanad-meppadi-hss",
    "shelterName": "Meppadi St. Joseph HSS & Govt HSS Relief Camps",
    "stage": "in_camp",
    "daysInCamp": 42,
    "needs": ["food", "water", "medicine", "sanitation", "blankets", "counseling"],
    "missingPersonsCount": 47,
    "lastUpdated": "2024-08-04T12:00:00Z",
    "event": "2024 Chooralmala–Mundakkai Landslide",
    "date": "2024-08-04",
    "source": "Kerala SDMA (KSDMA) Wayanad Landslide Sitrep #14 (Aug 2024)",
    "sourceUrl": "https://sdma.kerala.gov.in/",
    "isHistorical": true,
    "isDemo": false,
    "actionNotes": "10,486 displaced persons accommodated across 91 relief camps in Meppadi & Vythiri taluks following catastrophic debris flows."
  }
]
```

### `POST /rehab/groups`
Full default URL: `POST http://localhost:8000/api/rehab/groups`
Creates a new live tracking group (e.g., when an evacuation plan or shelter allocation is executed).
Request body:
```json
{
  "communityName": "Chooralmala Sector A — Phase 1",
  "zoneId": "kl-wayanad",
  "district": "Wayanad",
  "state": "Kerala",
  "peopleCount": 420,
  "shelterId": "osm-way-123",
  "shelterName": "Meppadi GHSS Shelter",
  "stage": "evacuated",
  "needs": ["food", "water", "medicine"],
  "notes": "Dispatched from Evacuation Planner"
}
```
Response `201 Created`: `RehabilitationRecord`

### `PATCH /rehab/groups/:id/stage` (also `PATCH /rehabilitation/:id`)
Full default URL: `PATCH http://localhost:8000/api/rehab/groups/:id/stage`
Request body:
```json
{
  "stage": "in_camp"
}
```
Response `200 OK`: `{ "id": "rehab-live-a1b2c3d4", "stage": "in_camp", "lastUpdated": "2026-12-01T02:20:00.000Z" }`

---

## 10. India District & Village Drill-Down (`src/services/regionService.ts`)

### `GET /api/regions/districts/:id/summary`
Endpoint path relative to `VITE_API_BASE_URL`: `GET /regions/districts/:id/summary`
Full default URL: `GET http://localhost:8000/api/regions/districts/{id}/summary`
Path parameter:
- `id`: District identifier (e.g., `DIST-KER-256`, `kl-wayanad`, `ka-kodagu`, `mh-kolhapur`, `uk-rudraprayag`, LGD code, or URL-encoded district name)

Response `200 OK`: `RegionSummary`
```json
{
  "id": "DIST-KER-256",
  "kind": "district",
  "name": "Wayanad",
  "district": "Wayanad",
  "state": "Kerala",
  "center": [11.685, 76.132],
  "population": 817420,
  "areaSqKm": 2131,
  "densityPerSqKm": 384,
  "carryingCapacity": 725000,
  "capacityStatus": "over",
  "capacityGap": 92420,
  "riskLevel": "severe",
  "compositeRiskScore": 92,
  "isEstimated": false,
  "hazards": [
    {
      "type": "landslide",
      "probability": "High",
      "level": "severe",
      "score": 94,
      "seasonalMonths": "Jun–Sep, Oct–Nov",
      "historicalEvents": 7,
      "lastEvent": "2024"
    }
  ],
  "priority": {
    "score": 89,
    "stateRank": 1,
    "stateTotalDistricts": 14,
    "recommendedAction": "evacuate_now",
    "reasons": ["High composite hazard score (92/100)", "Population exceeds safe carrying capacity"]
  },
  "shelters": [
    {
      "shelter": { "...Shelter" },
      "distanceKm": 4.8,
      "occupancyPct": 22,
      "availableSpaces": 5050
    }
  ],
  "resources": {
    "vehiclesAndTeams": [{ "...Resource" }],
    "countsByType": {
      "boat": { "total": 2, "available": 2 },
      "helicopter": { "total": 1, "available": 0 },
      "bus": { "total": 2, "available": 2 },
      "truck": { "total": 1, "available": 1 },
      "ambulance": { "total": 2, "available": 2 },
      "ndrf_team": { "total": 1, "available": 1 }
    },
    "hospitalsNearby": 4,
    "schoolsCount": 14,
    "bridgesCount": 6
  },
  "vulnerableCounts": null,
  "zoneId": "kl-wayanad",
  "roadsBlocked": false,
  "pastEvents": [
    {
      "id": "ifi-kl-wayanad-01",
      "date": "2024-07-30",
      "type": "landslide",
      "severity": "severe",
      "source": "IIT Delhi IFI / NASA COOLR"
    }
  ],
  "liveRainfall": {
    "rain24hMm": 12.4,
    "rain72hMm": 48.2,
    "temperatureC": 21.5,
    "source": "Open-Meteo live telemetry"
  }
}
```

> **Note on Honest Nulls & Estimations (Live Backend)**: In live mode (`VITE_USE_MOCK=false`), fields unavailable from open public datasets (such as `vulnerableCounts`, `vulnerableAtRisk`, `vulnerableCount`, and `peopleCount`/`daysInCamp` on rehabilitation records) are returned as `null`. Derived metrics (OSM shelter capacities at `3.5 m²/person` and `0–100` risk scores) include `isEstimated: true`, `dataSource`, `lastUpdated`, and `disclaimer`.

---

### `GET /api/regions/villages/:id/summary`
Endpoint path relative to `VITE_API_BASE_URL`: `GET /regions/villages/:id/summary`
Full default URL: `GET http://localhost:8000/api/regions/villages/{id}/summary`
Path parameter:
- `id`: Village / habitation identifier (e.g., `osm-place-ka-kodagu-390887113`, `Madikeri`, or settlement name)

Response `200 OK`: `RegionSummary` (same shape as district summary with `kind: "village"` scoped to the settlement).
- **Nearest Risk Cell**: Settled to nearest risk grid cell with terrain slope, elevation, river distance, and real factors.
- **Shelters within 10 km**: `carryingCapacity` reflects only shelters within 10 km radius of the settlement, with `capacityGap: max(0, pop - safe_cap)`.
- **Nearest Shelters**: Ordered by haversine distance with interactive route generation.

## 11. Real-Data Disasters, Weather, Risk & Provenance Endpoints

### `GET /api/disasters/history` (`?district=&type=&limit=`)
### `GET /api/disasters/landslides` (`?district=`)
### `GET /api/disasters/floods` (`?district=`)
Returns `{ total, count, events: DisasterEvent[] }` with standardized fields:
`id, district, state, disaster_type, event_date, latitude, longitude, severity, rainfall_mm, affected_area, source, source_url, data_timestamp, confidence, metadata`.

### `GET /api/weather/current` (`?district=`)
### `GET /api/weather/forecast` (`?district=`)
### `GET /api/weather/rainfall` (`?district=`)
Returns live Open-Meteo current conditions, 24h / 48h / 72h accumulated rainfall, 7-day forecast, and NASA POWER 30-day trailing rainfall history.

### `GET /api/risk/district` (`?district=`)
### `GET /api/risk/map` (`?district=`)
Returns district risk scores (`0–100`, `Low`/`Moderate`/`High`/`Critical`), factor breakdown, and GeoJSON `FeatureCollection` of sub-district settlements/grid cells with `"Estimated risk, not a validated prediction"`.

### `GET /api/dashboard/summary` (`?district=`)
Returns aggregated live counts for districts, population, carrying capacity, shelters, historical events, resources, and alerts.

### `GET /api/sources`
Returns `DataSourceItem[]` listing every public dataset, organization, licence, record count, `lastUpdated`, `isLive`, and `isEstimated`.

### `GET /api/regions/villages/:id/summary`
Endpoint path relative to `VITE_API_BASE_URL`: `GET /regions/villages/:id/summary`
Full default URL: `GET http://localhost:8000/api/regions/villages/{id}/summary`
Path parameter:
- `id`: Village / habitation identifier (e.g., `HAB-001`)

Response `200 OK`: `RegionSummary` (same shape as district summary with `kind: "village"` scoped to the settlement).
