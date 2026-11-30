import json
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from sqlalchemy.orm import Session

from app.config import settings
from app.db import Base, SessionLocal, engine
from app.models import District, WeatherObservation
from pipeline.http_utils import upsert_data_source, utc_now_iso


def _fetch_open_meteo(lat: float, lng: float) -> dict[str, Any]:
    params = {
        "latitude": lat,
        "longitude": lng,
        "current": "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
        "hourly": "precipitation,temperature_2m",
        "daily": "precipitation_sum,temperature_2m_max,temperature_2m_min",
        "past_days": 3,
        "forecast_days": 7,
        "timezone": "Asia/Kolkata",
    }
    import time

    with httpx.Client(follow_redirects=True, timeout=25.0) as client:
        for attempt in range(3):
            resp = client.get(settings.open_meteo_forecast_url, params=params)
            if resp.status_code == 429:
                time.sleep(3.0 * (attempt + 1))
                continue
            resp.raise_for_status()
            return resp.json()
        resp.raise_for_status()
        return {}


def _fetch_nasa_power_rainfall(lat: float, lng: float) -> list[dict[str, Any]]:
    end_dt = datetime.now(timezone.utc) - timedelta(days=3)
    start_dt = end_dt - timedelta(days=30)
    params = {
        "parameters": "PRECTOTCORR",
        "community": "RE",
        "longitude": round(lng, 4),
        "latitude": round(lat, 4),
        "start": start_dt.strftime("%Y%m%d"),
        "end": end_dt.strftime("%Y%m%d"),
        "format": "JSON",
    }
    try:
        with httpx.Client(follow_redirects=True, timeout=25.0) as client:
            resp = client.get(settings.nasa_power_url, params=params)
            resp.raise_for_status()
            data = resp.json()
            series = data.get("properties", {}).get("parameter", {}).get("PRECTOTCORR", {})
            out = []
            for day_key, val in sorted(series.items()):
                if val is not None and float(val) >= 0:
                    out.append({"date": f"{day_key[:4]}-{day_key[4:6]}-{day_key[6:8]}", "rainfall_mm": round(float(val), 2)})
            return out
    except Exception:
        return []


