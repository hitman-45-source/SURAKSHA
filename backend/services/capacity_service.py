from typing import Any

from sqlalchemy.orm import Session

from app.models import District, HabitationCell, Shelter
from pipeline.http_utils import haversine_km
from services.routing_service import MODE_CONFIG, compute_route_to_shelter

MAX_LAND_KM = 50.0
MAX_WATER_KM = 80.0
MAX_AIR_KM = 80.0


def run_shelter_allocation(db: Session, zone_ids: list[str] | None = None) -> list[dict[str, Any]]:
    """
    Greedy <=90% capacity allocation using real OSM shelters & WorldPop/OSM habitation cells.
    - Excludes shelters closed, full, or already > 90% capacity.
    - Prioritizes highest-risk habitations first.
    - Keeps allocations inside same state/district and within mode range limits.
    - Never exceeds 90% capacity; overflow goes to next nearest safe shelter.
    """
    districts_q = db.query(District)
    if zone_ids:
        districts_q = districts_q.filter(District.id.in_(zone_ids))
    districts = districts_q.all()
    if not districts:
        return []

    district_ids = [d.id for d in districts]
    district_by_id = {d.id: d for d in districts}

    cells = (
        db.query(HabitationCell)
        .filter(HabitationCell.district_id.in_(district_ids))
        .all()
    )
    cells.sort(key=lambda c: (c.risk_score or 0.0, c.population or 0), reverse=True)
    # Limit to top 12 highest-risk habitations per district for fast OSRM route resolution
    selected_cells: list[HabitationCell] = []
    per_dist_count: dict[str, int] = {}
    for c in cells:
        if (c.population or 0) <= 0:
            continue
        cnt = per_dist_count.get(c.district_id, 0)
        if cnt < 10:
            selected_cells.append(c)
            per_dist_count[c.district_id] = cnt + 1

    shelters = db.query(Shelter).filter(Shelter.status != "closed", Shelter.status != "full").all()
    shelter_pool: list[dict[str, Any]] = []
    for sh in shelters:
        ratio = sh.current_occupancy / max(1, sh.capacity)
        if ratio > 0.9:
            continue
        max_safe = int(sh.capacity * 0.9)
        rem = max(0, max_safe - sh.current_occupancy)
        if rem > 0:
            shelter_pool.append({"shelter": sh, "remaining_safe": rem})

    allocations: list[dict[str, Any]] = []

    for cell in selected_cells:
        d = district_by_id.get(cell.district_id)
        if not d:
            continue
        pop = cell.population or 0
        if pop <= 0:
            continue

        # Candidate shelters in same state/district within range
        candidates: list[tuple[float, str, dict[str, Any]]] = []
        for entry in shelter_pool:
            sh: Shelter = entry["shelter"]
            if entry["remaining_safe"] <= 0:
                continue
            if sh.state != d.state:
                continue
            dist_km = haversine_km(cell.latitude, cell.longitude, sh.latitude, sh.longitude)
            if "land" in (sh.accessible_by_json or ["land"]) and dist_km <= MAX_LAND_KM:
                candidates.append((dist_km, "land", entry))
            elif "water" in (sh.accessible_by_json or []) and dist_km <= MAX_WATER_KM:
                candidates.append((dist_km, "water", entry))
            elif "air" in (sh.accessible_by_json or []) and dist_km <= MAX_AIR_KM:
                candidates.append((dist_km, "air", entry))

        candidates.sort(key=lambda item: item[0])
        if not candidates:
            continue

        # Prefer keeping group whole in nearest shelter with enough safe headroom
        whole = next((c for c in candidates if c[2]["remaining_safe"] >= pop), None)
        if whole:
            dist_km, mode, entry = whole
            sh = entry["shelter"]
            route_info = compute_route_to_shelter(
                db, cell.latitude, cell.longitude, sh, requested_mode=mode, people=pop, fast_mode=True
            )
            allocations.append(
                {
                    "groupId": f"{cell.id}-G1",
                    "habitationId": cell.id,
                    "habitationName": cell.name,
                    "zoneId": cell.district_id,
                    "people": pop,
                    "vulnerableFirst": False,
                    "vulnerableCount": None,
                    "shelterId": sh.id,
                    "shelterName": sh.name,
                    "distanceKm": route_info["distanceKm"],
                    "mode": mode,
                    "etaMinutes": route_info["etaMinutes"],
                    "routePath": route_info["path"],
                }
            )
            entry["remaining_safe"] -= pop
            continue

        # Overflow split across multiple nearest shelters <= 90%
        rem_people = pop
        group_num = 1
        for dist_km, mode, entry in candidates:
            if rem_people <= 0:
                break
            take = min(rem_people, entry["remaining_safe"])
            if take <= 0:
                continue
            sh = entry["shelter"]
            speed = MODE_CONFIG[mode]["speed_kmph"]
            allocations.append(
                {
                    "groupId": f"{cell.id}-G{group_num}",
                    "habitationId": cell.id,
                    "habitationName": cell.name,
                    "zoneId": cell.district_id,
                    "people": take,
                    "vulnerableFirst": False,
                    "vulnerableCount": None,
                    "shelterId": sh.id,
                    "shelterName": sh.name,
                    "distanceKm": round(dist_km, 2),
                    "mode": mode,
                    "etaMinutes": max(8, int(round((dist_km / speed) * 60 + 10))),
                    "routePath": [[cell.latitude, cell.longitude], [sh.latitude, sh.longitude]],
                }
            )
            entry["remaining_safe"] -= take
            rem_people -= take
            group_num += 1

    return allocations
