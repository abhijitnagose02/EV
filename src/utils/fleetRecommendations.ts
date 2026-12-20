import { ChargingStation, Driver, PDVRPOrder, Vehicle } from '../types';
import { PLACE_LATLNG, VEHICLE_LATLNG } from '../services/mock/mockData';
import { estimateSegmentEnergyKwh } from './smartEvEngine';

export function getLocationCoords(name: string, vehicleId?: string): { latitude: number; longitude: number } {
  if (vehicleId && VEHICLE_LATLNG[vehicleId]) return VEHICLE_LATLNG[vehicleId];
  if (PLACE_LATLNG[name]) return PLACE_LATLNG[name];
  const lowered = name.toLowerCase();
  const fuzzyKey = Object.keys(PLACE_LATLNG).find((k) =>
    lowered.includes(k.split(' ')[0].toLowerCase())
  );
  if (fuzzyKey) return PLACE_LATLNG[fuzzyKey];
  return { latitude: 21.1458, longitude: 79.0882 };
}

/**
 * Urban road distance in km between two Nagpur coordinates (Haversine x 1.35 circuity factor).
 */
export function computeNagpurDistanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLon / 2);
  const h = s1 * s1 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * s2 * s2;
  const straightKm = 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
  return Number(Math.max(1.2, straightKm * 1.35).toFixed(1));
}

export interface BatteryDropPrediction {
  startBatteryPct: number;
  batteryDropPct: number;
  expectedArrivalBatteryPct: number;
  estimatedEnergyKwh: number;
  reserveStatus: 'Safe' | 'Low' | 'Critical';
  needsChargingStop: boolean;
}

/**
 * Predicts expected drop in battery (%) and arrival SoC after completing a trip to destination.
 */
export function predictTripBatteryDrop(params: {
  vehicle: Vehicle;
  distanceKm: number;
  payloadKg?: number;
  requiresReefer?: boolean;
  ambientTempC?: number;
}): BatteryDropPrediction {
  const { vehicle, distanceKm, payloadKg = 250, requiresReefer = false, ambientTempC = 32 } = params;
  const durationMin = Math.max(10, Math.round((distanceKm / 24) * 60));
  const estimatedEnergyKwh = estimateSegmentEnergyKwh({
    vehicle,
    distanceKm,
    durationMin,
    payloadKg,
    ambientTempC,
    requiresReefer,
  });
  const usablePackKwh = Math.max(1, vehicle.batteryCapacityKwh * ((vehicle.batteryHealthPct || 95) / 100));
  const batteryDropPct = Math.min(100, Math.max(1, Math.round((estimatedEnergyKwh / usablePackKwh) * 100)));
  const expectedArrivalBatteryPct = Math.max(0, Math.round(vehicle.currentBatteryPct - batteryDropPct));
  const socMin = vehicle.socMinPct ?? 15;
  const reserveStatus: BatteryDropPrediction['reserveStatus'] =
    expectedArrivalBatteryPct >= 25 ? 'Safe' : expectedArrivalBatteryPct >= socMin ? 'Low' : 'Critical';

  return {
    startBatteryPct: Math.round(vehicle.currentBatteryPct),
    batteryDropPct,
    expectedArrivalBatteryPct,
    estimatedEnergyKwh,
    reserveStatus,
    needsChargingStop: expectedArrivalBatteryPct < 22,
  };
}

export interface AssignmentRecommendation {
  vehicle: Vehicle;
  driver: Driver;
  reason: string;
  sufficientBattery: boolean;
  estimatedEnergyKwh: number;
  expectedArrivalBatteryPct: number;
  batteryDropPct: number;
  deadheadKm: number;
  deliveryKm: number;
  totalDistanceKm: number;
  estimatedDurationMin: number;
  recommendedStation?: ChargingStation;
}

export interface LocationAllocationOutcome {
  status: 'Available' | 'Busy';
  allBusy: boolean;
  busySummary: {
    totalFleet: number;
    available: number;
    onJourney: number;
    charging: number;
    maintenance: number;
  };
  busyMessage?: string;
  recommendation: AssignmentRecommendation | null;
}

function findBestStationForVehicle(
  vehicle: Vehicle,
  stations: ChargingStation[],
  nearCoord: { latitude: number; longitude: number }
): ChargingStation | undefined {
  const usableStations = stations
    .filter(
      (st) =>
        st.availability !== 'Offline' &&
        st.availableConnectors > 0 &&
        st.chargingTypes.includes(vehicle.chargingType)
    )
    .sort((a, b) => {
      const distA = computeNagpurDistanceKm(nearCoord, getLocationCoords(a.name));
      const distB = computeNagpurDistanceKm(nearCoord, getLocationCoords(b.name));
      return distA - distB;
    });
  return usableStations[0];
}

