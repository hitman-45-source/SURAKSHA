import json
import math
import time
from pathlib import Path
from typing import Any

import httpx
from shapely.geometry import LineString, Point, Polygon, mapping, shape
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR, RAW_DATA_DIR, settings
from app.db import Base, SessionLocal, engine
from app.models import District, HabitationCell, Resource, Shelter
from pipeline.http_utils import approx_polygon_area_sq_km, upsert_data_source, utc_now_iso, write_geojson


def _overpass_post(query: str) -> dict[str, Any]:
    headers = {
        "User-Agent": "SURAKSHA-Disaster-Support/1.0",
        "Accept": "application/json",
    }
    last_err: Exception | None = None
    for url in settings.overpass_url_list:
        for attempt in range(2):
            try:
                with httpx.Client(follow_redirects=True, timeout=110.0, headers=headers) as client:
                    resp = client.post(url, data={"data": query})
                    resp.raise_for_status()
                    data = resp.json()
                    if "elements" in data:
                        return data
            except Exception as exc:
                last_err = exc
                time.sleep(2.0 * (attempt + 1))
    raise RuntimeError(f"All Overpass mirrors failed: {last_err}")


def _fetch_district_osm(district: District, *, refresh: bool = False) -> dict[str, Any]:
    raw_path = RAW_DATA_DIR / "osm" / f"{district.id}.json"
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    if raw_path.exists() and raw_path.stat().st_size > 0 and not refresh:
        return json.loads(raw_path.read_text(encoding="utf-8"))

    min_lng, min_lat, max_lng, max_lat = district.bbox_json
    bbox = f"{min_lat:.4f},{min_lng:.4f},{max_lat:.4f},{max_lng:.4f}"

    query = f"""
[out:json][timeout:90];
(
  way["waterway"="river"]({bbox});
  nwr["amenity"~"^(school|college|community_centre|shelter|townhall|hospital|clinic|police|fire_station|ferry_terminal)$"]({bbox});
  nwr["social_facility"="shelter"]({bbox});
  nwr["emergency"="assembly_point"]({bbox});
  nwr["aeroway"~"^(helipad|heliport|aerodrome)$"]({bbox});
  nwr["waterway"~"^(dock|boatyard|ferry_terminal)$"]({bbox});
  node["place"~"^(town|village|hamlet)$"]({bbox});
  way["highway"~"^(trunk|primary|secondary)$"]({bbox});
  way["bridge"="yes"]["highway"]({bbox});
  nwr["power"~"^(substation|plant)$"]({bbox});
);
out center geom;
"""
    data = _overpass_post(query)
    raw_path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return data


def _element_center(el: dict[str, Any]) -> tuple[float, float] | None:
    if "lat" in el and "lon" in el:
        return float(el["lat"]), float(el["lon"])
    c = el.get("center")
    if isinstance(c, dict) and "lat" in c and "lon" in c:
        return float(c["lat"]), float(c["lon"])
    geom = el.get("geometry")
    if isinstance(geom, list) and geom:
        lats = [float(p["lat"]) for p in geom if "lat" in p]
        lons = [float(p["lon"]) for p in geom if "lon" in p]
        if lats and lons:
            return sum(lats) / len(lats), sum(lons) / len(lons)
    return None


def _element_footprint_sqm(el: dict[str, Any]) -> float | None:
    geom = el.get("geometry")
    if not isinstance(geom, list) or len(geom) < 3:
        return None
    coords = [(float(p["lon"]), float(p["lat"])) for p in geom if "lat" in p and "lon" in p]
    if len(coords) < 3:
        return None
    if coords[0] != coords[-1]:
        coords.append(coords[0])
    try:
        poly = Polygon(coords)
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty:
            return None
        area_km2 = approx_polygon_area_sq_km(mapping(poly))
        return round(area_km2 * 1_000_000.0, 1)
    except Exception:
        return None


def _parse_int_tag(val: str | None) -> int | None:
    if not val:
        return None
    digits = "".join(ch for ch in str(val) if ch.isdigit())
    if not digits:
        return None
    n = int(digits)
    return n if 10 <= n <= 50000 else None


