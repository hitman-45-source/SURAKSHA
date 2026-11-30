from pathlib import Path
from typing import Any

import shapefile
from shapely.geometry import mapping, shape
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR, RAW_DATA_DIR
from app.db import Base, SessionLocal, engine
from app.models import District
from pipeline.constants import DATAMEET_BASE, DISTRICT_BY_NAME_LOWER, FOCUS_DISTRICTS
from pipeline.http_utils import (
    approx_polygon_area_sq_km,
    download_file,
    upsert_data_source,
    utc_now_iso,
    write_geojson,
)

SHP_EXTS = ("shp", "dbf", "shx", "prj", "cpg")


def _extract_focus_from_shapefile(shp_path: Path) -> list[dict[str, Any]]:
    reader = shapefile.Reader(str(shp_path), encoding="utf-8", encodingErrors="replace")
    field_names = [f[0] for f in reader.fields[1:]]

    matched: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for shape_rec in reader.iterShapeRecords():
        rec = dict(zip(field_names, shape_rec.record))
        dist_raw = str(rec.get("DISTRICT") or rec.get("Dist_Name") or rec.get("district") or "").strip()
        state_raw = str(rec.get("ST_NM") or rec.get("STATE") or rec.get("state") or "").strip()

        spec = DISTRICT_BY_NAME_LOWER.get(dist_raw.lower())
        if not spec:
            continue
        # Ensure state matches (case-insensitive substring to avoid cross-state homonyms)
        if spec.state.lower() not in state_raw.lower() and state_raw.lower() not in spec.state.lower():
            # Allow Uttaranchal historical Census 2011 label for Uttarakhand
            if not (spec.state == "Uttarakhand" and "uttaranchal" in state_raw.lower()):
                continue

        geom = shape(shape_rec.shape.__geo_interface__)
        if not geom.is_valid:
            geom = geom.buffer(0)

        matched.append(
            {
                "spec": spec,
                "record": rec,
                "geom": geom,
                "census_code": str(rec.get("censuscode") or rec.get("DT_CEN_CD") or "").strip() or None,
            }
        )
        seen_ids.add(spec.id)

    missing = [d.name for d in FOCUS_DISTRICTS if d.id not in seen_ids]
    if missing:
        raise RuntimeError(f"Missing focus districts in DataMeet shapefile: {missing}")

    return matched


def run_fetch_boundaries(db: Session, *, refresh: bool = False) -> list[District]:
    raw_dir = RAW_DATA_DIR / "datameet"
    for ext in SHP_EXTS:
        url = f"{DATAMEET_BASE}/2011_Dist.{ext}"
        try:
            download_file(url, raw_dir / f"2011_Dist.{ext}", refresh=refresh, timeout=60.0)
        except Exception:
            if ext in ("shp", "dbf", "shx"):
                raise

    items = _extract_focus_from_shapefile(raw_dir / "2011_Dist.shp")
    now_iso = utc_now_iso()
    geojson_features: list[dict[str, Any]] = []
    saved: list[District] = []

    for item in items:
        spec = item["spec"]
        full_geom = item["geom"]
        simplified_geom = full_geom.simplify(0.001, preserve_topology=True)
        geom_dict = mapping(simplified_geom)
        bounds = full_geom.bounds  # (minx, miny, maxx, maxy)
        centroid = full_geom.centroid
        area_sq_km = approx_polygon_area_sq_km(mapping(full_geom))

        district = db.get(District, spec.id)
        if not district:
            district = District(id=spec.id, name=spec.name, state=spec.state, region=spec.region, centroid_lat=centroid.y, centroid_lng=centroid.x, geometry_json=geom_dict)
            db.add(district)

        district.name = spec.name
        district.state = spec.state
        district.region = spec.region
        district.census_code = item["census_code"]
        district.area_sq_km = area_sq_km
        district.centroid_lat = round(float(centroid.y), 6)
        district.centroid_lng = round(float(centroid.x), 6)
        district.bbox_json = [round(float(b), 6) for b in bounds]
        district.geometry_json = geom_dict
        district.primary_hazards_json = list(spec.primary_hazards)
        district.data_timestamp = now_iso
        district.metadata_json = {
            "stateCode": spec.state_code,
            "landslideAtlasRank": spec.landslide_atlas_rank,
            "hazardProfileNotes": spec.hazard_profile_notes,
            "seasonalMonths": list(spec.seasonal_months),
            "floodThreshold24hMm": spec.flood_threshold_24h_mm,
            "floodThreshold72hMm": spec.flood_threshold_72h_mm,
            "boundarySource": "DataMeet Census 2011 Shapefile (2011_Dist.shp)",
        }
        saved.append(district)

        geojson_features.append(
            {
                "type": "Feature",
                "id": spec.id,
                "properties": {
                    "id": spec.id,
                    "name": spec.name,
                    "state": spec.state,
                    "region": spec.region,
                    "stateCode": spec.state_code,
                    "censusCode": item["census_code"],
                    "areaSqKm": area_sq_km,
                    "primaryHazards": list(spec.primary_hazards),
                    "landslideAtlasRank": spec.landslide_atlas_rank,
                },
                "geometry": geom_dict,
            }
        )

    db.commit()
    write_geojson(
        PROCESSED_DATA_DIR / "districts_focus.geojson",
        geojson_features,
        metadata={
            "source": "DataMeet India Maps (Census 2011 District Boundaries)",
            "url": f"{DATAMEET_BASE}/2011_Dist.shp",
            "generatedAt": now_iso,
        },
    )
    upsert_data_source(
        db,
        source_id="datameet-boundaries",
        name="India District Boundaries (Census 2011)",
        category="boundary",
        source_org="DataMeet Community Maps",
        source_url="https://github.com/datameet/maps/tree/master/Districts/Census_2011",
        licence="CC BY 2.5 India / ODbL",
        status="active",
        record_count=len(saved),
        coverage_notes="Exact polygons clipped for Kodagu (KA), Kolhapur (MH), Wayanad (KL), Rudraprayag (UK).",
        is_live=False,
        is_estimated=False,
        last_updated=now_iso,
    )
    return saved


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        rows = run_fetch_boundaries(session)
        for d in rows:
            print(f"District {d.id}: {d.name}, {d.state} | area={d.area_sq_km} km2 | center=({d.centroid_lat}, {d.centroid_lng})")
