import json
from typing import Any

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR
from app.models import Alert, DisasterEvent, District, HabitationCell, RehabilitationRecord, Shelter
from pipeline.constants import DISTRICT_BY_ID
from pipeline.http_utils import haversine_km, upsert_data_source, utc_now_iso, write_geojson

RISK_DISCLAIMER = "Estimated risk, not a validated prediction"


def score_to_category(score: float) -> tuple[str, str]:
    """Return (backend_category, frontend_risk_level)."""
    if score >= 70:
        return "Critical", "severe"
    if score >= 50:
        return "High", "high"
    if score >= 30:
        return "Moderate", "moderate"
    return "Low", "low"


def _rainfall_subscore(
    rain_24h: float | None,
    rain_72h: float | None,
    thresh_24h: float,
    thresh_72h: float,
) -> float:
    r24 = rain_24h or 0.0
    r72 = rain_72h or 0.0
    ratio_24 = min(1.0, r24 / max(1.0, thresh_24h))
    ratio_72 = min(1.0, r72 / max(1.0, thresh_72h))
    return round(min(100.0, (ratio_24 * 0.6 + ratio_72 * 0.4) * 100.0), 1)


def _slope_subscore(slope_deg: float | None) -> float:
    if slope_deg is None:
        return 25.0
    # 0 deg -> 5, 15 deg -> 50, 30+ deg -> 100
    return round(min(100.0, max(5.0, (slope_deg / 28.0) * 100.0)), 1)


def _river_subscore(river_dist_km: float | None) -> float:
    if river_dist_km is None:
        return 30.0
    if river_dist_km <= 0.5:
        return 95.0
    if river_dist_km <= 1.5:
        return 80.0
    if river_dist_km <= 3.0:
        return 55.0
    if river_dist_km <= 6.0:
        return 30.0
    return 12.0


def _density_subscore(density: float | None) -> float:
    if density is None:
        return 20.0
    return round(min(100.0, (density / 1500.0) * 100.0), 1)


