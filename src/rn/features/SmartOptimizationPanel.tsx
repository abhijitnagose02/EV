import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../context/AppContext';
import { C, batteryColor, statusColors } from '../theme';
import { StatusBadge } from '../components';
import {
  allocateVehicleByLocation,
  getLocationCoords,
  getVehicleBusyInfo,
  TripPlanStop,
  VehicleTripPlan,
} from '../../utils/fleetRecommendations';
import {
  estimateDeliveryEtaFromEnergySpeedTraffic,
  fetchTomTomRouteAndTraffic,
} from '../../services/tomtomTraffic';
import { ExcelImportModal } from './ExcelImportModal';
import { LiveNativeMap, STATION_LATLNG } from '../LiveNativeMap';

const POLICY_HUMAN_LABELS: Record<string, string> = {
  ppo: 'VoltFleet AI Model',
  rolling_horizon: 'Smart Route Optimizer',
  heuristic: 'Energy-First Rule',
  nearest: 'Nearest Vehicle Rule',
};

function interpolatePolyline(
  pts: Array<{ latitude: number; longitude: number }>,
  progressFrac: number
): { latitude: number; longitude: number } {
  if (pts.length === 0) return { latitude: 21.1458, longitude: 79.0882 };
  if (pts.length === 1) return pts[0];
  const clamped = Math.max(0, Math.min(1, progressFrac));
  const scaled = clamped * (pts.length - 1);
  const idx = Math.floor(scaled);
  const next = Math.min(pts.length - 1, idx + 1);
  const t = scaled - idx;
  return {
    latitude: pts[idx].latitude + (pts[next].latitude - pts[idx].latitude) * t,
    longitude: pts[idx].longitude + (pts[next].longitude - pts[idx].longitude) * t,
  };
}

