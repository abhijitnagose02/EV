import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  SafeAreaView,
  Platform,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { C } from './theme';
import { Logo, StatusBadge, BatteryBar, RouteCard } from './components';
import { OptimizationResult, Vehicle, Driver, Journey } from '../types';
import { statusColors, batteryColor } from './theme';
import { predictTripBatteryDrop } from '../utils/fleetRecommendations';
import {
  LiveTrackingView,
  DeliveriesView,
  ServiceAndExpensesView,
  NotificationsModal,
} from './features/ManagerExtras';
import {
  AddVehicleModal,
  VehicleDetailModal,
  AddDriverModal,
  DriverDetailModal,
  ScheduleJourneyModal,
} from './features/ManagerModals';
import { SmartOptimizationPanel } from './features/SmartOptimizationPanel';
import { SubscriptionView } from './features/SubscriptionView';
import { ExcelImportModal } from './features/ExcelImportModal';
import { estimateDeliveryEtaFromEnergySpeedTraffic } from '../services/tomtomTraffic';

type Tab =
  | 'overview'
  | 'tracking'
  | 'fleet'
  | 'drivers'
  | 'journeys'
  | 'deliveries'
  | 'charging'
  | 'optimize'
  | 'subscription'
  | 'service_expenses'
  | 'settings';

const TOP_PAD = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 6 : 8;

