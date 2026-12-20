-- SmartEV Fleet / VoltFleet: PostgreSQL + PostGIS + TimescaleDB Schema
-- Strictly Two Roles: COMPANY_MANAGER and DRIVER (No Admin / Super Admin)

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS timescaledb;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Companies & Depot Sanctioned Grid Configuration
CREATE TABLE companies (
    company_id          VARCHAR(24) PRIMARY KEY,
    company_name        TEXT NOT NULL,
    company_email       TEXT NOT NULL UNIQUE,
    company_phone       TEXT NOT NULL,
    address             TEXT NOT NULL,
    city                TEXT NOT NULL,
    state               TEXT NOT NULL,
    pin_code            VARCHAR(12) NOT NULL,
    company_type        TEXT NOT NULL DEFAULT 'Logistics',
    fleet_size          INT NOT NULL DEFAULT 5 CHECK (fleet_size >= 0),
    website             TEXT,
    depot_geog          GEOGRAPHY(Point, 4326) NOT NULL,
    sanctioned_load_kw  NUMERIC(8,2) NOT NULL DEFAULT 60.00 CHECK (sanctioned_load_kw > 0),
    derated_load_kw     NUMERIC(8,2) NOT NULL DEFAULT 35.00 CHECK (derated_load_kw > 0),
    active_cap_kw       NUMERIC(8,2) NOT NULL DEFAULT 60.00 CHECK (active_cap_kw > 0),
    grid_status         VARCHAR(16) NOT NULL DEFAULT 'NORMAL' CHECK (grid_status IN ('NORMAL', 'DERATED')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users (Strictly COMPANY_MANAGER or DRIVER)
CREATE TABLE users (
    user_id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id           VARCHAR(24) NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
    role                 VARCHAR(20) NOT NULL CHECK (role IN ('COMPANY_MANAGER', 'DRIVER')),
    driver_id            VARCHAR(24),
    full_name            TEXT NOT NULL,
    email                TEXT,
    phone                TEXT NOT NULL,
    password_hash        TEXT NOT NULL,
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    status               VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DEACTIVATED')),
    eco_score            SMALLINT NOT NULL DEFAULT 90 CHECK (eco_score BETWEEN 0 AND 100),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_company_driver UNIQUE (company_id, driver_id),
    CONSTRAINT uq_manager_email UNIQUE (email),
    CONSTRAINT chk_driver_id_required CHECK (
        (role = 'DRIVER' AND driver_id IS NOT NULL) OR
        (role = 'COMPANY_MANAGER')
    )
);

CREATE INDEX idx_users_company_role ON users(company_id, role);

-- 3. Indian Commercial EV Fleet
CREATE TABLE vehicles (
    vehicle_id           VARCHAR(24) PRIMARY KEY,
    company_id           VARCHAR(24) NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
    assigned_driver_id   UUID REFERENCES users(user_id) ON DELETE SET NULL,
    reg_no               TEXT NOT NULL,
    model                TEXT NOT NULL,
    battery_kwh          NUMERIC(6,2) NOT NULL CHECK (battery_kwh > 0),
    soh_pct              NUMERIC(5,2) NOT NULL DEFAULT 100.0 CHECK (soh_pct > 0 AND soh_pct <= 100),
    soc_min_pct          NUMERIC(5,2) NOT NULL DEFAULT 15.0 CHECK (soc_min_pct >= 5 AND soc_min_pct <= 50),
    current_soc          NUMERIC(5,2) NOT NULL CHECK (current_soc >= 0 AND current_soc <= 100),
    curb_weight_kg       NUMERIC(7,2) NOT NULL,
    max_payload_kg       NUMERIC(7,2) NOT NULL CHECK (max_payload_kg > 0),
    connector_type       VARCHAR(24) NOT NULL CHECK (connector_type IN ('CCS2', 'TYPE_2_AC', 'BHARAT_DC_001', 'PROPRIETARY_3W')),
    max_charge_kw        NUMERIC(6,2) NOT NULL CHECK (max_charge_kw > 0),
    reefer_capable       BOOLEAN NOT NULL DEFAULT FALSE,
    reefer_kw            NUMERIC(5,2) NOT NULL DEFAULT 0.0 CHECK (reefer_kw >= 0),
    base_wh_per_km       NUMERIC(6,2) NOT NULL,
    current_geog         GEOGRAPHY(Point, 4326),
    availability_status  VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE' CHECK (availability_status IN ('AVAILABLE', 'ON_JOURNEY', 'CHARGING', 'MAINTENANCE')),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_company_reg UNIQUE (company_id, reg_no)
);

CREATE INDEX idx_vehicles_company_status ON vehicles(company_id, availability_status);
CREATE INDEX idx_vehicles_geog ON vehicles USING GIST(current_geog);

-- 4. Charging Infrastructure (Company, Partner, Public)
CREATE TABLE charging_stations (
    station_id            VARCHAR(24) PRIMARY KEY,
    company_id            VARCHAR(24) REFERENCES companies(company_id) ON DELETE CASCADE,
    name                  TEXT NOT NULL,
    ownership             VARCHAR(16) NOT NULL CHECK (ownership IN ('COMPANY', 'PARTNER', 'PUBLIC')),
    geog                  GEOGRAPHY(Point, 4326) NOT NULL,
    supported_connectors  TEXT[] NOT NULL,
    max_kw                NUMERIC(6,2) NOT NULL CHECK (max_kw > 0),
    ports_total           INT NOT NULL CHECK (ports_total > 0),
    ports_available       INT NOT NULL CHECK (ports_available >= 0 AND ports_available <= ports_total),
    tariff_per_kwh        NUMERIC(6,2) NOT NULL,
    peak_queue_buffer_min INT NOT NULL DEFAULT 0 CHECK (peak_queue_buffer_min >= 0),
    status                VARCHAR(16) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'LIMITED', 'FULL', 'OFFLINE')),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stations_geog ON charging_stations USING GIST(geog);

-- 5. PDVRP Pickup, Delivery & Combined Orders
CREATE TABLE orders (
    order_id          VARCHAR(24) PRIMARY KEY,
    company_id        VARCHAR(24) NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
    order_type        VARCHAR(16) NOT NULL CHECK (order_type IN ('PICKUP', 'DELIVERY', 'COMBINED')),
    pickup_geog       GEOGRAPHY(Point, 4326) NOT NULL,
    drop_geog         GEOGRAPHY(Point, 4326) NOT NULL,
    weight_kg         NUMERIC(7,2) NOT NULL CHECK (weight_kg > 0),
    requires_reefer   BOOLEAN NOT NULL DEFAULT FALSE,
    pickup_window     TSTZRANGE NOT NULL,
    drop_window       TSTZRANGE NOT NULL,
    priority          VARCHAR(16) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status            VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ASSIGNED', 'PICKED_UP', 'DELIVERED', 'CANCELLED')),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_company_status ON orders(company_id, status);

-- 6. Optimization Runs, Route Stops, Stability & Override Audit
CREATE TABLE optimization_runs (
    run_id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id             VARCHAR(24) NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
    parent_run_id          UUID REFERENCES optimization_runs(run_id),
    mode                   VARCHAR(32) NOT NULL CHECK (mode IN ('FULL_SCHEDULE', 'FROZEN_PREFIX_REOPTIMIZE')),
    ambient_temp_c         NUMERIC(5,2) NOT NULL DEFAULT 32.0,
    depot_cap_kw           NUMERIC(8,2) NOT NULL,
    stage1_served          INT NOT NULL,
    stage1_requested       INT NOT NULL,
    stage2_norm_cost       NUMERIC(10,4),
    stability_penalty_val  NUMERIC(8,4) NOT NULL DEFAULT 0.0,
    reshuffled_orders      INT NOT NULL DEFAULT 0,
    infeasibility_diag     JSONB,
    manager_decision       VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (manager_decision IN ('PENDING', 'APPROVED', 'OVERRIDDEN')),
    override_reason        TEXT,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE route_stops (
    stop_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id             UUID NOT NULL REFERENCES optimization_runs(run_id) ON DELETE CASCADE,
    vehicle_id         VARCHAR(24) NOT NULL REFERENCES vehicles(vehicle_id),
    driver_id          UUID NOT NULL REFERENCES users(user_id),
    seq                INT NOT NULL CHECK (seq >= 0),
    stop_type          VARCHAR(16) NOT NULL CHECK (stop_type IN ('DEPOT', 'PICKUP', 'DELIVERY', 'CHARGE')),
    order_id           VARCHAR(24) REFERENCES orders(order_id),
    station_id         VARCHAR(24) REFERENCES charging_stations(station_id),
    is_frozen          BOOLEAN NOT NULL DEFAULT FALSE,
    planned_payload_kg NUMERIC(7,2) NOT NULL DEFAULT 0,
    planned_soc_pct    NUMERIC(5,2) NOT NULL,
    target_charge_soc  NUMERIC(5,2),
    actual_soc_pct     NUMERIC(5,2),
    leg_energy_kwh     NUMERIC(7,3) NOT NULL DEFAULT 0,
    UNIQUE (run_id, vehicle_id, seq)
);

-- 7. Offline-First Driver Telemetry & Sanity Audit (TimescaleDB Hypertable)
CREATE TABLE driver_telemetry_events (
    recorded_at       TIMESTAMPTZ NOT NULL,
    client_event_id   UUID NOT NULL,
    company_id        VARCHAR(24) NOT NULL REFERENCES companies(company_id) ON DELETE CASCADE,
    vehicle_id        VARCHAR(24) NOT NULL REFERENCES vehicles(vehicle_id),
    driver_id         UUID NOT NULL REFERENCES users(user_id),
    event_type        VARCHAR(24) NOT NULL,
    reported_soc_pct  NUMERIC(5,2),
    reported_kwh      NUMERIC(7,3),
    location_geog     GEOGRAPHY(Point, 4326),
    offline_queued    BOOLEAN NOT NULL DEFAULT FALSE,
    sanity_flagged    BOOLEAN NOT NULL DEFAULT FALSE,
    sanity_reason     TEXT,
    PRIMARY KEY (recorded_at, client_event_id)
);

SELECT create_hypertable('driver_telemetry_events', 'recorded_at', if_not_exists => TRUE);
CREATE UNIQUE INDEX idx_telemetry_idempotency ON driver_telemetry_events(client_event_id, recorded_at);
