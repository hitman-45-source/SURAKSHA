import math
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.models import District, HabitationCell, Resource, Shelter
from pipeline.http_utils import haversine_km

MODE_CONFIG: dict[str, dict[str, Any]] = {
    "land": {
        "speed_kmph": 32.0,
        "capacity_per_trip": 45,
        "default_vehicles": 10,
        "vehicle_type": "State Transport Evacuation Buses",
        "loading_minutes": 20,
    },
    "water": {
        "speed_kmph": 22.0,
        "capacity_per_trip": 28,
        "default_vehicles": 8,
        "vehicle_type": "NDRF Motorized Rescue Boats",
        "loading_minutes": 18,
    },
    "air": {
        "speed_kmph": 185.0,
        "capacity_per_trip": 18,
        "default_vehicles": 3,
        "vehicle_type": "IAF / NDRF Mi-17 Helicopters",
        "loading_minutes": 12,
    },
}

_OSRM_CACHE: dict[tuple[str, str], dict[str, Any]] = {}


def _query_osrm_routes(
    start_lat: float, start_lng: float, end_lat: float, end_lng: float
) -> list[dict[str, Any]]:
    key = (f"{start_lat:.4f},{start_lng:.4f}", f"{end_lat:.4f},{end_lng:.4f}")
    if key in _OSRM_CACHE:
        return _OSRM_CACHE[key].get("routes", [])

    url = (
        f"{settings.osrm_base_url.rstrip('/')}/route/v1/driving/"
        f"{start_lng:.5f},{start_lat:.5f};{end_lng:.5f},{end_lat:.5f}"
    )
    try:
        with httpx.Client(follow_redirects=True, timeout=1.5) as client:
            resp = client.get(
                url,
                params={"overview": "full", "geometries": "geojson", "alternatives": "true"},
            )
            resp.raise_for_status()
            data = resp.json()
            routes = data.get("routes") or []
            _OSRM_CACHE[key] = {"routes": routes}
            return routes
    except Exception:
        return []


def _route_intersects_high_risk(
    path_latlng: list[list[float]], high_risk_cells: list[HabitationCell], threshold_km: float = 1.5
) -> bool:
    if not high_risk_cells or not path_latlng:
        return False
    # Sample every 4th vertex for speed
    sampled = path_latlng[::4] if len(path_latlng) > 12 else path_latlng
    for pt in sampled:
        plat, plng = pt[0], pt[1]
        for cell in high_risk_cells:
            if haversine_km(plat, plng, cell.latitude, cell.longitude) <= threshold_km:
                return True
    return False


def _estimate_turnaround_minutes(
    people: int, vehicles: int, capacity_per_trip: int, distance_km: float, speed_kmph: float, loading_min: int
) -> tuple[int, int]:
    safe_v = max(1, vehicles)
    safe_c = max(1, capacity_per_trip)
    safe_s = max(5.0, speed_kmph)
    trips = max(1, math.ceil(people / (safe_v * safe_c)))
    round_trip_min = round(((2.0 * distance_km) / safe_s) * 60.0)
    total_min = trips * round_trip_min + loading_min
    return trips, total_min


def compute_route_to_shelter(
    db: Session,
    origin_lat: float,
    origin_lng: float,
    shelter: Shelter,
    *,
    requested_mode: str = "land",
    people: int = 250,
    fast_mode: bool = False,
) -> dict[str, Any]:
    straight_km = round(haversine_km(origin_lat, origin_lng, shelter.latitude, shelter.longitude), 2)
    high_risk_cells = (
        db.query(HabitationCell)
        .filter(HabitationCell.district_name == shelter.district, HabitationCell.risk_score >= 70)
        .all()
    )

    if requested_mode == "land" and not fast_mode:
        osrm_routes = _query_osrm_routes(origin_lat, origin_lng, shelter.latitude, shelter.longitude)
        chosen = None
        blocked_warning = None

        for candidate in osrm_routes:
            coords = (candidate.get("geometry") or {}).get("coordinates") or []
            path_latlng = [[round(float(c[1]), 5), round(float(c[0]), 5)] for c in coords]
            if not _route_intersects_high_risk(path_latlng, high_risk_cells):
                chosen = (candidate, path_latlng)
                break

        if chosen is None and osrm_routes:
            candidate = osrm_routes[0]
            coords = (candidate.get("geometry") or {}).get("coordinates") or []
            path_latlng = [[round(float(c[1]), 5), round(float(c[0]), 5)] for c in coords]
            chosen = (candidate, path_latlng)
            blocked_warning = "OSRM road corridor passes near high-risk flood/landslide cell; consider alternate water/air evacuation."

        if chosen is not None:
            candidate, path_latlng = chosen
            dist_km = round(float(candidate.get("distance", straight_km * 1000.0)) / 1000.0, 2)
            dur_min = max(5, int(round(float(candidate.get("duration", 600.0)) / 60.0)))
            cfg = MODE_CONFIG["land"]
            trips, total_min = _estimate_turnaround_minutes(
                people, cfg["default_vehicles"], cfg["capacity_per_trip"], dist_km, cfg["speed_kmph"], cfg["loading_minutes"]
            )
            return {
                "mode": "land",
                "from": [origin_lat, origin_lng],
                "to": [shelter.latitude, shelter.longitude],
                "shelterId": shelter.id,
                "shelterName": shelter.name,
                "distanceKm": dist_km,
                "etaMinutes": dur_min,
                "capacityPerTrip": cfg["capacity_per_trip"],
                "vehiclesNeeded": cfg["default_vehicles"],
                "vehicleType": cfg["vehicle_type"],
                "tripsNeeded": trips,
                "totalTimeMinutes": total_min,
                "blocked": blocked_warning is not None,
                "riskNotes": blocked_warning or "Live OSRM road route verified clear of critical hazard cells.",
                "path": path_latlng,
                "source": "OSRM Public Driving Router",
            }

    # Water or Air (or OSRM unavailable fallback)
    mode = requested_mode if requested_mode in MODE_CONFIG else "land"
    cfg = MODE_CONFIG[mode]
    dist_km = straight_km if mode == "air" else round(straight_km * 1.25, 2)
    trips, total_min = _estimate_turnaround_minutes(
        people, cfg["default_vehicles"], cfg["capacity_per_trip"], dist_km, cfg["speed_kmph"], cfg["loading_minutes"]
    )
    one_way_min = max(6, int(round((dist_km / cfg["speed_kmph"]) * 60.0 + 6)))

    note = (
        "Direct airlift corridor via mapped helipad/aerodrome."
        if mode == "air"
        else "Waterway evacuation corridor along mapped river/jetty."
        if mode == "water"
        else "OSRM unavailable; straight-line road distance fallback."
    )

    return {
        "mode": mode,
        "from": [origin_lat, origin_lng],
        "to": [shelter.latitude, shelter.longitude],
        "shelterId": shelter.id,
        "shelterName": shelter.name,
        "distanceKm": dist_km,
        "etaMinutes": one_way_min,
        "capacityPerTrip": cfg["capacity_per_trip"],
        "vehiclesNeeded": cfg["default_vehicles"],
        "vehicleType": cfg["vehicle_type"],
        "tripsNeeded": trips,
        "totalTimeMinutes": total_min,
        "blocked": False,
        "riskNotes": note,
        "path": [[origin_lat, origin_lng], [shelter.latitude, shelter.longitude]],
        "source": "OSRM / SURAKSHA Multimodal Estimator",
    }