/**
 * Location-aware Available Vehicle Allocation.
 * Strictly filters for `Available` vehicles nearest the pickup location with payload/battery fit.
 * Explicitly reports `Busy` when no available vehicle can handle the trip.
 */
export function allocateVehicleByLocation(params: {
  vehicles: Vehicle[];
  drivers: Driver[];
  stations?: ChargingStation[];
  pickupLocation: string;
  dropLocation: string;
  payloadKg?: number;
  requiresReefer?: boolean;
  distanceOverrideKm?: number;
}): LocationAllocationOutcome {
  const {
    vehicles,
    drivers,
    stations = [],
    pickupLocation,
    dropLocation,
    payloadKg = 250,
    requiresReefer = false,
    distanceOverrideKm,
  } = params;

  const busySummary = {
    totalFleet: vehicles.length,
    available: vehicles.filter((v) => v.status === 'Available').length,
    onJourney: vehicles.filter((v) => v.status === 'On Journey').length,
    charging: vehicles.filter((v) => v.status === 'Charging').length,
    maintenance: vehicles.filter((v) => v.status === 'Maintenance').length,
  };

  const availableDrivers = drivers.filter((d) => d.accountStatus === 'Active');
  const availableVehicles = vehicles.filter((v) => {
    if (v.status !== 'Available') return false;
    if ((v.maxPayloadKg ?? 750) < payloadKg) return false;
    if (requiresReefer && !v.reeferCapable) return false;
    return true;
  });

  if (availableVehicles.length === 0 || availableDrivers.length === 0) {
    const busyReasons: string[] = [];
    if (busySummary.onJourney > 0) busyReasons.push(`${busySummary.onJourney} on trip`);
    if (busySummary.charging > 0) busyReasons.push(`${busySummary.charging} charging`);
    if (busySummary.maintenance > 0) busyReasons.push(`${busySummary.maintenance} in service`);

    const msg =
      busySummary.available === 0
        ? `All vehicles are currently Busy (${busyReasons.join(', ') || 'none free'}).`
        : `No free vehicle can carry ${payloadKg} kg${requiresReefer ? ' with cold-chain cooling' : ''} right now (matching EVs are Busy).`;

    return {
      status: 'Busy',
      allBusy: true,
      busySummary,
      busyMessage: msg,
      recommendation: null,
    };
  }

  const pickupCoord = getLocationCoords(pickupLocation);
  const dropCoord = getLocationCoords(dropLocation);
  const deliveryKm =
    distanceOverrideKm && distanceOverrideKm > 0
      ? distanceOverrideKm
      : computeNagpurDistanceKm(pickupCoord, dropCoord);

  const scored = availableVehicles
    .map((v) => {
      const vCoord = getLocationCoords(v.location, v.id);
      const deadheadKm = computeNagpurDistanceKm(vCoord, pickupCoord);
      const totalDistanceKm = Number((deadheadKm + deliveryKm).toFixed(1));
      const dropPred = predictTripBatteryDrop({
        vehicle: v,
        distanceKm: totalDistanceKm,
        payloadKg,
        requiresReefer,
      });
      const recStation = dropPred.needsChargingStop
        ? findBestStationForVehicle(v, stations, dropCoord)
        : undefined;
      const driver =
        availableDrivers.find((d) => d.id === v.assignedDriverId) ||
        [...availableDrivers].sort((a, b) => b.avgEfficiencyScore - a.avgEfficiencyScore)[0];

      // Lower score is better: prioritize sufficient arrival SoC, then closest to pickup location
      const penalty = dropPred.expectedArrivalBatteryPct < 15 ? 40 : 0;
      const score = deadheadKm + penalty - v.currentBatteryPct * 0.08;
      return {
        v,
        driver,
        deadheadKm,
        totalDistanceKm,
        dropPred,
        recStation,
        score,
      };
    })
    .sort((a, b) => a.score - b.score);

  const best = scored[0];
  const sufficientBattery = best.dropPred.expectedArrivalBatteryPct >= (best.v.socMinPct ?? 15);
  const durationMin = Math.max(15, Math.round((best.totalDistanceKm / 24) * 60) + (best.recStation ? 20 : 0));

  const reason = sufficientBattery
    ? `${best.v.id} (${best.v.location}) is only ${best.deadheadKm} km from ${pickupLocation}. Battery will drop by ~${best.dropPred.batteryDropPct}% (${best.dropPred.startBatteryPct}% → ${best.dropPred.expectedArrivalBatteryPct}% at destination). Driver: ${best.driver.name}.`
    : `${best.v.id} is closest to ${pickupLocation} (${best.deadheadKm} km away), but trip uses ~${best.dropPred.batteryDropPct}% battery. Recommended quick charge at ${best.recStation?.name || 'nearest station'}.`;

  return {
    status: 'Available',
    allBusy: false,
    busySummary,
    recommendation: {
      vehicle: best.v,
      driver: best.driver,
      reason,
      sufficientBattery,
      estimatedEnergyKwh: best.dropPred.estimatedEnergyKwh,
      expectedArrivalBatteryPct: best.dropPred.expectedArrivalBatteryPct,
      batteryDropPct: best.dropPred.batteryDropPct,
      deadheadKm: best.deadheadKm,
      deliveryKm,
      totalDistanceKm: best.totalDistanceKm,
      estimatedDurationMin: durationMin,
      recommendedStation: best.recStation,
    },
  };
}

