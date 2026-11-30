import json
import math
from pathlib import Path
from typing import Any

import httpx
import numpy as np
import tifffile
from shapely.geometry import Point, shape
from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.config import PROCESSED_DATA_DIR, RAW_DATA_DIR, settings
from app.db import Base, SessionLocal, engine
from app.models import District, HabitationCell, Shelter
from pipeline.constants import WORLDPOP_1KM_URL
from pipeline.http_utils import download_file, haversine_km, upsert_data_source, utc_now_iso, write_geojson


def _tiff_lzw_decode(data: bytes) -> bytes:
    """Pure-Python TIFF LZW decoder (MSB-first variable-width 9..12-bit codes)."""
    CLEAR_CODE = 256
    EOI_CODE = 257
    table: list[bytes] = [bytes([i]) for i in range(256)] + [b"", b""]
    code_size = 9
    bit_buf = 0
    bit_count = 0
    pos = 0
    n = len(data)
    out = bytearray()
    prev: bytes | None = None

    while True:
        while bit_count < code_size:
            if pos >= n:
                return bytes(out)
            bit_buf = (bit_buf << 8) | data[pos]
            pos += 1
            bit_count += 8
        bit_count -= code_size
        code = (bit_buf >> bit_count) & ((1 << code_size) - 1)

        if code == EOI_CODE:
            break
        if code == CLEAR_CODE:
            table = [bytes([i]) for i in range(256)] + [b"", b""]
            code_size = 9
            prev = None
            continue

        if code < len(table):
            entry = table[code]
        elif code == len(table) and prev is not None:
            entry = prev + prev[:1]
        else:
            raise ValueError(f"Invalid TIFF LZW code {code} (table size {len(table)})")

        out.extend(entry)
        if prev is not None and len(table) < 4096:
            table.append(prev + entry[:1])
            n_tbl = len(table)
            if n_tbl == 511:
                code_size = 10
            elif n_tbl == 1023:
                code_size = 11
            elif n_tbl == 2047:
                code_size = 12
        prev = entry

    return bytes(out)


def _read_worldpop_grid(tif_path: Path) -> tuple[np.ndarray, float, float, float, float, float]:
    """Read GeoTIFF using rasterio if permitted, else pure-Python tifffile + LZW + numpy."""
    try:
        import rasterio  # type: ignore

        with rasterio.open(tif_path) as src:
            arr = src.read(1).astype(np.float64)
            t = src.transform
            nodata = float(src.nodata) if src.nodata is not None else -99999.0
            return arr, float(t.c), float(t.f), float(t.a), float(abs(t.e)), nodata
    except Exception:
        with tifffile.TiffFile(str(tif_path)) as tif:
            page = tif.pages[0]
            try:
                arr = page.asarray().astype(np.float64)
            except Exception:
                # Pure-Python strip LZW decode fallback (when imagecodecs .pyd is blocked)
                fh = tif.filehandle
                height, width = page.shape[:2]
                rows_per_strip = page.rowsperstrip or height
                dtype = np.dtype(page.dtype)
                if tif.byteorder in ("<", ">"):
                    dtype = dtype.newbyteorder(tif.byteorder)
                chunks: list[np.ndarray] = []
                for idx, (offset, bytecount) in enumerate(zip(page.dataoffsets, page.databytecounts)):
                    fh.seek(offset)
                    raw = fh.read(bytecount)
                    decoded = _tiff_lzw_decode(raw) if int(page.compression) == 5 else raw
                    strip_rows = min(rows_per_strip, height - idx * rows_per_strip)
                    strip_u8 = np.frombuffer(decoded[: strip_rows * width * dtype.itemsize], dtype=np.uint8)
                    if int(page.predictor) == 2:
                        # Horizontal differencing predictor on sample units
                        strip_samp = strip_u8.view(dtype.newbyteorder("<") if dtype.itemsize > 1 else np.uint8)
                        # In TIFF/GDAL predictor=2 for float32, horizontal diff is applied on 32-bit ints or bytes;
                        # check byte-wise vs sample-wise via uint32 view:
                        u_dtype = np.dtype(f"{tif.byteorder}u{dtype.itemsize}")
                        strip_u = np.frombuffer(decoded[: strip_rows * width * dtype.itemsize], dtype=u_dtype).reshape(
                            strip_rows, width
                        ).copy()
                        np.cumsum(strip_u, axis=1, dtype=u_dtype, out=strip_u)
                        strip_arr = strip_u.view(dtype)
                    else:
                        strip_arr = strip_u8.view(dtype).reshape(strip_rows, width)
                    chunks.append(strip_arr)
                arr = np.vstack(chunks).astype(np.float64)

            tags = page.tags
            tie = tags["ModelTiepointTag"].value  # (i, j, k, x, y, z)
            scale = tags["ModelPixelScaleTag"].value  # (sx, sy, sz)
            nodata_tag = tags.get("GDAL_NODATA")
            nodata = float(nodata_tag.value.strip("\x00")) if nodata_tag else -99999.0
            origin_x = float(tie[3])
            origin_y = float(tie[4])
            px_w = float(scale[0])
            px_h = float(scale[1])
            return arr, origin_x, origin_y, px_w, px_h, nodata


