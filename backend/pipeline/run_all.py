import argparse
import json

from app.db import Base, SessionLocal, engine
from pipeline.fetch_boundaries import run_fetch_boundaries
from pipeline.fetch_floods import run_fetch_floods
from pipeline.fetch_landslides import run_fetch_landslides
from pipeline.fetch_osm import run_fetch_osm
from pipeline.fetch_terrain_population import run_fetch_terrain_population
from pipeline.fetch_weather import run_fetch_weather
from risk.scorer import recompute_all_risks


def run_all(*, refresh: bool = False) -> dict:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        print("[1/7] Fetching DataMeet district boundaries...")
        districts = run_fetch_boundaries(db, refresh=refresh)
        print(f"      -> {len(districts)} focus districts loaded.")

        print("[2/7] Fetching IITD India Flood Inventory v3 & DFSI...")
        floods = run_fetch_floods(db, refresh=refresh)
        print(f"      -> {len(floods)} flood events clipped.")

        print("[3/7] Fetching NASA COOLR landslide catalog...")
        landslides = run_fetch_landslides(db, refresh=refresh)
        print(f"      -> {len(landslides)} landslide events clipped.")

        print("[4/7] Fetching OpenStreetMap shelters, resources, rivers & settlements...")
        osm_counts = run_fetch_osm(db, refresh=refresh)
        print(f"      -> OSM summary: {json.dumps(osm_counts)}")

        print("[5/7] Fetching Open-Meteo weather & NASA POWER rainfall history...")
        weather = run_fetch_weather(db, include_nasa_power=True)
        print(f"      -> {len(weather)} district weather observations updated.")

        print("[6/7] Extracting WorldPop population & Copernicus DEM elevation/slope...")
        tp_summary = run_fetch_terrain_population(db, refresh=refresh)
        print(f"      -> Terrain & Population: {json.dumps(tp_summary)}")

        print("[7/7] Recomputing transparent risk scores & carrying capacity...")
        risk_summary = recompute_all_risks(db)
        print(f"      -> Risk summary: {json.dumps(risk_summary)}")

        return {
            "districts": len(districts),
            "floods": len(floods),
            "landslides": len(landslides),
            "osm": osm_counts,
            "weather": len(weather),
            "terrainPopulation": tp_summary,
            "risk": risk_summary,
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run full SURAKSHA real-data ETL pipeline.")
    parser.add_argument("--refresh", action="store_true", help="Re-download cached raw files.")
    args = parser.parse_args()
    result = run_all(refresh=args.refresh)
    print("\nPipeline finished successfully:")
    print(json.dumps(result, indent=2))
