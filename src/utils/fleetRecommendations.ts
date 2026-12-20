import { ChargingStation, Driver, Journey, PDVRPOrder, Vehicle } from '../types';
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

export interface VehicleBusyInfo {
  isBusy: boolean;
  reasonLabel: string;
  firstDeliveryMin: number;
  availableAfterClock: string;
  nextFreeLocation: string;
}

export interface AssignmentRecommendation {
  vehicle: Vehicle;
  driver: Driver;
  reason: string;
  reasonsList: string[];
  sufficientBattery: boolean;
  estimatedEnergyKwh: number;
  expectedArrivalBatteryPct: number;
  batteryDropPct: number;
  deadheadKm: number;
  deliveryKm: number;
  totalDistanceKm: number;
  estimatedDurationMin: number;
  recommendedStation?: ChargingStation;
  queuedAfterFirstDelivery: boolean;
  firstDeliveryEstimatedMin?: number;
  firstDeliveryLabel?: string;
  availableAfterClock?: string;
  totalWithWaitMin?: number;
}

export interface LocationAllocationOutcome {
  status: 'Available' | 'Busy';
  allBusy: boolean;
  queuedAfterFirstDelivery: boolean;
  busySummary: {
    totalFleet: number;
    available: number;
    onJourney: number;
    charging: number;
    maintenance: number;
  };
  busyMessage?: string;
  recommendation: AssignmentRecommendation | null;
  queuedRecommendation?: AssignmentRecommendation | null;
}