function addMinutesClock(baseDate: Date, addMin: number): string {
  const dt = new Date(baseDate.getTime() + addMin * 60_000);
  const hh = dt.getHours();
  const mm = dt.getMinutes();
  const ampm = hh >= 12 ? 'PM' : 'AM';
  const hh12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(hh12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${ampm}`;
}

export const SmartOptimizationPanel: React.FC = () => {
  const {
    vehicles,
    drivers,
    orders,
    stations,
    journeys,
    focusedVehicleId,
    setFocusedVehicleId,
    tripPlans,
    updateTripPlanManually,
    excludedOrderVehicles,
    acceptOrderAllocation,
    rejectOrderAllocation,
    overrideAuditLogs,
    recordOptimizationDecision,
    mlServerUrl,
    setMlServerUrl,
    mlStatus,
    mlLoading,
    mlError,
    mlHealth,
    mlPlan,
    mlOrderPredictions,
    mlCompare,
    mlSessionId,
    mlFeedback,
    checkMlHealth,
    syncSyntheticDataToMl,
    startMlLiveSession,
    stepMlLiveSession,
    learnFromMlFeedback,
    tomtomApiKey,
    liveTraffic,
    trafficLoading,
    routeTrafficOverlays,
    trafficZones,
    loadDeliveryRoutesTraffic,
    refreshLiveTrafficForRoute,
  } = useApp();

  const pendingOrders = useMemo(() => orders.filter((o) => o.status === 'Pending'), [orders]);
  const [selectedPendingId, setSelectedPendingId] = useState<string | null>(
    pendingOrders[0]?.id || null
  );
  const [overrideEvId, setOverrideEvId] = useState<string | null>(null);
  const [overrideStationId, setOverrideStationId] = useState<string | null>(null);
  const [showOrderEditor, setShowOrderEditor] = useState(false);

  // 3x Future Simulation Playback State
  const [simPlaying3x, setSimPlaying3x] = useState(true);
  const [simTick, setSimTick] = useState(0); // 0..20 steps
  const [simRoadPolyline, setSimRoadPolyline] = useState<Array<{ latitude: number; longitude: number }>>([]);
  const mlTickInFlightRef = useRef(false);

  // Manual Trip Plan Editor (bottom section)
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [draftPlan, setDraftPlan] = useState<VehicleTripPlan | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  // Auto-select latest pending order whenever queue changes
  useEffect(() => {
    if (pendingOrders.length === 0) {
      setSelectedPendingId(null);
      return;
    }
    if (!selectedPendingId || !pendingOrders.some((o) => o.id === selectedPendingId)) {
      setSelectedPendingId(pendingOrders[0].id);
      setOverrideEvId(null);
      setShowOrderEditor(false);
      setSimTick(0);
    }
  }, [pendingOrders, selectedPendingId]);

  // Sync real ML predictions cleanly whenever Optimize opens or unpredicted pending orders exist
  useEffect(() => {
    if (mlStatus === 'idle') {
      checkMlHealth().catch(() => {});
    } else if (
      mlStatus === 'connected' &&
      !mlLoading &&
      pendingOrders.some((o) => !mlOrderPredictions[o.id])
    ) {
      syncSyntheticDataToMl().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mlStatus, pendingOrders.length]);

  useEffect(() => {
    setEditingVehicleId(null);
    setDraftPlan(null);
  }, [focusedVehicleId]);

  const activeOrder = useMemo(
    () => pendingOrders.find((o) => o.id === selectedPendingId) || pendingOrders[0] || null,
    [pendingOrders, selectedPendingId]
  );

  // Compute AI Allocation for the active pending order with strict Busy EV protection
  const activeAlloc = useMemo(() => {
    if (!activeOrder) return null;
    return allocateVehicleByLocation({
      vehicles,
      drivers,
      stations,
      journeys,
      orders,
      excludedVehicleIds: excludedOrderVehicles[activeOrder.id] || [],
      pickupLocation: activeOrder.pickupLocation,
      dropLocation: activeOrder.dropLocation,
      payloadKg: activeOrder.weightKg,
      requiresReefer: activeOrder.requiresReefer,
      distanceOverrideKm: activeOrder.distanceKm,
    });
  }, [activeOrder, vehicles, drivers, stations, journeys, orders, excludedOrderVehicles]);

  // Live ML Model prediction for active pending order (with offline physics fallback if ML offline)
  const mlPred = useMemo(
    () => (activeOrder ? mlOrderPredictions[activeOrder.id] : undefined),
    [activeOrder, mlOrderPredictions]
  );

  const mlSuggestedVehicleId = useMemo(() => {
    if (mlPred?.assigned_vehicle_id) return mlPred.assigned_vehicle_id;
    if (!activeOrder || !mlPlan) return null;
    const matchedVp = mlPlan.vehicle_plans.find((vp) =>
      vp.assigned_jobs.some((aj) => aj.job_id === activeOrder.id)
    );
    if (!matchedVp) return null;
    if (vehicles.some((v) => v.id === matchedVp.van_id)) return matchedVp.van_id;
    const num = matchedVp.van_id.replace(/\D/g, '');
    return `EV-1${num.padStart(2, '0')}`;
  }, [mlPred, activeOrder, mlPlan, vehicles]);

  const baseRec = activeAlloc?.recommendation || activeAlloc?.queuedRecommendation || null;
  const mlPreferredVehicle = mlSuggestedVehicleId
    ? vehicles.find((v) => v.id === mlSuggestedVehicleId) || null
    : null;
  const usingRealMl = Boolean(
    mlStatus === 'connected' &&
      mlPred &&
      (!overrideEvId || overrideEvId === mlPred.assigned_vehicle_id)
  );
  const targetVehicle =
    (overrideEvId ? vehicles.find((v) => v.id === overrideEvId) : null) ||
    mlPreferredVehicle ||
    baseRec?.vehicle ||
    null;

  const targetBusyInfo = targetVehicle
    ? getVehicleBusyInfo(targetVehicle, journeys, orders)
    : null;

  const targetEta = useMemo(() => {
    if (!targetVehicle || !activeOrder) return null;
    const dist =
      baseRec && targetVehicle.id === baseRec.vehicle.id
        ? baseRec.totalDistanceKm
        : activeOrder.distanceKm;
    return estimateDeliveryEtaFromEnergySpeedTraffic({
      vehicle: targetVehicle,
      distanceKm: dist,
      payloadKg: activeOrder.weightKg,
      requiresReefer: activeOrder.requiresReefer,
      traffic: liveTraffic,
      stations,
    });
  }, [targetVehicle, activeOrder, baseRec, liveTraffic, stations]);

  // Fetch real TomTom road route polyline for the 3x Future Simulation whenever active order or target EV changes
  useEffect(() => {
    if (!activeOrder || !targetVehicle) {
      setSimRoadPolyline([]);
      return;
    }
    const startCoord = targetBusyInfo?.isBusy
      ? getLocationCoords(targetBusyInfo.nextFreeLocation)
      : getLocationCoords(targetVehicle.location, targetVehicle.id);
    const pickCoord = getLocationCoords(activeOrder.pickupLocation);
    const dropCoord = getLocationCoords(activeOrder.dropLocation);
    const chStationId =
      overrideStationId ?? (usingRealMl ? undefined : baseRec?.recommendedStation?.id);
    const chCoord = chStationId && STATION_LATLNG[chStationId] ? STATION_LATLNG[chStationId] : null;

    const mlFallbackPoly =
      usingRealMl && mlPred?.route_polyline?.length
        ? mlPred.route_polyline.map(([lat, lon]) => ({ latitude: lat, longitude: lon }))
        : null;
    const fallbackPts =
      mlFallbackPoly && mlFallbackPoly.length >= 2
        ? mlFallbackPoly
        : chCoord
          ? [startCoord, pickCoord, chCoord, dropCoord]
          : [startCoord, pickCoord, dropCoord];
    setSimRoadPolyline(fallbackPts);
    setSimTick(0);

    let cancelled = false;
    Promise.all([
      fetchTomTomRouteAndTraffic({
        apiKey: tomtomApiKey,
        originLat: startCoord.latitude,
        originLon: startCoord.longitude,
        destLat: pickCoord.latitude,
        destLon: pickCoord.longitude,
        fallbackDistanceKm: 5,
      }),
      fetchTomTomRouteAndTraffic({
        apiKey: tomtomApiKey,
        originLat: pickCoord.latitude,
        originLon: pickCoord.longitude,
        destLat: chCoord ? chCoord.latitude : dropCoord.latitude,
        destLon: chCoord ? chCoord.longitude : dropCoord.longitude,
        fallbackDistanceKm: activeOrder.distanceKm,
      }),
    ])
      .then(([leg1, leg2]) => {
        if (cancelled) return;
        const pts1 = leg1.routePolyline?.length ? leg1.routePolyline : [startCoord, pickCoord];
        const pts2 = leg2.routePolyline?.length ? leg2.routePolyline : [pickCoord, chCoord || dropCoord];
        const combined = chCoord ? [...pts1, ...pts2, dropCoord] : [...pts1, ...pts2];
        if (combined.length >= 2) {
          setSimRoadPolyline(combined);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeOrder, targetVehicle, targetBusyInfo?.isBusy, targetBusyInfo?.nextFreeLocation, overrideStationId, baseRec?.recommendedStation?.id, tomtomApiKey]);

  // 3x Speed Future Simulation Loop (~550ms per tick = 3x visual playback; non-overlapping ML ticks)
  useEffect(() => {
    if (!simPlaying3x || !activeOrder || !targetVehicle) return;
    let tickCounter = 0;
    const id = setInterval(() => {
      tickCounter += 1;
      setSimTick((prev) => (prev >= 20 ? 0 : prev + 1));
      if (mlSessionId && tickCounter % 4 === 0 && !mlTickInFlightRef.current) {
        mlTickInFlightRef.current = true;
        stepMlLiveSession(6.0).finally(() => {
          mlTickInFlightRef.current = false;
        });
      }
    }, 550);
    return () => clearInterval(id);
  }, [simPlaying3x, activeOrder, targetVehicle, mlSessionId, stepMlLiveSession]);

  const simProgress = simTick / 20;
  const simCurrentCoord = useMemo(
    () => interpolatePolyline(simRoadPolyline, simProgress),
    [simRoadPolyline, simProgress]
  );

  const simStageText = useMemo(() => {
    if (!activeOrder || !targetVehicle) return '';
    if (targetBusyInfo?.isBusy && simProgress < 0.2) {
      return `Finishing 1st delivery (${targetBusyInfo.reasonLabel}) before starting...`;
    }
    if (simProgress < 0.28) {
      return `${targetVehicle.id} approaching pickup: ${activeOrder.pickupLocation}`;
    }
    if (simProgress < 0.85) {
      return `En-route to ${activeOrder.dropLocation} • ${targetEta?.effectiveSpeedKmh ?? 28} km/h (${liveTraffic.congestionLevel})`;
    }
    return `Arrived at ${activeOrder.dropLocation} • Delivery complete`;
  }, [activeOrder, targetVehicle, targetBusyInfo, simProgress, targetEta, liveTraffic.congestionLevel]);

  const displayDropPct = usingRealMl && mlPred ? mlPred.predicted_drop_pct : (targetEta?.batteryDropPct ?? 12);
  const displayArrivalPct = usingRealMl && mlPred ? mlPred.expected_arrival_soc_pct : (targetEta?.expectedArrivalBatteryPct ?? 75);
  const displayDurationMin = usingRealMl && mlPred ? mlPred.predicted_duration_min : (targetEta?.totalDeliveryTimeMin ?? 30);
  const displayBusyWaitMin = usingRealMl && mlPred && mlPred.queued_after_first_delivery
    ? Math.round(mlPred.busy_wait_min)
    : (targetBusyInfo?.isBusy ? targetBusyInfo.firstDeliveryMin : 0);
  const displayIsBusy = usingRealMl && mlPred
    ? mlPred.queued_after_first_delivery
    : Boolean(targetBusyInfo?.isBusy);

  const simLiveBatteryPct = useMemo(() => {
    if (!targetVehicle) return 85;
    const startSoc = usingRealMl && mlPred ? mlPred.start_soc_pct : targetVehicle.currentBatteryPct;
    return Math.max(5, Math.round(startSoc - displayDropPct * simProgress));
  }, [targetVehicle, usingRealMl, mlPred, displayDropPct, simProgress]);

  const simBaseTime = useMemo(() => new Date(), []);
  const simLiveClock = useMemo(() => {
    const offset = displayBusyWaitMin + Math.round(displayDurationMin * simProgress);
    return addMinutesClock(simBaseTime, offset);
  }, [simBaseTime, displayBusyWaitMin, displayDurationMin, simProgress]);

  const visiblePlans =
    focusedVehicleId === 'ALL'
      ? tripPlans
      : tripPlans.filter((p) => p.vehicleId === focusedVehicleId);

  const compareRows = mlCompare
    ? Object.entries(mlCompare.results).filter(([k]) => k !== 'random')
    : [];

  const openEditor = (plan: VehicleTripPlan) => {
    setEditingVehicleId(plan.vehicleId);
    setDraftPlan({ ...plan, stops: plan.stops.map((st) => ({ ...st })) });
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    if (!draftPlan) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= draftPlan.stops.length) return;
    const copy = [...draftPlan.stops];
    const [item] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, item);
    setDraftPlan({ ...draftPlan, stops: copy });
  };

  const removeStop = (index: number) => {
    if (!draftPlan) return;
    const copy = draftPlan.stops.filter((_, i) => i !== index);
    setDraftPlan({ ...draftPlan, stops: copy });
  };

  const addChargeStop = (stationId: string) => {
    if (!draftPlan) return;
    const st = stations.find((x) => x.id === stationId);
    if (!st) return;
    const newStop: TripPlanStop = {
      id: `${draftPlan.vehicleId}-chg-${Date.now()}`,
      kind: 'charge',
      title: `Charge at ${st.name}`,
      location: st.location,
      distanceKm: 2.0,
      etaMin: 20,
      cargoKg: 0,
      batteryDropPct: -40,
      batteryAfterPct: Math.min(90, draftPlan.expectedArrivalBatteryPct + 40),
      stationId: st.id,
    };
    setDraftPlan({ ...draftPlan, stops: [...draftPlan.stops, newStop] });
  };

  const handleSaveManualEdit = async () => {
    if (!draftPlan || !editingVehicleId) return;
    await updateTripPlanManually(editingVehicleId, draftPlan);
    setEditingVehicleId(null);
    setDraftPlan(null);
  };

  const feedbackCount = Number(mlFeedback?.num_samples ?? mlFeedback?.count ?? 0);

  return (
    <View>
      {/* 1. VoltFleet Python ML Integration Card */}
      <View style={[s.card, { borderColor: mlStatus === 'connected' ? C.primaryBorder : C.border }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>VoltFleet AI Model (voltfleet/ML)</Text>
            <Text style={s.sub}>
              {mlStatus === 'connected' && mlHealth
                ? mlHealth.model_loaded
                  ? 'Connected • Central PPO Model Active'
                  : 'Connected • Smart Horizon ML Optimizer Active'
                : 'Local AI Ready • Connect ML Server for Live Model Execution'}
            </Text>
          </View>
          <StatusBadge status={mlStatus === 'connected' ? 'Active' : 'Pending'} />
        </View>

        <View style={s.urlRow}>
          <TextInput
            style={s.urlInput}
            value={mlServerUrl}
            onChangeText={setMlServerUrl}
            placeholder="http://192.168.x.x:8000"
            placeholderTextColor={C.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity style={s.pingBtn} onPress={() => checkMlHealth()} disabled={mlLoading}>
            <Ionicons name="pulse" size={14} color={C.primary} />
            <Text style={s.pingTxt}>Connect</Text>
          </TouchableOpacity>
        </View>

        <Text style={[s.sub, { color: mlStatus === 'connected' ? C.primaryDark : C.amber, marginTop: 6, lineHeight: 15 }]}>
          {mlStatus === 'connected'
            ? usingRealMl && mlPred
              ? `Live Predictions Active: ${mlPred.policy_used === 'ppo' ? 'Central MaskablePPO Neural Policy' : 'Smart Horizon ML Simulator'} (${mlPlan?.plan_id || ''})`
              : 'Connected to voltfleet/ML server. Press Run ML if new orders were added offline.'
            : `Offline Fallback Mode (${mlError || 'ML server not started'}) — start uvicorn voltfleet.api.main:app --port 8000 for live ML predictions.`}
        </Text>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TouchableOpacity
            style={[s.actionBtn, { flex: 1.3 }]}
            onPress={() => syncSyntheticDataToMl()}
            disabled={mlLoading}
          >
            {mlLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="sparkles" size={15} color="#FFFFFF" />
            )}
            <Text style={s.actionTxt}>Run ML on {orders.length} Orders</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.actionBtn, { flex: 1, backgroundColor: C.indigo }]}
            onPress={() => startMlLiveSession()}
            disabled={mlLoading}
          >
            <Ionicons name="play" size={15} color="#FFFFFF" />
            <Text style={s.actionTxt}>{mlSessionId ? 'Sync ML 3×' : 'Live ML Sim'}</Text>
          </TouchableOpacity>
        </View>

        {/* Live ML Backend Response Display */}
        {mlPlan && (
          <View style={s.mlResponseBox}>
            <View style={s.rowBetween}>
              <Text style={[s.boldTxt, { color: C.primaryDark }]}>
                ML Response • {mlPlan.plan_id} ({mlPlan.status})
              </Text>
              <TouchableOpacity onPress={learnFromMlFeedback}>
                <Text style={[s.pingTxt, { color: C.indigo }]}>Train AI ({feedbackCount})</Text>
              </TouchableOpacity>
            </View>
            <Text style={[s.sub, { color: C.text, marginTop: 4 }]}>
              {Math.round(mlPlan.preview_kpis.done_jobs)}/{Math.round(mlPlan.preview_kpis.total_jobs)} deliveries on time • ₹{Math.round(mlPlan.preview_kpis.energy_cost_inr)} electricity • {mlPlan.preview_kpis.total_energy_kwh.toFixed(1)} kWh • 0 strandings
            </Text>
            {mlPlan.explanations.slice(0, 2).map((ex, i) => (
              <Text key={`mlex-${i}`} style={[s.sub, { marginTop: 3 }]} numberOfLines={2}>
                • {ex}
              </Text>
            ))}
          </View>
        )}
      </View>

      {/* 2. PENDING ORDERS QUEUE -> 3x FUTURE SIMULATION + COMPLETE REASONING + ACCEPT / REJECT / EDIT */}
      <View style={[s.card, { borderColor: pendingOrders.length > 0 ? C.indigo : C.border }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>Pending Orders Review ({pendingOrders.length})</Text>
            <Text style={s.sub}>
              Added from Orders tab • Watch 3× future simulation &amp; Accept, Edit, or Reject
            </Text>
          </View>
          <TouchableOpacity style={s.pingBtn} onPress={() => setExcelModalOpen(true)}>
            <Ionicons name="document-attach-outline" size={14} color={C.primary} />
            <Text style={s.pingTxt}>Excel</Text>
          </TouchableOpacity>
        </View>

        <ExcelImportModal
          visible={excelModalOpen}
          initialMode="auto"
          defaultAutoAllocate={false}
          onClose={() => setExcelModalOpen(false)}
        />

        {pendingOrders.length === 0 ? (
          <Text style={[s.sub, { marginTop: 10, fontStyle: 'italic' }]}>
            No pending orders right now. Add an order in the Orders tab to review its AI allocation &amp; 3× simulation here.
          </Text>
        ) : (
          <>
            {/* Pending Order Selector Pills */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, marginBottom: 8 }}>
              {pendingOrders.map((po) => {
                const sel = po.id === activeOrder?.id;
                return (
                  <TouchableOpacity
                    key={po.id}
                    onPress={() => {
                      setSelectedPendingId(po.id);
                      setOverrideEvId(null);
                      setShowOrderEditor(false);
                      setSimTick(0);
                    }}
                    style={[s.focusChip, sel && { backgroundColor: C.indigo, borderColor: C.indigo }]}
                  >
                    <Text style={[s.focusTxt, sel && { color: '#FFFFFF' }]}>
                      {po.id} • {po.pickupLocation.split(' ')[0]} → {po.dropLocation.split(' ')[0]} ({po.weightKg}kg)
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {activeOrder && targetVehicle && activeAlloc && (
              <View>
                {/* Allocation Header: Free Now vs Only After 1st Delivery */}
                <View
                  style={[
                    s.allocResult,
                    targetBusyInfo?.isBusy && { backgroundColor: C.amberSoft, borderColor: '#FDE68A' },
                  ]}
                >
                  <View style={s.rowBetween}>
                    <Text style={[s.boldTxt, { color: displayIsBusy ? C.amber : C.primaryDark }]}>
                      {overrideEvId
                        ? `Manager Selected EV: ${targetVehicle.id}`
                        : usingRealMl && mlPred
                          ? `${mlPred.policy_used === 'ppo' ? 'ML PPO Model Picked' : 'ML API Picked'}: ${targetVehicle.id}`
                          : `Fallback Rule Picked: ${targetVehicle.id}`}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <View
                        style={{
                          backgroundColor: usingRealMl ? (mlPred?.policy_used === 'ppo' ? '#DCFCE7' : '#DBEAFE') : '#FEF3C7',
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 99,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 9,
                            fontWeight: '800',
                            color: usingRealMl ? (mlPred?.policy_used === 'ppo' ? '#166534' : '#1E40AF') : '#92400E',
                          }}
                        >
                          {usingRealMl ? (mlPred?.policy_used === 'ppo' ? 'LIVE PPO' : 'LIVE ML API') : 'OFFLINE FALLBACK'}
                        </Text>
                      </View>
                      <StatusBadge status={displayIsBusy ? 'Busy' : 'Available'} />
                    </View>
                  </View>

                  {displayIsBusy ? (
                    <Text style={[s.sub, { color: '#92400E', marginTop: 4, lineHeight: 16, fontWeight: '700' }]}>
                      ⏳ Cannot run concurrently! {targetVehicle.id} is busy with {(usingRealMl && mlPred?.busy_reason) || targetBusyInfo?.reasonLabel}. It can start ONLY AFTER 1st delivery completes (~{displayBusyWaitMin} min{targetBusyInfo?.availableAfterClock ? `, around ${targetBusyInfo.availableAfterClock}` : ''}). New delivery takes ~{displayDurationMin} min (Total: {displayBusyWaitMin + displayDurationMin} min).
                    </Text>
                  ) : (
                    <Text style={[s.sub, { color: C.primaryDark, marginTop: 4 }]}>
                      {targetVehicle.model} • {targetVehicle.location} ({usingRealMl && mlPred ? `${mlPred.distance_km} km road route, ${mlPred.estimated_energy_kwh} kWh est.` : `${baseRec?.deadheadKm ?? 1.5} km to pickup`})
                    </Text>
                  )}

                  {/* Battery Drop & ETA Stats (Driven by Real ML Model when connected) */}
                  <View style={s.batTriple}>
                    <View style={s.batTripleCell}>
                      <Text style={s.sub}>Start EV</Text>
                      <Text style={s.boldTxt}>
                        {usingRealMl && mlPred ? `${Math.round(mlPred.start_soc_pct)}%` : `${targetVehicle.currentBatteryPct}%`}
                      </Text>
                    </View>
                    <View style={s.batTripleCell}>
                      <Text style={s.sub}>Bat. Drop</Text>
                      <Text style={[s.boldTxt, { color: C.rose }]}>
                        -{displayDropPct}%
                      </Text>
                    </View>
                    <View style={s.batTripleCell}>
                      <Text style={s.sub}>Arrival</Text>
                      <Text
                        style={[
                          s.boldTxt,
                          { color: batteryColor(displayArrivalPct) },
                        ]}
                      >
                        {displayArrivalPct}%
                      </Text>
                    </View>
                    <View style={s.batTripleCell}>
                      <Text style={s.sub}>Est. Time</Text>
                      <Text style={[s.boldTxt, { color: C.indigo }]}>
                        {displayDurationMin}m
                      </Text>
                    </View>
                  </View>
                </View>

                {/* 3x FUTURE DELIVERY SIMULATION MAP PREVIEW (Shows full movement BEFORE acceptance) */}
                <View style={s.simPreviewCard}>
                  <View style={[s.rowBetween, { marginBottom: 8 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.boldTxt}>Future Delivery Simulation Preview</Text>
                      <Text style={s.sub}>
                        Live clock {simLiveClock} • Simulated SoC: {simLiveBatteryPct}%
                      </Text>
                    </View>
                    <View style={s.speed3xBadge}>
                      <Ionicons name="flash" size={11} color="#FFFFFF" />
                      <Text style={s.speed3xTxt}>3× SPEED</Text>
                    </View>
                  </View>

                  <View style={{ borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: C.border }}>
                    <LiveNativeMap
                      height={205}
                      vehicles={[{ ...targetVehicle, currentBatteryPct: simLiveBatteryPct, status: 'On Journey' }]}
                      stations={stations}
                      selectedVehicleId={targetVehicle.id}
                      showVehicles
                      showStations
                      coordOverrides={{ [targetVehicle.id]: simCurrentCoord }}
                      customPolylineCoords={simRoadPolyline}
                      focusCoord={simCurrentCoord}
                      routeStops={[
                        {
                          label: activeOrder.pickupLocation.split(' ')[0],
                          lat: getLocationCoords(activeOrder.pickupLocation).latitude,
                          lng: getLocationCoords(activeOrder.pickupLocation).longitude,
                          kind: 'origin',
                        },
                        {
                          label: activeOrder.dropLocation.split(' ')[0],
                          lat: getLocationCoords(activeOrder.dropLocation).latitude,
                          lng: getLocationCoords(activeOrder.dropLocation).longitude,
                          kind: 'dest',
                        },
                      ]}
                      etaLabel={`${displayDurationMin}m`}
                    />
                  </View>

                  {/* 3x Simulation Progress Bar & Playback Controls */}
                  <View style={s.simProgressTrack}>
                    <View style={[s.simProgressFill, { width: `${Math.round(simProgress * 100)}%` }]} />
                  </View>
                  <Text style={[s.sub, { color: C.text, fontWeight: '700', marginTop: 6 }]}>
                    {simStageText}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TouchableOpacity
                      style={[s.smallBtn, { flex: 1, backgroundColor: simPlaying3x ? C.amberSoft : C.primarySoft }]}
                      onPress={() => setSimPlaying3x((p) => !p)}
                    >
                      <Ionicons name={simPlaying3x ? 'pause' : 'play'} size={14} color={simPlaying3x ? C.amber : C.primary} />
                      <Text style={[s.smallBtnTxt, { color: simPlaying3x ? C.amber : C.primaryDark }]}>
                        {simPlaying3x ? 'Pause 3× Sim' : 'Play 3× Sim'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.smallBtn, { flex: 0.8 }]}
                      onPress={() => {
                        setSimTick(0);
                        setSimPlaying3x(true);
                      }}
                    >
                      <Ionicons name="refresh" size={14} color={C.indigo} />
                      <Text style={[s.smallBtnTxt, { color: C.indigo }]}>Replay 3×</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* COMPLETE REASON EXPLANATION ("Why AI Allotted This EV") */}
                <View style={s.reasonCard}>
                  <Text style={[s.boldTxt, { color: C.indigo, marginBottom: 4 }]}>
                    {usingRealMl ? `Why ML Model Allotted ${targetVehicle.id} for ${activeOrder.id}:` : `Why AI Allotted ${targetVehicle.id} for ${activeOrder.id}:`}
                  </Text>
                  {(usingRealMl && mlPred?.reasons_list?.length ? mlPred.reasons_list : (baseRec?.reasonsList || [])).map((line, i) => (
                    <Text key={`rsn-${i}`} style={s.reasonLine}>
                      • {line}
                    </Text>
                  ))}
                  {usingRealMl && mlPred?.recommended_charger_name && (
                    <Text style={s.reasonLine}>
                      • Charging Stop: {mlPred.recommended_charger_name} (+{mlPred.charging_kwh ?? 0} kWh, ₹{Math.round(mlPred.charging_cost_inr ?? 0)})
                    </Text>
                  )}
                  {targetEta && !usingRealMl && (
                    <Text style={s.reasonLine}>• Route ETA &amp; Traffic: {targetEta.summaryText}</Text>
                  )}
                  {usingRealMl && mlPred && (
                    <Text style={s.reasonLine}>
                      • ML Duration &amp; Speed: ~{mlPred.predicted_duration_min}m ({liveTraffic.congestionLevel} Nagpur traffic, +{liveTraffic.trafficDelayMin}m delay)
                    </Text>
                  )}
                </View>

                {/* Inline Edit EV Selector (if manager clicks Edit) */}
                {showOrderEditor && (
                  <View style={s.editorBox}>
                    <Text style={s.boldTxt}>Edit Vehicle Allocation for {activeOrder.id}</Text>
                    <Text style={s.sub}>
                      Already-busy EVs show remaining time until 1st delivery completes:
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
                      {vehicles
                        .filter((v) => v.status !== 'Maintenance')
                        .map((v) => {
                          const bInfo = getVehicleBusyInfo(v, journeys, orders);
                          const active = targetVehicle.id === v.id;
                          return (
                            <TouchableOpacity
                              key={`edev-${v.id}`}
                              onPress={() => setOverrideEvId(v.id)}
                              style={[
                                s.stPickBtn,
                                { borderColor: bInfo.isBusy ? C.amber : C.primary },
                                active && { backgroundColor: bInfo.isBusy ? C.amber : C.primary },
                              ]}
                            >
                              <Text style={[s.locTxt, active && { color: '#FFFFFF' }]}>
                                {bInfo.isBusy ? `${v.id} (After 1st +${bInfo.firstDeliveryMin}m)` : `${v.id} (Free ${v.currentBatteryPct}%)`}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                    </ScrollView>

                    <Text style={s.sub}>Optional Charging Stop:</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                      <TouchableOpacity
                        onPress={() => setOverrideStationId(null)}
                        style={[s.locChip, !overrideStationId && s.locChipActive]}
                      >
                        <Text style={[s.locTxt, !overrideStationId && { color: '#FFFFFF' }]}>Direct</Text>
                      </TouchableOpacity>
                      {stations.slice(0, 5).map((st) => (
                        <TouchableOpacity
                          key={`edst-${st.id}`}
                          onPress={() => setOverrideStationId(st.id)}
                          style={[s.locChip, overrideStationId === st.id && s.locChipActive]}
                        >
                          <Text style={[s.locTxt, overrideStationId === st.id && { color: '#FFFFFF' }]}>
                            {st.name.split(' ')[0]} ({st.availableConnectors}/{st.totalConnectors})
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>
                )}

                {/* ACCEPT / EDIT / REJECT BUTTONS */}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <TouchableOpacity
                    style={[s.actionBtn, { flex: 1.2 }]}
                    onPress={() => {
                      acceptOrderAllocation({
                        orderId: activeOrder.id,
                        vehicleId: targetVehicle.id,
                        driverId: baseRec?.driver.id,
                        stationId: overrideStationId ?? (usingRealMl ? undefined : baseRec?.recommendedStation?.id),
                        queuedAfterFirstDelivery: displayIsBusy,
                        firstDeliveryMin: displayBusyWaitMin,
                      });
                      setOverrideEvId(null);
                      setShowOrderEditor(false);
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                    <Text style={s.actionTxt}>Accept</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[s.actionBtn, { flex: 0.9, backgroundColor: C.indigo }]}
                    onPress={() => setShowOrderEditor((e) => !e)}
                  >
                    <Ionicons name="create-outline" size={15} color="#FFFFFF" />
                    <Text style={s.actionTxt}>{showOrderEditor ? 'Done Edit' : 'Edit'}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[s.actionBtn, { flex: 0.9, backgroundColor: C.rose }]}
                    onPress={() => {
                      rejectOrderAllocation(activeOrder.id, targetVehicle.id);
                      setOverrideEvId(null);
                      setShowOrderEditor(false);
                    }}
                  >
                    <Ionicons name="close-circle" size={15} color="#FFFFFF" />
                    <Text style={s.actionTxt}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}
      </View>

      {/* TomTom Live Traffic & Red Areas */}
      <View style={[s.card, { borderColor: liveTraffic.source === 'tomtom_live' ? C.primaryBorder : C.border }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>TomTom Live Route Traffic</Text>
            <Text style={s.sub}>
              {liveTraffic.currentSpeedKmh} km/h avg • {liveTraffic.congestionLevel} traffic (+{liveTraffic.trafficDelayMin} min delay)
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity style={s.pingBtn} onPress={() => loadDeliveryRoutesTraffic()} disabled={trafficLoading}>
              <Ionicons name="map-outline" size={14} color={C.primary} />
              <Text style={s.pingTxt}>Show Traffic</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.pingBtn}
              onPress={() => refreshLiveTrafficForRoute('MIHAN Central Depot', 'Sitabuldi Zero Mile', vehicles[0]?.id, false)}
              disabled={trafficLoading}
            >
              <Ionicons name="refresh" size={14} color={C.primary} />
              <Text style={s.pingTxt}>Refresh</Text>
            </TouchableOpacity>
          </View>
        </View>
        {trafficZones.some((z) => z.isHighTraffic) && (
          <View style={s.redZoneWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5 }}>
              <Ionicons name="warning" size={13} color="#DC2626" />
              <Text style={s.redZoneTitle}>High-Traffic Red Areas ({routeTrafficOverlays.length} routes mapped)</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {trafficZones
                .filter((z) => z.isHighTraffic)
                .map((z) => (
                  <View key={z.id} style={s.redZoneChip}>
                    <View style={[s.dot, { backgroundColor: '#DC2626' }]} />
                    <Text style={s.redZoneChipTxt}>
                      {z.areaName.split(' ')[0]} • {z.currentSpeedKmh} km/h
                    </Text>
                  </View>
                ))}
            </View>
          </View>
        )}
      </View>

      {/* ML Efficiency Comparison Table */}
      {compareRows.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>ML Policy Benchmark</Text>
          <View style={s.tableHeader}>
            <Text style={[s.tCell, { flex: 1.5, textAlign: 'left', color: C.textMuted }]}>Method</Text>
            <Text style={[s.tCell, { color: C.textMuted }]}>On-Time</Text>
            <Text style={[s.tCell, { color: C.textMuted }]}>Elec. Cost</Text>
            <Text style={[s.tCell, { color: C.textMuted }]}>Energy</Text>
          </View>
          {compareRows.map(([policyKey, item]) => (
            <View key={policyKey} style={s.tableRow}>
              <Text style={[s.tCell, { flex: 1.5, textAlign: 'left', color: C.text }]}>
                {POLICY_HUMAN_LABELS[policyKey] || policyKey}
              </Text>
              <Text style={[s.tCell, { color: C.primaryDark }]}>
                {(item.kpis.on_time_rate * 100).toFixed(0)}%
              </Text>
              <Text style={[s.tCell, { color: C.text }]}>₹{Math.round(item.kpis.energy_cost_inr)}</Text>
              <Text style={[s.tCell, { color: C.textSec }]}>{item.kpis.total_energy_kwh.toFixed(1)} kWh</Text>
            </View>
          ))}
        </View>
      )}

      {/* Vehicle Focus Selector + Confirmed Fleet Trip Plans */}
      <Text style={s.secTitle}>Confirmed Vehicle Trip Plans</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
        <TouchableOpacity
          onPress={() => setFocusedVehicleId('ALL')}
          style={[s.focusChip, focusedVehicleId === 'ALL' && s.focusChipActive]}
        >
          <Text style={[s.focusTxt, focusedVehicleId === 'ALL' && { color: '#FFFFFF' }]}>
            All Vehicles ({vehicles.length})
          </Text>
        </TouchableOpacity>
        {vehicles.map((v) => {
          const active = focusedVehicleId === v.id;
          const sc = statusColors(v.status);
          return (
            <TouchableOpacity
              key={`foc-${v.id}`}
              onPress={() => setFocusedVehicleId(v.id)}
              style={[s.focusChip, active && s.focusChipActive]}
            >
              <View style={[s.dot, { backgroundColor: active ? '#FFFFFF' : sc.dot }]} />
              <Text style={[s.focusTxt, active && { color: '#FFFFFF' }]}>
                {v.id} • {v.currentBatteryPct}%
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {visiblePlans.map((plan) => {
        const isEditing = editingVehicleId === plan.vehicleId && draftPlan;
        const activePlan = isEditing ? draftPlan : plan;
        const vehObj = vehicles.find((v) => v.id === activePlan.vehicleId);
        const planEta =
          vehObj && activePlan.stops.length > 0
            ? estimateDeliveryEtaFromEnergySpeedTraffic({
                vehicle: vehObj,
                distanceKm: activePlan.totalDistanceKm,
                traffic: liveTraffic,
                stations,
              })
            : null;

        return (
          <View key={plan.vehicleId} style={s.card}>
            <View style={s.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>
                  {activePlan.vehicleId} • {activePlan.vehicleModel}
                </Text>
                <Text style={s.sub}>
                  Driver: {activePlan.driverName} • {activePlan.startLocation}
                </Text>
              </View>
              <StatusBadge status={activePlan.vehicleStatus} />
            </View>

            <View style={s.batTriple}>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Start SoC</Text>
                <Text style={s.boldTxt}>{activePlan.startBatteryPct}%</Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Drop</Text>
                <Text style={[s.boldTxt, { color: C.rose }]}>-{activePlan.expectedBatteryDropPct}%</Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Arrival</Text>
                <Text style={[s.boldTxt, { color: batteryColor(activePlan.expectedArrivalBatteryPct) }]}>
                  {activePlan.expectedArrivalBatteryPct}%
                </Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Est. Time</Text>
                <Text style={[s.boldTxt, { color: C.indigo }]}>
                  {mlStatus === 'connected' && mlPlan?.vehicle_plans.some((vp) => vp.van_id === activePlan.vehicleId && vp.assigned_jobs.length > 0)
                    ? `${activePlan.estimatedDurationMin}m`
                    : planEta
                      ? `${planEta.totalDeliveryTimeMin}m`
                      : `${activePlan.estimatedDurationMin}m`}
                </Text>
              </View>
            </View>

            {activePlan.stops.length === 0 ? (
              <Text style={[s.sub, { marginTop: 9, fontStyle: 'italic' }]}>
                {activePlan.vehicleStatus === 'Available'
                  ? 'Free now — ready for upcoming order allocation.'
                  : `Currently ${activePlan.vehicleStatus}.`}
              </Text>
            ) : (
              <View style={{ marginTop: 10, gap: 6 }}>
                {activePlan.stops.map((st, idx) => (
                  <View key={st.id} style={s.stopRow}>
                    <View style={[s.stepBadge, st.kind === 'charge' && { backgroundColor: C.amberSoft }]}>
                      <Text style={[s.stepNum, st.kind === 'charge' && { color: C.amber }]}>
                        {st.kind === 'charge' ? '⚡' : idx + 1}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.boldTxt} numberOfLines={1}>{st.title}</Text>
                      <Text style={s.sub}>
                        {st.distanceKm} km • {st.etaMin} min
                        {st.kind === 'charge'
                          ? ` • Charges to ${st.batteryAfterPct}%`
                          : ` • Drop -${st.batteryDropPct}% → ${st.batteryAfterPct}%`}
                      </Text>
                    </View>

                    {isEditing && (
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        <TouchableOpacity style={s.miniIconBtn} onPress={() => moveStop(idx, -1)}>
                          <Ionicons name="arrow-up" size={14} color={C.text} />
                        </TouchableOpacity>
                        <TouchableOpacity style={s.miniIconBtn} onPress={() => moveStop(idx, 1)}>
                          <Ionicons name="arrow-down" size={14} color={C.text} />
                        </TouchableOpacity>
                        <TouchableOpacity style={[s.miniIconBtn, { backgroundColor: C.roseSoft }]} onPress={() => removeStop(idx)}>
                          <Ionicons name="trash-outline" size={14} color={C.rose} />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            {isEditing ? (
              <View style={s.editorBox}>
                <Text style={[s.boldTxt, { marginBottom: 6 }]}>Add Charging Stop</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {stations.map((st) => {
                    const stCol =
                      st.availableConnectors === 0 || st.availability === 'Offline'
                        ? C.rose
                        : st.availableConnectors === 1 || st.availability === 'Limited'
                          ? C.amber
                          : C.primary;
                    return (
                      <TouchableOpacity
                        key={`addchg-${st.id}`}
                        onPress={() => addChargeStop(st.id)}
                        style={[s.stPickBtn, { borderColor: stCol }]}
                      >
                        <View style={[s.dot, { backgroundColor: stCol }]} />
                        <Text style={s.locTxt}>{st.name.split(' ')[0]} ({st.availableConnectors}/{st.totalConnectors})</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity style={[s.actionBtn, { flex: 1 }]} onPress={handleSaveManualEdit}>
                    <Ionicons name="save" size={15} color="#FFFFFF" />
                    <Text style={s.actionTxt}>Save Trip Plan</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.actionBtn, { flex: 0.7, backgroundColor: '#64748B' }]}
                    onPress={() => {
                      setEditingVehicleId(null);
                      setDraftPlan(null);
                    }}
                  >
                    <Text style={s.actionTxt}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity style={[s.smallBtn, { flex: 1 }]} onPress={() => openEditor(plan)}>
                  <Ionicons name="create-outline" size={15} color={C.primary} />
                  <Text style={s.smallBtnTxt}>Edit Trip Plan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.smallBtn, { flex: 1 }]}
                  onPress={() =>
                    recordOptimizationDecision(
                      `TRIP-${plan.vehicleId}`,
                      'Approved',
                      `Approved ${plan.stops.length}-stop plan for ${plan.vehicleId}`
                    )
                  }
                >
                  <Ionicons name="checkmark-circle-outline" size={15} color={C.primaryDark} />
                  <Text style={[s.smallBtnTxt, { color: C.primaryDark }]}>Approve</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        );
      })}

      {overrideAuditLogs.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Recent Manager Decisions ({overrideAuditLogs.length})</Text>
          {overrideAuditLogs.slice(0, 3).map((a) => (
            <Text key={a.id} style={[s.sub, { marginTop: 4 }]}>
              {a.timestamp} • {a.decision}: {a.reason}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  secTitle: { fontSize: 15, fontWeight: '800', color: C.text, marginBottom: 8 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 12 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: C.text },
  sub: { fontSize: 11, color: C.textSec },
  boldTxt: { fontSize: 12, fontWeight: '700', color: C.text },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  focusChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, marginRight: 8 },
  focusChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  focusTxt: { fontSize: 12, fontWeight: '700', color: C.textSec },
  dot: { width: 7, height: 7, borderRadius: 4 },
  locChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, backgroundColor: '#F1F5F9', marginRight: 6 },
  locChipActive: { backgroundColor: C.primary },
  locTxt: { fontSize: 11, fontWeight: '700', color: C.textSec },
  allocResult: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 12, padding: 11, marginTop: 4 },
  batTriple: { flexDirection: 'row', gap: 6, marginTop: 10 },
  batTripleCell: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 9, borderWidth: 1, borderColor: C.border, padding: 7, alignItems: 'center' },
  simPreviewCard: { backgroundColor: '#F8FAFC', borderRadius: 14, borderWidth: 1, borderColor: C.border, padding: 11, marginTop: 10 },
  speed3xBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.indigo, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 4 },
  speed3xTxt: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  simProgressTrack: { height: 6, backgroundColor: '#E2E8F0', borderRadius: 3, overflow: 'hidden', marginTop: 10 },
  simProgressFill: { height: '100%', backgroundColor: C.primary },
  reasonCard: { backgroundColor: '#EEF2FF', borderWidth: 1, borderColor: '#C7D2FE', borderRadius: 12, padding: 11, marginTop: 10 },
  reasonLine: { fontSize: 11, color: '#1E1B4B', lineHeight: 17, marginTop: 3 },
  mlResponseBox: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 10, padding: 10, marginTop: 10 },
  urlRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  urlInput: { flex: 1, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12, color: C.text },
  pingBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8 },
  pingTxt: { fontSize: 11, fontWeight: '800', color: C.primaryDark },
  errTxt: { fontSize: 11, color: C.amber, marginTop: 6, lineHeight: 15 },
  actionBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  smallBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingVertical: 9 },
  smallBtnTxt: { fontSize: 12, fontWeight: '700', color: C.primary },
  tableHeader: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 8, marginTop: 6 },
  tableRow: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  tCell: { flex: 1, fontSize: 12, fontWeight: '700', textAlign: 'right' },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: C.border, padding: 8 },
  stepBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center' },
  stepNum: { fontSize: 11, fontWeight: '800', color: C.primaryDark },
  miniIconBtn: { width: 28, height: 28, borderRadius: 8, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  editorBox: { marginTop: 10, backgroundColor: C.amberSoft, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 10 },
  stPickBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6, marginRight: 6 },
  redZoneWrap: { marginTop: 9, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 9 },
  redZoneTitle: { fontSize: 11, fontWeight: '800', color: '#B91C1C' },
  redZoneChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  redZoneChipTxt: { fontSize: 10, fontWeight: '700', color: '#991B1B' },
});
