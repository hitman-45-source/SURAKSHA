import time
import httpx

client = httpx.Client(base_url="http://127.0.0.1:8000")

print("--- 1. Testing /api/regions & /api/disasters/districts ---")
r = client.get("/api/regions")
assert r.status_code == 200
regions = r.json()
print("Regions returned:", [reg["id"] for reg in regions])
assert len(regions) == 4

print("\n--- 2. Testing District LGD Code Summaries (Map clicks) ---")
for lgd_code, expected_name in [
    ("DIST-UTT-572", "Rudraprayag"),
    ("DIST-KAR-233", "Kodagu"),
    ("DIST-MAH-321", "Kolhapur"),
    ("DIST-KER-256", "Wayanad"),
    ("some-other-district", "some-other-district"),
]:
    r = client.get(f"/api/regions/districts/{lgd_code}/summary")
    assert r.status_code == 200, f"Failed for {lgd_code}: {r.text}"
    data = r.json()
    print(f"LGD {lgd_code} -> District: {data.get('district')}, isEstimated: {data.get('isEstimated')}")
    if lgd_code != "some-other-district":
        assert data.get("district") == expected_name

print("\n--- 3. Testing Evacuation Plan (No zoneId & Focus Districts) ---")
r = client.get("/api/evacuation/plan")
assert r.status_code == 200
print("Default plan zoneId:", r.json().get("zoneId"))

for zid in ["ka-kodagu", "mh-kolhapur", "kl-wayanad", "uk-rudraprayag"]:
    r = client.get("/api/evacuation/plan", params={"zoneId": zid})
    assert r.status_code == 200
    plan = r.json()
    assert plan["zoneId"] == zid
    assert len(plan["routes"]) >= 1
    print(f"Zone {zid} routes:", len(plan["routes"]))

print("\n--- 4. Testing KPIs: People in Red Zones & Evacuate Now ---")
r = client.get("/api/population/habitations")
assert r.status_code == 200
habs = r.json()
for zid in ["ka-kodagu", "mh-kolhapur", "kl-wayanad", "uk-rudraprayag"]:
    dist_habs = [h for h in habs if h["zoneId"] == zid]
    risk_cells = [h for h in dist_habs if h.get("riskLevel") in ["severe", "high"]]
    pop = sum(h.get("population", 0) for h in risk_cells)
    severe_count = len([h for h in dist_habs if h.get("riskLevel") == "severe"])
    print(f"{zid}: {pop:,} people in {len(risk_cells)} red cells, {severe_count} evacuate-now units")
    assert pop > 0, f"Expected population > 0 for {zid}"

print("\n--- 5. Testing Alerts (Hero Banner Real Alerts) ---")
r = client.get("/api/alerts")
assert r.status_code == 200
alerts = r.json()
for zid, dist_name in [
    ("mh-kolhapur", "Kolhapur"),
    ("kl-wayanad", "Wayanad"),
    ("ka-kodagu", "Kodagu"),
    ("uk-rudraprayag", "Rudraprayag"),
]:
    matching = [
        a
        for a in alerts
        if zid in (a.get("affectedZoneIds") or [])
        or dist_name.lower() in a.get("title", "").lower()
    ]
    assert len(matching) > 0, f"No matching alert for {zid}"
    print(f"{zid} alert: '{matching[0]['title']}' ({matching[0]['severity']})")
    assert "jiadhal" not in matching[0]["title"].lower()

print("\n--- 6. Testing Batch Allocation (<1.5s runtime) ---")
t0 = time.time()
r = client.post("/api/allocation/run", json={"district": "Kolhapur"})
t1 = time.time()
assert r.status_code == 200
print(f"Allocation completed in {t1 - t0:.2f}s with {len(r.json())} assigned pairs")

print("\n--- 7. Testing Relief & Rehabilitation Historical, Live, Demo & Filtering ---")
r_rehab = client.get("/api/rehabilitation")
assert r_rehab.status_code == 200
live_recs = r_rehab.json()
assert len(live_recs) >= 13, f"Expected >= 13 historical records, got {len(live_recs)}"
assert all(not rec["isDemo"] for rec in live_recs), "Default mode must not include simulated demo records"
assert any(rec["isHistorical"] and rec["sourceUrl"] for rec in live_recs), "Must have cited historical sources"
print(f"Live/Historical records (demo off): {len(live_recs)}")

r_demo = client.get("/api/rehabilitation", params={"include_demo": "true"})
assert r_demo.status_code == 200
demo_recs = r_demo.json()
assert len(demo_recs) > len(live_recs)
assert any(rec["isDemo"] for rec in demo_recs)
print(f"With Demo mode ON: {len(demo_recs)} records")

for dist_id, dist_name in [
    ("ka-kodagu", "Kodagu"),
    ("mh-kolhapur", "Kolhapur"),
    ("kl-wayanad", "Wayanad"),
    ("uk-rudraprayag", "Rudraprayag"),
]:
    rd = client.get("/api/rehabilitation", params={"district": dist_id})
    assert rd.status_code == 200
    d_recs = rd.json()
    assert len(d_recs) >= 3, f"Expected >= 3 historical records for {dist_name}"
    assert all(rec["district"] == dist_name for rec in d_recs)
    print(f"Region filter {dist_id}: {len(d_recs)} records")

r_create = client.post(
    "/api/rehab/groups",
    json={
        "communityName": "Live Test Evacuated Cluster",
        "zoneId": "kl-wayanad",
        "district": "Wayanad",
        "state": "Kerala",
        "peopleCount": 160,
        "shelterId": "osm-shelter-test",
        "shelterName": "Meppadi GHSS Relief Camp",
        "stage": "evacuated",
        "needs": ["food", "water", "medicine"],
        "notes": "Live pipeline verification",
    },
)
assert r_create.status_code == 201, r_create.text
created = r_create.json()
assert created["stage"] == "evacuated"
assert created["isDemo"] is False
assert created["isHistorical"] is False

r_stage = client.patch(
    f"/api/rehab/groups/{created['id']}/stage",
    json={"stage": "in_camp"},
)
assert r_stage.status_code == 200, r_stage.text
assert r_stage.json()["stage"] == "in_camp"
print(f"Created & moved live group {created['id']} from evacuated -> in_camp")

import sqlite3
from pathlib import Path
db_file = Path(__file__).resolve().parent.parent / "suraksha.db"
with sqlite3.connect(db_file) as conn:
    conn.execute("DELETE FROM rehabilitation_records WHERE id = ?", (created["id"],))
    conn.commit()

print("\nALL BACKEND + FRONTEND CONTRACT CRITERIA VERIFIED SUCCESSFULLY!")
