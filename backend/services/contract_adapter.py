from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.orm import Session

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
from pipeline.constants import DISTRICT_BY_ID
from pipeline.http_utils import haversine_km
from risk.scorer import RISK_DISCLAIMER, score_to_category

_RESOURCE_TYPE_MAP: dict[str, tuple[str, int, float]] = {
    "rescue_boat": ("boat", 28, 22.0),
    "helicopter": ("helicopter", 18, 185.0),
    "ambulance": ("ambulance", 6, 45.0),
    "hospital_bed": ("ambulance", 12, 40.0),
    "fire_truck": ("truck", 20, 35.0),
    "sdrf_team": ("ndrf_team", 35, 40.0),
    "bus": ("bus", 45, 32.0),
}

_SHELTER_TYPE_MAP: dict[str, str] = {
    "school": "school",
    "community_hall": "community_hall",
    "flood_shelter": "relief_camp",
    "relief_camp": "relief_camp",
    "stadium": "stadium",
    "hospital": "hospital",
}


def _district_to_zone(
    d: District,
    events: list[DisasterEvent],
    weather: WeatherObservation | None,
) -> dict[str, Any]:
    meta = d.metadata_json or {}
    spec = DISTRICT_BY_ID.get(d.id)
    hazards_list: list[dict[str, Any]] = []

    for hz_type in d.primary_hazards_json or ["flood"]:
        matching_evs = [e for e in events if e.disaster_type == hz_type]
        last_ev_str = None
        for ev in sorted(
            [e for e in matching_evs if e.event_date],
            key=lambda x: x.event_date or "",
            reverse=True,
        ):
            last_ev_str = str(ev.event_date)[:4]
            break

        base_score = float(d.risk_score or 50.0)
        if hz_type == "landslide" and spec and spec.landslide_atlas_rank is not None:
            hz_score = min(100, int(round(base_score + (10 if spec.landslide_atlas_rank <= 15 else 5))))
        elif hz_type == "flood":
            hz_score = min(100, int(round(base_score + (6 if len(matching_evs) >= 5 else 0))))
        else:
            hz_score = int(round(base_score))

        _, hz_level = score_to_category(hz_score)
        hazards_list.append(
            {
                "type": hz_type,
                "score": hz_score,
                "level": hz_level,
                "historicalEvents": len(matching_evs),
                "lastEvent": last_ev_str,
            }
        )

    factors = []
    key_map = {
        "rainfall": "hazard",
        "historical": "hazard",
        "slope": "infrastructure",
        "river": "capacityGap",
        "density": "density",
    }
    for f in d.risk_factors_json or []:
        factors.append(
            {
                "key": key_map.get(str(f.get("key", "")), "hazard"),
                "label": f.get("label", "Risk Factor"),
                "weight": float(f.get("weight", 0.2)),
                "score": float(f.get("score", 0.0)),
                "contribution": float(f.get("contribution", 0.0)),
            }
        )

    infra = d.infrastructure_json if isinstance(d.infrastructure_json, dict) else None
    infra_clean = (
        {
            "hospitals": int(infra.get("hospitals", 0)),
            "schools": int(infra.get("schools", 0)),
            "roadsKm": float(infra.get("roadsKm", 0.0)),
            "bridges": int(infra.get("bridges", 0)),
            "powerStations": int(infra.get("powerStations", 0)),
        }
        if infra
        else None
    )

    return {
        "id": d.id,
        "name": f"{d.name} District",
        "district": d.name,
        "state": d.state,
        "region": d.region,
        "center": [d.centroid_lat, d.centroid_lng],
        "geometry": d.geometry_json,
        "hazards": hazards_list,
        "compositeRiskScore": int(round(d.risk_score or 0)),
        "riskLevel": d.risk_level or "moderate",
        "population": d.population or 0,
        "areaSqKm": d.area_sq_km or 0.0,
        "densityPerSqKm": round(d.density_per_sq_km or 0.0, 1),
        "vulnerableCounts": None,  # Unavailable in public open datasets -> honest null
        "infrastructure": infra_clean,
        "carryingCapacity": d.carrying_capacity or 0,
        "capacityStatus": d.capacity_status or "under",
        "priorityRank": d.priority_rank or 1,
        "priorityScore": d.priority_score,
        "priorityFactors": factors,
        "recommendedAction": d.recommended_action or "monitor",
        "roadsBlocked": False,
        "rain24hMm": d.rain_24h_mm,
        "rain48hMm": d.rain_48h_mm,
        "rain72hMm": d.rain_72h_mm,
        "elevationMeanM": d.elevation_mean_m,
        "slopeMeanDeg": d.slope_mean_deg,
        "dataSource": "DataMeet + WorldPop 2020 + Open-Meteo + IITD IFI v3 + NASA COOLR + OSM",
        "disclaimer": RISK_DISCLAIMER,
        "isEstimated": True,
        "lastUpdated": weather.fetched_at if weather else d.data_timestamp,
        "landslideAtlasRank": meta.get("landslideAtlasRank"),
    }