/**
 * Legacy-compatible wrapper preserving callers passing distanceKm directly.
 */
export function recommendBestAssignment(
  vehicles: Vehicle[],
  drivers: Driver[],
  distanceKm: number,
  pickupLocation = 'MIHAN Central Depot',
  dropLocation = 'Sitabuldi Zero Mile',
  stations: ChargingStation[] = []
): AssignmentRecommendation | null {
  return allocateVehicleByLocation({
    vehicles,
    drivers,
    stations,
    pickupLocation,
    dropLocation,
    distanceOverrideKm: distanceKm,
  }).recommendation;
}

export interface TripPlanStop {
  id: string;
  orderId?: string;
  kind: 'pickup' | 'delivery' | 'charge';
  title: string;
  location: string;
  distanceKm: number;
  etaMin: number;
  cargoKg: number;
  batteryDropPct: number;
  batteryAfterPct: number;
  stationId?: string;
}

export interface VehicleTripPlan {
  vehicleId: string;
  vehicleModel: string;
  driverId?: string;
  driverName: string;
  vehicleStatus: Vehicle['status'];
  startLocation: string;
  startBatteryPct: number;
  expectedBatteryDropPct: number;
  expectedArrivalBatteryPct: number;
  totalDistanceKm: number;
  estimatedDurationMin: number;
  estimatedCostInr: number;
  stops: TripPlanStop[];
  editedManually?: boolean;
}

/**
 * Builds complete, plain-English trip plans for every vehicle from current orders.
 */
export function buildCompleteTripPlans(
  vehicles: Vehicle[],
  drivers: Driver[],
  orders: PDVRPOrder[],
  stations: ChargingStation[]
): VehicleTripPlan[] {
  const assignedByVehicle: Record<string, PDVRPOrder[]> = {};
  vehicles.forEach((v) => {
    assignedByVehicle[v.id] = [];
  });

  // Allocate orders matching already-assigned vehicles first, then nearest Available EVs
  const pendingOrders: PDVRPOrder[] = [];
  orders.forEach((o) => {
    if (o.assignedVehicleId && assignedByVehicle[o.assignedVehicleId]) {
      assignedByVehicle[o.assignedVehicleId].push(o);
    } else if (o.status !== 'Completed') {
      pendingOrders.push(o);
    }
  });

  pendingOrders.forEach((o) => {
    const alloc = allocateVehicleByLocation({
      vehicles: vehicles.filter((v) => assignedByVehicle[v.id].length < 3),
      drivers,
      stations,
      pickupLocation: o.pickupLocation,
      dropLocation: o.dropLocation,
      payloadKg: o.weightKg,
      requiresReefer: o.requiresReefer,
      distanceOverrideKm: o.distanceKm,
    });
    if (alloc.recommendation) {
      assignedByVehicle[alloc.recommendation.vehicle.id].push(o);
    }
  });

  return vehicles.map((v) => {
    const drv = drivers.find((d) => d.id === v.assignedDriverId);
    const vOrders = assignedByVehicle[v.id] || [];
    const stops: TripPlanStop[] = [];
    let runningSoc = Math.round(v.currentBatteryPct);
    let totalKm = 0;
    let totalMin = 0;
    let totalDrop = 0;
    let totalCostInr = 0;
    let prevCoord = getLocationCoords(v.location, v.id);

    vOrders.forEach((ord, idx) => {
      const pickCoord = getLocationCoords(ord.pickupLocation);
      const dropCoord = getLocationCoords(ord.dropLocation);
      const approachKm = computeNagpurDistanceKm(prevCoord, pickCoord);
      const legKm = ord.distanceKm || computeNagpurDistanceKm(pickCoord, dropCoord);
      const combinedKm = Number((approachKm + legKm).toFixed(1));
      const pred = predictTripBatteryDrop({
        vehicle: { ...v, currentBatteryPct: runningSoc },
        distanceKm: combinedKm,
        payloadKg: ord.weightKg,
        requiresReefer: ord.requiresReefer,
      });
      const eta = Math.max(12, Math.round((combinedKm / 24) * 60));

      totalKm = Number((totalKm + combinedKm).toFixed(1));
      totalMin += eta;
      totalDrop += pred.batteryDropPct;
      totalCostInr += Math.round(pred.estimatedEnergyKwh * 9.5);
      runningSoc = pred.expectedArrivalBatteryPct;

      stops.push({
        id: `${v.id}-stop-${idx}-${ord.id}`,
        orderId: ord.id,
        kind: 'delivery',
        title: `${ord.id}: ${ord.pickupLocation.split(' ')[0]} → ${ord.dropLocation}`,
        location: ord.dropLocation,
        distanceKm: combinedKm,
        etaMin: eta,
        cargoKg: ord.weightKg,
        batteryDropPct: pred.batteryDropPct,
        batteryAfterPct: runningSoc,
      });

      if (runningSoc < 24) {
        const ch = findBestStationForVehicle(v, stations, dropCoord);
        if (ch) {
          const toTarget = Math.min(80, runningSoc + 45);
          const chargeMin = 22;
          totalMin += chargeMin;
          totalCostInr += Math.round(((toTarget - runningSoc) / 100) * v.batteryCapacityKwh * ch.costPerKwh);
          runningSoc = toTarget;
          stops.push({
            id: `${v.id}-chg-${idx}-${ch.id}`,
            kind: 'charge',
            title: `Charge at ${ch.name}`,
            location: ch.location,
            distanceKm: 2.1,
            etaMin: chargeMin,
            cargoKg: 0,
            batteryDropPct: -45,
            batteryAfterPct: runningSoc,
            stationId: ch.id,
          });
        }
      }
      prevCoord = dropCoord;
    });

    const netDrop = Math.max(0, Math.round(v.currentBatteryPct) - runningSoc);
    return {
      vehicleId: v.id,
      vehicleModel: v.model,
      driverId: drv?.id,
      driverName: drv?.name || 'Unassigned',
      vehicleStatus: v.status,
      startLocation: v.location,
      startBatteryPct: Math.round(v.currentBatteryPct),
      expectedBatteryDropPct: stops.some((s) => s.kind === 'charge') ? totalDrop : netDrop,
      expectedArrivalBatteryPct: runningSoc,
      totalDistanceKm: totalKm,
      estimatedDurationMin: totalMin,
      estimatedCostInr: totalCostInr,
      stops,
      editedManually: false,
    };
  });
}

