import { ChargingStation, Vehicle } from '../types';
import { estimateCCCVChargeMinutes, estimateSegmentEnergyKwh } from '../utils/smartEvEngine';

export type TrafficCongestionLevel = 'Smooth' | 'Moderate' | 'Heavy' | 'Severe';
export type TrafficDataSource = 'tomtom_live' | 'nagpur_traffic_estimate';

export interface RouteTrafficOverlay {
  routeId: string;
  vehicleId: string;
  label: string;
  origin: string;
  destination: string;
  polyline: Array<{ latitude: number; longitude: number }>;
  highTrafficSegments?: Array<Array<{ latitude: number; longitude: number }>>;
  color: string;
  speedKmh: number;
  delayMin: number;
  congestionLevel: TrafficCongestionLevel;
  distanceKm: number;
  source: TrafficDataSource;
}

export interface HighTrafficArea {
  id: string;
  areaName: string;
  latitude: number;
  longitude: number;
  currentSpeedKmh: number;
  freeFlowSpeedKmh: number;
  congestionLevel: TrafficCongestionLevel;
  isHighTraffic: boolean;
  color: string;
  source: TrafficDataSource;
}

export function congestionColor(level: TrafficCongestionLevel): string {
  switch (level) {
    case 'Smooth':
      return '#059669';
    case 'Moderate':
      return '#D97706';
    case 'Heavy':
      return '#DC2626';
    case 'Severe':
      return '#B91C1C';
  }
}

export function buildTomTomTrafficTileUrl(apiKey: string): string {
  return `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?tileSize=256&key=${encodeURIComponent(apiKey.trim())}`;
}

export interface TomTomTrafficSnapshot {
  source: TrafficDataSource;
  currentSpeedKmh: number;
  freeFlowSpeedKmh: number;
  congestionRatio: number; // 0..1 (1 = free flow)
  congestionLevel: TrafficCongestionLevel;
  trafficDelayMin: number;
  distanceKm: number;
  roadClosure: boolean;
  confidence: number;
  routePolyline?: Array<{ latitude: number; longitude: number }>;
  highTrafficSegments?: Array<Array<{ latitude: number; longitude: number }>>;
  checkedAt: string;
  errorNote?: string;
}

export interface DeliveryEtaBreakdown {
  totalDeliveryTimeMin: number;
  driveTimeMin: number;
  trafficDelayMin: number;
  chargingTimeMin: number;
  loadingServiceMin: number;
  estimatedArrivalClock: string;
  effectiveSpeedKmh: number;
  vehicleTopSpeedKmh: number;
  trafficSpeedKmh: number;
  congestionLevel: TrafficCongestionLevel;
  trafficSource: TrafficDataSource;
  energyRequiredKwh: number;
  batteryDropPct: number;
  expectedArrivalBatteryPct: number;
  needsChargingStop: boolean;
  recommendedStationName?: string;
  summaryText: string;
}

export function getDefaultTomTomApiKey(): string {
  return (process.env.EXPO_PUBLIC_TOMTOM_API_KEY || 'viLjTVp6GXqTt6q3gffIrojSV5bdqGVW').trim();
}

export function getVehicleMaxCruiseSpeedKmh(vehicle: Vehicle): number {
  const m = vehicle.model.toLowerCase();
  if (m.includes('treo') || vehicle.batteryCapacityKwh <= 9) return 45;
  if (m.includes('euler') || vehicle.batteryCapacityKwh <= 14) return 55;
  return 68;
}

function classifyCongestion(
  ratio: number,
  delayMin: number,
  currentSpeedKmh = 35,
  roadClosure = false
): TrafficCongestionLevel {
  if (roadClosure || ratio < 0.55 || delayMin >= 10 || currentSpeedKmh <= 20) return 'Severe';
  if (ratio < 0.72 || delayMin >= 4 || currentSpeedKmh <= 25) return 'Heavy';
  if (ratio < 0.86 || delayMin >= 2 || currentSpeedKmh <= 32) return 'Moderate';
  return 'Smooth';
}

