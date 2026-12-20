from dataclasses import dataclass


@dataclass
class VehiclePhysicsSpec:
    vehicle_id: str
    battery_kwh: float
    soh_pct: float
    soc_min_pct: float
    current_soc: float
    curb_weight_kg: float
    max_payload_kg: float
    connector_type: str
    max_charge_kw: float
    reefer_capable: bool
    reefer_kw: float
    base_wh_per_km: float


def compute_usable_energy_kwh(v: VehiclePhysicsSpec) -> float:
    """Usable energy above safety reserve (SoC_min), scaled by battery SoH."""
    soh = max(0.5, min(1.0, v.soh_pct / 100.0))
    usable_pct = max(0.0, v.current_soc - v.soc_min_pct) / 100.0
    return round(v.battery_kwh * soh * usable_pct, 3)


def estimate_leg_energy_kwh(
    v: VehiclePhysicsSpec,
    distance_km: float,
    duration_min: float,
    payload_kg: float,
    ambient_temp_c: float,
    requires_reefer: bool,
    elev_gain_m: float = 20.0,
    elev_loss_m: float = 12.0,
) -> float:
    """Physics-informed segment energy: dynamic payload, elevation/regen, 42C HVAC, and reefer_kw."""
    load_ratio = min(1.2, payload_kg / max(1.0, v.max_payload_kg))
    drive_kwh = (distance_km * (v.base_wh_per_km / 1000.0)) * (1.0 + 0.18 * load_ratio)

    total_mass_kg = v.curb_weight_kg + payload_kg
    climb_kwh = (total_mass_kg * 9.81 * elev_gain_m) / (3_600_000.0 * 0.85)
    regen_kwh = 0.60 * (total_mass_kg * 9.81 * elev_loss_m) / 3_600_000.0

    hvac_kw = 1.1 if (ambient_temp_c >= 38.0 and v.battery_kwh >= 18.0) else (0.4 if ambient_temp_c >= 38.0 else 0.3)
    reefer_kw = v.reefer_kw if (requires_reefer and v.reefer_capable) else 0.0
    aux_kwh = (hvac_kw + reefer_kw) * (duration_min / 60.0)

    return round(max(0.05, drive_kwh + climb_kwh - regen_kwh + aux_kwh), 3)


def estimate_cc_cv_charge_minutes(
    from_soc: float,
    to_soc: float,
    effective_power_kw: float,
    battery_kwh: float,
) -> int:
    """3-segment piecewise-linear CC-CV charging time model (penalizes >80% CV taper)."""
    if to_soc <= from_soc or effective_power_kw <= 0:
        return 0

    bands = [(0.0, 50.0, 1.0), (50.0, 80.0, 0.82), (80.0, 100.0, 0.35)]
    total_hours = 0.0
    for lo, hi, factor in bands:
        start = max(from_soc, lo)
        end = min(to_soc, hi)
        if end > start:
            kwh = battery_kwh * ((end - start) / 100.0)
            total_hours += kwh / (effective_power_kw * factor)
    return max(1, round(total_hours * 60.0))
