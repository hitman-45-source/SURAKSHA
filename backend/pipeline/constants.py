from dataclasses import dataclass


@dataclass(frozen=True)
class FocusDistrictSpec:
    id: str
    name: str
    state: str
    region: str
    state_code: str
    fallback_center: tuple[float, float]  # (lat, lng) used only for initial API lookup if boundary fails
    primary_hazards: tuple[str, ...]
    landslide_atlas_rank: int | None
    hazard_profile_notes: str
    seasonal_months: tuple[str, ...]
    flood_threshold_24h_mm: float
    flood_threshold_72h_mm: float


FOCUS_DISTRICTS: tuple[FocusDistrictSpec, ...] = (
    FocusDistrictSpec(
        id="ka-kodagu",
        name="Kodagu",
        state="Karnataka",
        region="South India",
        state_code="KA",
        fallback_center=(12.4208, 75.7397),
        primary_hazards=("landslide", "flood"),
        landslide_atlas_rank=21,
        hazard_profile_notes="Western Ghats steep lateritic slopes; severe monsoon rainfall, slope failures, and Cauvery headwater flash floods (notably 2018).",
        seasonal_months=("Jun", "Jul", "Aug", "Sep"),
        flood_threshold_24h_mm=90.0,
        flood_threshold_72h_mm=180.0,
    ),
    FocusDistrictSpec(
        id="mh-kolhapur",
        name="Kolhapur",
        state="Maharashtra",
        region="West India",
        state_code="MH",
        fallback_center=(16.7050, 74.2433),
        primary_hazards=("flood", "landslide"),
        landslide_atlas_rank=None,
        hazard_profile_notes="Panchganga & Krishna river floodplain inundation during heavy Western Ghats discharge + ghat-section landslides (2019 & 2021 major floods).",
        seasonal_months=("Jun", "Jul", "Aug", "Sep"),
        flood_threshold_24h_mm=85.0,
        flood_threshold_72h_mm=170.0,
    ),
    FocusDistrictSpec(
        id="kl-wayanad",
        name="Wayanad",
        state="Kerala",
        region="South India",
        state_code="KL",
        fallback_center=(11.6854, 76.1320),
        primary_hazards=("landslide", "flood"),
        landslide_atlas_rank=13,
        hazard_profile_notes="NRSC/ISRO Landslide Atlas Rank #13 in India; high-intensity monsoon cloudburst debris flows and Kabini basin flooding (2018, 2019, 2024).",
        seasonal_months=("Jun", "Jul", "Aug", "Oct", "Nov"),
        flood_threshold_24h_mm=90.0,
        flood_threshold_72h_mm=180.0,
    ),
    FocusDistrictSpec(
        id="uk-rudraprayag",
        name="Rudraprayag",
        state="Uttarakhand",
        region="North India",
        state_code="UK",
        fallback_center=(30.2844, 78.9811),
        primary_hazards=("landslide", "flood"),
        landslide_atlas_rank=1,
        hazard_profile_notes="NRSC/ISRO Landslide Atlas Rank #1 most landslide-exposed district in India; Alaknanda-Mandakini glacial-fed flash floods & cloudbursts (2013 Kedarnath).",
        seasonal_months=("Jun", "Jul", "Aug", "Sep"),
        flood_threshold_24h_mm=70.0,
        flood_threshold_72h_mm=140.0,
    ),
)

DISTRICT_BY_ID = {d.id: d for d in FOCUS_DISTRICTS}
DISTRICT_BY_NAME_LOWER = {d.name.lower(): d for d in FOCUS_DISTRICTS}

DATAMEET_BASE = "https://raw.githubusercontent.com/datameet/maps/master/Districts/Census_2011"
ZENODO_IFI_V3_URL = "https://zenodo.org/records/16994648/files/India_Flood_Inventory_v3.csv?download=1"
ZENODO_IFI_DFSI_URL = "https://zenodo.org/records/16994648/files/DFSI.csv?download=1"
NASA_COOLR_POINTS_URL = (
    "https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/"
    "COOLR_Events_Points/FeatureServer/0/query"
)
NASA_COOLR_REPORTS_URL = (
    "https://gis.earthdata.nasa.gov/portal/rest/services/Landslides/"
    "COOLR_Reports_Points/FeatureServer/0/query"
)
NASA_GLC_CSV_URL = (
    "https://data.nasa.gov/docs/legacy/Global_Landslide_Catalog_Export/"
    "Global_Landslide_Catalog_Export_rows.csv"
)
WORLDPOP_1KM_URL = (
    "https://data.worldpop.org/GIS/Population/Global_2000_2020_1km_UNadj/"
    "2020/IND/ind_ppp_2020_1km_Aggregated_UNadj.tif"
)
WORLDPOP_100M_URL = (
    "https://data.worldpop.org/GIS/Population/Global_2000_2020/2020/IND/ind_ppp_2020_UNadj.tif"
)
COPERNICUS_DEM_BUCKET = "https://copernicus-dem-30m.s3.amazonaws.com"
