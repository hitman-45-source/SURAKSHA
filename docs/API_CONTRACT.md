# SURAKSHA Backend API Contract

This document defines the REST and WebSocket endpoints expected by `src/services/*` when `VITE_USE_MOCK=false`.
All requests attach `Authorization: Bearer <token>` if `localStorage.getItem('suraksha_auth_token')` is set.

Base URL: `VITE_API_BASE_URL` (e.g., `http://localhost:8000`).

---

## 1. Hazard Zones (`src/services/zoneService.ts`)

### `GET /api/zones`
Query parameters (optional):
- `hazard`: comma-separated `HazardType` (`flood,landslide,earthquake,cyclone,forest_fire,heatwave,tsunami`)
- `riskLevel`: comma-separated `RiskLevel` (`low,moderate,high,severe`)
- `state`: string (e.g., `Kerala`)
- `search`: string

Response `200 OK`: `HazardZone[]` (see `src/types/index.ts`).

### `GET /api/zones/:id`
Response `200 OK`: `HazardZone`

---

## 2. Population & Habitations (`src/services/populationService.ts`)

### `GET /api/population/density`
Query parameters (optional bounding box):
- `north`, `south`, `east`, `west`: float coordinates

Response `200 OK`: `DensityPoint[]` (`[lat, lng, intensity][]`, intensity `0.0–1.0`).

### `GET /api/population/habitations`
Query parameters (optional):
- `zoneId`: string

Response `200 OK`: `Habitation[]`

---

## 3. Shelters (`src/services/shelterService.ts`)

### `GET /api/shelters`
Response `200 OK`: `Shelter[]`

### `GET /api/shelters/:id`
Response `200 OK`: `Shelter`

### `GET /api/shelters/nearest`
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

### `GET /api/alerts`
Response `200 OK`: `Alert[]`

### `POST /api/alerts`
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
Server pushes JSON-serialized `Alert` objects whenever a new alert is issued.

---

## 5. Multimodal Evacuation (`src/services/evacuationService.ts`)

### `GET /api/evacuation/plan`
Query parameters:
- `zoneId`: string (required)
- `modes`: comma-separated `TransportMode` (`land,water,air`)

Response `200 OK`: `EvacuationPlan`

### `GET /api/evacuation/routes`
Query parameters:
- `lat`: float (origin latitude)
- `lng`: float (origin longitude)
- `shelterId`: string
- `mode`: `land | water | air`

Response `200 OK`: `Route`

---

## 6. Smart Shelter Allocation (`src/services/allocationService.ts`)

### `POST /api/allocation/run`
Request body:
```json
{
  "zoneIds": ["Z-KER-01", "Z-KER-02"]
}
```
Response `200 OK`: `Allocation[]`

---

## 7. Scenario Simulator (`src/services/simulationService.ts`)

### `POST /api/simulation/run`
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

### `GET /api/resources`
Response `200 OK`: `Resource[]`

### `PATCH /api/resources/:id`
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

### `GET /api/rehabilitation`
Response `200 OK`: `RehabilitationRecord[]`

### `PATCH /api/rehabilitation/:id`
Request body:
```json
{
  "stage": "temporary_housing"
}
```
Response `200 OK`: `{ "id": "REHAB-01", "stage": "temporary_housing", "lastUpdated": "2026-11-30T11:20:00.000Z" }`