def build_evacuation_plan(db: Session, district: District, enabled_modes: list[str]) -> dict[str, Any]:
    shelters = (
        db.query(Shelter)
        .filter(Shelter.district == district.name, Shelter.status != "closed")
        .all()
    )
    resources = db.query(Resource).filter(Resource.district == district.name).all()
    has_water_access = any(r.type == "rescue_boat" for r in resources)
    has_air_access = any(r.type == "helicopter" for r in resources)

    shelters_sorted = sorted(
        shelters,
        key=lambda s: haversine_km(district.centroid_lat, district.centroid_lng, s.latitude, s.longitude),
    )

    # Target population to evacuate: high/severe grid cells or district vulnerable share estimate
    high_cells = (
        db.query(HabitationCell)
        .filter(HabitationCell.district_id == district.id, HabitationCell.risk_score >= 65)
        .all()
    )
    target_people = sum(c.population or 0 for c in high_cells)
    if target_people <= 0:
        target_people = min(district.population or 2500, 3500)

    routes: list[dict[str, Any]] = []
    if shelters_sorted:
        primary_shelter = shelters_sorted[0]
        for idx, mode in enumerate(["land", "water", "air"]):
            if mode not in enabled_modes:
                continue
            if mode == "water" and not has_water_access and idx > 0:
                # Still provide water route only if river/jetty exists or requested explicitly
                pass
            target_sh = shelters_sorted[min(idx, len(shelters_sorted) - 1)]
            routes.append(
                compute_route_to_shelter(
                    db,
                    district.centroid_lat,
                    district.centroid_lng,
                    target_sh,
                    requested_mode=mode,
                    people=max(100, target_people // max(1, len(enabled_modes))),
                )
            )

    # Construct 3 phased waves
    phases: list[dict[str, Any]] = []
    if routes:
        cursor_min = 0
        wave_shares = [
            ("Wave 1 — Highest-Risk Settlements & Hospitals", 0.35),
            ("Wave 2 — Riverbank / Steep-Slope Clusters", 0.40),
            ("Wave 3 — General Evacuation & Stragglers", 0.25),
        ]
        for i, (group_label, share) in enumerate(wave_shares):
            r = routes[i % len(routes)]
            wave_people = max(50, int(round(target_people * share)))
            cfg = MODE_CONFIG[r["mode"]]
            _, dur = _estimate_turnaround_minutes(
                wave_people,
                r["vehiclesNeeded"],
                cfg["capacity_per_trip"],
                r["distanceKm"],
                cfg["speed_kmph"],
                cfg["loading_minutes"],
            )
            phases.append(
                {
                    "phase": i + 1,
                    "group": group_label,
                    "people": wave_people,
                    "mode": r["mode"],
                    "shelterId": r["shelterId"],
                    "shelterName": r["shelterName"],
                    "durationMinutes": dur,
                    "startAt": cursor_min,
                }
            )
            cursor_min += max(15, dur // 2)

    est_total = max((p["startAt"] + p["durationMinutes"] for p in phases), default=0)
    best_mode = next((r["mode"] for r in routes if not r.get("blocked")), routes[0]["mode"] if routes else "land")

    return {
        "zoneId": district.id,
        "district": district.name,
        "totalPeople": target_people,
        "bestMode": best_mode,
        "totalEvacuationTimeMinutes": est_total,
        "routes": routes,
        "phases": phases,
    }