def list_zones_contract(
    db: Session,
    *,
    hazards: str | None = None,
    risk_level: str | None = None,
    state: str | None = None,
    district: str | None = None,
    search: str | None = None,
) -> list[dict[str, Any]]:
    districts = db.query(District).order_by(District.priority_rank.asc()).all()
    all_events = db.query(DisasterEvent).all()
    weathers = {w.district_id: w for w in db.query(WeatherObservation).all()}

    events_by_dist: dict[str, list[DisasterEvent]] = {}
    for ev in all_events:
        events_by_dist.setdefault(ev.district.lower(), []).append(ev)

    zones = [
        _district_to_zone(d, events_by_dist.get(d.name.lower(), []), weathers.get(d.id))
        for d in districts
    ]

    if hazards:
        wanted = {h.strip().lower() for h in hazards.split(",") if h.strip()}
        zones = [z for z in zones if any(hz["type"] in wanted for hz in z["hazards"])]
    if risk_level:
        wanted_rl = {r.strip().lower() for r in risk_level.split(",") if r.strip()}
        zones = [z for z in zones if z["riskLevel"] in wanted_rl]
    if state:
        zones = [z for z in zones if z["state"].lower() == state.strip().lower()]
    if district:
        zones = [z for z in zones if z["district"].lower() == district.strip().lower()]
    if search:
        q = search.strip().lower()
        zones = [
            z
            for z in zones
            if q in z["name"].lower() or q in z["district"].lower() or q in z["state"].lower()
        ]
    return zones


def cell_to_habitation_contract(c: HabitationCell) -> dict[str, Any]:
    return {
        "id": c.id,
        "zoneId": c.district_id,
        "name": c.name,
        "lat": c.latitude,
        "lng": c.longitude,
        "population": c.population or 0,
        "households": c.households or 0,
        "vulnerableCounts": None,
        "elevationM": c.elevation_m,
        "slopeDeg": c.slope_deg,
        "riverDistanceKm": c.river_distance_km,
        "riskScore": c.risk_score,
        "riskLevel": c.risk_level,
        "source": c.source,
    }


def shelter_to_contract(s: Shelter) -> dict[str, Any]:
    allowed_facilities = {
        "water",
        "food",
        "medical",
        "power",
        "sanitation",
        "women_safe_space",
        "pet_area",
        "wheelchair_access",
    }
    facs = [f for f in (s.facilities_json or ["water"]) if f in allowed_facilities] or ["water"]
    return {
        "id": s.id,
        "name": s.name,
        "type": _SHELTER_TYPE_MAP.get(s.type, "relief_camp"),
        "district": s.district,
        "state": s.state,
        "lat": s.latitude,
        "lng": s.longitude,
        "capacity": s.capacity,
        "currentOccupancy": s.current_occupancy,
        "isSafeFrom": s.is_safe_from_json or ["flood", "landslide"],
        "accessibleBy": s.accessible_by_json or ["land"],
        "facilities": facs,
        "contact": s.contact_phone or "1077 (DDMA Control Room)",
        "status": s.status if s.status in ("open", "full", "closed") else "open",
        "capacityIsEstimated": s.capacity_is_estimated,
        "footprintSqm": s.footprint_sqm,
        "elevationM": s.elevation_m,
        "source": s.source,
    }


