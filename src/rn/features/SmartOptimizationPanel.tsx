import React, { useEffect, useState } from 'react';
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
  TripPlanStop,
  VehicleTripPlan,
} from '../../utils/fleetRecommendations';
import { estimateDeliveryEtaFromEnergySpeedTraffic } from '../../services/tomtomTraffic';
import { ExcelImportModal } from './ExcelImportModal';

const NAGPUR_LOCATIONS = [
  'MIHAN Central Depot',
  'Sitabuldi Zero Mile',
  'Hingna MIDC Hub',
  'Dharampeth Hub',
  'Kamptee Road Hub',
  'Butibori MIDC',
  'Itwari Market Hub',
  'Manish Nagar',
];

const POLICY_HUMAN_LABELS: Record<string, string> = {
  ppo: 'VoltFleet AI Planner',
  rolling_horizon: 'Smart Route Optimizer',
  heuristic: 'Energy-First Rule',
  nearest: 'Nearest Vehicle Rule',
};

export const SmartOptimizationPanel: React.FC = () => {
  const {
    vehicles,
    drivers,
    orders,
    stations,
    focusedVehicleId,
    setFocusedVehicleId,
    tripPlans,
    updateTripPlanManually,
    allocateAndScheduleOrder,
    overrideAuditLogs,
    recordOptimizationDecision,
    mlServerUrl,
    setMlServerUrl,
    mlStatus,
    mlLoading,
    mlError,
    mlHealth,
    mlPlan,
    mlCompare,
    mlSessionId,
    checkMlHealth,
    syncSyntheticDataToMl,
    approveAndDispatchMlPlan,
    startMlLiveSession,
    liveTraffic,
    trafficLoading,
    routeTrafficOverlays,
    trafficZones,
    loadDeliveryRoutesTraffic,
    refreshLiveTrafficForRoute,
  } = useApp();

  // Location-based allocation inputs
  const [pickupLoc, setPickupLoc] = useState('MIHAN Central Depot');
  const [dropLoc, setDropLoc] = useState('Sitabuldi Zero Mile');
  const [cargoWeight, setCargoWeight] = useState('280');

  useEffect(() => {
    refreshLiveTrafficForRoute(pickupLoc, dropLoc, undefined, true);
    // Automatically refresh TomTom traffic whenever selected route endpoints change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickupLoc, dropLoc]);

  // Inline manual trip editor state
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [draftPlan, setDraftPlan] = useState<VehicleTripPlan | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  useEffect(() => {
    setEditingVehicleId(null);
    setDraftPlan(null);
  }, [focusedVehicleId]);

  const payloadKg = Math.max(20, Number(cargoWeight) || 250);
  const liveAllocation = allocateVehicleByLocation({
    vehicles,
    drivers,
    stations,
    pickupLocation: pickupLoc,
    dropLocation: dropLoc,
    payloadKg,
  });

  const visiblePlans =
    focusedVehicleId === 'ALL'
      ? tripPlans
      : tripPlans.filter((p) => p.vehicleId === focusedVehicleId);

  const allocEta = liveAllocation.recommendation
    ? estimateDeliveryEtaFromEnergySpeedTraffic({
        vehicle: liveAllocation.recommendation.vehicle,
        distanceKm: liveAllocation.recommendation.totalDistanceKm,
        payloadKg,
        traffic: liveTraffic,
        stations,
      })
    : null;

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

  return (
    <View>
      {/* Bulk Excel Import Banner for Large EVs & Parcels Batches */}
      <View style={[s.card, { backgroundColor: '#F0FDF4', borderColor: C.primaryBorder }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>Bulk Excel Dispatch (EVs &amp; Parcels)</Text>
            <Text style={s.sub}>
              Import Excel sheets (.xlsx / .xls / .csv) to add many EVs &amp; assign parcels automatically
            </Text>
          </View>
          <TouchableOpacity style={s.pingBtn} onPress={() => setExcelModalOpen(true)}>
            <Ionicons name="document-attach-outline" size={14} color={C.primary} />
            <Text style={s.pingTxt}>Import Excel</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ExcelImportModal
        visible={excelModalOpen}
        initialMode="auto"
        onClose={() => setExcelModalOpen(false)}
      />

      {/* Vehicle Focus Selector (All + Individual EVs) */}
      <Text style={s.secTitle}>Focus Vehicle</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
        <TouchableOpacity
          onPress={() => setFocusedVehicleId('ALL')}
          style={[s.focusChip, focusedVehicleId === 'ALL' && s.focusChipActive]}
        >
          <Ionicons name="apps" size={13} color={focusedVehicleId === 'ALL' ? '#FFFFFF' : C.textSec} />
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

      {/* TomTom Real-Time Traffic & Speed Feed (Pre-configured, zero prompt) */}
      <View style={[s.card, { borderColor: liveTraffic.source === 'tomtom_live' ? C.primaryBorder : C.border }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>TomTom Live Route Traffic</Text>
            <Text style={s.sub}>
              {liveTraffic.currentSpeedKmh} km/h avg • {liveTraffic.congestionLevel} traffic (+{liveTraffic.trafficDelayMin} min delay)
            </Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <TouchableOpacity
              style={s.pingBtn}
              onPress={() => loadDeliveryRoutesTraffic()}
              disabled={trafficLoading}
            >
              <Ionicons name="map-outline" size={14} color={C.primary} />
              <Text style={s.pingTxt}>Show Traffic</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.pingBtn}
              onPress={() => refreshLiveTrafficForRoute(pickupLoc, dropLoc, liveAllocation.recommendation?.vehicle.id, false)}
              disabled={trafficLoading}
            >
              {trafficLoading ? (
                <ActivityIndicator size="small" color={C.primary} />
              ) : (
                <Ionicons name="refresh" size={14} color={C.primary} />
              )}
              <Text style={s.pingTxt}>Refresh</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={[s.sub, { marginTop: 6 }]}>
          {liveTraffic.source === 'tomtom_live'
            ? `TomTom live feed • Updated ${liveTraffic.checkedAt}${routeTrafficOverlays.length ? ` • ${routeTrafficOverlays.length} delivery routes mapped` : ''}`
            : 'Nagpur corridor traffic active — tap Show Traffic to draw live route congestion on the map.'}
        </Text>

        {trafficZones.some((z) => z.isHighTraffic) && (
          <View style={s.redZoneWrap}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 5 }}>
              <Ionicons name="warning" size={13} color="#DC2626" />
              <Text style={s.redZoneTitle}>High-Traffic Areas (Shown in Red on Map)</Text>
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

      {/* 1. Location-Based Vehicle Allocation + Busy Check + Battery Drop + Delivery ETA */}
      <View style={s.card}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>Smart Vehicle Allocation by Location</Text>
            <Text style={s.sub}>Finds the nearest available EV &amp; predicts battery drop</Text>
          </View>
          <StatusBadge status={liveAllocation.status} />
        </View>

        <Text style={s.label}>Pickup Location</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          {NAGPUR_LOCATIONS.map((loc) => (
            <TouchableOpacity
              key={`p-${loc}`}
              onPress={() => setPickupLoc(loc)}
              style={[s.locChip, pickupLoc === loc && s.locChipActive]}
            >
              <Text style={[s.locTxt, pickupLoc === loc && { color: '#FFFFFF' }]}>
                {loc.split(' ')[0]}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <Text style={s.label}>Delivery Destination</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
          {NAGPUR_LOCATIONS.map((loc) => (
            <TouchableOpacity
              key={`d-${loc}`}
              onPress={() => setDropLoc(loc)}
              style={[s.locChip, dropLoc === loc && s.locChipActive]}
            >
              <Text style={[s.locTxt, dropLoc === loc && { color: '#FFFFFF' }]}>
                {loc.split(' ')[0]}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={s.urlRow}>
          <Text style={s.sub}>Cargo Weight (kg):</Text>
          <TextInput
            style={[s.urlInput, { maxWidth: 90, textAlign: 'center' }]}
            value={cargoWeight}
            onChangeText={setCargoWeight}
            keyboardType="numeric"
          />
          <Text style={[s.sub, { flex: 1, textAlign: 'right' }]}>
            Free Fleet: {liveAllocation.busySummary.available}/{liveAllocation.busySummary.totalFleet}
          </Text>
        </View>

        {liveAllocation.allBusy || !liveAllocation.recommendation ? (
          <View style={s.busyBox}>
            <View style={s.rowBetween}>
              <Text style={s.busyTitle}>Vehicles Busy — None Available</Text>
              <StatusBadge status="Busy" />
            </View>
            <Text style={s.busyBody}>{liveAllocation.busyMessage}</Text>
          </View>
        ) : (
          <View style={s.allocResult}>
            <View style={s.rowBetween}>
              <Text style={[s.boldTxt, { color: C.primaryDark }]}>
                Best Match: {liveAllocation.recommendation.vehicle.id} • {liveAllocation.recommendation.driver.name}
              </Text>
              <Text style={s.distPill}>{liveAllocation.recommendation.deadheadKm} km away</Text>
            </View>
            <Text style={[s.sub, { marginTop: 4, lineHeight: 16 }]}>
              {liveAllocation.recommendation.reason}
            </Text>

            <View style={s.batTriple}>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Start Battery</Text>
                <Text style={s.boldTxt}>{liveAllocation.recommendation.vehicle.currentBatteryPct}%</Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Expected Drop</Text>
                <Text style={[s.boldTxt, { color: C.rose }]}>
                  -{allocEta?.batteryDropPct ?? liveAllocation.recommendation.batteryDropPct}%
                </Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>At Destination</Text>
                <Text
                  style={[
                    s.boldTxt,
                    { color: batteryColor(allocEta?.expectedArrivalBatteryPct ?? liveAllocation.recommendation.expectedArrivalBatteryPct) },
                  ]}
                >
                  {allocEta?.expectedArrivalBatteryPct ?? liveAllocation.recommendation.expectedArrivalBatteryPct}%
                </Text>
              </View>
            </View>

            {allocEta && (
              <View style={s.etaBox}>
                <View style={s.rowBetween}>
                  <Text style={s.etaTitle}>
                    ⏱ Est. Delivery Time: {allocEta.totalDeliveryTimeMin} min
                  </Text>
                  <Text style={s.distPill}>Arrives ~{allocEta.estimatedArrivalClock}</Text>
                </View>
                <Text style={[s.sub, { marginTop: 4, lineHeight: 16, color: C.text }]}>
                  {allocEta.summaryText}
                </Text>
                <View style={s.batTriple}>
                  <View style={s.batTripleCell}>
                    <Text style={s.sub}>EV Speed</Text>
                    <Text style={s.boldTxt}>{allocEta.effectiveSpeedKmh} km/h</Text>
                  </View>
                  <View style={s.batTripleCell}>
                    <Text style={s.sub}>Traffic</Text>
                    <Text style={[s.boldTxt, { color: allocEta.congestionLevel === 'Smooth' ? C.primary : C.amber }]}>
                      +{allocEta.trafficDelayMin}m ({allocEta.congestionLevel})
                    </Text>
                  </View>
                  <View style={s.batTripleCell}>
                    <Text style={s.sub}>Energy</Text>
                    <Text style={s.boldTxt}>{allocEta.energyRequiredKwh} kWh</Text>
                  </View>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={[s.actionBtn, { marginTop: 10 }]}
              onPress={() =>
                allocateAndScheduleOrder({
                  pickupLocation: pickupLoc,
                  dropLocation: dropLoc,
                  payloadKg,
                })
              }
            >
              <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
              <Text style={s.actionTxt}>Allocate EV &amp; Add to Trip Plan</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* 2. Real-World AI Engine Sync Card (Clean plain English) */}
      <View style={[s.card, { borderColor: mlStatus === 'connected' ? C.primaryBorder : C.border }]}>
        <View style={s.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>VoltFleet AI Trip Engine</Text>
            <Text style={s.sub}>
              {mlStatus === 'connected' && mlHealth
                ? mlHealth.model_loaded
                  ? 'Connected • Live AI Route & Energy Optimizer'
                  : 'Connected • Live Route & Battery Optimizer'
                : 'Built-in Nagpur Planner (Connect Python server for live AI)'}
            </Text>
          </View>
          <StatusBadge status={mlStatus === 'connected' ? 'Active' : 'Available'} />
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

        {mlError && (
          <Text style={s.errTxt} numberOfLines={2}>
            Local planner active ({mlError}). Connect server anytime for live multi-vehicle dispatch.
          </Text>
        )}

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
            <Text style={s.actionTxt}>Generate AI Trip Plan</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.actionBtn, { flex: 1, backgroundColor: C.indigo }]}
            onPress={() => startMlLiveSession()}
            disabled={mlLoading}
          >
            <Ionicons name="play" size={15} color="#FFFFFF" />
            <Text style={s.actionTxt}>{mlSessionId ? 'Restart Sim' : 'Start Live Sim'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Clean Plain-English Planner Comparison */}
      {compareRows.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Dispatch Efficiency Comparison</Text>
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

      {/* ML Plan Approval Banner (when generated) */}
      {mlPlan && (
        <View style={[s.card, { borderColor: C.primaryBorder, backgroundColor: '#F0FDF4' }]}>
          <View style={s.rowBetween}>
            <Text style={s.cardTitle}>AI Dispatch Plan Ready</Text>
            <StatusBadge status={mlPlan.status === 'DISPATCHED' ? 'Completed' : mlPlan.status === 'APPROVED' ? 'Approved' : 'Pending Review'} />
          </View>
          <Text style={[s.sub, { color: C.text, marginTop: 6, lineHeight: 17 }]}>
            {Math.round(mlPlan.preview_kpis.done_jobs)} of {Math.round(mlPlan.preview_kpis.total_jobs)} deliveries on time • Electricity ₹{Math.round(mlPlan.preview_kpis.energy_cost_inr)} • Zero battery strandings.
          </Text>
          <TouchableOpacity
            style={[s.actionBtn, { marginTop: 10 }]}
            onPress={approveAndDispatchMlPlan}
            disabled={mlLoading || mlPlan.status === 'DISPATCHED'}
          >
            <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
            <Text style={s.actionTxt}>
              {mlPlan.status === 'DISPATCHED' ? 'Dispatched to Drivers' : 'Approve & Send to Drivers'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 3. Complete Vehicle Trip Plans + Manual Editor */}
      <View style={[s.rowBetween, { marginBottom: 8, marginTop: 4 }]}>
        <Text style={s.secTitle}>
          {focusedVehicleId === 'ALL' ? `Complete Fleet Trip Plans (${visiblePlans.length})` : `${focusedVehicleId} Trip Plan`}
        </Text>
        {focusedVehicleId !== 'ALL' && (
          <TouchableOpacity onPress={() => setFocusedVehicleId('ALL')}>
            <Text style={[s.pingTxt, { color: C.primary }]}>Show All EVs</Text>
          </TouchableOpacity>
        )}
      </View>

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
                  Driver: {activePlan.driverName} • Start: {activePlan.startLocation}
                  {activePlan.editedManually ? ' • Edited by Manager' : ''}
                </Text>
              </View>
              <StatusBadge status={activePlan.vehicleStatus} />
            </View>

            {/* Clear Battery Drop Summary */}
            <View style={s.batTriple}>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Start SoC</Text>
                <Text style={s.boldTxt}>{activePlan.startBatteryPct}%</Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Battery Drop</Text>
                <Text style={[s.boldTxt, { color: C.rose }]}>-{activePlan.expectedBatteryDropPct}%</Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Arrival SoC</Text>
                <Text style={[s.boldTxt, { color: batteryColor(activePlan.expectedArrivalBatteryPct) }]}>
                  {activePlan.expectedArrivalBatteryPct}%
                </Text>
              </View>
              <View style={s.batTripleCell}>
                <Text style={s.sub}>Est. Time</Text>
                <Text style={[s.boldTxt, { color: C.indigo }]}>
                  {planEta ? `${planEta.totalDeliveryTimeMin}m` : `${activePlan.estimatedDurationMin}m`}
                </Text>
              </View>
            </View>

            {planEta && (
              <Text style={[s.sub, { marginTop: 7, color: C.textSec }]}>
                ⏱ ETA {planEta.estimatedArrivalClock} • {planEta.effectiveSpeedKmh} km/h • Traffic +{planEta.trafficDelayMin}m ({planEta.congestionLevel}) • {planEta.energyRequiredKwh} kWh
              </Text>
            )}

            {/* Complete Multi-Stop Journey Steps */}
            {activePlan.stops.length === 0 ? (
              <Text style={[s.sub, { marginTop: 10, fontStyle: 'italic' }]}>
                {activePlan.vehicleStatus === 'Available'
                  ? 'No deliveries assigned yet — standby & ready for dispatch.'
                  : `Vehicle is currently ${activePlan.vehicleStatus} (Busy).`}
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

            {/* Manual Trip Plan Editor Controls */}
            {isEditing ? (
              <View style={s.editorBox}>
                <Text style={[s.boldTxt, { marginBottom: 6 }]}>Manual Trip Editor</Text>
                <Text style={s.sub}>Add a Power Station Stop (Colored by Live Availability):</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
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
                      `Confirmed ${plan.stops.length}-stop trip for ${plan.vehicleId}`
                    )
                  }
                >
                  <Ionicons name="checkmark-circle-outline" size={15} color={C.primaryDark} />
                  <Text style={[s.smallBtnTxt, { color: C.primaryDark }]}>Approve Plan</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        );
      })}

      {overrideAuditLogs.length > 0 && (
        <View style={s.card}>
          <Text style={s.cardTitle}>Recent Manager Trip Updates ({overrideAuditLogs.length})</Text>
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
  label: { fontSize: 11, fontWeight: '700', color: C.textSec, marginTop: 10, marginBottom: 5 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  focusChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.border, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, marginRight: 8 },
  focusChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  focusTxt: { fontSize: 12, fontWeight: '700', color: C.textSec },
  dot: { width: 7, height: 7, borderRadius: 4 },
  locChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99, backgroundColor: '#F1F5F9', marginRight: 6 },
  locChipActive: { backgroundColor: C.primary },
  locTxt: { fontSize: 11, fontWeight: '700', color: C.textSec },
  busyBox: { backgroundColor: C.roseSoft, borderWidth: 1, borderColor: '#FECDD3', borderRadius: 12, padding: 11, marginTop: 10 },
  busyTitle: { fontSize: 13, fontWeight: '800', color: C.rose },
  busyBody: { fontSize: 11, color: '#9F1239', marginTop: 4, lineHeight: 16 },
  allocResult: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 12, padding: 11, marginTop: 10 },
  distPill: { fontSize: 11, fontWeight: '800', color: C.primaryDark, backgroundColor: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  batTriple: { flexDirection: 'row', gap: 6, marginTop: 10 },
  batTripleCell: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 9, borderWidth: 1, borderColor: C.border, padding: 7, alignItems: 'center' },
  urlRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  urlInput: { flex: 1, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: C.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, fontSize: 12, color: C.text },
  pingBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8 },
  pingTxt: { fontSize: 11, fontWeight: '800', color: C.primaryDark },
  errTxt: { fontSize: 11, color: C.amber, marginTop: 6, lineHeight: 15 },
  actionBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  actionTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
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
  etaBox: { backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: C.primaryBorder, padding: 10, marginTop: 9 },
  etaTitle: { fontSize: 13, fontWeight: '800', color: C.indigo },
  redZoneWrap: { marginTop: 9, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 10, padding: 9 },
  redZoneTitle: { fontSize: 11, fontWeight: '800', color: '#B91C1C' },
  redZoneChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FCA5A5', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  redZoneChipTxt: { fontSize: 10, fontWeight: '700', color: '#991B1B' },
});
