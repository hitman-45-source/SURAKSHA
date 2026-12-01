import json
import re
from pathlib import Path
from typing import Any

from shapely.geometry import Point, shape
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR, RAW_DATA_DIR
from app.db import Base, SessionLocal, engine
from app.models import DisasterEvent, District
from pipeline.constants import DISTRICT_BY_NAME_LOWER, ZENODO_IFI_DFSI_URL, ZENODO_IFI_V3_URL
from pipeline.http_utils import (
    download_file,
    read_csv_universal,
    upsert_data_source,
    utc_now_iso,
    write_geojson,
)


def _to_float(val: str | None) -> float | None:
    if not val:
        return None
    cleaned = val.strip()
    if cleaned in ("", "NA", "NaN", "nan", "null", "None", "-"):
        return None
    try:
        num = float(cleaned)
        return num if num == num else None
    except ValueError:
        return None


def _normalize_date(raw: str | None) -> str | None:
    if not raw:
        return None
    s = raw.strip()
    if not s or s.upper() in ("NA", "NAN", "NULL", "NONE"):
        return None
    # Handle DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD, etc.
    m = re.match(r"^(\d{4})[-/](\d{1,2})[-/](\d{1,2})", s)
    if m:
        return f"{int(m.group(1)):04d}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    m = re.match(r"^(\d{1,2})[-/](\d{1,2})[-/](\d{4})", s)
    if m:
        return f"{int(m.group(3)):04d}-{int(m.group(2)):02d}-{int(m.group(1)):02d}"
    return s[:10]


def _pick(row: dict[str, str], *keys: str) -> str:
    lower_map = {k.lower(): v for k, v in row.items()}
    for k in keys:
        if k in row and row[k]:
            return row[k]
        lk = k.lower()
        if lk in lower_map and lower_map[lk]:
            return lower_map[lk]
    return ""


def _parse_severity(human_fatalities: float | None, affected_area: float | None, severity_raw: str) -> str:
    if severity_raw:
        low = severity_raw.lower()
        if any(w in low for w in ("catastrophic", "extreme", "severe", "critical", "very high")):
            return "high"
        if any(w in low for w in ("moderate", "medium")):
            return "moderate"
        if "low" in low or "minor" in low:
            return "low"
    if (human_fatalities is not None and human_fatalities >= 10) or (affected_area is not None and affected_area >= 100):
        return "high"
    if (human_fatalities is not None and human_fatalities >= 1) or (affected_area is not None and affected_area >= 10):
        return "moderate"
    return "moderate"