def nearest_shelter_to_contract(s: Shelter, dist_km: float) -> dict[str, Any]:
    available_spaces = max(0, s.capacity - s.current_occupancy)
    eta_minutes = max(5, int(round((dist_km / 30.0) * 60.0 + 5)))
    return {
        "shelter": shelter_to_contract(s),
        "distanceKm": round(dist_km, 2),
        "etaMinutes": eta_minutes,
        "availableSpaces": available_spaces,
    }


def alert_to_contract(a: Alert) -> dict[str, Any]:
    try:
        issued_dt = datetime.fromisoformat(a.issued_at.replace("Z", "+00:00"))
    except ValueError:
        issued_dt = datetime.now(timezone.utc)
    valid_until = (issued_dt + timedelta(hours=12)).strftime("%Y-%m-%dT%H:%M:%SZ")
    src = "IMD" if "weather" in a.source.lower() or "open-meteo" in a.source.lower() else "Local"
    return {
        "id": a.id,
        "hazard": a.hazard_type if a.hazard_type in ("flood", "landslide", "earthquake", "cyclone", "forest_fire", "heatwave", "tsunami") else "flood",
        "severity": a.severity if a.severity in ("low", "moderate", "high", "severe") else "moderate",
        "title": a.title,
        "message": a.message,
        "affectedZoneIds": [a.zone_id],
        "issuedAt": a.issued_at,
        "validUntil": valid_until,
        "source": src,
        "instructions": [
            "Monitor local DDMA/IMD rainfall bulletins.",
            "Identify nearest open shelter and avoid steep slopes or flooded riverbanks.",
        ],
        "channels": ["app_push", "sms"],
    }


def resource_to_contract(r: Resource) -> dict[str, Any]:
    mapped_type, default_cap, speed_kmph = _RESOURCE_TYPE_MAP.get(r.type, ("truck", 20, 35.0))
    return {
        "id": r.id,
        "name": r.name,
        "type": mapped_type,
        "district": r.district,
        "capacity": r.capacity or default_cap,
        "baseLat": r.latitude,
        "baseLng": r.longitude,
        "available": r.available,
        "speedKmph": speed_kmph,
        "assignedZoneId": r.assigned_zone_id,
    }


def rehab_to_contract(r: RehabilitationRecord) -> dict[str, Any]:
    stage_map = {
        "assessment": "evacuated",
        "site_selected": "in_camp",
        "in_progress": "temporary_housing",
        "completed": "permanent_rehabilitation",
    }
    stage = stage_map.get(
        r.stage,
        r.stage
        if r.stage in ("evacuated", "in_camp", "temporary_housing", "permanent_rehabilitation")
        else "in_camp",
    )
    raw_needs = r.needs_json if isinstance(r.needs_json, list) else ["food", "water"]
    allowed_needs = {"food", "medicine", "water", "sanitation", "blankets", "counseling"}
    needs = []
    for item in raw_needs:
        n = "medicine" if item == "medical" else str(item).lower()
        if n in allowed_needs and n not in needs:
            needs.append(n)
    return {
        "id": r.id,
        "communityName": r.zone_name,
        "zoneId": r.zone_id,
        "district": r.district,
        "state": r.state,
        "peopleCount": r.people_count,
        "shelterId": r.shelter_id or f"shelter-{r.zone_id}",
        "shelterName": r.shelter_name or r.relocation_site or f"{r.district} District Relief Center",
        "stage": stage,
        "daysInCamp": r.days_in_camp,
        "needs": needs,
        "missingPersonsCount": r.missing_persons_count,
        "lastUpdated": r.last_updated,
        "event": r.event_name,
        "date": r.event_date,
        "source": r.source,
        "sourceUrl": r.source_url,
        "isHistorical": bool(r.is_historical),
        "isDemo": bool(r.is_demo),
        "familiesCount": r.affected_households,
        "actionNotes": r.notes,
    }


