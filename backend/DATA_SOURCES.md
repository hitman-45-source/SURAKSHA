# SURAKSHA Public Data Sources & Provenance

Every record in the SURAKSHA backend comes from public datasets or transparent calculations derived from them. **No fake records or random coordinates are generated.** Fields that public open data cannot supply (such as ward-level `vulnerableCounts` or live shelter camp occupancy) are returned as `null` or marked as estimated.

| Dataset | Organization | Source URL | Licence | Live / Static | Coverage & Notes |
|---|---|---|---|---|---|
| **India District Boundaries (Census 2011)** | DataMeet Community Maps | https://github.com/datameet/maps/tree/master/Districts/Census_2011 | CC BY 2.5 India / ODbL | Static (`2011_Dist.shp`) | Exact district polygons clipped for Kodagu, Kolhapur, Wayanad, and Rudraprayag. |
| **India Flood Inventory v3 & DFSI (1967–2023)** | HydroSense Lab, IIT Delhi (IMD-sourced) | https://zenodo.org/records/16994648 | CC BY-NC 4.0 | Historical catalog | Clipped to focus districts. Rows lacking point coordinates retain `latitude=null, longitude=null` (never fabricated). |
| **NASA COOLR / Global Landslide Catalog** | NASA Goddard Space Flight Center | https://gpm.nasa.gov/landslides/data.html | Public Domain (NASA) | Historical catalog | Queried via Earthdata GIS FeatureServer (`COOLR_Events_Points` + `COOLR_Reports_Points`) and spatially clipped to focus districts. |
| **Open-Meteo Weather & Archive** | Open-Meteo (ECMWF / ICON / GFS) | https://open-meteo.com/ | CC BY 4.0 | **Live (30-min refresh)** | Current temperature/wind/precip, past 24h/48h/72h accumulated rainfall, and 7-day forecast per district. |
| **NASA POWER Daily Precipitation** | NASA Langley Research Center | https://power.larc.nasa.gov/ | Public Domain (NASA) | Historical / Daily | 30-day trailing satellite/reanalysis daily precipitation history (`PRECTOTCORR`). |
| **WorldPop India 1km Population (2020 UNadj)** | WorldPop (Univ. of Southampton) | https://hub.worldpop.org/ | CC BY 4.0 | Modeled / Static | `ind_ppp_2020_1km_Aggregated_UNadj.tif` aggregated inside district polygons. For 100m resolution (`ind_ppp_2020_UNadj.tif`, ~1.65 GB), download manually to `backend/data/raw/worldpop/`. |
| **Copernicus DEM Elevation & Slope** | ESA / Copernicus via Open-Meteo Elevation | https://open-meteo.com/en/docs/elevation-api | Copernicus DEM / CC BY 4.0 | Live query | Real elevation and finite-difference slope (degrees) for settlements, grid cells, and shelters. |
| **OpenStreetMap Infrastructure & Shelters** | OpenStreetMap (Overpass API) | https://overpass-api.de/ | ODbL | **Live / Cached** | Rivers, major highways, bridges, schools, hospitals, community halls, police/fire stations, helipads, docks/ferries. Shelter capacities without OSM `capacity` tags are **estimated** at `footprint_sqm / 3.5` (3.5 m²/person). |
| **OSRM Road Routing** | Project OSRM Public Server | https://router.project-osrm.org/ | ODbL / BSD | **Live** | Real driving geometry and travel times; avoids high-risk flood/landslide cells when alternatives exist. |
| **NRSC / ISRO Landslide Atlas (2023)** | NRSC / ISRO | https://bhuvan.nrsc.gov.in/ | Govt. Open Reference | Reference metadata | District landslide exposure ranks (Rudraprayag #1, Wayanad #13 out of 147 districts). |

## Manual Portal Datasets (Optional Local Ingestion)

Some Indian datasets require interactive portal registration/CAPTCHA or exceed single-file automated limits:

1. **GSI Bhukosh Landslide Inventory** (`https://bhukosh.gsi.gov.in/`)
   - Log into Bhukosh -> Spatial Search -> Natural Hazards -> Landslide Inventory -> Export CSV/Shapefile for Karnataka, Maharashtra, Kerala, Uttarakhand.
   - Place exported `.csv` files in `backend/data/raw/landslides/` and re-run `python -m pipeline.fetch_landslides`.
2. **WorldPop 100m India GeoTIFF (`1.65 GB`)**
   - Download `https://data.worldpop.org/GIS/Population/Global_2000_2020/2020/IND/ind_ppp_2020_UNadj.tif` into `backend/data/raw/worldpop/` if you wish to process 100m pixels locally.
3. **Census 2011 Primary Census Abstract (PCA) Village Tables**
   - Download from `https://censusindia.gov.in/` for ward/village vulnerable demographics (currently unavailable via open REST API, hence `vulnerableCounts` is returned as `null`).

## Honest Gaps & Estimations
- **`vulnerableCounts`**: Returned as `null` in live mode (open datasets do not publish ward-level elderly/disabled/pregnant counts).
- **Shelter `currentOccupancy`**: Defaults to `0` baseline pre-evacuation (`currentOccupancy` live camp feeds are not publicly published).
- **Shelter `capacity`**: Estimated at `area_sqm / 3.5` when OSM building polygons lack an explicit `capacity` tag.
- **Risk Score (`0–100`)**: Transparent weighted index labeled *"Estimated risk, not a validated prediction"*.