def run_fetch_floods(db: Session, *, refresh: bool = False) -> list[DisasterEvent]:
    districts = db.query(District).all()
    if not districts:
        raise RuntimeError("No districts found in DB. Run fetch_boundaries first.")

    district_polys = {d.id: shape(d.geometry_json) for d in districts}
    district_by_id = {d.id: d for d in districts}

    raw_dir = RAW_DATA_DIR / "floods"
    ifi_path = download_file(
        ZENODO_IFI_V3_URL,
        raw_dir / "India_Flood_Inventory_v3.csv",
        refresh=refresh,
        timeout=120.0,
    )
    dfsi_path = download_file(
        ZENODO_IFI_DFSI_URL,
        raw_dir / "DFSI.csv",
        refresh=refresh,
        timeout=120.0,
    )

    ifi_rows = read_csv_universal(ifi_path)
    dfsi_rows = read_csv_universal(dfsi_path)

    # Index DFSI summary per focus district if present
    dfsi_by_district: dict[str, list[dict[str, str]]] = {}
    for row in dfsi_rows:
        dist_str = _pick(row, "District", "Dist_Name", "district", "Districts")
        for spec_name, spec in DISTRICT_BY_NAME_LOWER.items():
            if spec_name in dist_str.lower():
                dfsi_by_district.setdefault(spec.id, []).append(row)

    for d in districts:
        if d.id in dfsi_by_district:
            meta = dict(d.metadata_json or {})
            meta["dfsiRecords"] = dfsi_by_district[d.id][:5]
            d.metadata_json = meta

    # Clear prior IITD flood rows so re-runs stay idempotent
    db.execute(
        delete(DisasterEvent).where(
            DisasterEvent.disaster_type == "flood",
            DisasterEvent.source.like("IIT Delhi India Flood Inventory%"),
        )
    )

    now_iso = utc_now_iso()
    events: list[DisasterEvent] = []
    geojson_features: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for idx, row in enumerate(ifi_rows):
        lat = _to_float(_pick(row, "Latitude", "Lat", "lat", "latitude"))
        lng = _to_float(_pick(row, "Longitude", "Lon", "Long", "lng", "longitude"))
        dist_field = _pick(row, "Districts", "District", "Dist_Name", "district")
        state_field = _pick(row, "State", "States", "ST_NM", "state")

        matched_district: District | None = None

        # 1. Spatial clip first (highest precision)
        if lat is not None and lng is not None and -90 <= lat <= 90 and -180 <= lng <= 180:
            pt = Point(lng, lat)
            for did, poly in district_polys.items():
                if poly.contains(pt):
                    matched_district = district_by_id[did]
                    break

        # 2. Fallback: match district name, aliases, or LGD codes (NEVER fabricate coordinates)
        if matched_district is None:
            dist_low = dist_field.lower() if dist_field else ""
            state_low = state_field.lower() if state_field else ""
            lgd_str = _pick(row, "District_LGD_Codes", "LGD", "LGD_Code")
            lgd_codes = [c.strip() for c in lgd_str.split(",") if c.strip()]

            if ("rudra prayag" in dist_low or "rudraprayag" in dist_low or "54" in lgd_codes) and (
                not state_low or any(st in state_low for st in ("uttar", "uk"))
            ):
                matched_district = district_by_id.get("uk-rudraprayag")
            elif ("kodagu" in dist_low or "coorg" in dist_low) and (
                not state_low or any(st in state_low for st in ("karn", "ka"))
            ):
                matched_district = district_by_id.get("ka-kodagu")
            elif "kolhapur" in dist_low and (
                not state_low or any(st in state_low for st in ("maha", "mh"))
            ):
                matched_district = district_by_id.get("mh-kolhapur")
            elif ("wayanad" in dist_low or "wynad" in dist_low) and (
                not state_low or any(st in state_low for st in ("kera", "kl"))
            ):
                matched_district = district_by_id.get("kl-wayanad")
            elif dist_field:
                for spec_name, spec in DISTRICT_BY_NAME_LOWER.items():
                    if re.search(rf"\b{re.escape(spec_name)}\b", dist_low):
                        if not state_field or spec.state.lower() in state_low:
                            matched_district = district_by_id.get(spec.id)
                            break

        if matched_district is None:
            continue

        start_date = _normalize_date(_pick(row, "Start Date", "Start_Date", "Date", "Event Date"))
        end_date = _normalize_date(_pick(row, "End Date", "End_Date"))
        ue_id = _pick(row, "UEI", "Event_ID", "ID", "S.No") or f"row-{idx}"
        event_id = f"ifi-{matched_district.id}-{ue_id}-{idx}"
        if event_id in seen_ids:
            continue
        seen_ids.add(event_id)

        fatalities = _to_float(_pick(row, "Human fatality", "Human_fatality", "Fatalities", "Deaths"))
        injured = _to_float(_pick(row, "Human injured", "Human_injured", "Injured"))
        displaced = _to_float(_pick(row, "Human Displaced", "Human_displaced", "Displaced"))
        area_val = _to_float(_pick(row, "Area_Affected", "Affected Area", "Area"))
        rainfall_val = _to_float(_pick(row, "Rainfall_mm", "Rainfall", "Rain_mm"))
        severity_raw = _pick(row, "Severity", "Main Cause", "Cause")
        main_cause = _pick(row, "Main Cause", "Cause", "Flood Type", "Type")
        sev = _parse_severity(fatalities, area_val, severity_raw)

        meta = {
            "uei": _pick(row, "UEI"),
            "endDate": end_date,
            "durationDays": _to_float(_pick(row, "Duration(Days)", "Duration")),
            "mainCause": main_cause or None,
            "humanFatality": fatalities,
            "humanInjured": injured,
            "humanDisplaced": displaced,
            "rawDistrictText": dist_field or None,
            "hasCoordinates": lat is not None and lng is not None,
        }

        ev = DisasterEvent(
            id=event_id,
            district=matched_district.name,
            state=matched_district.state,
            disaster_type="flood",
            event_date=start_date,
            latitude=round(lat, 6) if lat is not None else None,
            longitude=round(lng, 6) if lng is not None else None,
            severity=sev,
            rainfall_mm=rainfall_val,
            affected_area=area_val,
            source="IIT Delhi India Flood Inventory v3 (IMD 1967–2023)",
            source_url="https://zenodo.org/records/16994648",
            data_timestamp=now_iso,
            confidence="high" if (lat is not None and lng is not None) else "medium",
            metadata_json=meta,
        )
        db.add(ev)
        events.append(ev)

        if lat is not None and lng is not None:
            geojson_features.append(
                {
                    "type": "Feature",
                    "id": event_id,
                    "properties": {
                        "id": event_id,
                        "district": matched_district.name,
                        "state": matched_district.state,
                        "disaster_type": "flood",
                        "event_date": start_date,
                        "severity": sev,
                        "rainfall_mm": rainfall_val,
                        "affected_area": area_val,
                        "source": ev.source,
                        "mainCause": main_cause or None,
                    },
                    "geometry": {"type": "Point", "coordinates": [round(lng, 6), round(lat, 6)]},
                }
            )

    db.commit()
    write_geojson(
        PROCESSED_DATA_DIR / "floods_focus.geojson",
        geojson_features,
        metadata={
            "source": "IIT Delhi India Flood Inventory v3 (Zenodo 16994648)",
            "totalDistrictEvents": len(events),
            "geolocatedFeatures": len(geojson_features),
            "generatedAt": now_iso,
        },
    )
    upsert_data_source(
        db,
        source_id="iitd-ifi-v3",
        name="India Flood Inventory v3 & DFSI (1967–2023)",
        category="historical",
        source_org="HydroSense Lab, IIT Delhi (IMD-sourced)",
        source_url="https://zenodo.org/records/16994648",
        licence="CC BY-NC 4.0",
        status="active",
        record_count=len(events),
        coverage_notes=(
            f"Clipped {len(events)} historical flood records across the 4 focus districts "
            f"({len(geojson_features)} with point coordinates; district-only rows retain null lat/lng)."
        ),
        is_live=False,
        is_estimated=False,
        last_updated=now_iso,
    )
    return events


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        rows = run_fetch_floods(session)
        by_dist: dict[str, int] = {}
        for r in rows:
            by_dist[r.district] = by_dist.get(r.district, 0) + 1
        print(f"Saved {len(rows)} flood events:", json.dumps(by_dist))