def _batch_elevations(coords: list[tuple[float, float]]) -> list[float | None]:
    """Query Open-Meteo Copernicus DEM Elevation API with polite pacing, cache & 429 retry."""
    import time

    results: list[float | None] = []
    if not coords:
        return results

    cache_path = RAW_DATA_DIR / "worldpop" / "elevation_cache.json"
    cache: dict[str, float | None] = {}
    if cache_path.exists():
        try:
            cache = json.loads(cache_path.read_text(encoding="utf-8"))
        except Exception:
            cache = {}

    def _key(lat: float, lng: float) -> str:
        return f"{lat:.4f},{lng:.4f}"

    missing_coords: list[tuple[float, float]] = []
    seen_missing: set[str] = set()
    for lat, lng in coords:
        k = _key(lat, lng)
        if k not in cache and k not in seen_missing:
            missing_coords.append((lat, lng))
            seen_missing.add(k)

    if missing_coords:
        with httpx.Client(follow_redirects=True, timeout=30.0) as client:
            for i in range(0, len(missing_coords), 100):
                chunk = missing_coords[i : i + 100]
                lats = ",".join(f"{lat:.5f}" for lat, _ in chunk)
                lngs = ",".join(f"{lng:.5f}" for _, lng in chunk)
                elevs: list[Any] | None = None
                for attempt in range(4):
                    try:
                        resp = client.get(
                            settings.open_meteo_elevation_url,
                            params={"latitude": lats, "longitude": lngs},
                        )
                        if resp.status_code == 429:
                            time.sleep(2.5 * (attempt + 1))
                            continue
                        resp.raise_for_status()
                        elevs = resp.json().get("elevation") or []
                        break
                    except Exception:
                        time.sleep(1.5 * (attempt + 1))
                for j, (lat, lng) in enumerate(chunk):
                    val = elevs[j] if (elevs is not None and j < len(elevs)) else None
                    cache[_key(lat, lng)] = round(float(val), 1) if val is not None else None
                time.sleep(0.4)

        cache_path.parent.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(json.dumps(cache), encoding="utf-8")

    for lat, lng in coords:
        results.append(cache.get(_key(lat, lng)))
    return results


def _load_river_sample_points() -> list[tuple[float, float]]:
    river_path = PROCESSED_DATA_DIR / "rivers_focus.geojson"
    if not river_path.exists():
        return []
    data = json.loads(river_path.read_text(encoding="utf-8"))
    pts: list[tuple[float, float]] = []
    for feat in data.get("features", []):
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        for idx, c in enumerate(coords):
            if idx % 3 == 0 and len(c) >= 2:
                pts.append((float(c[1]), float(c[0])))
    return pts


def _nearest_river_km(lat: float, lng: float, river_pts: list[tuple[float, float]]) -> float | None:
    if not river_pts:
        return None
    best = min(haversine_km(lat, lng, rlat, rlng) for rlat, rlng in river_pts)
    return round(best, 2)


