# SURAKSHA – Intelligent Hazard Red-Zone, Carrying Capacity & Evacuation Decision-Support System

SURAKSHA is a frontend-only prototype for Indian disaster management authorities (NDMA / SDMA / DDMA) and citizens. It integrates multi-hazard red-zone identification, carrying capacity analysis, overcrowding-free shelter allocation, multimodal (land, water, air) evacuation routing, what-if scenario simulation, and an offline-capable PWA citizen portal in **English, Hindi, and Kannada**.

## Tech Stack

- **Framework**: React 18 + Vite + TypeScript
- **Styling & UI**: Tailwind CSS + Radix/shadcn primitives + `lucide-react`
- **Mapping**: `react-leaflet` + Leaflet + OpenStreetMap tiles (no API key) + `leaflet.heat` + `react-leaflet-cluster`
- **Charts**: Recharts
- **State & Fetching**: Zustand + TanStack Query (`30s` live KPI/alert auto-refresh)
- **Routing & i18n**: React Router v6 + `react-i18next` (`en`, `hi`, `kn`)
- **PWA**: `vite-plugin-pwa` (caches app shell, OSM map tiles, and last fetched shelters/alerts for offline citizen access)

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Build & lint:

```bash
npm run build
npm run lint
```

## Switching Between Mock Mode and Real Backend

All data fetching goes through `src/services/*` controlled by **one config flag** in `src/config/env.ts` (`.env`):

```env
# Mock prototype mode (default)
VITE_USE_MOCK=true
VITE_API_BASE_URL=http://localhost:8000
```

To connect a real REST + WebSocket backend later:

1. Set `VITE_USE_MOCK=false` and `VITE_API_BASE_URL=https://your-api-host` in `.env`.
2. Implement the endpoints documented in [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md).
3. No UI component or hook changes are required—components never import `/src/mocks` directly.

## Folder Structure

```text
src/
  algorithms/      # Pure TS algorithms (Haversine, priority scoring, greedy allocation, evacuation time)
  components/
    common/        # RiskBadge, HazardIcon, StatCard, CapacityBar, States, LanguageSwitcher, ThemeToggle
    dashboard/     # KpiHeader, ZoneDetailDrawer
    layout/        # AuthorityLayout (dark navy sidebar), CitizenLayout (mobile bottom tab bar)
    map/           # BaseMap, HazardZoneLayer, DensityHeatLayer, ShelterMarkers, ResourceMarkers, RouteLayer
    ui/            # Reusable accessible shadcn/ui primitives
  config/          # env.ts, hazards.ts, riskLevels.ts (single source of truth for icons & colors)
  hooks/           # TanStack Query hooks (useZones, useShelters, useAlerts, useEvacuationPlan, useOperations)
  locales/         # en.json, hi.json, kn.json
  mocks/           # Realistic Indian static datasets across Kerala, Assam, Odisha, Uttarakhand, Karnataka
  pages/
    LandingPage.tsx
    citizen/       # My Area Risk, Live Alerts (+ Web Audio siren), Safe Shelters, SOS/Safe, Emergency Kit
    authority/     # Command Map, Priority List, Carrying Capacity, Allocation, Evacuation, Simulator, Alerts, Resources, Rehab, Reports
  services/        # Clean REST/WebSocket + mockClient abstraction
  store/           # Zustand global UI & persisted state
  types/           # Complete TypeScript contracts
```

## Demo Walkthrough Tips

- Open `/authority` on a laptop for the Command Map (with 25 zones, 7 severe pulsing red zones, 720-point density heatmap, clustered 30 shelters, and 40 rescue assets).
- Open `/citizen` in a narrow mobile viewport side-by-side to test GPS detection, multilingual alerts (`EN`/`हिं`/`ಕ`), siren + vibration, nearest hazard-safe shelters, and offline SMS SOS fallback.