def _line_length_km(geom: list[dict[str, Any]]) -> float:
    if len(geom) < 2:
        return 0.0
    total = 0.0
    for i in range(len(geom) - 1):
        lat1, lon1 = float(geom[i]["lat"]), float(geom[i]["lon"])
        lat2, lon2 = float(geom[i + 1]["lat"]), float(geom[i + 1]["lon"])
        dlat = (lat2 - lat1) * 111.132
        dlon = (lon2 - lon1) * 111.320 * math.cos(math.radians((lat1 + lat2) / 2.0))
        total += math.hypot(dlat, dlon)
    return total


def run_fetch_osm(db: Session, *, refresh: bool = False) -> dict[str, int]:
    districts = db.query(District).all()
    if not districts:
        raise RuntimeError("No districts found in DB. Run fetch_boundaries first.")

    # Reset OSM-derived tables idempotently
    db.execute(delete(Shelter))
    db.execute(delete(Resource))
    db.execute(delete(HabitationCell).where(HabitationCell.cell_type == "settlement"))

    now_iso = utc_now_iso()
    all_shelter_features: list[dict[str, Any]] = []
    all_river_features: list[dict[str, Any]] = []
    counts = {"shelters": 0, "resources": 0, "settlements": 0, "rivers": 0}

    for district in districts:
        poly = shape(district.geometry_json)
        buffered_poly = poly.buffer(0.02)
        data = _fetch_district_osm(district, refresh=refresh)
        elements = data.get("elements", [])

        shelters_local: list[Shelter] = []
        resources_local: list[Resource] = []
        settlements_local: list[HabitationCell] = []
        river_count = 0
        hospital_count = 0
        school_count = 0
        bridge_count = 0
        power_count = 0
        roads_km = 0.0

        seen_shelter_coords: set[tuple[str, str]] = set()
        seen_resource_coords: set[tuple[str, str, str]] = set()
        seen_settlements: set[str] = set()

        for el in elements:
            tags = el.get("tags") or {}
            el_type = el.get("type", "node")
            osm_id = f"{el_type}/{el.get('id')}"

            # Rivers
            if tags.get("waterway") in ("river", "canal") and isinstance(el.get("geometry"), list):
                pts = [[float(p["lon"]), float(p["lat"])] for p in el["geometry"] if "lat" in p and "lon" in p]
                if len(pts) >= 2:
                    line = LineString(pts)
                    if poly.intersects(line):
                        river_count += 1
                        all_river_features.append(
                            {
                                "type": "Feature",
                                "id": f"river-{osm_id}",
                                "properties": {
                                    "district": district.name,
                                    "name": tags.get("name") or "Unnamed Waterway",
                                    "waterway": tags.get("waterway"),
                                    "source": "OpenStreetMap / Overpass",
                                },
                                "geometry": mapping(line.simplify(0.0005)),
                            }
                        )
                continue

            # Major Roads & Bridges
            if tags.get("highway") and isinstance(el.get("geometry"), list):
                c = _element_center(el)
                if c and poly.contains(Point(c[1], c[0])):
                    roads_km += _line_length_km(el["geometry"])
                    if tags.get("bridge") == "yes":
                        bridge_count += 1
                continue

            # Power stations
            if tags.get("power") in ("substation", "plant"):
                c = _element_center(el)
                if c and poly.contains(Point(c[1], c[0])):
                    power_count += 1
                continue

            c = _element_center(el)
            if not c:
                continue
            lat, lng = c
            if not buffered_poly.contains(Point(lng, lat)):
                continue

            amenity = tags.get("amenity", "")
            place = tags.get("place", "")
            aeroway = tags.get("aeroway", "")
            waterway = tags.get("waterway", "")
            name = (tags.get("name") or "").strip()

            # Settlements (town/village/hamlet)
            if place in ("town", "village", "hamlet") and name:
                norm_name = name.lower()
                if norm_name not in seen_settlements:
                    seen_settlements.add(norm_name)
                    pop_tag = _parse_int_tag(tags.get("population"))
                    settlements_local.append(
                        HabitationCell(
                            id=f"osm-place-{district.id}-{el.get('id')}",
                            district_id=district.id,
                            district_name=district.name,
                            state=district.state,
                            name=name,
                            cell_type="settlement",
                            latitude=round(lat, 6),
                            longitude=round(lng, 6),
                            population=pop_tag,
                            households=round(pop_tag / 4.2) if pop_tag else None,
                            source="OpenStreetMap (place=town/village/hamlet)",
                            data_timestamp=now_iso,
                        )
                    )
                continue

            # Shelters (schools, colleges, community centres, designated shelters)
            is_shelter_candidate = (
                amenity in ("school", "college", "community_centre", "shelter", "townhall")
                or tags.get("social_facility") == "shelter"
                or tags.get("emergency") == "assembly_point"
            )
            if is_shelter_candidate:
                if amenity in ("school", "college"):
                    school_count += 1
                coord_key = (f"{lat:.4f}", f"{lng:.4f}")
                if coord_key in seen_shelter_coords:
                    continue
                seen_shelter_coords.add(coord_key)
                if not name:
                    name = (
                        tags.get("name:en")
                        or tags.get("description")
                        or (
                            f"{district.name} Relief Shelter #{el.get('id')}"
                            if amenity in ("shelter", "social_facility")
                            else (
                                f"{district.name} Govt School ({lat:.3f}, {lng:.3f})"
                                if amenity in ("school", "college")
                                else f"{district.name} Community Hall"
                            )
                        )
                    )

                footprint_sqm = _element_footprint_sqm(el)
                explicit_cap = _parse_int_tag(tags.get("capacity"))
                if explicit_cap is not None:
                    capacity = explicit_cap
                    cap_estimated = False
                elif footprint_sqm is not None and footprint_sqm >= 40.0:
                    capacity = max(30, int(round(footprint_sqm / 3.5)))
                    cap_estimated = True
                else:
                    # Point-only building in OSM without polygon footprint
                    capacity = 180 if amenity in ("college", "townhall", "community_centre") else 120
                    cap_estimated = True

                s_type = (
                    "school"
                    if amenity in ("school", "college")
                    else "community_hall"
                    if amenity in ("community_centre", "townhall")
                    else "flood_shelter"
                    if "flood" in district.primary_hazards_json
                    else "relief_camp"
                )
                facilities = ["water"]
                if tags.get("wheelchair") == "yes":
                    facilities.append("wheelchair_access")
                if amenity in ("college", "townhall", "community_centre"):
                    facilities.extend(["power", "sanitation"])

                phone = tags.get("phone") or tags.get("contact:phone") or None
                sh = Shelter(
                    id=f"osm-sh-{district.id}-{el.get('id')}",
                    name=name,
                    type=s_type,
                    district=district.name,
                    state=district.state,
                    latitude=round(lat, 6),
                    longitude=round(lng, 6),
                    footprint_sqm=footprint_sqm,
                    capacity=capacity,
                    capacity_is_estimated=cap_estimated,
                    current_occupancy=0,
                    is_safe_from_json=list(set(["flood", "landslide", "cyclone", "heatwave"])),
                    accessible_by_json=["land"],
                    facilities_json=facilities,
                    contact_phone=phone,
                    status="open",
                    source="OpenStreetMap / Overpass",
                    osm_id=osm_id,
                    data_timestamp=now_iso,
                )
                shelters_local.append(sh)
                continue

            # Response Resources (hospitals, police/fire, helipads, docks/ferries)
            res_type: str | None = None
            res_cap: int | None = None
            if amenity in ("hospital", "clinic"):
                hospital_count += 1
                res_type = "hospital_bed"
                res_cap = _parse_int_tag(tags.get("beds")) or (30 if amenity == "hospital" else 8)
            elif amenity == "fire_station":
                res_type = "fire_truck"
            elif amenity == "police":
                res_type = "sdrf_team"
            elif aeroway in ("helipad", "heliport", "aerodrome"):
                res_type = "helicopter"
            elif waterway in ("dock", "boatyard", "ferry_terminal") or amenity == "ferry_terminal":
                res_type = "rescue_boat"

            if res_type:
                r_key = (res_type, f"{lat:.4f}", f"{lng:.4f}")
                if r_key in seen_resource_coords:
                    continue
                seen_resource_coords.add(r_key)
                resources_local.append(
                    Resource(
                        id=f"osm-res-{district.id}-{el.get('id')}",
                        type=res_type,
                        name=name or f"{district.name} {res_type.replace('_', ' ').title()}",
                        district=district.name,
                        state=district.state,
                        latitude=round(lat, 6),
                        longitude=round(lng, 6),
                        available=True,
                        assigned_zone_id=None,
                        capacity=res_cap,
                        source="OpenStreetMap / Overpass",
                        osm_id=osm_id,
                        data_timestamp=now_iso,
                    )
                )

        # Keep top 80 shelters (preferring those with real footprint_sqm), top 60 resources, top 60 settlements
        shelters_local.sort(key=lambda s: (s.footprint_sqm or 0.0, s.capacity), reverse=True)
        shelters_keep = shelters_local[:80]
        resources_keep = resources_local[:60]
        settlements_local.sort(key=lambda h: (h.population or 0), reverse=True)
        settlements_keep = settlements_local[:60]

        for sh in shelters_keep:
            db.add(sh)
            all_shelter_features.append(
                {
                    "type": "Feature",
                    "id": sh.id,
                    "properties": {
                        "id": sh.id,
                        "name": sh.name,
                        "type": sh.type,
                        "district": sh.district,
                        "state": sh.state,
                        "capacity": sh.capacity,
                        "capacityIsEstimated": sh.capacity_is_estimated,
                        "footprintSqm": sh.footprint_sqm,
                        "source": sh.source,
                    },
                    "geometry": {"type": "Point", "coordinates": [sh.longitude, sh.latitude]},
                }
            )
        for rs in resources_keep:
            db.add(rs)
        for st in settlements_keep:
            db.add(st)

        district.infrastructure_json = {
            "hospitals": hospital_count,
            "schools": school_count,
            "bridges": bridge_count,
            "powerStations": power_count,
            "roadsKm": round(roads_km, 1),
            "source": "OpenStreetMap / Overpass (major highways trunk/primary/secondary + tagged bridges/facilities)",
        }

        counts["shelters"] += len(shelters_keep)
        counts["resources"] += len(resources_keep)
        counts["settlements"] += len(settlements_keep)
        counts["rivers"] += river_count

    db.commit()
    write_geojson(
        PROCESSED_DATA_DIR / "shelters_focus.geojson",
        all_shelter_features,
        metadata={"source": "OpenStreetMap / Overpass (capacity ~3.5 m2/person where missing)", "generatedAt": now_iso},
    )
    write_geojson(
        PROCESSED_DATA_DIR / "rivers_focus.geojson",
        all_river_features,
        metadata={"source": "OpenStreetMap / Overpass waterways", "generatedAt": now_iso},
    )
    upsert_data_source(
        db,
        source_id="osm-overpass",
        name="OpenStreetMap Infrastructure, Shelters & Waterways",
        category="live",
        source_org="OpenStreetMap Contributors (Overpass API)",
        source_url="https://overpass-api.de/",
        licence="ODbL",
        status="active",
        record_count=counts["shelters"] + counts["resources"] + counts["settlements"],
        coverage_notes=(
            f"Fetched {counts['shelters']} shelters, {counts['resources']} resources, "
            f"{counts['settlements']} named settlements, and {counts['rivers']} river segments. "
            "Shelter capacities without OSM capacity tags are estimated at 3.5 m²/person."
        ),
        is_live=True,
        is_estimated=True,
        last_updated=now_iso,
    )
    return counts


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        res = run_fetch_osm(session)
        print("OSM extraction complete:", json.dumps(res))
