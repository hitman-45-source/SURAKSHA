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
Response `200 OK`: `RehabilitationRecord[]`

### `PATCH /rehabilitation/:id`
Full default URL: `PATCH http://localhost:8000/api/rehabilitation/:id`
Request body:
```json
{
  "stage": "temporary_housing"
}
```
Response `200 OK`: `{ "id": "REHAB-01", "stage": "temporary_housing", "lastUpdated": "2026-11-30T11:20:00.000Z" }`