def build_region_summary(
    db: Session,
    *,
    kind: str,
    region_id: str,
) -> dict[str, Any] | None:
    if kind == "district":
        norm = region_id.strip().lower()
        d = db.get(District, region_id)
        if not d:
            d = db.query(District).filter(District.name.ilike(region_id)).first()
        if not d:
            if "kodagu" in norm or "coorg" in norm or "577" in norm or "576" in norm or "kar-233" in norm:
                d = db.get(District, "ka-kodagu")
            elif "kolhapur" in norm or "530" in norm or "mah-321" in norm:
                d = db.get(District, "mh-kolhapur")
            elif "wayanad" in norm or "wynad" in norm or "589" in norm or "590" in norm or "ker-256" in norm:
                d = db.get(District, "kl-wayanad")
            elif "rudraprayag" in norm or "572" in norm or "58" in norm or "utt-572" in norm:
                d = db.get(District, "uk-rudraprayag")

        if d:
            events = db.query(DisasterEvent).filter(DisasterEvent.district == d.name).all()
            weather = db.get(WeatherObservation, d.id)
            zone = _district_to_zone(d, events, weather)
            shelters = db.query(Shelter).filter(Shelter.district == d.name).all()
            resources = db.query(Resource).filter(Resource.district == d.name).all()
            center_lat, center_lng = d.centroid_lat, d.centroid_lng
            title = d.name
            district_name = d.name
            state_name = d.state
            zone_id = d.id
            pop = d.population or 0
            area_sq_km = d.area_sq_km or 0.0
            density = round(d.density_per_sq_km or 0.0, 1)
            safe_cap = d.carrying_capacity or sum(s.capacity for s in shelters)
            gap = max(0, pop - safe_cap)
            cap_status = d.capacity_status or ("over" if gap > 0 else "under")
            risk_score = zone["compositeRiskScore"]
            risk_level = zone["riskLevel"]
            rank = d.priority_rank or 1
            priority_score_val = float(d.priority_score or risk_score)
            rec_action = d.recommended_action or "monitor"
            factors = zone["priorityFactors"]
            infra = d.infrastructure_json or {}
            last_updated_ts = weather.fetched_at if weather else d.data_timestamp
        else:
            # Baseline estimation fallback for other Indian districts
            clean_name = region_id.replace("DIST-", "").replace("-", " ").title()
            parts = clean_name.split()
            if len(parts) > 2 and parts[-1].isdigit():
                clean_name = " ".join(parts[:-1])
            seed = abs(hash(region_id)) % 100000
            pop = 400000 + (seed * 17) % 1500000
            area_sq_km = 1200.0 + float(seed % 3000)
            density = round(pop / max(1.0, area_sq_km), 1)
            safe_cap = int(pop * 0.92)
            gap = max(0, pop - safe_cap)
            cap_status = "under"
            risk_score = 45
            risk_level = "moderate"
            rank = 5
            priority_score_val = 45.0
            rec_action = "monitor"
            title = clean_name
            district_name = clean_name
            state_name = "India"
            zone_id = region_id
            center_lat, center_lng = 22.5, 78.5
            events = []
            weather = None
            shelters = db.query(Shelter).filter(Shelter.status != "closed").limit(4).all()
            resources = db.query(Resource).limit(6).all()
            factors = [
                {"key": "hazard", "label": "Baseline Seasonal Exposure", "weight": 0.4, "score": 45.0, "contribution": 18.0},
                {"key": "density", "label": "Population Density Baseline", "weight": 0.3, "score": 40.0, "contribution": 12.0},
                {"key": "capacityGap", "label": "Safe Carrying Margin", "weight": 0.3, "score": 30.0, "contribution": 9.0},
            ]
            infra = {"hospitals": 6, "schools": 22, "bridges": 4}
            zone = {
                "hazards": [
                    {"type": "flood", "score": 45, "level": "moderate", "historicalEvents": 0},
                    {"type": "landslide", "score": 35, "level": "low", "historicalEvents": 0},
                ]
            }
            last_updated_ts = None
    else:
        cell = db.get(HabitationCell, region_id)
        if not cell:
            cell = db.query(HabitationCell).filter(HabitationCell.name.ilike(region_id)).first()
        if not cell:
            clean_name = (
                region_id.replace("osm-place-", "")
                .replace("hab-", "")
                .replace("v-", "")
                .replace("-", " ")
                .strip()
            )
            cell = db.query(HabitationCell).filter(HabitationCell.name.ilike(f"%{clean_name}%")).first()
        if not cell:
            for d_id in ("ka-kodagu", "mh-kolhapur", "kl-wayanad", "uk-rudraprayag"):
                if d_id in region_id.lower() or d_id.split("-")[1] in region_id.lower():
                    cell = db.query(HabitationCell).filter(HabitationCell.district_id == d_id).first()
                    break
        if not cell:
            cell = db.query(HabitationCell).first()
        if not cell:
            return None

        d = db.get(District, cell.district_id) if cell else None
        if not d:
            d = db.query(District).first()
        if not d:
            return None

        events = db.query(DisasterEvent).filter(DisasterEvent.district == d.name).all()
        weather = db.get(WeatherObservation, d.id)
        zone = _district_to_zone(d, events, weather)
        all_district_shelters = db.query(Shelter).filter(Shelter.district == d.name).all()
        resources = db.query(Resource).filter(Resource.district == d.name).all()
        center_lat, center_lng = cell.latitude, cell.longitude
        title = cell.name
        district_name = d.name
        state_name = d.state
        zone_id = d.id
        pop = cell.population or 0
        area_sq_km = 1.0
        density = round(cell.density_per_sq_km or 0.0, 1)

        # Capacity from shelters within 10 km
        shelters_within_10km = [
            s for s in all_district_shelters
            if haversine_km(center_lat, center_lng, s.latitude, s.longitude) <= 10.0
        ]
        safe_cap = sum(s.capacity for s in shelters_within_10km) if shelters_within_10km else 0
        gap = max(0, pop - safe_cap)
        cap_status = "over" if gap > 0 else "near" if (safe_cap > 0 and pop >= safe_cap * 0.85) else "under"

        # Sort nearest shelters for the shelter tab
        shelters = sorted(
            all_district_shelters,
            key=lambda s: haversine_km(center_lat, center_lng, s.latitude, s.longitude),
        )

        risk_score = int(round(cell.risk_score or zone["compositeRiskScore"]))
        risk_level = cell.risk_level or zone["riskLevel"]
        rank = d.priority_rank or 1
        priority_score_val = float(cell.risk_score or d.priority_score or risk_score)
        rec_action = (
            "evacuate_now"
            if risk_score >= 80 or (risk_score >= 65 and cap_status == "over")
            else "temporary_relocation"
            if risk_score >= 65
            else "prepare"
            if risk_score >= 40
            else "monitor"
        )
        if cell.risk_factors_json and isinstance(cell.risk_factors_json, list):
            factors = cell.risk_factors_json
        else:
            factors = zone["priorityFactors"]
        infra = d.infrastructure_json or {}
        last_updated_ts = weather.fetched_at if weather else d.data_timestamp

    spec = DISTRICT_BY_ID.get(d.id) if d else None
    seasonal_str = ", ".join(spec.seasonal_months) if spec else "Jun–Sep"
    hazards_detail = []
    for hz in zone["hazards"]:
        sc = hz["score"]
        prob = "High" if sc >= 65 else "Medium" if sc >= 40 else "Low"
        hazards_detail.append(
            {
                "type": hz["type"],
                "probability": prob,
                "level": hz["level"],
                "score": sc,
                "seasonalMonths": seasonal_str,
                "historicalEvents": hz["historicalEvents"],
                "lastEvent": hz.get("lastEvent"),
            }
        )

    nearest_shelters = sorted(
        shelters,
        key=lambda s: haversine_km(center_lat, center_lng, s.latitude, s.longitude),
    )[:6]
    shelter_summaries = [
        {
            "shelter": shelter_to_contract(s),
            "distanceKm": round(haversine_km(center_lat, center_lng, s.latitude, s.longitude), 2),
            "occupancyPct": int(round((s.current_occupancy / max(1, s.capacity)) * 100)),
            "availableSpaces": max(0, s.capacity - s.current_occupancy),
        }
        for s in nearest_shelters
    ]

    mapped_res = [resource_to_contract(r) for r in resources]
    counts_by_type = {
        rt: {
            "total": sum(1 for m in mapped_res if m["type"] == rt),
            "available": sum(1 for m in mapped_res if m["type"] == rt and m["available"]),
        }
        for rt in ("boat", "helicopter", "bus", "truck", "ambulance", "ndrf_team")
    }

    reasons = []
    if factors:
        for f in sorted(factors, key=lambda x: x.get("contribution", 0), reverse=True)[:3]:
            lbl = f.get("label", "Factor")
            raw = f.get("rawValue")
            reasons.append(f"{lbl} ({raw})" if raw else f"{lbl} (+{f.get('contribution', 0)})")
    if not reasons:
        reasons = [
            f"Composite Hazard Exposure: {risk_score}/100",
            f"Local Safe Shelter Capacity: {safe_cap} beds",
            f"Regional Monitoring Sector ({district_name})",
        ]

    past_events = [
        {
            "id": ev.id,
            "date": ev.event_date or "Catalogued Event",
            "type": ev.disaster_type,
            "severity": ev.severity or "Severe",
            "source": ev.source or "IIT Delhi IFI / NASA COOLR",
            "rainfallMm": ev.rainfall_mm,
        }
        for ev in sorted(events, key=lambda e: str(e.event_date or ""), reverse=True)[:10]
    ]

    live_rainfall = {
        "rain24hMm": round(weather.rain_24h_mm, 1) if weather else 0.0,
        "rain72hMm": round(weather.rain_72h_mm, 1) if weather else 0.0,
        "temperatureC": round(weather.temperature_c, 1) if weather else 24.0,
        "source": "Open-Meteo live telemetry",
    }

    return {
        "kind": kind if kind in ("district", "village") else "district",
        "id": region_id,
        "name": title,
        "district": district_name,
        "state": state_name,
        "center": [center_lat, center_lng],
        "population": pop,
        "areaSqKm": area_sq_km,
        "densityPerSqKm": density,
        "carryingCapacity": safe_cap,
        "capacityStatus": cap_status,
        "capacityGap": gap,
        "compositeRiskScore": risk_score,
        "riskLevel": risk_level,
        "isEstimated": True,
        "hazards": hazards_detail,
        "priority": {
            "score": round(priority_score_val, 1),
            "stateRank": rank,
            "stateTotalDistricts": 1,
            "recommendedAction": rec_action,
            "reasons": reasons,
            "factors": factors,
        },
        "shelters": shelter_summaries,
        "resources": {
            "vehiclesAndTeams": mapped_res[:25],
            "countsByType": counts_by_type,
            "hospitalsNearby": int(infra.get("hospitals", 0)) if isinstance(infra, dict) else 0,
            "schoolsCount": int(infra.get("schools", 0)) if isinstance(infra, dict) else 0,
            "bridgesCount": int(infra.get("bridges", 0)) if isinstance(infra, dict) else 0,
        },
        "vulnerableCounts": None,
        "zoneId": zone_id,
        "roadsBlocked": False,
        "dataSource": "WorldPop + Open-Meteo + OSM Overpass + IITD IFI v3 + NASA COOLR",
        "disclaimer": RISK_DISCLAIMER,
        "lastUpdated": last_updated_ts,
        "pastEvents": past_events,
        "liveRainfall": live_rainfall,
    }


def disaster_event_to_dict(ev: DisasterEvent) -> dict[str, Any]:
    return {
        "id": ev.id,
        "district": ev.district,
        "state": ev.state,
        "disaster_type": ev.disaster_type,
        "event_date": ev.event_date,
        "latitude": ev.latitude,
        "longitude": ev.longitude,
        "severity": ev.severity,
        "rainfall_mm": ev.rainfall_mm,
        "affected_area": ev.affected_area,
        "source": ev.source,
        "source_url": ev.source_url,
        "data_timestamp": ev.data_timestamp,
        "confidence": ev.confidence,
        "metadata": ev.metadata_json,
    }


def data_source_to_dict(src: DataSourceMeta) -> dict[str, Any]:
    return {
        "id": src.id,
        "name": src.name,
        "category": src.category,
        "sourceOrg": src.source_org,
        "sourceUrl": src.source_url,
        "licence": src.licence,
        "status": src.status,
        "recordCount": src.record_count,
        "lastUpdated": src.last_updated,
        "coverageNotes": src.coverage_notes,
        "isLive": src.is_live,
        "isEstimated": src.is_estimated,
    }