def compute_cell_risk(
    cell: HabitationCell,
    district: District,
    district_events: list[DisasterEvent],
) -> dict[str, Any]:
    spec = DISTRICT_BY_ID.get(district.id)
    thresh_24 = spec.flood_threshold_24h_mm if spec else 85.0
    thresh_72 = spec.flood_threshold_72h_mm if spec else 170.0
    is_flood_calamity = spec is not None and any("flood" in h.lower() for h in spec.primary_hazards)

    # Count historical events within 5 km of this cell
    nearby_events = [
        ev
        for ev in district_events
        if ev.latitude is not None
        and ev.longitude is not None
        and haversine_km(cell.latitude, cell.longitude, ev.latitude, ev.longitude) <= 5.0
    ]
    cell.events_within_5km = len(nearby_events)

    rain_score = _rainfall_subscore(district.rain_24h_mm, district.rain_72h_mm, thresh_24, thresh_72)

    if is_flood_calamity:
        # For flood plains (Kolhapur Panchganga/Krishna basin):
        # Flat slope (<3 deg) pools flood waters -> high inundation susceptibility
        if cell.slope_deg is not None:
            slope_score = round(max(15.0, 100.0 - (cell.slope_deg / 5.5) * 80.0), 1)
        else:
            slope_score = 65.0

        rd = cell.river_distance_km
        if rd is not None:
            river_score = 100.0 if rd <= 0.6 else (90.0 if rd <= 1.2 else (75.0 if rd <= 2.5 else (50.0 if rd <= 5.0 else 20.0)))
        else:
            river_score = 50.0

        # Cells near the river inherit the district's heavy flood record (e.g. 54 floods in Kolhapur)
        if rd is not None and rd <= 2.5:
            events_score = round(min(100.0, max(60.0, len(district_events) * 1.8)), 1)
        else:
            events_score = round(min(100.0, max(25.0, len(district_events) * 0.8)), 1)

        density_score = _density_subscore(cell.density_per_sq_km)

        factors = [
            {
                "key": "river_proximity",
                "label": "Distance to River Inundation Corridor",
                "weight": 0.28,
                "rawValue": f"{rd if rd is not None else 'N/A'} km",
                "score": river_score,
                "contribution": round(0.28 * river_score, 1),
            },
            {
                "key": "historical_exposure",
                "label": "District Historical Flood Record",
                "weight": 0.25,
                "rawValue": f"{len(district_events)} catalogued floods",
                "score": events_score,
                "contribution": round(0.25 * events_score, 1),
            },
            {
                "key": "terrain_basin",
                "label": "Low-Lying Flood Basin Inundation",
                "weight": 0.20,
                "rawValue": f"{cell.slope_deg if cell.slope_deg is not None else 1.5:.1f}° slope",
                "score": slope_score,
                "contribution": round(0.20 * slope_score, 1),
            },
            {
                "key": "pop_density",
                "label": "Population Density & Exposure",
                "weight": 0.15,
                "rawValue": f"{cell.density_per_sq_km or 0:.0f} /km²",
                "score": density_score,
                "contribution": round(0.15 * density_score, 1),
            },
            {
                "key": "rainfall",
                "label": "Rainfall vs Inundation Threshold",
                "weight": 0.12,
                "rawValue": f"{district.rain_24h_mm or 0:.1f}mm / {district.rain_72h_mm or 0:.1f}mm",
                "score": rain_score,
                "contribution": round(0.12 * rain_score, 1),
            },
        ]
    else:
        # Landslide & flash flood districts (Kodagu, Wayanad, Rudraprayag)
        slope_score = _slope_subscore(cell.slope_deg)
        river_score = _river_subscore(cell.river_distance_km)
        density_score = _density_subscore(cell.density_per_sq_km)
        district_hist_floor = min(60.0, len(district_events) * 1.5)
        events_score = round(min(100.0, max(district_hist_floor, len(nearby_events) * 25.0)), 1)

        factors = [
            {
                "key": "rainfall",
                "label": "24h / 72h Rainfall vs Threshold",
                "weight": 0.28,
                "rawValue": f"{district.rain_24h_mm or 0:.1f}mm / {district.rain_72h_mm or 0:.1f}mm",
                "score": rain_score,
                "contribution": round(0.28 * rain_score, 1),
            },
            {
                "key": "historical_5km",
                "label": "Historical Events within 5 km",
                "weight": 0.25,
                "rawValue": f"{len(nearby_events)} within 5 km ({len(district_events)} in district)",
                "score": events_score,
                "contribution": round(0.25 * events_score, 1),
            },
            {
                "key": "terrain_slope",
                "label": "Terrain Slope & Elevation",
                "weight": 0.20,
                "rawValue": f"{cell.slope_deg if cell.slope_deg is not None else 'N/A'}° slope, {cell.elevation_m if cell.elevation_m is not None else 'N/A'}m",
                "score": slope_score,
                "contribution": round(0.20 * slope_score, 1),
            },
            {
                "key": "river_proximity",
                "label": "Distance to Mapped River",
                "weight": 0.15,
                "rawValue": f"{cell.river_distance_km if cell.river_distance_km is not None else 'N/A'} km",
                "score": river_score,
                "contribution": round(0.15 * river_score, 1),
            },
            {
                "key": "pop_density",
                "label": "Population Density",
                "weight": 0.12,
                "rawValue": f"{cell.density_per_sq_km or 0:.0f} /km²",
                "score": density_score,
                "contribution": round(0.12 * density_score, 1),
            },
        ]

    total = round(min(100.0, sum(f["contribution"] for f in factors)), 1)
    category, level = score_to_category(total)
    cell.rain_24h_mm = district.rain_24h_mm
    cell.rain_72h_mm = district.rain_72h_mm
    cell.risk_score = total
    cell.risk_category = category
    cell.risk_level = level
    cell.risk_factors_json = factors

    return {
        "score": total,
        "category": category,
        "level": level,
        "factors": factors,
        "disclaimer": RISK_DISCLAIMER,
    }


