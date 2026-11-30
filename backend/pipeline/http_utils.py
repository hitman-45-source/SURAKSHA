import csv
import io
import json
import math
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.models import DataSourceMeta


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def download_file(
    url: str,
    dest_path: Path,
    *,
    refresh: bool = False,
    timeout: float = 60.0,
    headers: dict[str, str] | None = None,
) -> Path:
    """Download a file to dest_path with retries unless cached and refresh=False."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    if dest_path.exists() and dest_path.stat().st_size > 0 and not refresh:
        return dest_path

    merged_headers = {"User-Agent": "SURAKSHA-Disaster-Engine/1.0 (+https://github.com/suraksha)"}
    if headers:
        merged_headers.update(headers)

    last_exc: Exception | None = None
    for attempt in range(3):
        try:
            with httpx.Client(follow_redirects=True, timeout=timeout, headers=merged_headers) as client:
                with client.stream("GET", url) as resp:
                    resp.raise_for_status()
                    tmp_path = dest_path.with_suffix(dest_path.suffix + ".part")
                    with tmp_path.open("wb") as fh:
                        for chunk in resp.iter_bytes(chunk_size=1024 * 128):
                            if chunk:
                                fh.write(chunk)
                    tmp_path.replace(dest_path)
            return dest_path
        except Exception as exc:
            last_exc = exc
            time.sleep(1.5 * (attempt + 1))

    raise RuntimeError(f"Failed to download {url}: {last_exc}")


def read_csv_universal(path: Path) -> list[dict[str, str]]:
    """Read CSV safely even if it uses legacy Mac CR (`\\r`) line endings (e.g. IITD IFI v3)."""
    raw_bytes = path.read_bytes()
    text = raw_bytes.decode("utf-8-sig", errors="replace")
    # Normalize CRLF and legacy standalone CR to LF
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    reader = csv.DictReader(io.StringIO(normalized))
    rows: list[dict[str, str]] = []
    for row in reader:
        cleaned = {str(k).strip(): (v.strip() if isinstance(v, str) else "") for k, v in row.items() if k is not None}
        if any(cleaned.values()):
            rows.append(cleaned)
    return rows


def write_geojson(path: Path, features: list[dict[str, Any]], metadata: dict[str, Any] | None = None) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload: dict[str, Any] = {
        "type": "FeatureCollection",
        "features": features,
    }
    if metadata:
        payload["metadata"] = metadata
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))


def approx_polygon_area_sq_km(geom_dict: dict[str, Any]) -> float:
    """Compute approximate WGS84 area in sq km using latitude-scaled Shoelace (or pyproj if permitted)."""
    try:
        from pyproj import Geod  # type: ignore
        from shapely.geometry import shape

        geod = Geod(ellps="WGS84")
        poly = shape(geom_dict)
        area_m2, _ = geod.geometry_area_perimeter(poly)
        return round(abs(area_m2) / 1_000_000.0, 2)
    except Exception:
        from shapely.geometry import shape

        geom = shape(geom_dict)
        c = geom.centroid
        lat_rad = math.radians(c.y)
        km_per_deg_lat = 111.132
        km_per_deg_lng = 111.320 * math.cos(lat_rad)
        # geom.area in deg^2 -> scale
        return round(geom.area * km_per_deg_lat * km_per_deg_lng, 2)


def upsert_data_source(
    db: Session,
    *,
    source_id: str,
    name: str,
    category: str,
    source_org: str,
    source_url: str,
    licence: str,
    status: str,
    record_count: int,
    coverage_notes: str,
    is_live: bool = False,
    is_estimated: bool = False,
    last_updated: str | None = None,
) -> None:
    existing = db.get(DataSourceMeta, source_id)
    now_iso = last_updated or utc_now_iso()
    if existing:
        existing.name = name
        existing.category = category
        existing.source_org = source_org
        existing.source_url = source_url
        existing.licence = licence
        existing.status = status
        existing.record_count = record_count
        existing.last_updated = now_iso
        existing.coverage_notes = coverage_notes
        existing.is_live = is_live
        existing.is_estimated = is_estimated
    else:
        db.add(
            DataSourceMeta(
                id=source_id,
                name=name,
                category=category,
                source_org=source_org,
                source_url=source_url,
                licence=licence,
                status=status,
                record_count=record_count,
                last_updated=now_iso,
                coverage_notes=coverage_notes,
                is_live=is_live,
                is_estimated=is_estimated,
            )
        )
    db.commit()
