"""Integration smoke test against SURAKSHA FastAPI app & real SQLite database."""

from fastapi.testclient import TestClient

from app.main import app


def run_all_checks() -> None:
    print("Starting TestClient...", flush=True)
    with TestClient(app) as client:
        # 1. Health & Data Sources
        print("1. Health & Sources", flush=True)
        r = client.get("/api/health")
        assert r.status_code == 200, r.text
        health = r.json()
        assert health["status"] == "ok"
        assert health["districts"] == 4, f"Expected 4 districts, got {health}"

        r = client.get("/api/sources")
        assert r.status_code == 200, r.text
        sources = r.json()
        assert len(sources) >= 6

        # 2. Zones
        r = client.get("/api/zones")
        assert r.status_code == 200, r.text
        zones = r.json()
        assert len(zones) == 4
        for z in zones:
            assert z["vulnerableCounts"] is None, "Must be honest null when census breakdown unavailable"
            assert z["compositeRiskScore"] >= 0

        r = client.get("/api/zones/kl-wayanad")
        assert r.status_code == 200, r.text
        assert r.json()["district"] == "Wayanad"

        # 3. Population & Habitations
        r = client.get("/api/population/density")
        assert r.status_code == 200, r.text
        assert len(r.json()) > 0

        r = client.get("/api/population/habitations", params={"district": "Kodagu"})
        assert r.status_code == 200, r.text
        habs = r.json()
        assert len(habs) > 0
        assert all(h["zoneId"] == "ka-kodagu" for h in habs)

        # 4. Shelters
        r = client.get("/api/shelters", params={"district": "Kolhapur"})
        assert r.status_code == 200, r.text
        shelters = r.json()
        assert len(shelters) > 0
        assert all(s["source"] is not None for s in shelters)
        assert all("capacityIsEstimated" in s for s in shelters)

        r = client.get("/api/shelters/nearest", params={"lat": 11.685, "lng": 76.132, "limit": 3})
        assert r.status_code == 200, r.text
        assert len(r.json()) == 3

        # 5. Alerts (GET + POST)
        r = client.get("/api/alerts")
        assert r.status_code == 200, r.text
        assert len(r.json()) >= 1

        r = client.post(
            "/api/alerts",
            json={
                "title": "Smoke Test Advisory",
                "severity": "advisory",
                "district": "Wayanad",
                "state": "Kerala",
                "message": "Automated API verification advisory",
            },
        )
        assert r.status_code == 201, r.text

        # 6. Evacuation & Allocation & Simulation
        print("6. Evacuation, Allocation & Simulation", flush=True)
        r = client.get("/api/evacuation/plan", params={"zoneId": "kl-wayanad"})
        assert r.status_code == 200, r.text
        plan = r.json()
        assert plan["zoneId"] == "kl-wayanad"
        assert len(plan["routes"]) > 0

        target_sh = shelters[0]
        r = client.get(
            "/api/evacuation/routes",
            params={
                "lat": target_sh["lat"] + 0.05,
                "lng": target_sh["lng"] + 0.05,
                "shelterId": target_sh["id"],
                "mode": "land",
            },
        )
        assert r.status_code == 200, r.text
        route = r.json()
        assert "path" in route
        assert route["distanceKm"] > 0

        r = client.post("/api/allocation/run", json={"district": "Kodagu"})
        assert r.status_code == 200, r.text
        assert len(r.json()) > 0

        r = client.post(
            "/api/simulation/run",
            json={
                "hazard": "landslide",
                "intensity": 4,
                "metricValue": 240,
                "epicenterLat": 11.685,
                "epicenterLng": 76.132,
                "radiusKm": 35,
            },
        )
        assert r.status_code == 200, r.text
        sim = r.json()
        assert sim["peopleAtRisk"] > 0
        assert sim["vulnerableAtRisk"] is None

        # 7. Resources & Rehabilitation & Region Summary
        print("7. Resources, Rehabilitation & Region Summary", flush=True)
        r = client.get("/api/regions")
        assert r.status_code == 200, r.text
        regions_list = r.json()
        assert len(regions_list) == 4
        assert any(reg["id"] == "uk-rudraprayag" for reg in regions_list)

        r = client.get("/api/evacuation/plan")
        assert r.status_code == 200, r.text
        plan_fallback = r.json()
        assert plan_fallback["zoneId"] in ["ka-kodagu", "mh-kolhapur", "kl-wayanad", "uk-rudraprayag"]

        r = client.get("/api/resources")
        assert r.status_code == 200, r.text
        assert len(r.json()) > 0

        r = client.get("/api/rehabilitation")
        assert r.status_code == 200, r.text
        assert len(r.json()) >= 1

        r = client.get("/api/regions/districts/kl-wayanad/summary")
        assert r.status_code == 200, r.text
        summary = r.json()
        assert summary["district"] == "Wayanad"
        assert summary["isEstimated"] is True

        # Test LGD code aliases for GeoJSON features
        r_utt = client.get("/api/regions/districts/DIST-UTT-572/summary")
        assert r_utt.status_code == 200, r_utt.text
        assert r_utt.json()["district"] == "Rudraprayag"

        r_kar = client.get("/api/regions/districts/DIST-KAR-233/summary")
        assert r_kar.status_code == 200, r_kar.text
        assert r_kar.json()["district"] == "Kodagu"

        r_mah = client.get("/api/regions/districts/DIST-MAH-321/summary")
        assert r_mah.status_code == 200, r_mah.text
        assert r_mah.json()["district"] == "Kolhapur"

        r_ker = client.get("/api/regions/districts/DIST-KER-256/summary")
        assert r_ker.status_code == 200, r_ker.text
        assert r_ker.json()["district"] == "Wayanad"

        # Test fallback estimation for any district in India
        r_gen = client.get("/api/regions/districts/some-random-district/summary")
        assert r_gen.status_code == 200, r_gen.text
        assert r_gen.json()["isEstimated"] is True

        # 8. Real Disaster History, Weather, Risk & Dashboard Summary
        print("8. Disasters, Weather, Risk & Dashboard", flush=True)
        r = client.get("/api/disasters/history", params={"limit": 10})
        assert r.status_code == 200, r.text
        assert r.json()["total"] > 0

        r = client.get("/api/disasters/floods", params={"district": "Kolhapur"})
        assert r.status_code == 200, r.text

        r = client.get("/api/disasters/landslides", params={"district": "Rudraprayag"})
        assert r.status_code == 200, r.text

        r = client.get("/api/weather/current")
        assert r.status_code == 200, r.text
        assert len(r.json()) == 4

        r = client.get("/api/weather/forecast", params={"district": "Kodagu"})
        assert r.status_code == 200, r.text

        r = client.get("/api/weather/rainfall", params={"district": "Wayanad"})
        assert r.status_code == 200, r.text

        r = client.get("/api/risk/district", params={"district": "Rudraprayag"})
        assert r.status_code == 200, r.text
        risk_list = r.json()
        assert len(risk_list) > 0
        assert risk_list[0]["disclaimer"] == "Estimated risk, not a validated prediction"

        r = client.get("/api/risk/map")
        assert r.status_code == 200, r.text
        assert r.json()["type"] == "FeatureCollection"

        r = client.get("/api/dashboard/summary")
        assert r.status_code == 200, r.text
        dash = r.json()
        assert dash["totalPopulation"] > 0
        assert dash["sheltersCount"] > 0
        assert dash["totalShelterCapacity"] > 0
        assert dash["historicalEventsCount"] > 0

    print("ALL API SMOKE CHECKS PASSED!")


if __name__ == "__main__":
    run_all_checks()
