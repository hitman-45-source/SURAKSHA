from sqlalchemy import Boolean, Column, Float, Integer, JSON, String, Text

from .db import Base


class District(Base):
    __tablename__ = "districts"

    id = Column(String, primary_key=True, index=True)  # e.g. kl-wayanad
    name = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False, index=True)
    region = Column(String, nullable=False)
    census_code = Column(String, nullable=True)
    area_sq_km = Column(Float, nullable=True)
    population = Column(Integer, nullable=True)
    density_per_sq_km = Column(Float, nullable=True)
    population_source = Column(String, nullable=True)
    elevation_mean_m = Column(Float, nullable=True)
    elevation_max_m = Column(Float, nullable=True)
    slope_mean_deg = Column(Float, nullable=True)
    slope_max_deg = Column(Float, nullable=True)
    centroid_lat = Column(Float, nullable=False)
    centroid_lng = Column(Float, nullable=False)
    bbox_json = Column(JSON, nullable=True)  # [min_lng, min_lat, max_lng, max_lat]
    geometry_json = Column(JSON, nullable=False)  # GeoJSON Polygon / MultiPolygon
    primary_hazards_json = Column(JSON, nullable=False, default=list)
    infrastructure_json = Column(JSON, nullable=True)
    rain_24h_mm = Column(Float, nullable=True)
    rain_48h_mm = Column(Float, nullable=True)
    rain_72h_mm = Column(Float, nullable=True)
    risk_score = Column(Float, nullable=True)
    risk_level = Column(String, nullable=True)
    risk_category = Column(String, nullable=True)  # Low / Moderate / High / Critical
    risk_factors_json = Column(JSON, nullable=True)
    priority_score = Column(Float, nullable=True)
    priority_rank = Column(Integer, nullable=True)
    carrying_capacity = Column(Integer, nullable=True)
    capacity_status = Column(String, nullable=True)
    recommended_action = Column(String, nullable=True)
    data_timestamp = Column(String, nullable=True)
    metadata_json = Column(JSON, nullable=True)


class HabitationCell(Base):
    """Represents real OSM villages/towns or sampled sub-district terrain/population cells."""

    __tablename__ = "habitation_cells"

    id = Column(String, primary_key=True, index=True)
    district_id = Column(String, nullable=False, index=True)
    district_name = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False, index=True)
    name = Column(String, nullable=False)
    cell_type = Column(String, nullable=False, default="settlement")  # settlement | grid_cell
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    population = Column(Integer, nullable=True)
    households = Column(Integer, nullable=True)
    density_per_sq_km = Column(Float, nullable=True)
    elevation_m = Column(Float, nullable=True)
    slope_deg = Column(Float, nullable=True)
    river_distance_km = Column(Float, nullable=True)
    rain_24h_mm = Column(Float, nullable=True)
    rain_72h_mm = Column(Float, nullable=True)
    events_within_5km = Column(Integer, nullable=False, default=0)
    risk_score = Column(Float, nullable=True)
    risk_level = Column(String, nullable=True)
    risk_category = Column(String, nullable=True)
    risk_factors_json = Column(JSON, nullable=True)
    carrying_capacity = Column(Integer, nullable=True)
    geometry_json = Column(JSON, nullable=True)
    source = Column(String, nullable=False)
    data_timestamp = Column(String, nullable=True)


