import asyncio
import json
from contextlib import asynccontextmanager, suppress
from typing import Any, Optional
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR, settings
from app.db import Base, SessionLocal, engine, get_db
from app.models import (
    Alert,
    DataSourceMeta,
    DisasterEvent,
    District,
    HabitationCell,
    RehabilitationRecord,
    Resource,
    Shelter,
    WeatherObservation,
)
from app.ws_manager import alert_ws_manager
from pipeline.fetch_weather import run_fetch_weather
from pipeline.http_utils import haversine_km, utc_now_iso
from risk.scorer import RISK_DISCLAIMER, recompute_all_risks, score_to_category
from services.capacity_service import run_shelter_allocation
from services.contract_adapter import (
    alert_to_contract,
    build_region_summary,
    cell_to_habitation_contract,
    data_source_to_dict,
    disaster_event_to_dict,
    list_zones_contract,
    nearest_shelter_to_contract,
    rehab_to_contract,
    resource_to_contract,
    shelter_to_contract,
)
from services.routing_service import build_evacuation_plan, compute_route_to_shelter


async def _weather_scheduler_loop() -> None:
    interval_sec = max(60, settings.weather_refresh_minutes * 60)
    while True:
        await asyncio.sleep(interval_sec)
        try:
            with SessionLocal() as db:
                if db.query(District).count() > 0:
                    run_fetch_weather(db, include_nasa_power=False)
                    recompute_all_risks(db)
        except Exception as exc:
            print(f"[SURAKSHA Scheduler] Weather refresh failed: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    task = None
    if settings.enable_background_scheduler:
        task = asyncio.create_task(_weather_scheduler_loop())
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(
    title="SURAKSHA Real-Data Disaster Decision-Support API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Health & Data Sources
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict[str, Any]:
    return {
        "status": "ok",
        "districts": db.query(District).count(),
        "events": db.query(DisasterEvent).count(),
        "shelters": db.query(Shelter).count(),
        "weatherObservations": db.query(WeatherObservation).count(),
        "timestamp": utc_now_iso(),
    }


@app.get("/api/sources")
def list_sources(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(DataSourceMeta).order_by(DataSourceMeta.category.asc(), DataSourceMeta.name.asc()).all()
    return [data_source_to_dict(r) for r in rows]


# ---------------------------------------------------------------------------
# Zones (API_CONTRACT.md Section 1)
# ---------------------------------------------------------------------------
@app.get("/api/zones")
def get_zones(
    hazards: str | None = Query(default=None),
    riskLevel: str | None = Query(default=None),
    state: str | None = Query(default=None),
    district: str | None = Query(default=None),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    return list_zones_contract(
        db,
        hazards=hazards,
        risk_level=riskLevel,
        state=state,
        district=district,
        search=search,
    )


@app.get("/api/zones/{zone_id}")
def get_zone(zone_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    zones = list_zones_contract(db)
    match = next((z for z in zones if z["id"] == zone_id), None)
    if not match:
        raise HTTPException(status_code=404, detail=f"Zone '{zone_id}' not found")
    return match


# ---------------------------------------------------------------------------
# Population & Habitations (API_CONTRACT.md Section 2)
# ---------------------------------------------------------------------------
@app.get("/api/population/density")
def get_population_density(
    north: float | None = Query(default=None),
    south: float | None = Query(default=None),
    east: float | None = Query(default=None),
    west: float | None = Query(default=None),
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[list[float]]:
    q = db.query(HabitationCell)
    if district:
        q = q.filter(HabitationCell.district_name.ilike(district))
    cells = q.all()
    max_dens = max((c.density_per_sq_km or 100.0 for c in cells), default=100.0)
    pts: list[list[float]] = []
    for c in cells:
        if north is not None and c.latitude > north:
            continue
        if south is not None and c.latitude < south:
            continue
        if east is not None and c.longitude > east:
            continue
        if west is not None and c.longitude < west:
            continue
        intensity = round(min(1.0, max(0.1, (c.density_per_sq_km or 50.0) / max(1.0, max_dens))), 2)
        pts.append([c.latitude, c.longitude, intensity])
    return pts


@app.get("/api/population/habitations")
def get_habitations(
    zoneId: str | None = Query(default=None),
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(HabitationCell)
    if zoneId:
        q = q.filter(HabitationCell.district_id == zoneId)
    if district:
        q = q.filter(HabitationCell.district_name.ilike(district))
    cells = q.order_by(HabitationCell.population.desc()).all()
    return [cell_to_habitation_contract(c) for c in cells]


# ---------------------------------------------------------------------------
# Shelters (API_CONTRACT.md Section 3)
# ---------------------------------------------------------------------------
@app.get("/api/shelters")
def get_shelters(
    district: str | None = Query(default=None),
    state: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(Shelter)
    if district:
        q = q.filter(Shelter.district.ilike(district))
    if state:
        q = q.filter(Shelter.state.ilike(state))
    rows = q.all()
    return [shelter_to_contract(s) for s in rows]


@app.get("/api/shelters/nearest")
def get_nearest_shelters(
    lat: float = Query(...),
    lng: float = Query(...),
    n: int | None = Query(default=None, ge=1, le=50),
    limit: int | None = Query(default=None, ge=1, le=50),
    hazards: str | None = Query(default=None),
    includeFull: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    count = limit if limit is not None else (n if n is not None else 5)
    wanted_hazards = {h.strip().lower() for h in (hazards or "").split(",") if h.strip()}
    shelters = db.query(Shelter).filter(Shelter.status != "closed").all()
    ranked: list[tuple[float, Shelter]] = []
    for sh in shelters:
        if not includeFull and (sh.status == "full" or sh.current_occupancy / max(1, sh.capacity) > 0.9):
            continue
        if wanted_hazards:
            safe_set = {x.lower() for x in (sh.is_safe_from_json or [])}
            if not wanted_hazards.issubset(safe_set):
                continue
        dist = haversine_km(lat, lng, sh.latitude, sh.longitude)
        ranked.append((dist, sh))
    ranked.sort(key=lambda item: item[0])
    return [nearest_shelter_to_contract(sh, dist) for dist, sh in ranked[:count]]


@app.get("/api/shelters/{shelter_id}")
def get_shelter(shelter_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    sh = db.get(Shelter, shelter_id)
    if not sh:
        raise HTTPException(status_code=404, detail=f"Shelter '{shelter_id}' not found")
    return shelter_to_contract(sh)


# ---------------------------------------------------------------------------
# Alerts + WebSocket (API_CONTRACT.md Section 4)
# ---------------------------------------------------------------------------
class AlertCreateBody(BaseModel):
    hazard: str | None = None
    hazardType: str | None = None
    severity: str
    title: str
    message: str
    affectedZoneIds: list[str] | None = None
    zoneId: str | None = None
    zoneName: str | None = None
    district: str | None = None
    state: str | None = None
    source: str | None = None
    instructions: list[str] | None = None
    channels: list[str] | None = None


@app.get("/api/alerts")
def get_alerts(
    district: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    hazard: str | None = Query(default=None),
    activeOnly: bool = Query(default=True),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    # Unwrap Query defaults when called directly as a Python function
    dist_val = district if isinstance(district, str) else None
    sev_val = severity if isinstance(severity, str) else None
    haz_val = hazard if isinstance(hazard, str) else None

    q = db.query(Alert)
    if dist_val:
        q = q.filter(Alert.zone_name.ilike(f"%{dist_val}%") | (Alert.zone_id == dist_val))
    if sev_val:
        q = q.filter(Alert.severity == sev_val.lower())
    if haz_val:
        q = q.filter(Alert.hazard_type == haz_val.lower())
    rows = q.order_by(Alert.issued_at.desc()).all()
    return [alert_to_contract(a) for a in rows]


@app.post("/api/alerts", status_code=201)
async def create_alert(body: AlertCreateBody, db: Session = Depends(get_db)) -> dict[str, Any]:
    now_iso = utc_now_iso()
    primary_zone_id = body.zoneId or (body.affectedZoneIds[0] if body.affectedZoneIds else None)
    d = None
    if primary_zone_id:
        d = db.get(District, primary_zone_id)
    elif body.district:
        d = db.query(District).filter(District.name.ilike(f"%{body.district.strip()}%")).first()
        if d:
            primary_zone_id = d.id

    if not primary_zone_id:
        primary_zone_id = "all"

    zone_name = body.zoneName or (f"{d.name} District" if d else ("All Focus Districts" if primary_zone_id == "all" else primary_zone_id))
    hz = body.hazard or body.hazardType or "flood"
    # Normalize severity to RiskLevel
    sev = body.severity.lower()
    if sev in ("advisory", "warn", "warning"):
        sev = "moderate"
    elif sev not in ("low", "moderate", "high", "severe"):
        sev = "moderate"

    alert = Alert(
        id=f"alert-{int(asyncio.get_event_loop().time() * 1000)}",
        zone_id=primary_zone_id,
        zone_name=zone_name,
        hazard_type=hz,
        severity=sev,
        title=body.title,
        message=body.message,
        issued_at=now_iso,
        acknowledged=False,
        source=body.source or "Officer Broadcast (SURAKSHA Command)",
    )
    db.add(alert)
    db.commit()
    payload = alert_to_contract(alert)
    await alert_ws_manager.broadcast_json(payload)
    return payload


@app.websocket("/ws/alerts")
async def alerts_ws(websocket: WebSocket) -> None:
    await alert_ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        alert_ws_manager.disconnect(websocket)


# ---------------------------------------------------------------------------
# Evacuation Plan & Routes (API_CONTRACT.md Section 5)
# ---------------------------------------------------------------------------
@app.get("/api/evacuation/plan")
def get_evacuation_plan(
    zoneId: Optional[str] = Query(default=None),
    modes: str = Query(default="land,water,air"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    district = db.get(District, zoneId) if zoneId else None
    if not district and zoneId:
        d_name = zoneId.strip().lower()
        if "kodagu" in d_name or "kar" in d_name:
            district = db.get(District, "ka-kodagu")
        elif "kolhapur" in d_name or "mah" in d_name:
            district = db.get(District, "mh-kolhapur")
        elif "wayanad" in d_name or "ker" in d_name:
            district = db.get(District, "kl-wayanad")
        elif "rudraprayag" in d_name or "utt" in d_name:
            district = db.get(District, "uk-rudraprayag")
        else:
            district = db.query(District).filter(District.name.ilike(f"%{zoneId.strip()}%")).first()
    if not district:
        # Fall back to highest-risk monitored district
        district = db.query(District).order_by(District.risk_score.desc()).first()
    if not district:
        raise HTTPException(status_code=404, detail="No active monitored zones available")
    enabled = [m.strip().lower() for m in modes.split(",") if m.strip()] or ["land"]
    return build_evacuation_plan(db, district, enabled)


@app.get("/api/evacuation/routes")
def get_evacuation_route(
    lat: float = Query(...),
    lng: float = Query(...),
    shelterId: str = Query(...),
    mode: str = Query(default="land"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    shelter = db.get(Shelter, shelterId)
    if not shelter:
        raise HTTPException(status_code=404, detail=f"Shelter '{shelterId}' not found")
    return compute_route_to_shelter(db, lat, lng, shelter, requested_mode=mode)


# ---------------------------------------------------------------------------
# Allocation & Simulation (API_CONTRACT.md Sections 6 & 7)
# ---------------------------------------------------------------------------
class AllocationBody(BaseModel):
    zoneIds: list[str] | None = None


@app.post("/api/allocation/run")
def post_allocation_run(
    body: AllocationBody | None = None,
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    return run_shelter_allocation(db, zone_ids=body.zoneIds if body else None)


class SimulationBody(BaseModel):
    hazard: str = "flood"
    intensity: int = 3
    metricValue: float = 150.0
    epicenterLat: float = 11.71
    epicenterLng: float = 76.10
    radiusKm: float = 40.0


@app.post("/api/simulation/run")
def post_simulation_run(body: SimulationBody, db: Session = Depends(get_db)) -> dict[str, Any]:
    districts = db.query(District).all()
    shelters = db.query(Shelter).filter(Shelter.status != "closed").all()
    cells = db.query(HabitationCell).all()

    impacted_zones: list[dict[str, Any]] = []
    impacted_ids: set[str] = set()
    people_at_risk = 0
    avail_spaces = 0

    for d in districts:
        dist_km = round(haversine_km(body.epicenterLat, body.epicenterLng, d.centroid_lat, d.centroid_lng), 1)
        if dist_km <= max(body.radiusKm * 1.5, 45.0):
            impacted_ids.add(d.id)
            attenuation = max(0.2, 1.0 - dist_km / max(1.0, body.radiusKm * 2.0))
            boost = body.intensity * 8.0 * attenuation + (body.metricValue / 40.0) * attenuation
            proj_score = max(0, min(100, int(round((d.risk_score or 45.0) + boost))))
            _, proj_level = score_to_category(proj_score)
            pop = d.population or 0
            impacted_zones.append(
                {
                    "zoneId": d.id,
                    "name": f"{d.name} District",
                    "district": d.name,
                    "projectedRiskScore": proj_score,
                    "projectedLevel": proj_level,
                    "population": pop,
                    "distanceKm": dist_km,
                }
            )
            people_at_risk += int(round(pop * (0.35 if proj_level in ("severe", "high") else 0.15)))

    impacted_zones.sort(key=lambda z: z["projectedRiskScore"], reverse=True)
    impacted_habs = sum(1 for c in cells if c.district_id in impacted_ids)
    for s in shelters:
        if any(z["district"].lower() == s.district.lower() for z in impacted_zones):
            avail_spaces += max(0, s.capacity - s.current_occupancy)

    shelters_needed = max(0, int(round(people_at_risk / 250)))
    cap_gap = max(0, people_at_risk - avail_spaces)

    return {
        "params": body.model_dump(),
        "impactedZones": impacted_zones,
        "impactedHabitationsCount": impacted_habs,
        "peopleAtRisk": people_at_risk,
        "vulnerableAtRisk": None,
        "sheltersNeeded": shelters_needed,
        "availableShelterSpaces": avail_spaces,
        "shelterCapacityGap": cap_gap,
        "resourceGap": {
            "boatsNeeded": max(2, int(round(people_at_risk / 4000))) if body.hazard == "flood" else 0,
            "busesNeeded": max(4, int(round(people_at_risk / 1200))),
            "helicoptersNeeded": max(1, int(round(people_at_risk / 15000))),
            "medicalTeamsNeeded": max(2, int(round(people_at_risk / 8000))),
        },
        "primaryZoneId": impacted_zones[0]["zoneId"] if impacted_zones else None,
    }


# ---------------------------------------------------------------------------
# Resources & Rehabilitation (API_CONTRACT.md Sections 8 & 9)
# ---------------------------------------------------------------------------
@app.get("/api/resources")
def get_resources(
    district: str | None = Query(default=None),
    state: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(Resource)
    if district:
        q = q.filter(Resource.district.ilike(district))
    if state:
        q = q.filter(Resource.state.ilike(state))
    return [resource_to_contract(r) for r in q.all()]


class ResourcePatchBody(BaseModel):
    available: bool | None = None
    assignedZoneId: str | None = None


@app.patch("/api/resources/{resource_id}")
def patch_resource(
    resource_id: str,
    body: ResourcePatchBody,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.get(Resource, resource_id)
    if not res:
        raise HTTPException(status_code=404, detail=f"Resource '{resource_id}' not found")
    if body.available is not None:
        res.available = body.available
    if body.assignedZoneId is not None:
        res.assigned_zone_id = body.assignedZoneId
    db.commit()
    return {
        "id": res.id,
        "available": res.available,
        "assignedZoneId": res.assigned_zone_id,
    }


def _normalize_rehab_district(d_str: str) -> str:
    s = d_str.strip().lower()
    if "kodagu" in s or "coorg" in s:
        return "Kodagu"
    if "kolhapur" in s:
        return "Kolhapur"
    if "wayanad" in s or "wynad" in s:
        return "Wayanad"
    if "rudraprayag" in s:
        return "Rudraprayag"
    return d_str.strip()


@app.get("/api/rehabilitation")
def get_rehabilitation(
    district: str | None = Query(default=None),
    include_demo: bool = Query(default=False),
    stage: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(RehabilitationRecord)
    if not include_demo:
        q = q.filter(RehabilitationRecord.is_demo == False)  # noqa: E712
    if district and district.lower() not in ("all", "all india"):
        norm = _normalize_rehab_district(district)
        q = q.filter(
            (RehabilitationRecord.district.ilike(f"%{norm}%"))
            | (RehabilitationRecord.zone_id.ilike(f"%{district}%"))
        )
    if stage:
        q = q.filter(RehabilitationRecord.stage == stage)
    return [rehab_to_contract(r) for r in q.all()]


class CreateRehabGroupBody(BaseModel):
    communityName: str
    zoneId: str
    district: str
    state: str = "India"
    peopleCount: int | None = None
    shelterId: str | None = None
    shelterName: str | None = None
    stage: str = "evacuated"
    needs: list[str] | None = None
    familiesCount: int | None = None
    notes: str | None = None
    isDemo: bool = False


@app.post("/api/rehab/groups", status_code=201)
def create_rehab_group(
    body: CreateRehabGroupBody,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    group_id = f"rehab-live-{uuid4().hex[:8]}"
    now_ts = utc_now_iso()
    rec = RehabilitationRecord(
        id=group_id,
        zone_id=body.zoneId,
        zone_name=body.communityName,
        district=_normalize_rehab_district(body.district),
        state=body.state,
        affected_households=body.familiesCount,
        stage=body.stage,
        relocation_site=body.shelterName,
        last_updated=now_ts,
        notes=body.notes or "Logged from active operational evacuation pipeline",
        source="SURAKSHA Live Command (Evacuation Pipeline)",
        people_count=body.peopleCount,
        shelter_id=body.shelterId,
        shelter_name=body.shelterName,
        days_in_camp=0 if body.stage == "in_camp" else None,
        missing_persons_count=0,
        needs_json=body.needs or ["food", "water"],
        event_name="Active Monsoon / Severe Weather Incident",
        event_date=now_ts[:10],
        source_url=None,
        is_historical=False,
        is_demo=body.isDemo,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rehab_to_contract(rec)


class RehabPatchBody(BaseModel):
    stage: str


@app.patch("/api/rehab/groups/{group_id}/stage")
@app.patch("/api/rehabilitation/{group_id}")
def patch_rehabilitation_stage(
    group_id: str,
    body: RehabPatchBody,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    rec = db.get(RehabilitationRecord, group_id)
    if not rec:
        raise HTTPException(status_code=404, detail=f"Rehabilitation record '{group_id}' not found")
    rec.stage = body.stage
    if body.stage == "in_camp" and (rec.days_in_camp is None or rec.days_in_camp == 0):
        rec.days_in_camp = 1
    rec.last_updated = utc_now_iso()
    db.commit()
    return {
        "id": rec.id,
        "stage": rec.stage,
        "lastUpdated": rec.last_updated,
    }


# ---------------------------------------------------------------------------
# Region Summaries (API_CONTRACT.md Section 10)
# ---------------------------------------------------------------------------
@app.get("/api/regions/districts/{region_id}/summary")
def get_district_summary(region_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    summary = build_region_summary(db, kind="district", region_id=region_id)
    if not summary:
        raise HTTPException(status_code=404, detail=f"District '{region_id}' not found")
    return summary


@app.get("/api/disasters/districts")
@app.get("/api/regions")
def get_disasters_districts(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    districts = db.query(District).order_by(District.priority_rank.asc()).all()
    lgd_map = {
        "ka-kodagu": "577",
        "mh-kolhapur": "530",
        "kl-wayanad": "589",
        "uk-rudraprayag": "572",
    }
    return [
        {
            "id": d.id,
            "name": d.name,
            "district": d.name,
            "state": d.state,
            "region": d.region,
            "lgdCode": lgd_map.get(d.id, d.census_code or ""),
            "censusCode": d.census_code,
            "centroid": [d.centroid_lat, d.centroid_lng],
            "centroidLat": d.centroid_lat,
            "centroidLng": d.centroid_lng,
            "bbox": d.bbox_json,
            "population": d.population,
            "riskLevel": d.risk_level,
            "riskScore": d.risk_score,
            "priorityRank": d.priority_rank,
            "carryingCapacity": d.carrying_capacity,
            "capacityStatus": d.capacity_status,
            "recommendedAction": d.recommended_action,
        }
        for d in districts
    ]


@app.get("/api/regions/villages/{region_id}/summary")
def get_village_summary(region_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    summary = build_region_summary(db, kind="village", region_id=region_id)
    if not summary:
        raise HTTPException(status_code=404, detail=f"Village/cell '{region_id}' not found")
    return summary


# ---------------------------------------------------------------------------
# NEW Real-Data Endpoints (Disasters, Weather, Risk Map, Dashboard Summary)
# ---------------------------------------------------------------------------
@app.get("/api/disasters/history")
def get_disasters_history(
    district: str | None = Query(default=None),
    type: str | None = Query(default=None),
    limit: int = Query(default=250, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    # Handle direct Python function calls where limit defaults to Query object
    if hasattr(limit, "default"):
        limit_val = int(getattr(limit, "default") or 250)
    else:
        limit_val = int(limit)

    q = db.query(DisasterEvent)
    if district:
        q = q.filter(DisasterEvent.district.ilike(district))
    if type:
        q = q.filter(DisasterEvent.disaster_type == type.lower())
    total = q.count()
    rows = q.order_by(DisasterEvent.event_date.desc()).limit(limit_val).all()
    return {
        "total": total,
        "count": len(rows),
        "events": [disaster_event_to_dict(e) for e in rows],
    }


@app.get("/api/disasters/landslides")
def get_disasters_landslides(
    district: str | None = Query(default=None),
    limit: int = Query(default=250, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return get_disasters_history(district=district, type="landslide", limit=limit, db=db)


@app.get("/api/disasters/floods")
def get_disasters_floods(
    district: str | None = Query(default=None),
    limit: int = Query(default=250, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return get_disasters_history(district=district, type="flood", limit=limit, db=db)


@app.get("/api/weather/current")
def get_weather_current(
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(WeatherObservation)
    if district:
        q = q.filter(WeatherObservation.district_name.ilike(district))
    return [
        {
            "districtId": w.district_id,
            "district": w.district_name,
            "state": w.state,
            "latitude": w.latitude,
            "longitude": w.longitude,
            "temperatureC": w.temperature_c,
            "humidityPct": w.humidity_pct,
            "windKmph": w.wind_kmph,
            "precipCurrentMm": w.precip_current_mm,
            "rain24hMm": w.rain_24h_mm,
            "rain48hMm": w.rain_48h_mm,
            "rain72hMm": w.rain_72h_mm,
            "source": w.source,
            "fetchedAt": w.fetched_at,
        }
        for w in q.all()
    ]


@app.get("/api/weather/forecast")
def get_weather_forecast(
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(WeatherObservation)
    if district:
        q = q.filter(WeatherObservation.district_name.ilike(district))
    return [
        {
            "districtId": w.district_id,
            "district": w.district_name,
            "state": w.state,
            "forecastNext24hMm": w.forecast_next_24h_mm,
            "forecastNext72hMm": w.forecast_next_72h_mm,
            "daily": w.daily_json or [],
            "source": "Open-Meteo 7-Day Forecast",
            "fetchedAt": w.fetched_at,
        }
        for w in q.all()
    ]


@app.get("/api/weather/rainfall")
def get_weather_rainfall(
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(WeatherObservation)
    if district:
        q = q.filter(WeatherObservation.district_name.ilike(district))
    return [
        {
            "districtId": w.district_id,
            "district": w.district_name,
            "state": w.state,
            "rain24hMm": w.rain_24h_mm,
            "rain48hMm": w.rain_48h_mm,
            "rain72hMm": w.rain_72h_mm,
            "hourly": w.hourly_json or [],
            "nasaPowerDaily": w.nasa_power_daily_json or [],
            "source": w.source,
            "fetchedAt": w.fetched_at,
        }
        for w in q.all()
    ]


@app.get("/api/risk/district")
def get_risk_district(
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(District)
    if district:
        q = q.filter(District.name.ilike(district))
    rows = q.order_by(District.priority_rank.asc()).all()
    return [
        {
            "districtId": d.id,
            "district": d.name,
            "state": d.state,
            "score": d.risk_score,
            "category": d.risk_category,
            "riskLevel": d.risk_level,
            "factors": d.risk_factors_json or [],
            "rain24hMm": d.rain_24h_mm,
            "rain72hMm": d.rain_72h_mm,
            "elevationMeanM": d.elevation_mean_m,
            "slopeMeanDeg": d.slope_mean_deg,
            "disclaimer": RISK_DISCLAIMER,
            "lastUpdated": d.data_timestamp,
        }
        for d in rows
    ]


@app.get("/api/risk/map")
def get_risk_map(
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q = db.query(HabitationCell)
    if district:
        q = q.filter(HabitationCell.district_name.ilike(district))
    cells = q.all()
    features = [
        {
            "type": "Feature",
            "id": c.id,
            "properties": {
                "id": c.id,
                "name": c.name,
                "district": c.district_name,
                "state": c.state,
                "cellType": c.cell_type,
                "riskScore": c.risk_score,
                "riskCategory": c.risk_category,
                "riskLevel": c.risk_level,
                "eventsWithin5km": c.events_within_5km,
                "elevationM": c.elevation_m,
                "slopeDeg": c.slope_deg,
                "riverDistanceKm": c.river_distance_km,
                "population": c.population,
                "factors": c.risk_factors_json or [],
                "disclaimer": RISK_DISCLAIMER,
            },
            "geometry": {"type": "Point", "coordinates": [c.longitude, c.latitude]},
        }
        for c in cells
    ]
    return {
        "type": "FeatureCollection",
        "metadata": {"disclaimer": RISK_DISCLAIMER, "count": len(features)},
        "features": features,
    }


@app.get("/api/dashboard/summary")
def get_dashboard_summary(
    district: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    dq = db.query(District)
    sq = db.query(Shelter)
    eq = db.query(DisasterEvent)
    rq = db.query(Resource)
    aq = db.query(Alert)
    if district:
        dq = dq.filter(District.name.ilike(district))
        sq = sq.filter(Shelter.district.ilike(district))
        eq = eq.filter(DisasterEvent.district.ilike(district))
        rq = rq.filter(Resource.district.ilike(district))
        aq = aq.filter(Alert.zone_name.ilike(f"%{district}%"))

    districts = dq.all()
    shelters = sq.all()
    events = eq.all()
    resources = rq.all()
    alerts = aq.all()

    return {
        "districtFilter": district or "ALL",
        "districtsCount": len(districts),
        "totalPopulation": sum(d.population or 0 for d in districts),
        "totalCarryingCapacity": sum(d.carrying_capacity or 0 for d in districts),
        "sheltersCount": len(shelters),
        "totalShelterCapacity": sum(s.capacity for s in shelters),
        "historicalEventsCount": len(events),
        "floodEventsCount": sum(1 for e in events if e.disaster_type == "flood"),
        "landslideEventsCount": sum(1 for e in events if e.disaster_type == "landslide"),
        "resourcesCount": len(resources),
        "activeAlertsCount": len(alerts),
        "disclaimer": RISK_DISCLAIMER,
        "lastUpdated": max((d.data_timestamp or "" for d in districts), default=utc_now_iso()),
    }