/**
 * Recalculates expected battery drop & metrics after the manager manually edits stops or vehicle.
 */
export function recalculateEditedTripPlan(
  plan: VehicleTripPlan,
  vehicle: Vehicle,
  stations: ChargingStation[]
): VehicleTripPlan {
  let runningSoc = Math.round(vehicle.currentBatteryPct);
  let totalKm = 0;
  let totalMin = 0;
  let totalDrop = 0;
  let totalCostInr = 0;

  const updatedStops = plan.stops.map((st) => {
    if (st.kind === 'charge') {
      const ch = stations.find((s) => s.id === st.stationId) || stations[0];
      const gain = Math.max(20, Math.min(85 - runningSoc, 45));
      const newSoc = Math.min(90, runningSoc + gain);
      totalKm = Number((totalKm + st.distanceKm).toFixed(1));
      totalMin += 20;
      if (ch) {
        totalCostInr += Math.round((gain / 100) * vehicle.batteryCapacityKwh * ch.costPerKwh);
      }
      runningSoc = newSoc;
      return {
        ...st,
        title: ch ? `Charge at ${ch.name}` : st.title,
        location: ch?.location || st.location,
        batteryDropPct: -gain,
        batteryAfterPct: runningSoc,
      };
    }

    const pred = predictTripBatteryDrop({
      vehicle: { ...vehicle, currentBatteryPct: runningSoc },
      distanceKm: st.distanceKm,
      payloadKg: st.cargoKg || 250,
    });
    totalKm = Number((totalKm + st.distanceKm).toFixed(1));
    totalMin += st.etaMin;
    totalDrop += pred.batteryDropPct;
    totalCostInr += Math.round(pred.estimatedEnergyKwh * 9.5);
    runningSoc = pred.expectedArrivalBatteryPct;
    return {
      ...st,
      batteryDropPct: pred.batteryDropPct,
      batteryAfterPct: runningSoc,
    };
  });

  return {
    ...plan,
    vehicleId: vehicle.id,
    vehicleModel: vehicle.model,
    startLocation: vehicle.location,
    startBatteryPct: Math.round(vehicle.currentBatteryPct),
    expectedBatteryDropPct: totalDrop,
    expectedArrivalBatteryPct: runningSoc,
    totalDistanceKm: totalKm,
    estimatedDurationMin: totalMin,
    estimatedCostInr: totalCostInr,
    stops: updatedStops,
    editedManually: true,
  };
}
