import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from shapely.geometry import Point, shape
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR, RAW_DATA_DIR
from app.db import Base, SessionLocal, engine
from app.models import DisasterEvent, District
from pipeline.constants import (
    DISTRICT_BY_NAME_LOWER,
    NASA_COOLR_POINTS_URL,
    NASA_COOLR_REPORTS_URL,
)
from pipeline.http_utils import (
    read_csv_universal,
    upsert_data_source,
    utc_now_iso,
    write_geojson,
)


def _ms_or_str_to_date(val: Any) -> str | None:
    if val is None:
        return None
    if isinstance(val, (int, float)) and val > 100000:
        dt = datetime.fromtimestamp(val / 1000.0, tz=timezone.utc)
        return dt.strftime("%Y-%m-%d")
    s = str(val).strip()
    if not s or s.lower() in ("null", "none", "nan"):
        return None
    return s[:10]


def _severity_from_size(size_str: str | None, fatalities: Any) -> str:
    fat = 0
    try:
        fat = int(float(fatalities)) if fatalities is not None else 0
    except (ValueError, TypeError):
        fat = 0
    s = (size_str or "").lower()
    if fat >= 5 or any(w in s for w in ("catastrophic", "very_large", "large")):
        return "high"
    if fat >= 1 or "medium" in s:
        return "moderate"
    return "low" if "small" in s else "moderate"


def _fetch_coolr_district_geojson(
    url: str,
    district: District,
    cache_path: Path,
    *,
    refresh: bool = False,
) -> dict[str, Any]:
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    if cache_path.exists() and cache_path.stat().st_size > 0 and not refresh:
        return json.loads(cache_path.read_text(encoding="utf-8"))

    min_lng, min_lat, max_lng, max_lat = district.bbox_json
    params = {
        "geometry": f"{min_lng:.4f},{min_lat:.4f},{max_lng:.4f},{max_lat:.4f}",
        "geometryType": "esriGeometryEnvelope",
        "inSR": "4326",
        "spatialRel": "esriSpatialRelIntersects",
        "outFields": "objectid,event_id,event_date,event_title,landslide_category,landslide_trigger,landslide_size,fatality_count,injury_count,location_accuracy,location_description,source_link",
        "returnGeometry": "true",
        "f": "geojson",
        "resultRecordCount": 500,
    }
    for attempt in range(3):
        try:
            with httpx.Client(
                follow_redirects=True,
                timeout=35.0,
                headers={"User-Agent": "SURAKSHA-Backend/1.0"},
            ) as client:
                resp = client.get(url, params=params)
                resp.raise_for_status()
                data = resp.json()
                cache_path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                return data
        except Exception:
            if attempt == 2:
                return {"type": "FeatureCollection", "features": []}
    return {"type": "FeatureCollection", "features": []}


def _ingest_manual_csvs(
    raw_dir: Path,
    district_polys: dict[str, Any],
    district_by_id: dict[str, District],
    now_iso: str,
) -> list[DisasterEvent]:
    """Read any user-supplied CSVs (e.g. NASA GLC export or GSI Bhukosh CSV) in backend/data/raw/landslides/."""
    manual_events: list[DisasterEvent] = []
    for csv_path in sorted(raw_dir.glob("*.csv")):
        rows = read_csv_universal(csv_path)
        for idx, row in enumerate(rows):
            try:
                lat = float(row.get("latitude") or row.get("Latitude") or row.get("lat") or "")
                lng = float(row.get("longitude") or row.get("Longitude") or row.get("lon") or "")
            except ValueError:
                continue
            pt = Point(lng, lat)
            matched_district = None
            for did, poly in district_polys.items():
                if poly.contains(pt):
                    matched_district = district_by_id[did]
                    break
            if matched_district is None:
                continue
            ev_id = f"manual-ls-{csv_path.stem}-{idx}"
            manual_events.append(
                DisasterEvent(
                    id=ev_id,
                    district=matched_district.name,
                    state=matched_district.state,
                    disaster_type="landslide",
                    event_date=_ms_or_str_to_date(row.get("event_date") or row.get("date")),
                    latitude=round(lat, 6),
                    longitude=round(lng, 6),
                    severity=_severity_from_size(row.get("landslide_size"), row.get("fatality_count")),
                    rainfall_mm=None,
                    affected_area=None,
                    source=f"Local Catalog ({csv_path.name})",
                    source_url="https://bhukosh.gsi.gov.in/",
                    data_timestamp=now_iso,
                    confidence="high",
                    metadata_json={
                        "title": row.get("event_title") or row.get("location_description") or None,
                        "trigger": row.get("landslide_trigger") or None,
                        "category": row.get("landslide_category") or None,
                    },
                )
            )
    return manual_events


