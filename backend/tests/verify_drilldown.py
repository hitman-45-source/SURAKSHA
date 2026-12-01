from app.db import SessionLocal
from app.main import get_district_summary, get_village_summary
from app.models import HabitationCell

focus_districts = ["ka-kodagu", "mh-kolhapur", "kl-wayanad", "uk-rudraprayag"]

focus_villages = [
    # Kodagu
    ("osm-place-ka-kodagu-390887113", "Kodagu", "Madikeri"),
    ("osm-place-ka-kodagu-601524500", "Kodagu", "Kushalanagar"),
    # Kolhapur
    ("osm-place-mh-kolhapur-245638386", "Kolhapur", "Jaysingpur"),
    ("osm-place-mh-kolhapur-245636946", "Kolhapur", "Kagal"),
    # Wayanad
    ("osm-place-kl-wayanad-245596484", "Wayanad", "Kalpetta"),
    ("osm-place-kl-wayanad-393111659", "Wayanad", "Sultan Bathery"),
    # Rudraprayag
    ("osm-place-uk-rudraprayag-299531768", "Rudraprayag", "Ukhimath"),
    ("osm-place-uk-rudraprayag-342107444", "Rudraprayag", "Kund"),
]

db = SessionLocal()
try:
    print("=================================================================")
    print("1. VERIFYING 4 FOCUS DISTRICT SUMMARIES")
    print("=================================================================")
    for dist_id in focus_districts:
        d = get_district_summary(dist_id, db)
        assert d is not None, f"Failed for district {dist_id}"
        print(f"[{d['name']}] District Summary:")
        print(f"  - Kind: {d['kind']}, District: {d['district']}, State: {d['state']}")
        print(f"  - Population: {d['population']:,}, Density: {d['densityPerSqKm']}/km²")
        print(f"  - Risk: {d['riskLevel'].upper()} ({d['compositeRiskScore']}/100)")
        print(f"  - Safe Cap: {d['carryingCapacity']:,}, Status: {d['capacityStatus']}, Gap: {d.get('capacityGap', 0):,}")
        print(f"  - Calamities: {len(d['hazards'])}, Nearest Shelters: {len(d['shelters'])}")
        print(f"  - Recommended Action: {d['priority']['recommendedAction']}")
        print(f"  - Past Events (IITD/NASA): {len(d.get('pastEvents', []))}")
        print(f"  - Live Rainfall (Open-Meteo): {d.get('liveRainfall')}")
        print(f"  - Resources: Boats {d['resources']['countsByType']['boat']['total']}, "
              f"Buses {d['resources']['countsByType']['bus']['total']}, "
              f"Helis {d['resources']['countsByType']['helicopter']['total']}")
        
        # Assertions
        assert d["population"] > 0
        assert d["carryingCapacity"] > 0
        assert len(d["hazards"]) >= 2
        assert len(d["shelters"]) > 0
        assert len(d.get("pastEvents", [])) > 0
        assert d.get("liveRainfall") is not None
        assert d["vulnerableCounts"] is None, "Honest null for unavailable census breakdown"

    print("\n=================================================================")
    print("2. VERIFYING VILLAGE DRILL-DOWN (2 PER FOCUS DISTRICT)")
    print("=================================================================")
    for vid, expected_district, expected_name in focus_villages:
        v = get_village_summary(vid, db)
        assert v is not None, f"Failed for village {vid}"
        print(f"[{v['name']} ({v['district']})] Village Drill-Down:")
        print(f"  - Kind: {v['kind']}, State: {v['state']}")
        print(f"  - Population: {v['population']:,}, Density: {v['densityPerSqKm']}/km²")
        print(f"  - Assigned Risk Score: {v['compositeRiskScore']}/100 ({v['riskLevel']})")
        print(f"  - 10km Shelter Safe Cap: {v['carryingCapacity']:,}, Gap: {v.get('capacityGap', 0):,}")
        print(f"  - Recommended Action: {v['priority']['recommendedAction']}")
        print(f"  - Reasons: {v['priority']['reasons'][:2]}")
        print(f"  - Nearest Shelters: {len(v['shelters'])} (Closest: {v['shelters'][0]['shelter']['name']} @ {v['shelters'][0]['distanceKm']}km)")
        print(f"  - Past Events: {len(v.get('pastEvents', []))}, Live Rain: {v.get('liveRainfall')}")

        # Assertions
        assert v["kind"] == "village"
        assert v["district"] == expected_district
        assert v["name"] == expected_name
        assert v["population"] > 0
        assert len(v["shelters"]) > 0
        assert len(v.get("pastEvents", [])) > 0
        assert v.get("liveRainfall") is not None

    print("\n=================================================================")
    print("ALL 4 FOCUS DISTRICTS & 8 FOCUS VILLAGES VERIFIED CLEANLY!")
    print("=================================================================")
finally:
    db.close()