function formatClockAfterMin(offsetMin: number): string {
  const dt = new Date(Date.now() + Math.max(0, offsetMin) * 60_000);
  const hh = dt.getHours();
  const mm = dt.getMinutes();
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const hh12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(hh12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${ampm}`;
}

/**
 * Determines whether an EV is already occupied by an active/scheduled delivery or charging/service,
 * and estimates when its first delivery will finish.
 */
export function getVehicleBusyInfo(
  vehicle: Vehicle,
  journeys: Journey[] = [],
  orders: PDVRPOrder[] = []
): VehicleBusyInfo {
  const activeJourney = journeys.find(
    (j) =>
      j.vehicleId === vehicle.id &&
      (j.status === 'Active' || j.status === 'Paused' || j.status === 'Scheduled')
  );
  const activeOrder = orders.find(
    (o) =>
      o.assignedVehicleId === vehicle.id &&
      (o.status === 'Assigned' || o.status === 'Picked Up')
  );

  if (vehicle.status === 'Maintenance') {
    return {
      isBusy: true,
      reasonLabel: 'In Maintenance Bay',
      firstDeliveryMin: 180,
      availableAfterClock: formatClockAfterMin(180),
      nextFreeLocation: vehicle.location,
    };
  }

  if (vehicle.status === 'Charging') {
    const chMin = 24;
    return {
      isBusy: true,
      reasonLabel: 'Currently Charging (~24 min)',
      firstDeliveryMin: chMin,
      availableAfterClock: formatClockAfterMin(chMin),
      nextFreeLocation: vehicle.location,
    };
  }

  if (vehicle.status === 'On Journey' || activeJourney || activeOrder) {
    const estFirstMin = activeJourney
      ? Math.max(15, activeJourney.estimatedDurationMin || Math.round((activeJourney.distanceKm / 24) * 60))
      : activeOrder
        ? Math.max(15, Math.round(((activeOrder.distanceKm || 12) / 24) * 60) + 6)
        : 28;
    const label = activeJourney
      ? `${activeJourney.id} → ${activeJourney.destination}`
      : activeOrder
        ? `${activeOrder.id} → ${activeOrder.dropLocation}`
        : `Active Trip (${vehicle.location})`;
    const endLoc = activeJourney?.destination || activeOrder?.dropLocation || vehicle.location;

    return {
      isBusy: true,
      reasonLabel: `${label} (~${estFirstMin} min)`,
      firstDeliveryMin: estFirstMin,
      availableAfterClock: formatClockAfterMin(estFirstMin),
      nextFreeLocation: endLoc,
    };
  }

  return {
    isBusy: false,
    reasonLabel: 'Available Now',
    firstDeliveryMin: 0,
    availableAfterClock: 'Now',
    nextFreeLocation: vehicle.location,
  };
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
 * Never allocates an already-busy EV to a new concurrent schedule.
 * If all matching EVs are busy, provides a queued recommendation explicitly marked ONLY AFTER
 * the first delivery completes, including estimated time for both deliveries.
 */
export function allocateVehicleByLocation(params: {
  vehicles: Vehicle[];
  drivers: Driver[];
  stations?: ChargingStation[];
  journeys?: Journey[];
  orders?: PDVRPOrder[];
  excludedVehicleIds?: string[];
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
    journeys = [],
    orders = [],
    excludedVehicleIds = [],
    pickupLocation,
    dropLocation,
    payloadKg = 250,
    requiresReefer = false,
    distanceOverrideKm,
  } = params;

  const busyMap: Record<string, VehicleBusyInfo> = {};
  vehicles.forEach((v) => {
    busyMap[v.id] = getVehicleBusyInfo(v, journeys, orders);
  });

  const busySummary = {
    totalFleet: vehicles.length,
    available: vehicles.filter((v) => !busyMap[v.id].isBusy).length,
    onJourney: vehicles.filter((v) => v.status === 'On Journey' || (v.status === 'Available' && busyMap[v.id].isBusy)).length,
    charging: vehicles.filter((v) => v.status === 'Charging').length,
    maintenance: vehicles.filter((v) => v.status === 'Maintenance').length,
  };

  const availableDrivers = drivers.filter((d) => d.accountStatus === 'Active');
  const excludedSet = new Set(excludedVehicleIds);

  const compatibleVehicles = vehicles.filter((v) => {
    if (excludedSet.has(v.id)) return false;
    if (v.status === 'Maintenance') return false;
    if ((v.maxPayloadKg ?? 750) < payloadKg) return false;
    if (requiresReefer && !v.reeferCapable) return false;
    return true;
  });

  const idleVehicles = compatibleVehicles.filter((v) => !busyMap[v.id].isBusy);
  const busySchedulableVehicles = compatibleVehicles.filter((v) => busyMap[v.id].isBusy);

  const pickupCoord = getLocationCoords(pickupLocation);
  const dropCoord = getLocationCoords(dropLocation);
  const deliveryKm =
    distanceOverrideKm && distanceOverrideKm > 0
      ? distanceOverrideKm
      : computeNagpurDistanceKm(pickupCoord, dropCoord);

  const buildCandidate = (v: Vehicle, isQueued: boolean): AssignmentRecommendation & { score: number } => {
    const bInfo = busyMap[v.id];
    const startCoord = isQueued
      ? getLocationCoords(bInfo.nextFreeLocation)
      : getLocationCoords(v.location, v.id);
    const deadheadKm = computeNagpurDistanceKm(startCoord, pickupCoord);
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

    const sufficientBattery = dropPred.expectedArrivalBatteryPct >= (v.socMinPct ?? 15);
    const newDeliveryMin = Math.max(15, Math.round((totalDistanceKm / 24) * 60) + 6 + (recStation ? 20 : 0));
    const firstMin = isQueued ? bInfo.firstDeliveryMin : 0;
    const totalWithWaitMin = firstMin + newDeliveryMin;

    const skippedBusyNote = vehicles
      .filter((ov) => ov.id !== v.id && busyMap[ov.id].isBusy && ov.status !== 'Maintenance')
      .slice(0, 2)
      .map((ov) => `${ov.id} skipped (Busy: ${busyMap[ov.id].reasonLabel})`);

    const reasonsList: string[] = [
      isQueued
        ? `All idle EVs are busy; ${v.id} finishes its 1st delivery (${bInfo.reasonLabel}) around ${bInfo.availableAfterClock} before starting this route.`
        : `${v.id} is completely free at ${v.location}, only ${deadheadKm} km from pickup (${pickupLocation}).`,
      `Payload fit: carries ${payloadKg} kg within ${v.maxPayloadKg ?? 750} kg capacity (${v.chargingType}${requiresReefer ? ' • Cold-Chain' : ''}).`,
      sufficientBattery
        ? `Battery prediction: ${dropPred.startBatteryPct}% start → -${dropPred.batteryDropPct}% drop → ${dropPred.expectedArrivalBatteryPct}% safe arrival reserve.`
        : `Low reserve check: -${dropPred.batteryDropPct}% trip drop requires quick charge at ${recStation?.name || 'nearest compatible station'}.`,
      isQueued
        ? `Schedule window: 1st delivery ~${firstMin} min + new delivery ~${newDeliveryMin} min = ${totalWithWaitMin} min total.`
        : `Estimated delivery duration: ~${newDeliveryMin} min (${totalDistanceKm} km total road distance).`,
      ...skippedBusyNote,
    ];

    const penalty = (dropPred.expectedArrivalBatteryPct < 15 ? 40 : 0) + firstMin * 0.45;
    const score = deadheadKm + penalty - v.currentBatteryPct * 0.08;

    return {
      vehicle: v,
      driver,
      reason: reasonsList[0] + ' ' + reasonsList[2],
      reasonsList,
      sufficientBattery,
      estimatedEnergyKwh: dropPred.estimatedEnergyKwh,
      expectedArrivalBatteryPct: dropPred.expectedArrivalBatteryPct,
      batteryDropPct: dropPred.batteryDropPct,
      deadheadKm,
      deliveryKm,
      totalDistanceKm,
      estimatedDurationMin: newDeliveryMin,
      recommendedStation: recStation,
      queuedAfterFirstDelivery: isQueued,
      firstDeliveryEstimatedMin: isQueued ? firstMin : undefined,
      firstDeliveryLabel: isQueued ? bInfo.reasonLabel : undefined,
      availableAfterClock: isQueued ? bInfo.availableAfterClock : 'Now',
      totalWithWaitMin,
      score,
    };
  };

  if (idleVehicles.length > 0 && availableDrivers.length > 0) {
    const bestIdle = idleVehicles.map((v) => buildCandidate(v, false)).sort((a, b) => a.score - b.score)[0];
    return {
      status: 'Available',
      allBusy: false,
      queuedAfterFirstDelivery: false,
      busySummary,
      recommendation: bestIdle,
      queuedRecommendation: null,
    };
  }

  // No truly idle EV -> check if a busy EV can take it ONLY AFTER its 1st delivery completes
  if (busySchedulableVehicles.length > 0 && availableDrivers.length > 0) {
    const bestQueued = busySchedulableVehicles
      .map((v) => buildCandidate(v, true))
      .sort((a, b) => (a.totalWithWaitMin ?? 999) - (b.totalWithWaitMin ?? 999))[0];

    const busyMsg = `All free EVs are occupied (${busySummary.onJourney} on delivery, ${busySummary.charging} charging). ${bestQueued.vehicle.id} can only be allotted AFTER its 1st delivery completes (~${bestQueued.firstDeliveryEstimatedMin} min, around ${bestQueued.availableAfterClock}). Est. time for this delivery: ${bestQueued.estimatedDurationMin} min (Total: ${bestQueued.totalWithWaitMin} min).`;

    return {
      status: 'Busy',
      allBusy: true,
      queuedAfterFirstDelivery: true,
      busySummary,
      busyMessage: busyMsg,
      recommendation: null,
      queuedRecommendation: bestQueued,
    };
  }

  return {
    status: 'Busy',
    allBusy: true,
    queuedAfterFirstDelivery: false,
    busySummary,
    busyMessage: `No vehicle available right now for ${payloadKg} kg${requiresReefer ? ' (Cold-Chain)' : ''}.`,
    recommendation: null,
    queuedRecommendation: null,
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

  // Include only confirmed/assigned orders in committed fleet trip plans;
  // Pending orders wait in the Optimize queue for explicit Manager Accept / Reject / Edit.
  orders.forEach((o) => {
    if (o.assignedVehicleId && assignedByVehicle[o.assignedVehicleId] && o.status !== 'Pending') {
      assignedByVehicle[o.assignedVehicleId].push(o);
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