class DisasterEvent(Base):
    """Standardized disaster event table matching all required provenance fields."""

    __tablename__ = "disaster_events"

    id = Column(String, primary_key=True, index=True)
    district = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False, index=True)
    disaster_type = Column(String, nullable=False, index=True)  # flood | landslide | cloudburst
    event_date = Column(String, nullable=True, index=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    severity = Column(String, nullable=True)
    rainfall_mm = Column(Float, nullable=True)
    affected_area = Column(Float, nullable=True)  # sq km where available, else null
    source = Column(String, nullable=False, index=True)
    source_url = Column(String, nullable=False)
    data_timestamp = Column(String, nullable=False)
    confidence = Column(String, nullable=True)
    metadata_json = Column("metadata", JSON, nullable=True)


class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(String, primary_key=True, index=True)  # e.g. district_id
    district_id = Column(String, nullable=False, index=True)
    district_name = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    temperature_c = Column(Float, nullable=True)
    humidity_pct = Column(Float, nullable=True)
    wind_kmph = Column(Float, nullable=True)
    precip_current_mm = Column(Float, nullable=True)
    rain_24h_mm = Column(Float, nullable=True)
    rain_48h_mm = Column(Float, nullable=True)
    rain_72h_mm = Column(Float, nullable=True)
    forecast_next_24h_mm = Column(Float, nullable=True)
    forecast_next_72h_mm = Column(Float, nullable=True)
    hourly_json = Column(JSON, nullable=True)
    daily_json = Column(JSON, nullable=True)
    nasa_power_daily_json = Column(JSON, nullable=True)
    source = Column(String, nullable=False)
    source_url = Column(String, nullable=False)
    fetched_at = Column(String, nullable=False)


class Shelter(Base):
    __tablename__ = "shelters"

    id = Column(String, primary_key=True, index=True)
    name = Column(String, nullable=False)
    type = Column(String, nullable=False)  # school | community_hall | cyclone_shelter | ...
    district = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    footprint_sqm = Column(Float, nullable=True)
    capacity = Column(Integer, nullable=False)
    capacity_is_estimated = Column(Boolean, nullable=False, default=True)
    current_occupancy = Column(Integer, nullable=False, default=0)
    is_safe_from_json = Column(JSON, nullable=False)
    accessible_by_json = Column(JSON, nullable=False)
    facilities_json = Column(JSON, nullable=False)
    contact_phone = Column(String, nullable=True)
    status = Column(String, nullable=False, default="open")
    elevation_m = Column(Float, nullable=True)
    source = Column(String, nullable=False)
    osm_id = Column(String, nullable=True)
    data_timestamp = Column(String, nullable=False)


class Resource(Base):
    __tablename__ = "resources"

    id = Column(String, primary_key=True, index=True)
    type = Column(String, nullable=False)  # rescue_boat | helicopter | ambulance | hospital_bed | bus | ...
    name = Column(String, nullable=False)
    district = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    available = Column(Boolean, nullable=False, default=True)
    assigned_zone_id = Column(String, nullable=True)
    capacity = Column(Integer, nullable=True)
    source = Column(String, nullable=False)
    osm_id = Column(String, nullable=True)
    data_timestamp = Column(String, nullable=False)


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(String, primary_key=True, index=True)
    zone_id = Column(String, nullable=False, index=True)
    zone_name = Column(String, nullable=False)
    hazard_type = Column(String, nullable=False)
    severity = Column(String, nullable=False)
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    issued_at = Column(String, nullable=False)
    acknowledged = Column(Boolean, nullable=False, default=False)
    source = Column(String, nullable=False, default="SURAKSHA Risk Engine (Live Weather + History)")


class RehabilitationRecord(Base):
    __tablename__ = "rehabilitation_records"

    id = Column(String, primary_key=True, index=True)
    zone_id = Column(String, nullable=False, index=True)
    zone_name = Column(String, nullable=False)
    district = Column(String, nullable=False, index=True)
    state = Column(String, nullable=False)
    affected_households = Column(Integer, nullable=True)
    stage = Column(String, nullable=False)  # evacuated | in_camp | temporary_housing | permanent_rehabilitation
    relocation_site = Column(String, nullable=True)
    last_updated = Column(String, nullable=False)
    notes = Column(Text, nullable=True)
    source = Column(String, nullable=False)

    # Cited & Tracking Fields
    people_count = Column(Integer, nullable=True)
    shelter_id = Column(String, nullable=True)
    shelter_name = Column(String, nullable=True)
    days_in_camp = Column(Integer, nullable=True)
    missing_persons_count = Column(Integer, nullable=True)
    needs_json = Column(JSON, nullable=True)
    event_name = Column(String, nullable=True)
    event_date = Column(String, nullable=True)
    source_url = Column(String, nullable=True)
    is_historical = Column(Boolean, nullable=False, default=False)
    is_demo = Column(Boolean, nullable=False, default=False)


class DataSourceMeta(Base):
    __tablename__ = "data_sources"

    id = Column(String, primary_key=True)
    name = Column(String, nullable=False)
    category = Column(String, nullable=False)  # live | historical | estimated | boundary
    source_org = Column(String, nullable=False)
    source_url = Column(String, nullable=False)
    licence = Column(String, nullable=False)
    status = Column(String, nullable=False)  # active | partial | manual_required | error
    record_count = Column(Integer, nullable=False, default=0)
    last_updated = Column(String, nullable=True)
    coverage_notes = Column(Text, nullable=True)
    is_live = Column(Boolean, nullable=False, default=False)
    is_estimated = Column(Boolean, nullable=False, default=False)