function formatEtaFromNow(totalMin: number): string {
  const arrival = new Date(Date.now() + Math.max(1, totalMin) * 60_000);
  const hh = arrival.getHours();
  const mm = arrival.getMinutes();
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const hh12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(hh12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${ampm}`;
}

/**
 * Fallback Nagpur weekday hourly traffic estimator (used when TomTom API key is not set or offline).
 */
export function buildEstimatedNagpurTraffic(
  fallbackDistanceKm: number,
  errorNote?: string
): TomTomTrafficSnapshot {
  const hour = new Date().getHours();
  const isPeak = (hour >= 8 && hour < 11) || (hour >= 17 && hour < 20);
  const isMidday = hour >= 11 && hour < 17;
  const freeFlowSpeedKmh = 38;
  const ratio = isPeak ? 0.58 : isMidday ? 0.74 : 0.90;
  const currentSpeedKmh = Math.round(freeFlowSpeedKmh * ratio);
  const freeTimeMin = (fallbackDistanceKm / freeFlowSpeedKmh) * 60;
  const actualTimeMin = (fallbackDistanceKm / Math.max(10, currentSpeedKmh)) * 60;
  const trafficDelayMin = Math.max(1, Math.round(actualTimeMin - freeTimeMin));

  return {
    source: 'nagpur_traffic_estimate',
    currentSpeedKmh,
    freeFlowSpeedKmh,
    congestionRatio: ratio,
    congestionLevel: classifyCongestion(ratio, trafficDelayMin, currentSpeedKmh),
    trafficDelayMin,
    distanceKm: Number(fallbackDistanceKm.toFixed(1)),
    roadClosure: false,
    confidence: 0.7,
    checkedAt: new Date().toTimeString().slice(0, 5),
    errorNote,
  };
}

/**
 * Fetches real-time route traffic from TomTom Routing v1 + Traffic Flow Segment Data v4.
 * Falls back gracefully to clearly-tagged Nagpur hourly traffic estimation when key is absent/offline.
 */
export async function fetchTomTomRouteAndTraffic(params: {
  apiKey?: string;
  originLat: number;
  originLon: number;
  destLat: number;
  destLon: number;
  fallbackDistanceKm: number;
  vehicleMaxSpeedKmh?: number;
}): Promise<TomTomTrafficSnapshot> {
  const {
    apiKey,
    originLat,
    originLon,
    destLat,
    destLon,
    fallbackDistanceKm,
    vehicleMaxSpeedKmh = 60,
  } = params;

  const cleanKey = (apiKey || '').trim();
  if (!cleanKey) {
    return buildEstimatedNagpurTraffic(fallbackDistanceKm);
  }

  const midLat = ((originLat + destLat) / 2).toFixed(5);
  const midLon = ((originLon + destLon) / 2).toFixed(5);
  const routeUrl = `https://api.tomtom.com/routing/1/calculateRoute/${originLat},${originLon}:${destLat},${destLon}/json?traffic=true&sectionType=traffic&travelMode=car&vehicleMaxSpeed=${Math.round(vehicleMaxSpeedKmh)}&routeType=fastest&key=${encodeURIComponent(cleanKey)}`;
  const flowUrl = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${midLat},${midLon}&unit=KMPH&key=${encodeURIComponent(cleanKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);

  try {
    const [routeRes, flowRes] = await Promise.all([
      fetch(routeUrl, { signal: controller.signal }),
      fetch(flowUrl, { signal: controller.signal }).catch(() => null),
    ]);

    if (!routeRes.ok) {
      let msg = `TomTom HTTP ${routeRes.status}`;
      try {
        const errJson = await routeRes.json();
        msg = errJson?.detailedError?.message || errJson?.error?.description || msg;
      } catch {
        // Use HTTP status when response body is not JSON
      }
      return buildEstimatedNagpurTraffic(fallbackDistanceKm, msg);
    }

    const routeJson = await routeRes.json();
    const summary = routeJson?.routes?.[0]?.summary;
    const legsPoints: Array<{ latitude: number; longitude: number }> =
      routeJson?.routes?.[0]?.legs?.[0]?.points || [];
    const sections: Array<Record<string, unknown>> = routeJson?.routes?.[0]?.sections || [];

    const highTrafficSegments: Array<Array<{ latitude: number; longitude: number }>> = [];
    if (legsPoints.length >= 2 && Array.isArray(sections)) {
      sections.forEach((sec) => {
        if (sec?.sectionType !== 'TRAFFIC') return;
        const mag = Number(sec?.magnitudeOfDelay ?? 0);
        const cat = String(sec?.simpleCategory ?? '');
        const spd = Number(sec?.effectiveSpeedInKmh ?? 99);
        if (mag >= 2 || cat === 'JAM' || spd <= 25) {
          const startIdx = Math.max(0, Number(sec?.startPointIndex ?? 0));
          const endIdx = Math.min(legsPoints.length - 1, Number(sec?.endPointIndex ?? 0));
          if (endIdx > startIdx) {
            highTrafficSegments.push(legsPoints.slice(startIdx, endIdx + 1));
          }
        }
      });
    }

    const lengthMeters = Number(summary?.lengthInMeters || fallbackDistanceKm * 1000);
    const travelSec = Number(summary?.travelTimeInSeconds || 0);
    const delaySec = Number(summary?.trafficDelayInSeconds || 0);
    const distanceKm = Number((lengthMeters / 1000).toFixed(1));

    let currentSpeedKmh = travelSec > 0 ? Math.round((distanceKm / (travelSec / 3600))) : 28;
    let freeFlowSpeedKmh = Math.max(currentSpeedKmh + 4, 38);
    let confidence = 0.92;
    let roadClosure = false;

    if (flowRes && flowRes.ok) {
      const flowJson = await flowRes.json();
      const seg = flowJson?.flowSegmentData;
      if (seg) {
        if (typeof seg.currentSpeed === 'number' && seg.currentSpeed > 0) {
          currentSpeedKmh = Math.round(seg.currentSpeed);
        }
        if (typeof seg.freeFlowSpeed === 'number' && seg.freeFlowSpeed > 0) {
          freeFlowSpeedKmh = Math.round(seg.freeFlowSpeed);
        }
        if (typeof seg.confidence === 'number') {
          confidence = Number(seg.confidence.toFixed(2));
        }
        roadClosure = Boolean(seg.roadClosure);
      }
    }

    const trafficDelayMin = Math.max(0, Math.round(delaySec / 60));
    const ratio = Math.min(1, Math.max(0.2, currentSpeedKmh / Math.max(1, freeFlowSpeedKmh)));
    const level = classifyCongestion(ratio, trafficDelayMin, currentSpeedKmh, roadClosure);

    // If the entire corridor is High Traffic and TomTom didn't emit narrower traffic section slices,
    // mark the route stretch as a high-traffic segment so it highlights clearly in red.
    if ((level === 'Heavy' || level === 'Severe') && highTrafficSegments.length === 0 && legsPoints.length >= 2) {
      highTrafficSegments.push(legsPoints);
    }

    return {
      source: 'tomtom_live',
      currentSpeedKmh,
      freeFlowSpeedKmh,
      congestionRatio: Number(ratio.toFixed(2)),
      congestionLevel: level,
      trafficDelayMin,
      distanceKm,
      roadClosure,
      confidence,
      routePolyline: legsPoints.length >= 2 ? legsPoints : undefined,
      highTrafficSegments: highTrafficSegments.length > 0 ? highTrafficSegments : undefined,
      checkedAt: new Date().toTimeString().slice(0, 5),
    };
  } catch (err) {
    const note = err instanceof Error ? err.message : 'TomTom request failed';
    return buildEstimatedNagpurTraffic(fallbackDistanceKm, note);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Estimates total product delivery time from:
 * 1) Vehicle speed capability vs live route traffic speed
 * 2) Route traffic congestion delay
 * 3) EV energy usage, reserve check, and CC-CV charging stop duration if needed
 */
export function estimateDeliveryEtaFromEnergySpeedTraffic(params: {
  vehicle: Vehicle;
  distanceKm?: number;
  payloadKg?: number;
  requiresReefer?: boolean;
  ambientTempC?: number;
  traffic: TomTomTrafficSnapshot;
  stations?: ChargingStation[];
}): DeliveryEtaBreakdown {
  const {
    vehicle,
    distanceKm,
    payloadKg = 250,
    requiresReefer = false,
    ambientTempC = 32,
    traffic,
    stations = [],
  } = params;

  const tripKm = Math.max(1.2, distanceKm ?? traffic.distanceKm);
  const vehicleTopSpeedKmh = getVehicleMaxCruiseSpeedKmh(vehicle);
  const effectiveSpeedKmh = Math.max(8, Math.min(vehicleTopSpeedKmh, traffic.currentSpeedKmh));

  // Base drive duration from vehicle speed capped by real-time traffic speed + route traffic delay
  const baseDriveMin = Math.round((tripKm / effectiveSpeedKmh) * 60);
  const loadingServiceMin = 6;
  const trafficDelayMin = traffic.trafficDelayMin;

  // Traffic congestion increases stop-and-go auxiliary + regen loss energy
  const congestionEnergyFactor =
    traffic.congestionLevel === 'Severe'
      ? 1.24
      : traffic.congestionLevel === 'Heavy'
        ? 1.16
        : traffic.congestionLevel === 'Moderate'
          ? 1.08
          : 1.0;

  const rawEnergyKwh = estimateSegmentEnergyKwh({
    vehicle,
    distanceKm: tripKm,
    durationMin: baseDriveMin + trafficDelayMin,
    payloadKg,
    ambientTempC,
    requiresReefer,
  });
  const energyRequiredKwh = Number((rawEnergyKwh * congestionEnergyFactor).toFixed(2));
  const usablePackKwh = Math.max(1, vehicle.batteryCapacityKwh * ((vehicle.batteryHealthPct || 95) / 100));
  const batteryDropPct = Math.min(100, Math.max(1, Math.round((energyRequiredKwh / usablePackKwh) * 100)));
  const rawArrivalSoc = Math.round(vehicle.currentBatteryPct - batteryDropPct);

  const socMin = vehicle.socMinPct ?? 15;
  const needsChargingStop = rawArrivalSoc < socMin;
  let chargingTimeMin = 0;
  let recommendedStationName: string | undefined;
  let expectedArrivalBatteryPct = Math.max(0, rawArrivalSoc);

  if (needsChargingStop) {
    const compatStation =
      stations.find(
        (st) =>
          st.availability !== 'Offline' &&
          st.availableConnectors > 0 &&
          st.chargingTypes.includes(vehicle.chargingType)
      ) || stations[0];
    const chargerKw = compatStation ? Math.min(compatStation.maxPowerKw, vehicle.maxChargingPowerKw) : vehicle.maxChargingPowerKw;
    const queueMin = compatStation?.peakQueueMin ?? 6;
    const chargeTarget = Math.min(80, Math.max(vehicle.currentBatteryPct + 35, 65));
    const chargeDuration = estimateCCCVChargeMinutes(
      Math.max(12, vehicle.currentBatteryPct - Math.round(batteryDropPct * 0.4)),
      chargeTarget,
      chargerKw,
      vehicle.batteryCapacityKwh
    );
    chargingTimeMin = Math.max(12, chargeDuration + queueMin);
    recommendedStationName = compatStation?.name;
    expectedArrivalBatteryPct = Math.max(socMin, chargeTarget - Math.round(batteryDropPct * 0.6));
  }

  const totalDeliveryTimeMin = baseDriveMin + trafficDelayMin + loadingServiceMin + chargingTimeMin;
  const estimatedArrivalClock = formatEtaFromNow(totalDeliveryTimeMin);

  const chargeNote = needsChargingStop
    ? ` + ${chargingTimeMin} min charge stop`
    : ' (no charging stop needed)';

  const summaryText = `${totalDeliveryTimeMin} min total (${baseDriveMin} min drive @ ${effectiveSpeedKmh} km/h + ${trafficDelayMin} min ${traffic.congestionLevel.toLowerCase()} traffic + ${loadingServiceMin} min dropoff${chargeNote}; uses ${energyRequiredKwh} kWh / -${batteryDropPct}% battery).`;

  return {
    totalDeliveryTimeMin,
    driveTimeMin: baseDriveMin,
    trafficDelayMin,
    chargingTimeMin,
    loadingServiceMin,
    estimatedArrivalClock,
    effectiveSpeedKmh,
    vehicleTopSpeedKmh,
    trafficSpeedKmh: traffic.currentSpeedKmh,
    congestionLevel: traffic.congestionLevel,
    trafficSource: traffic.source,
    energyRequiredKwh,
    batteryDropPct,
    expectedArrivalBatteryPct,
    needsChargingStop,
    recommendedStationName,
    summaryText,
  };
}

/**
 * Scans real Nagpur delivery corridors via TomTom Flow API v4 and flags High-Traffic areas in Red.
 */
export async function fetchNagpurHighTrafficAreas(
  apiKey: string,
  places: Array<{ areaName: string; latitude: number; longitude: number }>
): Promise<HighTrafficArea[]> {
  const cleanKey = apiKey.trim();
  const results = await Promise.all(
    places.map(async (p, idx): Promise<HighTrafficArea> => {
      if (!cleanKey) {
        const dense = /itwari|sitabuldi|dharampeth|manish/i.test(p.areaName);
        const level: TrafficCongestionLevel = dense ? 'Heavy' : 'Smooth';
        return {
          id: `ZONE-${idx + 1}`,
          areaName: p.areaName,
          latitude: p.latitude,
          longitude: p.longitude,
          currentSpeedKmh: dense ? 21 : 36,
          freeFlowSpeedKmh: 38,
          congestionLevel: level,
          isHighTraffic: dense,
          color: congestionColor(level),
          source: 'nagpur_traffic_estimate',
        };
      }
      try {
        const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${p.latitude},${p.longitude}&unit=KMPH&key=${encodeURIComponent(cleanKey)}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const seg = json?.flowSegmentData;
        const cur = Number(seg?.currentSpeed ?? 32);
        const ff = Number(seg?.freeFlowSpeed ?? Math.max(cur, 35));
        const closed = Boolean(seg?.roadClosure);
        const ratio = cur / Math.max(1, ff);
        const level = classifyCongestion(ratio, closed ? 15 : 0, cur, closed);
        const isHigh = level === 'Heavy' || level === 'Severe';
        return {
          id: `ZONE-${idx + 1}`,
          areaName: p.areaName,
          latitude: p.latitude,
          longitude: p.longitude,
          currentSpeedKmh: Math.round(cur),
          freeFlowSpeedKmh: Math.round(ff),
          congestionLevel: level,
          isHighTraffic: isHigh,
          color: congestionColor(level),
          source: 'tomtom_live',
        };
      } catch {
        const dense = /itwari|dharampeth|manish/i.test(p.areaName);
        const level: TrafficCongestionLevel = dense ? 'Heavy' : 'Smooth';
        return {
          id: `ZONE-${idx + 1}`,
          areaName: p.areaName,
          latitude: p.latitude,
          longitude: p.longitude,
          currentSpeedKmh: dense ? 22 : 35,
          freeFlowSpeedKmh: 38,
          congestionLevel: level,
          isHighTraffic: dense,
          color: congestionColor(level),
          source: 'nagpur_traffic_estimate',
        };
      }
    })
  );
  return results;
}