def run_fetch_landslides(db: Session, *, refresh: bool = False) -> list[DisasterEvent]:
    districts = db.query(District).all()
    if not districts:
        raise RuntimeError("No districts found in DB. Run fetch_boundaries first.")

    district_polys = {d.id: shape(d.geometry_json) for d in districts}
    district_by_id = {d.id: d for d in districts}

    raw_dir = RAW_DATA_DIR / "landslides"

    db.execute(
        delete(DisasterEvent).where(
            DisasterEvent.disaster_type == "landslide",
            DisasterEvent.source.like("NASA COOLR%"),
        )
    )

    now_iso = utc_now_iso()
    saved: list[DisasterEvent] = []
    geojson_features: list[dict[str, Any]] = []
    seen_coords: set[tuple[str, str, str]] = set()

    for district in districts:
        ev_fc = _fetch_coolr_district_geojson(
            NASA_COOLR_POINTS_URL,
            district,
            raw_dir / f"coolr_events_{district.id}.geojson",
            refresh=refresh,
        )
        rep_fc = _fetch_coolr_district_geojson(
            NASA_COOLR_REPORTS_URL,
            district,
            raw_dir / f"coolr_reports_{district.id}.geojson",
            refresh=refresh,
        )
        datasets = [
            ("NASA COOLR Global Landslide Catalog", NASA_COOLR_POINTS_URL, ev_fc.get("features", [])),
            ("NASA COOLR Landslide Reporter", NASA_COOLR_REPORTS_URL, rep_fc.get("features", [])),
        ]

        for source_label, source_url, features in datasets:
            for feat in features:
                geom = feat.get("geometry") or {}
                coords = geom.get("coordinates") or []
                if len(coords) < 2:
                    continue
                lng, lat = float(coords[0]), float(coords[1])
                props = feat.get("properties") or {}

                pt = Point(lng, lat)
                if not district_polys[district.id].contains(pt):
                    continue

                ev_date = _ms_or_str_to_date(props.get("event_date"))
                dedup_key = (f"{lat:.4f}", f"{lng:.4f}", ev_date or "")
                if dedup_key in seen_coords:
                    continue
                seen_coords.add(dedup_key)

                raw_id = props.get("event_id") or props.get("objectid") or feat.get("id") or len(saved)
                ev_id = f"coolr-{district.id}-{raw_id}"
                sev = _severity_from_size(props.get("landslide_size"), props.get("fatality_count"))
                conf = "high" if props.get("location_accuracy") in ("exact", "1km", "5km") else "medium"

                ev = DisasterEvent(
                    id=ev_id,
                    district=district.name,
                    state=district.state,
                    disaster_type="landslide",
                    event_date=ev_date,
                    latitude=round(lat, 6),
                    longitude=round(lng, 6),
                    severity=sev,
                    rainfall_mm=None,
                    affected_area=None,
                    source=source_label,
                    source_url=source_url,
                    data_timestamp=now_iso,
                    confidence=conf,
                    metadata_json={
                        "title": props.get("event_title"),
                        "category": props.get("landslide_category"),
                        "trigger": props.get("landslide_trigger"),
                        "size": props.get("landslide_size"),
                        "fatalities": props.get("fatality_count"),
                        "injuries": props.get("injury_count"),
                        "locationAccuracy": props.get("location_accuracy"),
                        "sourceLink": props.get("source_link"),
                    },
                )
                db.add(ev)
                saved.append(ev)
                geojson_features.append(
                    {
                        "type": "Feature",
                        "id": ev_id,
                        "properties": {
                            "id": ev_id,
                            "district": district.name,
                            "state": district.state,
                            "disaster_type": "landslide",
                            "event_date": ev_date,
                            "severity": sev,
                            "source": source_label,
                            "trigger": props.get("landslide_trigger"),
                            "title": props.get("event_title"),
                        },
                        "geometry": {"type": "Point", "coordinates": [round(lng, 6), round(lat, 6)]},
                    }
                )

    manual_events = _ingest_manual_csvs(raw_dir, district_polys, district_by_id, now_iso)
    for ev in manual_events:
        db.merge(ev)
        saved.append(ev)

    db.commit()
    write_geojson(
        PROCESSED_DATA_DIR / "landslides_focus.geojson",
        geojson_features,
        metadata={
            "source": "NASA COOLR FeatureServer (Events + Reports) clipped to 4 focus districts",
            "totalEvents": len(saved),
            "generatedAt": now_iso,
        },
    )
    upsert_data_source(
        db,
        source_id="nasa-coolr",
        name="NASA COOLR / Global Landslide Catalog",
        category="historical",
        source_org="NASA Goddard Space Flight Center",
        source_url="https://gpm.nasa.gov/landslides/data.html",
        licence="Public Domain (NASA Open Data)",
        status="active",
        record_count=len(saved),
        coverage_notes=(
            f"Clipped {len(saved)} landslide events across the 4 focus districts. "
            "Note: GSI Bhukosh & NRSC Landslide Atlas 2023 (Rudraprayag #1, Wayanad #13) require manual portal download."
        ),
        is_live=False,
        is_estimated=False,
        last_updated=now_iso,
    )
    return saved


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        rows = run_fetch_landslides(session)
        by_dist: dict[str, int] = {}
        for r in rows:
            by_dist[r.district] = by_dist.get(r.district, 0) + 1
        print(f"Saved {len(rows)} landslide events:", json.dumps(by_dist))