def run_fetch_terrain_population(db: Session, *, refresh: bool = False) -> dict[str, Any]:
    districts = db.query(District).all()
    if not districts:
        raise RuntimeError("No districts found in DB. Run fetch_boundaries first.")

    raw_wp_path = RAW_DATA_DIR / "worldpop" / "ind_ppp_2020_1km_Aggregated_UNadj.tif"
    download_file(WORLDPOP_1KM_URL, raw_wp_path, refresh=refresh, timeout=180.0)

    arr, origin_x, origin_y, px_w, px_h, nodata = _read_worldpop_grid(raw_wp_path)
    nrows, ncols = arr.shape
    now_iso = utc_now_iso()

    # Clear old grid_cell rows (keep OSM settlements!)
    db.execute(delete(HabitationCell).where(HabitationCell.cell_type == "grid_cell"))
    river_pts = _load_river_sample_points()

    summary: dict[str, Any] = {}
    grid_features: list[dict[str, Any]] = []

    for district in districts:
        poly = shape(district.geometry_json)
        minx, miny, maxx, maxy = poly.bounds

        c0 = max(0, int((minx - origin_x) / px_w))
        c1 = min(ncols - 1, int((maxx - origin_x) / px_w) + 1)
        r0 = max(0, int((origin_y - maxy) / px_h))
        r1 = min(nrows - 1, int((origin_y - miny) / px_h) + 1)

        total_pop = 0.0
        valid_cells: list[tuple[float, float, float]] = []

        for r in range(r0, r1 + 1):
            lat_c = origin_y - (r + 0.5) * px_h
            for c in range(c0, c1 + 1):
                val = float(arr[r, c])
                if val <= 0 or abs(val - nodata) < 1e-3 or math.isnan(val):
                    continue
                lng_c = origin_x + (c + 0.5) * px_w
                if poly.contains(Point(lng_c, lat_c)):
                    total_pop += val
                    valid_cells.append((lat_c, lng_c, val))

        pop_int = int(round(total_pop))
        district.population = pop_int
        district.density_per_sq_km = (
            round(pop_int / max(1.0, district.area_sq_km or 1.0), 1)
            if district.area_sq_km
            else None
        )
        district.population_source = "WorldPop 2020 1km UN-Adjusted (ind_ppp_2020_1km_Aggregated_UNadj.tif)"

        # Sample up to 16 evenly spaced high-population grid cells per district for sub-district hazard resolution
        valid_cells.sort(key=lambda x: x[2], reverse=True)
        selected_grid = valid_cells[:16]
        for idx, (glat, glng, gpop) in enumerate(selected_grid):
            cell_id = f"wp-cell-{district.id}-{idx}"
            cell = HabitationCell(
                id=cell_id,
                district_id=district.id,
                district_name=district.name,
                state=district.state,
                name=f"{district.name} Grid Sector {idx + 1}",
                cell_type="grid_cell",
                latitude=round(glat, 5),
                longitude=round(glng, 5),
                population=max(1, int(round(gpop))),
                households=max(1, int(round(gpop / 4.2))),
                density_per_sq_km=round(gpop, 1),
                river_distance_km=_nearest_river_km(glat, glng, river_pts),
                source="WorldPop 2020 1km UNadj",
                data_timestamp=now_iso,
            )
            db.add(cell)

        # Assign WorldPop pixel population to OSM settlements lacking OSM population tag
        settlements = (
            db.query(HabitationCell)
            .filter(HabitationCell.district_id == district.id, HabitationCell.cell_type == "settlement")
            .all()
        )
        for st in settlements:
            r_idx = int((origin_y - st.latitude) / px_h)
            c_idx = int((st.longitude - origin_x) / px_w)
            if 0 <= r_idx < nrows and 0 <= c_idx < ncols:
                px_val = float(arr[r_idx, c_idx])
                if px_val > 0 and abs(px_val - nodata) > 1e-3 and not math.isnan(px_val):
                    if st.population is None:
                        st.population = max(25, int(round(px_val)))
                        st.households = max(5, int(round(st.population / 4.2)))
                    st.density_per_sq_km = round(px_val, 1)
            st.river_distance_km = _nearest_river_km(st.latitude, st.longitude, river_pts)

        summary[district.id] = {
            "district": district.name,
            "population": pop_int,
            "densityPerSqKm": district.density_per_sq_km,
            "worldpopCells": len(valid_cells),
        }

    db.flush()

    # Batch query Copernicus DEM elevation + 220m offset neighbors to compute real local slope (degrees)
    all_cells = db.query(HabitationCell).all()
    all_shelters = db.query(Shelter).all()

    offset_deg = 0.002  # ~222m
    query_pts: list[tuple[float, float]] = []
    for cell in all_cells:
        query_pts.append((cell.latitude, cell.longitude))
        query_pts.append((cell.latitude + offset_deg, cell.longitude))
        query_pts.append((cell.latitude, cell.longitude + offset_deg))

    elev_values = _batch_elevations(query_pts)
    run_m = 222.0

    by_district_elevs: dict[str, list[float]] = {}
    by_district_slopes: dict[str, list[float]] = {}

    for idx, cell in enumerate(all_cells):
        e_center = elev_values[idx * 3]
        e_north = elev_values[idx * 3 + 1]
        e_east = elev_values[idx * 3 + 2]
        cell.elevation_m = e_center
        if e_center is not None and e_north is not None and e_east is not None:
            dz_dy = (e_north - e_center) / run_m
            dz_dx = (e_east - e_center) / (run_m * max(0.3, math.cos(math.radians(cell.latitude))))
            slope_rad = math.atan(math.hypot(dz_dx, dz_dy))
            slope_deg = round(math.degrees(slope_rad), 1)
            cell.slope_deg = slope_deg
            by_district_elevs.setdefault(cell.district_id, []).append(e_center)
            by_district_slopes.setdefault(cell.district_id, []).append(slope_deg)
        elif e_center is not None:
            by_district_elevs.setdefault(cell.district_id, []).append(e_center)

        if cell.cell_type == "grid_cell":
            grid_features.append(
                {
                    "type": "Feature",
                    "id": cell.id,
                    "properties": {
                        "id": cell.id,
                        "district": cell.district_name,
                        "population": cell.population,
                        "elevationM": cell.elevation_m,
                        "slopeDeg": cell.slope_deg,
                        "riverDistanceKm": cell.river_distance_km,
                    },
                    "geometry": {"type": "Point", "coordinates": [cell.longitude, cell.latitude]},
                }
            )

    shelter_elevs = _batch_elevations([(s.latitude, s.longitude) for s in all_shelters])
    for sh, se in zip(all_shelters, shelter_elevs):
        sh.elevation_m = se

    for district in districts:
        elevs = by_district_elevs.get(district.id, [])
        slopes = by_district_slopes.get(district.id, [])
        if elevs:
            district.elevation_mean_m = round(sum(elevs) / len(elevs), 1)
            district.elevation_max_m = round(max(elevs), 1)
        if slopes:
            district.slope_mean_deg = round(sum(slopes) / len(slopes), 1)
            district.slope_max_deg = round(max(slopes), 1)

    db.commit()
    write_geojson(
        PROCESSED_DATA_DIR / "terrain_population_cells.geojson",
        grid_features,
        metadata={"source": "WorldPop 2020 1km UNadj + Copernicus DEM (Open-Meteo Elevation)", "generatedAt": now_iso},
    )
    upsert_data_source(
        db,
        source_id="worldpop-population",
        name="WorldPop India 1km Population Grid (2020 UNadj)",
        category="estimated",
        source_org="WorldPop (University of Southampton)",
        source_url="https://hub.worldpop.org/",
        licence="CC BY 4.0",
        status="active",
        record_count=len(districts),
        coverage_notes="Modeled 2020 UN-adjusted population aggregated inside exact DataMeet district boundaries; 100m tile instructions documented in DATA_SOURCES.md.",
        is_live=False,
        is_estimated=True,
        last_updated=now_iso,
    )
    upsert_data_source(
        db,
        source_id="copernicus-dem-terrain",
        name="Copernicus DEM Elevation & Slope (GLO-90/30 via Open-Meteo)",
        category="live",
        source_org="ESA / Copernicus Programme via Open-Meteo Elevation API",
        source_url="https://open-meteo.com/en/docs/elevation-api",
        licence="Copernicus DEM Licence / CC BY 4.0",
        status="active",
        record_count=len(all_cells) + len(all_shelters),
        coverage_notes="Real elevation & finite-difference slope (deg) sampled for all settlements, grid cells, and shelters.",
        is_live=True,
        is_estimated=False,
        last_updated=now_iso,
    )
    return summary


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        res = run_fetch_terrain_population(session)
        print("Terrain & Population complete:", json.dumps(res, indent=2))