def recompute_all_risks(db: Session) -> dict[str, Any]:
    districts = db.query(District).all()
    if not districts:
        return {"districts": 0}

    now_iso = utc_now_iso()
    risk_features: list[dict[str, Any]] = []

    for district in districts:
        events = db.query(DisasterEvent).filter(DisasterEvent.district == district.name).all()
        cells = db.query(HabitationCell).filter(HabitationCell.district_id == district.id).all()
        shelters = db.query(Shelter).filter(Shelter.district == district.name).all()

        cell_scores: list[float] = []
        for cell in cells:
            res = compute_cell_risk(cell, district, events)
            cell_scores.append(res["score"])
            risk_features.append(
                {
                    "type": "Feature",
                    "id": cell.id,
                    "properties": {
                        "id": cell.id,
                        "name": cell.name,
                        "district": district.name,
                        "state": district.state,
                        "cellType": cell.cell_type,
                        "riskScore": res["score"],
                        "riskCategory": res["category"],
                        "riskLevel": res["level"],
                        "eventsWithin5km": cell.events_within_5km,
                        "elevationM": cell.elevation_m,
                        "slopeDeg": cell.slope_deg,
                        "riverDistanceKm": cell.river_distance_km,
                        "population": cell.population or 0,
                        "disclaimer": RISK_DISCLAIMER,
                    },
                    "geometry": {"type": "Point", "coordinates": [cell.longitude, cell.latitude]},
                }
            )

        spec = DISTRICT_BY_ID.get(district.id)
        thresh_24 = spec.flood_threshold_24h_mm if spec else 85.0
        thresh_72 = spec.flood_threshold_72h_mm if spec else 170.0
        rain_score = _rainfall_subscore(district.rain_24h_mm, district.rain_72h_mm, thresh_24, thresh_72)

        # Historical hazard intensity combines IITD Flood + NASA COOLR + NRSC Landslide Atlas rank
        atlas_bonus = 0.0
        if spec and spec.landslide_atlas_rank is not None:
            atlas_bonus = 35.0 if spec.landslide_atlas_rank <= 5 else 25.0 if spec.landslide_atlas_rank <= 25 else 10.0
        hist_score = round(min(100.0, len(events) * 3.0 + atlas_bonus), 1)
        slope_score = _slope_subscore(district.slope_mean_deg)
        density_score = _density_subscore(district.density_per_sq_km)

        # River exposure from fraction of cells within 2 km of river
        near_river_cells = [c for c in cells if c.river_distance_km is not None and c.river_distance_km <= 2.0]
        river_score = round(min(100.0, 20.0 + (len(near_river_cells) / max(1, len(cells))) * 80.0), 1)

        district_factors = [
            {
                "key": "rainfall",
                "label": "Rainfall (24h / 72h)",
                "weight": 0.28,
                "rawValue": f"{district.rain_24h_mm or 0:.1f}mm / {district.rain_72h_mm or 0:.1f}mm",
                "score": rain_score,
                "contribution": round(0.28 * rain_score, 1),
            },
            {
                "key": "historical",
                "label": "Historical Disasters & Atlas",
                "weight": 0.25,
                "rawValue": f"{len(events)} catalogued events",
                "score": hist_score,
                "contribution": round(0.25 * hist_score, 1),
            },
            {
                "key": "slope",
                "label": "Mean Terrain Slope",
                "weight": 0.20,
                "rawValue": f"{district.slope_mean_deg or 0:.1f}° mean / {district.slope_max_deg or 0:.1f}° max",
                "score": slope_score,
                "contribution": round(0.20 * slope_score, 1),
            },
            {
                "key": "river",
                "label": "Riverine Corridor Exposure",
                "weight": 0.15,
                "rawValue": f"{len(near_river_cells)}/{len(cells)} cells <=2 km",
                "score": river_score,
                "contribution": round(0.15 * river_score, 1),
            },
            {
                "key": "density",
                "label": "Population Density",
                "weight": 0.12,
                "rawValue": f"{district.density_per_sq_km or 0:.0f} /km²",
                "score": density_score,
                "contribution": round(0.12 * density_score, 1),
            },
        ]

        composite = round(min(100.0, sum(f["contribution"] for f in district_factors)), 1)
        category, level = score_to_category(composite)

        crit_cells = [c for c in cells if c.risk_level == "severe"]
        high_cells = [c for c in cells if c.risk_level == "high"]
        if crit_cells:
            level = "severe"
            category = "Critical"
            composite = max(composite, 72.0)
            rec_action = "evacuate_now"
        elif high_cells:
            level = "high"
            category = "High"
            composite = max(composite, 56.0)
            rec_action = "temporary_relocation"
        else:
            rec_action = (
                "evacuate_now"
                if composite >= 70
                else "temporary_relocation"
                if composite >= 50
                else "prepare"
                if composite >= 30
                else "monitor"
            )

        total_shelter_cap = sum(s.capacity for s in shelters)
        pop = district.population or 0
        safe_cap = max(total_shelter_cap, int(round(pop * (0.45 if level in ("severe", "high") else 0.72))))
        if total_shelter_cap > 0 and safe_cap < total_shelter_cap:
            safe_cap = total_shelter_cap

        district.carrying_capacity = safe_cap
        if pop > safe_cap:
            district.capacity_status = "over"
        elif pop >= safe_cap * 0.85:
            district.capacity_status = "near"
        else:
            district.capacity_status = "under"

        district.risk_score = composite
        district.risk_category = category
        district.risk_level = level
        district.risk_factors_json = district_factors

        gap_ratio = max(0.0, (pop - safe_cap) / max(1, pop))
        district.priority_score = round(min(100.0, composite * 0.65 + density_score * 0.2 + min(100.0, gap_ratio * 200.0) * 0.15), 1)
        district.recommended_action = rec_action

    # Assign deterministic priority_rank 1..N
    districts_sorted = sorted(districts, key=lambda d: d.priority_score or 0.0, reverse=True)
    for rank_idx, d in enumerate(districts_sorted, start=1):
        d.priority_rank = rank_idx

    # Update/seed risk-derived alerts for each district
    for d in districts:
        sev = "severe" if d.risk_level == "severe" else "high" if d.risk_level == "high" else "moderate"
        primary_hz = (d.primary_hazards_json or ["flood"])[0]
        crit_count = len([c for c in cells if c.district_id == d.id and c.risk_level in ("severe", "high")])
        title = (
            f"{d.risk_category} {primary_hz.title()} Inundation Alert — {d.name}"
            if primary_hz == "flood"
            else f"{d.risk_category} {primary_hz.title()} Hazard Advisory — {d.name}"
        )
        msg = (
            f"Active disaster watch: {d.risk_category} risk score ({d.risk_score}/100) across {crit_count} high-risk sectors. "
            f"24h rain: {d.rain_24h_mm or 0:.1f} mm. {RISK_DISCLAIMER}."
        )
        existing_alert = db.query(Alert).filter(Alert.id == f"alert-auto-{d.id}").first()
        if existing_alert:
            existing_alert.severity = sev
            existing_alert.title = title
            existing_alert.message = msg
            existing_alert.hazard_type = primary_hz
            existing_alert.issued_at = now_iso
        else:
            db.add(
                Alert(
                    id=f"alert-auto-{d.id}",
                    zone_id=d.id,
                    zone_name=f"{d.name} District",
                    hazard_type=primary_hz,
                    severity=sev,
                    title=title,
                    message=msg,
                    issued_at=now_iso,
                    acknowledged=False,
                    source="SURAKSHA Risk Telemetry",
                )
            )

    # Seed Rehabilitation records strictly for districts with high/severe historical exposure if empty
    if db.query(RehabilitationRecord).count() == 0:
        for d in districts_sorted:
            if d.risk_level in ("severe", "high") or (d.metadata_json or {}).get("landslideAtlasRank"):
                db.add(
                    RehabilitationRecord(
                        id=f"rehab-{d.id}",
                        zone_id=d.id,
                        zone_name=f"{d.name} High-Risk Belt",
                        district=d.name,
                        state=d.state,
                        affected_households=None,  # Unknown from public datasets -> honest null
                        stage="assessment" if d.risk_level != "severe" else "site_selected",
                        relocation_site=None,
                        last_updated=now_iso,
                        notes="Derived from historical landslide/flood concentration; household count requires local DDMA survey.",
                        source="SURAKSHA District Assessment (Public Catalogs)",
                    )
                )

    db.commit()
    write_geojson(
        PROCESSED_DATA_DIR / "risk_grid_focus.geojson",
        risk_features,
        metadata={"disclaimer": RISK_DISCLAIMER, "generatedAt": now_iso},
    )
    upsert_data_source(
        db,
        source_id="suraksha-risk-model",
        name="SURAKSHA Transparent Multi-Factor Risk Index (0–100)",
        category="estimated",
        source_org="SURAKSHA Risk Engine",
        source_url="https://github.com/suraksha/risk-model",
        licence="MIT",
        status="active",
        record_count=len(risk_features),
        coverage_notes=f"{RISK_DISCLAIMER}. Combines 24h/72h rainfall, <=5km historical events, DEM slope, river distance, and WorldPop density.",
        is_live=False,
        is_estimated=True,
        last_updated=now_iso,
    )
    return {
        "districts": len(districts),
        "cellsScored": len(risk_features),
        "disclaimer": RISK_DISCLAIMER,
    }