def run_fetch_weather(db: Session, *, include_nasa_power: bool = True) -> list[WeatherObservation]:
    districts = db.query(District).all()
    if not districts:
        raise RuntimeError("No districts found in DB. Run fetch_boundaries first.")

    now_iso = utc_now_iso()
    now_ist = datetime.now(timezone(timedelta(hours=5, minutes=30)))
    saved: list[WeatherObservation] = []

    for district in districts:
        existing_obs = (
            db.query(WeatherObservation)
            .filter(WeatherObservation.district_id == district.id)
            .first()
        )
        try:
            om = _fetch_open_meteo(district.centroid_lat, district.centroid_lng)
        except Exception as exc:
            if existing_obs is not None:
                saved.append(existing_obs)
                continue
            raise exc
        current = om.get("current") or {}
        hourly = om.get("hourly") or {}
        daily = om.get("daily") or {}

        times = hourly.get("time") or []
        precips = hourly.get("precipitation") or []

        # Partition hourly timestamps relative to current IST hour
        past_24 = 0.0
        past_48 = 0.0
        past_72 = 0.0
        next_24 = 0.0
        next_72 = 0.0

        for t_str, p_val in zip(times, precips):
            if p_val is None:
                continue
            try:
                dt = datetime.fromisoformat(t_str).replace(tzinfo=timezone(timedelta(hours=5, minutes=30)))
            except ValueError:
                continue
            diff_hours = (dt - now_ist).total_seconds() / 3600.0
            mm = float(p_val)
            if -24.0 <= diff_hours <= 0.0:
                past_24 += mm
            if -48.0 <= diff_hours <= 0.0:
                past_48 += mm
            if -72.0 <= diff_hours <= 0.0:
                past_72 += mm
            if 0.0 < diff_hours <= 24.0:
                next_24 += mm
            if 0.0 < diff_hours <= 72.0:
                next_72 += mm

        nasa_history = _fetch_nasa_power_rainfall(district.centroid_lat, district.centroid_lng) if include_nasa_power else []

        obs = db.get(WeatherObservation, district.id)
        if not obs:
            obs = WeatherObservation(
                id=district.id,
                district_id=district.id,
                district_name=district.name,
                state=district.state,
                latitude=district.centroid_lat,
                longitude=district.centroid_lng,
                source="Open-Meteo Forecast/Past API + NASA POWER",
                source_url=settings.open_meteo_forecast_url,
                fetched_at=now_iso,
            )
            db.add(obs)

        obs.temperature_c = current.get("temperature_2m")
        obs.humidity_pct = current.get("relative_humidity_2m")
        obs.wind_kmph = current.get("wind_speed_10m")
        obs.precip_current_mm = current.get("precipitation")
        obs.rain_24h_mm = round(past_24, 1)
        obs.rain_48h_mm = round(past_48, 1)
        obs.rain_72h_mm = round(past_72, 1)
        obs.forecast_next_24h_mm = round(next_24, 1)
        obs.forecast_next_72h_mm = round(next_72, 1)
        obs.hourly_json = [
            {"time": t, "precipitation_mm": p, "temperature_c": temp}
            for t, p, temp in zip(times[-72:], precips[-72:], (hourly.get("temperature_2m") or [])[-72:])
        ]
        obs.daily_json = [
            {"date": d_str, "precipitation_sum_mm": p_sum, "temp_max_c": tmax, "temp_min_c": tmin}
            for d_str, p_sum, tmax, tmin in zip(
                daily.get("time") or [],
                daily.get("precipitation_sum") or [],
                daily.get("temperature_2m_max") or [],
                daily.get("temperature_2m_min") or [],
            )
        ]
        if nasa_history:
            obs.nasa_power_daily_json = nasa_history
        obs.fetched_at = now_iso

        district.rain_24h_mm = obs.rain_24h_mm
        district.rain_48h_mm = obs.rain_48h_mm
        district.rain_72h_mm = obs.rain_72h_mm
        saved.append(obs)

    db.commit()
    upsert_data_source(
        db,
        source_id="open-meteo-weather",
        name="Open-Meteo Live Weather & Accumulated Rainfall",
        category="live",
        source_org="Open-Meteo (ECMWF / ICON / GFS)",
        source_url="https://open-meteo.com/",
        licence="CC BY 4.0",
        status="active",
        record_count=len(saved),
        coverage_notes="Live current conditions, past 24h/48h/72h accumulated rainfall, and 7-day forecast for all 4 focus districts (refreshed every 30 min).",
        is_live=True,
        is_estimated=False,
        last_updated=now_iso,
    )
    if include_nasa_power:
        upsert_data_source(
            db,
            source_id="nasa-power-rainfall",
            name="NASA POWER Daily Precipitation History",
            category="historical",
            source_org="NASA Langley Research Center",
            source_url="https://power.larc.nasa.gov/",
            licence="Public Domain (NASA Open Data)",
            status="active",
            record_count=sum(len(s.nasa_power_daily_json or []) for s in saved),
            coverage_notes="30-day trailing satellite/reanalysis daily precipitation history per focus district.",
            is_live=False,
            is_estimated=False,
            last_updated=now_iso,
        )
    return saved


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        rows = run_fetch_weather(session)
        print(
            "Weather refreshed:",
            json.dumps(
                [
                    {
                        "district": w.district_name,
                        "tempC": w.temperature_c,
                        "rain24h": w.rain_24h_mm,
                        "rain72h": w.rain_72h_mm,
                        "forecast24h": w.forecast_next_24h_mm,
                    }
                    for w in rows
                ]
            ),
        )