export const ManagerApp: React.FC = () => {
  const {
    company,
    vehicles,
    drivers,
    journeys,
    stations,
    expenses,
    notifications,
    optimizationHistory,
    addOptimizationResult,
    updateOptimizationStatus,
    transitionJourneyStatus,
    mlHealth,
    mlPlan,
    mlLiveState,
    syncSyntheticDataToMl,
    focusedVehicleId,
    setFocusedVehicleId,
    tripPlans,
    liveTraffic,
    subscription,
    logout,
    addToast,
  } = useApp();

  const [tab, setTab] = useState<Tab>('overview');
  const [fleetFilter, setFleetFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [optResult, setOptResult] = useState<OptimizationResult | null>(optimizationHistory[0] || null);
  const [addEvOpen, setAddEvOpen] = useState(false);
  const [viewEv, setViewEv] = useState<Vehicle | null>(null);
  const [addDriverOpen, setAddDriverOpen] = useState(false);
  const [viewDriver, setViewDriver] = useState<Driver | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingJourney, setEditingJourney] = useState<Journey | null>(null);
  const [excelImportOpen, setExcelImportOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const avgBattery = Math.round(vehicles.reduce((a, v) => a + v.currentBatteryPct, 0) / Math.max(1, vehicles.length));
  const availableEvs = vehicles.filter((v) => v.status === 'Available').length;
  const onJourneyEvs = vehicles.filter((v) => v.status === 'On Journey').length;
  const totalOpex = expenses.reduce((a, e) => a + e.amount, 0);
  const unreadCount = notifications.filter((n) => !n.read && (n.role === 'manager' || n.role === 'both')).length;
  const focusedVehicle = focusedVehicleId === 'ALL' ? null : vehicles.find((v) => v.id === focusedVehicleId) || null;
  const focusedPlan = focusedVehicle ? tripPlans.find((p) => p.vehicleId === focusedVehicle.id) : null;
  const focusedDriver = focusedVehicle ? drivers.find((d) => d.id === focusedVehicle.assignedDriverId) : null;
  const focusedEta = focusedVehicle
    ? estimateDeliveryEtaFromEnergySpeedTraffic({
        vehicle: focusedVehicle,
        distanceKm: focusedPlan?.totalDistanceKm || 18,
        traffic: liveTraffic,
        stations,
      })
    : null;

  const runOptimization = () => {
    const v = vehicles[0];
    const bestStation = stations.find((st) => st.availability === 'Available') || stations[0];
    const result: OptimizationResult = {
      id: `OPT-${902 + optimizationHistory.length}`,
      generatedAt: 'Just now',
      vehicleId: v.id,
      driverId: drivers[0].id,
      origin: 'MIHAN Central Depot',
      destination: 'Butibori MIDC',
      departureTime: '2026-12-20 08:30',
      originalDistanceKm: 148,
      optimizedDistanceKm: 135,
      originalEnergyKwh: 44.8,
      predictedEnergyKwh: 36.5,
      expectedArrivalBatteryPct: 43,
      recommendedStationId: bestStation.id,
      recommendedStationName: bestStation.name,
      estimatedChargingMin: 22,
      originalChargingCost: 708,
      estimatedChargingCost: 482,
      energySavedPct: 18.5,
      status: 'Pending Review',
    };
    addOptimizationResult(result);
    setOptResult(result);
    addToast('Optimization complete', 'Simulated 18.5% energy savings.', 'success');
  };

  const navItems: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: 'overview', label: 'Overview', icon: 'grid' },
    { id: 'tracking', label: 'Live Map', icon: 'map' },
    { id: 'fleet', label: 'Fleet', icon: 'car-sport' },
    { id: 'drivers', label: 'Drivers', icon: 'people' },
    { id: 'journeys', label: 'Journeys', icon: 'git-branch' },
    { id: 'deliveries', label: 'Orders', icon: 'cube' },
    { id: 'charging', label: 'Stations', icon: 'flash' },
    { id: 'optimize', label: 'Optimize', icon: 'sparkles' },
    { id: 'subscription', label: 'Plans', icon: 'card' },
    { id: 'service_expenses', label: 'Service & Cost', icon: 'construct' },
    { id: 'settings', label: 'Company', icon: 'settings' },
  ];

  const filteredVehicles = vehicles.filter((v) => {
    const matchS = fleetFilter === 'All' || v.status === fleetFilter;
    const q = search.toLowerCase();
    return matchS && (v.model.toLowerCase().includes(q) || v.id.toLowerCase().includes(q) || v.registrationNumber.toLowerCase().includes(q));
  });

  return (
    <SafeAreaView style={s.safe}>
      {/* Header */}
      <View style={s.header}>
        <Logo size="sm" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity onPress={() => setNotifOpen(true)} style={s.iconBtn}>
            <Ionicons name="notifications-outline" size={19} color={C.text} />
            {unreadCount > 0 && <View style={s.notifDot} />}
          </TouchableOpacity>
          <View style={s.headerBadge}>
            <Text style={s.headerBadgeTxt}>{company.companyId}</Text>
          </View>
          <TouchableOpacity onPress={logout} style={s.iconBtn}>
            <Ionicons name="log-out-outline" size={19} color={C.textSec} />
          </TouchableOpacity>
        </View>
      </View>

      {tab === 'tracking' ? (
        <View style={{ flex: 1 }}>
          <LiveTrackingView />
        </View>
      ) : (
      <ScrollView style={s.body} contentContainerStyle={{ padding: 16, paddingBottom: 108 }} showsVerticalScrollIndicator={false}>
        {tab === 'overview' && (
          <>
            <View style={s.banner}>
              <Text style={s.bannerTag}>⚡ COMPANY MANAGER</Text>
              <Text style={s.bannerTitle}>{company.name}</Text>
              <Text style={s.bannerSub}>Monitor battery health, live EVs, deliveries, and energy costs.</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                <TouchableOpacity activeOpacity={0.88} style={s.bannerBtn} onPress={() => setTab('optimize')}>
                  <Ionicons name="sparkles" size={15} color={C.textOnPrimary} />
                  <Text style={s.bannerBtnTxt}>Optimize Fleet</Text>
                </TouchableOpacity>
                <TouchableOpacity activeOpacity={0.88} style={s.bannerGhost} onPress={() => setTab('tracking')}>
                  <Ionicons name="map" size={15} color={C.primary} />
                  <Text style={s.bannerGhostTxt}>Live Map</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Vehicle Focus Bar: All Vehicles vs Single EV */}
            {/* Quick Subscription Billing Card on Overview */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setTab('subscription')}
              style={[s.itemCard, { borderColor: C.indigoSoft, backgroundColor: '#EEF2FF' }]}
            >
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.itemTitle, { color: C.indigo }]}>
                    Plan: {subscription.planName} (${subscription.priceUsd}/{subscription.durationMonths} mo)
                  </Text>
                  <Text style={s.itemSub}>
                    {subscription.status} • Renews {subscription.renewsOn} • Upgrade to $25/3 mos &amp; save 17%
                  </Text>
                </View>
                <StatusBadge status={subscription.status === 'Active' ? 'Active' : 'Cancelled'} />
              </View>
            </TouchableOpacity>

            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>Fleet Eye &amp; Vehicle Focus</Text>
              {focusedVehicleId !== 'ALL' && (
                <TouchableOpacity onPress={() => setFocusedVehicleId('ALL')}>
                  <Text style={s.seeAll}>Show All ({vehicles.length})</Text>
                </TouchableOpacity>
              )}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setFocusedVehicleId('ALL')}
                style={[s.chip, focusedVehicleId === 'ALL' && s.chipActive]}
              >
                <Text style={[s.chipTxt, focusedVehicleId === 'ALL' && s.chipTxtActive]}>
                  All Vehicles ({vehicles.length})
                </Text>
              </TouchableOpacity>
              {vehicles.map((v) => {
                const active = focusedVehicleId === v.id;
                const sc = statusColors(v.status);
                return (
                  <TouchableOpacity
                    key={`ov-foc-${v.id}`}
                    onPress={() => setFocusedVehicleId(v.id)}
                    style={[s.chip, active && s.chipActive, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}
                  >
                    <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: active ? '#FFFFFF' : sc.dot }} />
                    <Text style={[s.chipTxt, active && s.chipTxtActive]}>
                      {v.id} ({v.currentBatteryPct}%)
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {focusedVehicle ? (
              <View style={[s.itemCard, { borderColor: C.primary, backgroundColor: '#FFFFFF' }]}>
                <View style={s.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemTitle}>{focusedVehicle.id} • {focusedVehicle.model}</Text>
                    <Text style={s.itemSub}>
                      {focusedVehicle.registrationNumber} • Driver: {focusedDriver?.name || 'Unassigned'}
                    </Text>
                  </View>
                  <StatusBadge status={focusedVehicle.status} />
                </View>
                <View style={{ marginTop: 10 }}>
                  <BatteryBar percentage={focusedVehicle.currentBatteryPct} />
                </View>
                <View style={s.kpiGrid}>
                  <View style={[s.kpiCard, { padding: 10 }]}>
                    <Text style={s.kpiLabel}>Location</Text>
                    <Text style={[s.itemTitle, { fontSize: 13 }]} numberOfLines={1}>{focusedVehicle.location}</Text>
                  </View>
                  <View style={[s.kpiCard, { padding: 10 }]}>
                    <Text style={s.kpiLabel}>Expected Drop</Text>
                    <Text style={[s.itemTitle, { fontSize: 15, color: C.rose }]}>
                      -{focusedPlan?.expectedBatteryDropPct ?? 12}%
                    </Text>
                  </View>
                  <View style={[s.kpiCard, { padding: 10 }]}>
                    <Text style={s.kpiLabel}>Arrival Battery</Text>
                    <Text style={[s.itemTitle, { fontSize: 15, color: batteryColor(focusedPlan?.expectedArrivalBatteryPct ?? 75) }]}>
                      {focusedPlan?.expectedArrivalBatteryPct ?? Math.max(15, focusedVehicle.currentBatteryPct - 12)}%
                    </Text>
                  </View>
                  <View style={[s.kpiCard, { padding: 10 }]}>
                    <Text style={s.kpiLabel}>Est. Delivery ETA</Text>
                    <Text style={[s.itemTitle, { fontSize: 14, color: C.indigo }]}>
                      {focusedEta ? `${focusedEta.totalDeliveryTimeMin}m (${focusedEta.estimatedArrivalClock})` : '—'}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TouchableOpacity style={[s.bannerBtn, { flex: 1 }]} onPress={() => setTab('tracking')}>
                    <Ionicons name="locate" size={14} color="#FFFFFF" />
                    <Text style={s.bannerBtnTxt}>Track on Live Map</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.bannerGhost, { flex: 1 }]} onPress={() => setTab('optimize')}>
                    <Ionicons name="create" size={14} color={C.primary} />
                    <Text style={s.bannerGhostTxt}>Edit Trip Plan</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={s.kpiGrid}>
                {[
                  { label: 'Total EVs', val: String(vehicles.length), sub: `${availableEvs} free • ${vehicles.length - availableEvs} busy`, icon: 'car-sport' as const },
                  { label: 'On Trip', val: String(onJourneyEvs), sub: 'Active Nagpur routes', icon: 'navigate' as const },
                  { label: 'Avg Battery', val: `${avgBattery}%`, sub: 'Fleet charge level', icon: 'battery-charging' as const },
                  { label: 'Total OpEx', val: `₹${totalOpex.toLocaleString()}`, sub: 'Electricity & service', icon: 'wallet' as const },
                ].map((k) => (
                  <View key={k.label} style={s.kpiCard}>
                    <View style={s.kpiIcon}>
                      <Ionicons name={k.icon} size={17} color={C.primary} />
                    </View>
                    <Text style={s.kpiLabel}>{k.label}</Text>
                    <Text style={s.kpiVal}>{k.val}</Text>
                    <Text style={s.kpiSub}>{k.sub}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Quick AI Dispatch Integration Summary Card */}
            <View style={[s.itemCard, { borderColor: C.primaryBorder, backgroundColor: '#F0FDF4' }]}>
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={s.itemTitle}>Smart Trip &amp; Battery Planner</Text>
                  <Text style={s.itemSub}>
                    {mlPlan
                      ? `${mlHealth?.model_loaded ? 'PPO ML Active' : 'ML API Active'} • ${Math.round(mlPlan.preview_kpis.done_jobs)}/${Math.round(mlPlan.preview_kpis.total_jobs)} orders • ₹${Math.round(mlPlan.preview_kpis.energy_cost_inr)} elec.`
                      : mlLiveState
                        ? `Live Map ${mlLiveState.clock_str} • ${Math.round(mlLiveState.kpis.done_jobs)}/${Math.round(mlLiveState.kpis.total_jobs)} delivered`
                        : `${availableEvs} vehicles ready for Nagpur location dispatch`}
                  </Text>
                </View>
                <StatusBadge status={availableEvs > 0 ? 'Active' : 'Busy'} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={[s.bannerBtn, { flex: 1 }]}
                  onPress={() => {
                    syncSyntheticDataToMl();
                    setTab('optimize');
                  }}
                >
                  <Ionicons name="sparkles" size={14} color="#FFFFFF" />
                  <Text style={s.bannerBtnTxt}>Plan &amp; Edit Trips</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.bannerGhost, { flex: 1 }]} onPress={() => setTab('tracking')}>
                  <Ionicons name="map" size={14} color={C.primary} />
                  <Text style={s.bannerGhostTxt}>Live Map Sim</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Quick Subscription Billing Card on Overview */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setTab('subscription')}
              style={[s.itemCard, { borderColor: C.indigoSoft, backgroundColor: '#EEF2FF' }]}
            >
              <View style={s.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={[s.itemTitle, { color: C.indigo }]}>
                    Plan: {subscription.planName} (${subscription.priceUsd}/{subscription.durationMonths} mo)
                  </Text>
                  <Text style={s.itemSub}>
                    {subscription.status} • Renews {subscription.renewsOn} • Upgrade to $25/3 mos &amp; save 17%
                  </Text>
                </View>
                <StatusBadge status={subscription.status === 'Active' ? 'Active' : 'Cancelled'} />
              </View>
            </TouchableOpacity>

            <View style={s.sectionHead}>
              <Text style={s.sectionTitle}>{focusedVehicle ? 'Focused Vehicle Details' : 'Fleet Status'}</Text>
              <TouchableOpacity onPress={() => setTab('fleet')}>
                <Text style={s.seeAll}>View all →</Text>
              </TouchableOpacity>
            </View>
            {(focusedVehicle ? [focusedVehicle] : vehicles.slice(0, 4)).map((v) => {
              const mlVp = mlPlan?.vehicle_plans.find((vp) => vp.van_id === v.id);
              const samplePred = predictTripBatteryDrop({ vehicle: v, distanceKm: 18, payloadKg: 280 });
              return (
                <TouchableOpacity
                  key={v.id}
                  activeOpacity={0.85}
                  onPress={() => setFocusedVehicleId(focusedVehicleId === v.id ? 'ALL' : v.id)}
                  style={s.itemCard}
                >
                  <View style={s.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.itemTitle}>{v.model}</Text>
                      <Text style={s.itemSub}>{v.id} • {v.location}</Text>
                    </View>
                    <StatusBadge status={v.status} />
                  </View>
                  <View style={{ marginTop: 10 }}>
                    <BatteryBar percentage={v.currentBatteryPct} />
                  </View>
                  <View style={s.dividerRow}>
                    {mlVp ? (
                      <>
                        <Text style={s.metaTxt}>
                          ML Plan: <Text style={{ color: C.indigo, fontWeight: '700' }}>{mlVp.total_distance_km} km • {mlVp.total_energy_used_kwh.toFixed(1)} kWh</Text>
                        </Text>
                        <Text style={s.metaTxt}>
                          ML End SoC: <Text style={{ color: C.primary, fontWeight: '700' }}>{Math.round(mlVp.end_soc_pct)}%</Text>
                        </Text>
                      </>
                    ) : (
                      <>
                        <Text style={s.metaTxt}>Offline est. (18km): <Text style={{ color: C.rose, fontWeight: '700' }}>-{samplePred.batteryDropPct}%</Text></Text>
                        <Text style={s.metaTxt}>Est. Arrival: <Text style={{ color: C.primary, fontWeight: '700' }}>{samplePred.expectedArrivalBatteryPct}%</Text></Text>
                      </>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        )}

        {tab === 'deliveries' && <DeliveriesView onOpenOptimize={() => setTab('optimize')} />}
        {tab === 'service_expenses' && <ServiceAndExpensesView />}

        {tab === 'fleet' && (
          <>
            <View style={s.rowBetween}>
              <Text style={s.sectionTitle}>Fleet Management ({filteredVehicles.length})</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity style={s.bannerGhost} onPress={() => setExcelImportOpen(true)}>
                  <Ionicons name="document-text-outline" size={15} color={C.primary} />
                  <Text style={s.bannerGhostTxt}>Excel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.bannerBtn} onPress={() => setAddEvOpen(true)}>
                  <Ionicons name="add" size={16} color={C.textOnPrimary} />
                  <Text style={s.bannerBtnTxt}>Add EV</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={s.searchWrap}>
              <Ionicons name="search" size={17} color={C.textMuted} />
              <TextInput
                style={s.searchInput}
                placeholder="Search EV ID, model, reg no..."
                placeholderTextColor={C.textMuted}
                value={search}
                onChangeText={setSearch}
              />
              {search.length > 0 && (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <Ionicons name="close-circle" size={18} color={C.textMuted} />
                </TouchableOpacity>
              )}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
              {['All', 'Available', 'On Journey', 'Charging', 'Maintenance'].map((f) => (
                <TouchableOpacity key={f} onPress={() => setFleetFilter(f)} style={[s.chip, fleetFilter === f && s.chipActive]}>
                  <Text style={[s.chipTxt, fleetFilter === f && s.chipTxtActive]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {filteredVehicles.map((v) => (
              <TouchableOpacity key={v.id} activeOpacity={0.85} onPress={() => setViewEv(v)} style={s.itemCard}>
                <View style={s.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemTitle}>{v.model}</Text>
                    <Text style={s.itemSub}>{v.id} • {v.registrationNumber}</Text>
                  </View>
                  <StatusBadge status={v.status} />
                </View>
                <View style={{ marginTop: 10 }}>
                  <BatteryBar percentage={v.currentBatteryPct} />
                </View>
                <View style={s.dividerRow}>
                  <Text style={s.metaTxt}>{v.location}</Text>
                  <Text style={[s.metaTxt, { fontWeight: '700', color: C.primary }]}>{v.estimatedRangeKm} km • Details →</Text>
                </View>
              </TouchableOpacity>
            ))}
          </>
        )}

        {tab === 'drivers' && (
          <>
            <View style={s.rowBetween}>
              <Text style={s.sectionTitle}>Drivers ({drivers.length})</Text>
              <TouchableOpacity style={s.bannerBtn} onPress={() => setAddDriverOpen(true)}>
                <Ionicons name="person-add" size={14} color={C.textOnPrimary} />
                <Text style={s.bannerBtnTxt}>Add</Text>
              </TouchableOpacity>
            </View>
            {drivers.map((d) => (
              <TouchableOpacity key={d.id} activeOpacity={0.85} onPress={() => setViewDriver(d)} style={s.itemCard}>
                <View style={s.rowBetween}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                    <View style={s.avatarSm}>
                      <Text style={s.avatarSmTxt}>{d.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.itemTitle}>{d.name}</Text>
                      <Text style={s.itemSub} numberOfLines={1}>{d.id} • {d.email}</Text>
                    </View>
                  </View>
                  <StatusBadge status={d.status} />
                </View>
                <View style={s.dividerRow}>
                  <Text style={s.metaTxt}>EV: <Text style={{ fontWeight: '700', color: C.text }}>{d.assignedVehicleId || 'Unassigned'}</Text></Text>
                  <Text style={s.metaTxt}>{d.totalJourneys} trips • <Text style={{ color: C.primary, fontWeight: '700' }}>{d.avgEfficiencyScore}/100</Text></Text>
                </View>
              </TouchableOpacity>
            ))}
          </>
        )}

        {tab === 'journeys' && (
          <>
            <View style={s.rowBetween}>
              <Text style={s.sectionTitle}>EV Journeys ({journeys.length})</Text>
              <TouchableOpacity style={s.bannerBtn} onPress={() => setScheduleOpen(true)}>
                <Ionicons name="add" size={16} color={C.textOnPrimary} />
                <Text style={s.bannerBtnTxt}>Schedule</Text>
              </TouchableOpacity>
            </View>
            {journeys.map((j) => {
              const dropPct = Math.max(0, j.initialBatteryPct - (j.finalBatteryPct ?? j.expectedArrivalBatteryPct));
              return (
              <View key={j.id} style={s.itemCard}>
                <View style={[s.rowBetween, { marginBottom: 10 }]}>
                  <Text style={s.itemTitle}>{j.id} • {j.vehicleId}</Text>
                  <StatusBadge status={j.status} />
                </View>
                <RouteCard origin={j.origin} destination={j.destination} distanceKm={j.distanceKm} />
                <View style={s.dividerRow}>
                  <Text style={s.metaTxt}>
                    Battery: <Text style={{ fontWeight: '700', color: C.text }}>{j.initialBatteryPct}%</Text>
                    {' '}(<Text style={{ color: C.rose, fontWeight: '700' }}>-{dropPct}%</Text> → <Text style={{ fontWeight: '700', color: C.primary }}>{j.finalBatteryPct ?? j.expectedArrivalBatteryPct}%</Text>)
                  </Text>
                  <Text style={[s.metaTxt, { fontWeight: '700', color: C.text }]}>{j.actualEnergyKwh ?? j.expectedEnergyKwh} kWh</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  {j.status === 'Scheduled' && (
                    <TouchableOpacity style={[s.actionBtn, { flex: 1, marginTop: 0 }]} onPress={() => transitionJourneyStatus(j.id, 'Active')}>
                      <Ionicons name="play" size={14} color={C.textOnPrimary} />
                      <Text style={s.actionBtnTxt}>Start Trip</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[s.bannerGhost, { flex: 1, justifyContent: 'center' }]}
                    onPress={() => {
                      setEditingJourney(j);
                      setScheduleOpen(true);
                    }}
                  >
                    <Ionicons name="create-outline" size={14} color={C.primary} />
                    <Text style={s.bannerGhostTxt}>Edit Plan</Text>
                  </TouchableOpacity>
                </View>
              </View>
              );
            })}
          </>
        )}

        {tab === 'charging' && (
          <>
            <Text style={s.sectionTitle}>Charging Stations ({stations.length})</Text>
            {stations.map((st) => (
              <View key={st.id} style={s.itemCard}>
                <View style={s.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.itemTitle}>{st.name}</Text>
                    <Text style={s.itemSub}>{st.location} • {st.ownerType}</Text>
                  </View>
                  <StatusBadge status={st.availability} />
                </View>
                <View style={s.dividerRow}>
                  <Text style={s.metaTxt}>Ports: <Text style={{ fontWeight: '700', color: C.text }}>{st.availableConnectors}/{st.totalConnectors}</Text></Text>
                  <Text style={s.metaTxt}>Max {st.maxPowerKw} kW</Text>
                  <Text style={[s.metaTxt, { color: C.primary, fontWeight: '800' }]}>₹{st.costPerKwh}/kWh</Text>
                </View>
              </View>
            ))}
          </>
        )}

        {tab === 'optimize' && <SmartOptimizationPanel />}
        {tab === 'subscription' && <SubscriptionView />}

        {tab === 'settings' && (
          <>
            <View style={s.itemCard}>
              <Text style={s.itemTitle}>{company.name}</Text>
              <Text style={s.itemSub}>{company.type}</Text>
              <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 10, gap: 8 }}>
                <View style={s.rowBetween}><Text style={s.metaTxt}>Company ID</Text><Text style={s.specVal}>{company.companyId}</Text></View>
                <View style={s.rowBetween}><Text style={s.metaTxt}>Manager</Text><Text style={s.specVal}>{company.managerName}</Text></View>
                <View style={s.rowBetween}><Text style={s.metaTxt}>Email</Text><Text style={s.specVal}>{company.managerEmail}</Text></View>
                <View style={s.rowBetween}><Text style={s.metaTxt}>City</Text><Text style={s.specVal}>{company.city}, {company.state}</Text></View>
                <View style={s.rowBetween}><Text style={s.metaTxt}>Subscription</Text><Text style={[s.specVal, { color: C.primary }]}>{subscription.planName} (${subscription.priceUsd})</Text></View>
              </View>
            </View>
            <TouchableOpacity style={[s.bannerGhost, { justifyContent: 'center', marginBottom: 10 }]} onPress={() => setTab('subscription')}>
              <Ionicons name="card-outline" size={16} color={C.primary} />
              <Text style={s.bannerGhostTxt}>Manage Subscription &amp; Billing ($10/mo, $25/3mo)</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.logoutBtn} onPress={logout}>
              <Ionicons name="log-out-outline" size={18} color={C.rose} />
              <Text style={s.logoutTxt}>Sign Out</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
      )}

      {/* Bottom Tab Bar */}
      <View style={s.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabBarInner}>
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <TouchableOpacity key={item.id} onPress={() => setTab(item.id)} style={[s.tabItem, active && s.tabItemActive]}>
                <Ionicons name={item.icon} size={19} color={active ? C.primary : C.textMuted} />
                <Text style={[s.tabLabel, active && { color: C.primary, fontWeight: '700' }]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Modals */}
      <AddVehicleModal visible={addEvOpen} onClose={() => setAddEvOpen(false)} />
      <VehicleDetailModal vehicle={viewEv} onClose={() => setViewEv(null)} />
      <AddDriverModal visible={addDriverOpen} onClose={() => setAddDriverOpen(false)} />
      <DriverDetailModal driver={viewDriver} onClose={() => setViewDriver(null)} />
      <ScheduleJourneyModal
        visible={scheduleOpen}
        editJourney={editingJourney}
        onClose={() => {
          setScheduleOpen(false);
          setEditingJourney(null);
        }}
      />
      <ExcelImportModal
        visible={excelImportOpen}
        initialMode="ev"
        onClose={() => setExcelImportOpen(false)}
      />
      <NotificationsModal
        visible={notifOpen}
        onClose={() => setNotifOpen(false)}
      />
    </SafeAreaView>
  );
};

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: TOP_PAD,
    paddingBottom: 12,
    backgroundColor: C.sidebar,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  headerBadge: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  headerBadgeTxt: { color: C.primary, fontSize: 11, fontWeight: '700' },
  iconBtn: { padding: 7, borderRadius: 10, backgroundColor: C.surfaceEl, borderWidth: 1, borderColor: C.border, position: 'relative' },
  notifDot: { position: 'absolute', top: 5, right: 5, width: 7, height: 7, borderRadius: 4, backgroundColor: C.primary },
  body: { flex: 1 },
  banner: { backgroundColor: C.surface, borderRadius: 20, padding: 20, marginBottom: 14, borderWidth: 1, borderColor: C.primaryBorder },
  bannerTag: { color: C.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  bannerTitle: { color: C.text, fontSize: 20, fontWeight: '800', marginTop: 4 },
  bannerSub: { color: C.textSec, fontSize: 12, marginTop: 4, lineHeight: 18 },
  bannerBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerBtnTxt: { color: C.textOnPrimary, fontSize: 13, fontWeight: '800' },
  bannerGhost: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerGhostTxt: { color: C.primary, fontSize: 13, fontWeight: '700' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 },
  kpiCard: { width: '48.2%', backgroundColor: C.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border },
  kpiIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  kpiLabel: { fontSize: 11, color: C.textSec, fontWeight: '600' },
  kpiVal: { fontSize: 22, fontWeight: '800', color: C.text, marginTop: 2 },
  kpiSub: { fontSize: 11, color: C.textMuted, marginTop: 2 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 10 },
  seeAll: { fontSize: 12, fontWeight: '700', color: C.primary, marginBottom: 10 },
  itemCard: { backgroundColor: C.surface, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: C.border, marginBottom: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: C.border },
  itemTitle: { fontSize: 14, fontWeight: '700', color: C.text },
  itemSub: { fontSize: 12, color: C.textSec, marginTop: 2 },
  metaTxt: { fontSize: 12, color: C.textSec },
  specVal: { fontSize: 12, fontWeight: '700', color: C.text },
  avatarSm: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, alignItems: 'center', justifyContent: 'center' },
  avatarSmTxt: { color: C.primary, fontSize: 12, fontWeight: '800' },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surfaceEl, borderWidth: 1, borderColor: C.border, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: C.text },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 99, backgroundColor: C.surfaceEl, borderWidth: 1, borderColor: C.border, marginRight: 8 },
  chipActive: { backgroundColor: C.primary, borderColor: C.primary },
  chipTxt: { fontSize: 12, fontWeight: '600', color: C.textSec },
  chipTxtActive: { color: C.textOnPrimary, fontWeight: '800' },
  infoBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.amberSoft, borderWidth: 1, borderColor: '#92400E', borderRadius: 12, padding: 12, marginBottom: 12 },
  infoTxt: { flex: 1, fontSize: 11, color: C.amber, lineHeight: 16 },
  optBtn: { backgroundColor: C.primary, borderRadius: 14, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  optBtnTxt: { color: C.textOnPrimary, fontSize: 14, fontWeight: '800' },
  actionBtn: { backgroundColor: C.primary, borderRadius: 10, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10 },
  actionBtnTxt: { color: C.textOnPrimary, fontSize: 13, fontWeight: '800' },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.roseSoft, borderRadius: 14, paddingVertical: 14, borderWidth: 1, borderColor: '#9F1239', marginTop: 6 },
  logoutTxt: { color: C.rose, fontSize: 14, fontWeight: '700' },
  tabBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: C.sidebar, borderTopWidth: 1, borderTopColor: C.border },
  tabBarInner: { flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 7, gap: 4 },
  tabItem: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, minWidth: 64 },
  tabItemActive: { backgroundColor: C.primarySoft },
  tabLabel: { fontSize: 10, color: C.textMuted, marginTop: 2, fontWeight: '600' },
});
