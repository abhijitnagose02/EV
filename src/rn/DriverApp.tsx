import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, SafeAreaView, Platform, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { C } from './theme';
import { Logo, StatusBadge, BatteryBar, RouteCard } from './components';
import { computeUsableEnergyKwh } from '../utils/smartEvEngine';
import { LiveNativeMap, resolvePlaceLatLng, STATION_LATLNG } from './LiveNativeMap';
import { MlDriverLiveView } from '../services/mlApi';

type Tab = 'home' | 'vehicle' | 'journey' | 'deliveries' | 'charging' | 'alerts' | 'history' | 'profile';
const TOP_PAD = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 6 : 8;

export const DriverApp: React.FC = () => {
  const {
    auth,
    drivers,
    vehicles,
    journeys,
    stations,
    deliveries,
    notifications,
    chargingSessions,
    company,
    transitionJourneyStatus,
    updateDeliveryStatus,
    startChargingSession,
    endChargingSession,
    markNotificationRead,
    addMaintenanceRecord,
    isOfflineMode,
    setIsOfflineMode,
    offlineQueue,
    submitDriverTelemetry,
    syncOfflineQueue,
    mlSessionId,
    mlLiveState,
    mlHealth,
    fetchDriverMlView,
    stepMlLiveSession,
    logout,
    addToast,
  } = useApp();

  const [tab, setTab] = useState<Tab>('home');
  const [mlDriverView, setMlDriverView] = useState<MlDriverLiveView | null>(null);
  const pendingOffline = offlineQueue.filter((e) => !e.synced).length;

  const driver = drivers.find((d) => d.id === auth.currentDriverId) || drivers[0];
  const vehicle = vehicles.find((v) => v.id === driver?.assignedVehicleId) || vehicles[0];

  useEffect(() => {
    let cancelled = false;
    if (!mlSessionId || !vehicle?.id) {
      setMlDriverView(null);
      return;
    }
    fetchDriverMlView(vehicle.id).then((res) => {
      if (!cancelled && res) setMlDriverView(res);
    });
    return () => {
      cancelled = true;
    };
  }, [mlSessionId, mlLiveState?.t, vehicle?.id, fetchDriverMlView]);
  const myJourneys = journeys.filter((j) => j.driverId === driver?.id);
  const myDeliveries = deliveries.filter((d) => d.driverId === driver?.id);
  const myNotifs = notifications.filter((n) => n.role === 'driver' || n.role === 'both');
  const activeSession = chargingSessions.find((cs) => cs.active && cs.vehicleId === vehicle.id);
  const current =
    myJourneys.find((j) => j.status === 'Active' || j.status === 'Paused') ||
    myJourneys.find((j) => j.status === 'Scheduled') ||
    myJourneys[0];
  const history = myJourneys.filter((j) => j.status === 'Completed');

  const stationName = (id?: string) => stations.find((st) => st.id === id)?.name;

  const triggerSOS = () => {
    addMaintenanceRecord({
      vehicleId: vehicle.id,
      title: `Emergency SOS / Breakdown by ${driver.name}`,
      category: 'Breakdown',
      priority: 'Critical',
      status: 'In Progress',
      scheduledDate: new Date().toISOString().slice(0, 10),
      cost: 0,
      notes: `Simulated SOS alert triggered from Driver App (${vehicle.location}).`,
    });
    addToast('SOS Alert Sent', 'Company Manager notified (simulated).', 'error');
  };

  const navItems: { id: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'journey', label: 'My Route', icon: 'navigate' },
    { id: 'charging', label: 'Charging', icon: 'flash' },
    { id: 'history', label: 'Trip History', icon: 'time' },
    { id: 'profile', label: 'Profile', icon: 'person' },
  ];

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.header}>
        <Logo size="sm" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={s.badge}>
            <Text style={s.badgeTxt}>{driver.id}</Text>
          </View>
          <TouchableOpacity onPress={logout} style={s.iconBtn}>
            <Ionicons name="log-out-outline" size={19} color={C.textSec} />
          </TouchableOpacity>
        </View>
      </View>

      {tab === 'journey' && current ? (
        <View style={{ flex: 1, position: 'relative' }}>
          {/* Full-Screen Live Moving Rider Map (uses ML polyline & telemetry when live session active) */}
          <LiveNativeMap
            fullScreen
            stations={stations.filter((st) => st.chargingTypes.includes(vehicle.chargingType))}
            showVehicles={false}
            showStations
            followLiveRider={current.status === 'Active' || Boolean(mlDriverView)}
            customPolylineCoords={
              mlDriverView && mlDriverView.route_polyline?.length >= 2
                ? mlDriverView.route_polyline.map(([lat, lon]) => ({ latitude: lat, longitude: lon }))
                : undefined
            }
            etaLabel={
              mlDriverView?.predicted_free_clock
                ? `${mlDriverView.predicted_free_clock} ETA`
                : `${current.estimatedDurationMin} min`
            }
            routeStops={(() => {
              if (mlDriverView?.active_job) {
                return [
                  {
                    label: mlDriverView.van_id,
                    lat: mlDriverView.lat,
                    lng: mlDriverView.lon,
                    kind: 'origin' as const,
                  },
                  {
                    label: mlDriverView.active_job.id,
                    lat: mlDriverView.active_job.drop_lat,
                    lng: mlDriverView.active_job.drop_lon,
                    kind: 'dest' as const,
                  },
                ];
              }
              const o = resolvePlaceLatLng(current.origin);
              const d = resolvePlaceLatLng(current.destination);
              const stops: Array<{ label: string; lat: number; lng: number; kind: 'origin' | 'charge' | 'dest' }> = [
                { label: current.origin.split(' ')[0], lat: o.latitude, lng: o.longitude, kind: 'origin' },
              ];
              if (current.recommendedStationId && STATION_LATLNG[current.recommendedStationId]) {
                const ch = STATION_LATLNG[current.recommendedStationId];
                stops.push({ label: '⚡ Charge', lat: ch.latitude, lng: ch.longitude, kind: 'charge' });
              }
              stops.push({ label: current.destination.split(' ')[0], lat: d.latitude, lng: d.longitude, kind: 'dest' });
              return stops;
            })()}
          />

          {/* Floating Turn-by-Turn HUD Banner */}
          <View style={s.floatingNavHud}>
            <View style={s.navHudIcon}>
              <Ionicons name="arrow-up" size={20} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.navHudTop}>
                {mlDriverView
                  ? `ML LIVE • ${mlDriverView.van_id} (${mlDriverView.state}) • ${mlLiveState?.clock_str || ''}`
                  : `NEXT STOP • ${current.estimatedDurationMin} MIN`}
              </Text>
              <Text style={s.navHudTitle} numberOfLines={1}>
                {mlDriverView?.active_job
                  ? `Order ${mlDriverView.active_job.id} (${Math.round(mlDriverView.active_job.weight_kg)}kg) • ${mlDriverView.leg_remaining_km?.toFixed(1) ?? '—'} km left`
                  : `${current.origin} → ${current.destination}`}
              </Text>
            </View>
            {mlDriverView ? (
              <TouchableOpacity
                onPress={() => stepMlLiveSession(4.0)}
                style={{ backgroundColor: C.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99 }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>+4m</Text>
              </TouchableOpacity>
            ) : (
              <StatusBadge status={current.status} />
            )}
          </View>

          {/* Floating Porter / Zomato Rider Bottom Card */}
          <View style={s.floatingRiderSheet}>
            <View style={s.dragHandle} />
            <View style={s.rowBetween}>
              <View>
                <Text style={s.cardTitle}>
                  {mlDriverView
                    ? `${mlDriverView.van_type} • ${mlDriverView.leg_remaining_km?.toFixed(1) ?? current.distanceKm} km remaining`
                    : `${current.estimatedDurationMin} mins • ${current.distanceKm} km`}
                </Text>
                <Text style={s.meta}>
                  {mlDriverView
                    ? `Live Nagpur Trip • Free @ ${mlDriverView.predicted_free_clock || '—'}`
                    : `Nagpur Delivery Route • ${vehicle.model}`}
                </Text>
              </View>
              <View style={s.socPill}>
                <Text style={s.socPillTxt}>
                  {mlDriverView
                    ? `Drop -${Math.max(0, Math.round(mlDriverView.soc_pct - (mlDriverView.predicted_end_soc_pct ?? mlDriverView.soc_pct)))}% → ${Math.round(mlDriverView.predicted_end_soc_pct ?? mlDriverView.soc_pct)}%`
                    : `Drop -${Math.max(0, current.initialBatteryPct - current.expectedArrivalBatteryPct)}% → ${current.expectedArrivalBatteryPct}%`}
                </Text>
              </View>
            </View>
            <View style={[s.dividerRow, { marginBottom: 10 }]}>
              <Text style={s.meta}>Energy Est: <Text style={s.bold}>{current.expectedEnergyKwh} kWh</Text></Text>
              <Text style={s.meta}>Stop: <Text style={[s.bold, { color: C.amber }]}>{stationName(current.recommendedStationId) || 'Direct'}</Text></Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              {current.status === 'Scheduled' && (
                <TouchableOpacity style={[s.primaryBtn, { flex: 1, marginTop: 0 }]} onPress={() => transitionJourneyStatus(current.id, 'Active')}>
                  <Ionicons name="play" size={16} color={C.textOnPrimary} />
                  <Text style={s.primaryBtnTxt}>Start Journey</Text>
                </TouchableOpacity>
              )}
              {current.status === 'Active' && (
                <>
                  <TouchableOpacity style={[s.primaryBtn, { flex: 1, backgroundColor: C.amber, marginTop: 0 }]} onPress={() => transitionJourneyStatus(current.id, 'Paused')}>
                    <Ionicons name="pause" size={16} color={C.textOnPrimary} />
                    <Text style={s.primaryBtnTxt}>Pause</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.primaryBtn, { flex: 1, marginTop: 0 }]} onPress={() => transitionJourneyStatus(current.id, 'Completed')}>
                    <Ionicons name="checkmark-circle" size={16} color={C.textOnPrimary} />
                    <Text style={s.primaryBtnTxt}>Complete</Text>
                  </TouchableOpacity>
                </>
              )}
              {current.status === 'Paused' && (
                <>
                  <TouchableOpacity style={[s.primaryBtn, { flex: 1, backgroundColor: C.sky, marginTop: 0 }]} onPress={() => transitionJourneyStatus(current.id, 'Active')}>
                    <Ionicons name="play" size={16} color={C.textOnPrimary} />
                    <Text style={s.primaryBtnTxt}>Resume</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.primaryBtn, { flex: 1, marginTop: 0 }]} onPress={() => transitionJourneyStatus(current.id, 'Completed')}>
                    <Ionicons name="checkmark-circle" size={16} color={C.textOnPrimary} />
                    <Text style={s.primaryBtnTxt}>Complete</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>
      ) : (
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 108 }} showsVerticalScrollIndicator={false}>
        {tab === 'home' && (
          <>
            <View style={s.hero}>
              <Text style={s.heroHi}>Welcome back,</Text>
              <Text style={s.heroName}>{driver.name}</Text>
              <View style={s.heroFoot}>
                <View>
                  <Text style={s.heroLbl}>Assigned EV</Text>
                  <Text style={s.heroEv}>{vehicle.model}</Text>
                  <Text style={s.heroReg}>{vehicle.registrationNumber}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={s.heroPct}>
                    {mlDriverView ? `${Math.round(mlDriverView.soc_pct)}%` : `${vehicle.currentBatteryPct}%`}
                  </Text>
                  <Text style={s.heroLbl}>
                    {mlDriverView ? `${mlDriverView.state} • ML Sim` : `${vehicle.estimatedRangeKm} km range`}
                  </Text>
                </View>
              </View>
            </View>

            {mlDriverView && (
              <View style={[s.card, { borderColor: C.indigoSoft, backgroundColor: '#F5F3FF' }]}>
                <View style={s.rowBetween}>
                  <Text style={[s.cardTitle, { color: C.indigo }]}>ML Live Dispatch Sync • {mlDriverView.van_id}</Text>
                  <StatusBadge status={mlDriverView.state === 'IDLE' ? 'Available' : 'On Journey'} />
                </View>
                <Text style={[s.meta, { marginTop: 4 }]}>
                  {mlLiveState?.clock_str || 'Live'} • {mlDriverView.current_payload_kg}/{mlDriverView.payload_capacity_kg} kg cargo • Nagpur Live Dispatch
                </Text>
                <View style={s.dividerRow}>
                  <Text style={s.meta}>Free ETA: <Text style={s.bold}>{mlDriverView.predicted_free_clock || 'Now'}</Text></Text>
                  <Text style={s.meta}>End SoC: <Text style={[s.bold, { color: C.primary }]}>{Math.round(mlDriverView.predicted_end_soc_pct ?? mlDriverView.soc_pct)}%</Text></Text>
                </View>
              </View>
            )}

            <View style={s.card}>
              <View style={s.rowBetween}>
                <Text style={s.cardTitle}>Battery Status ({vehicle.chargingType})</Text>
                <StatusBadge status={vehicle.status} />
              </View>
              <View style={{ marginVertical: 12 }}>
                <BatteryBar percentage={vehicle.currentBatteryPct} height={10} />
              </View>
              <View style={s.rowBetween}>
                <Text style={s.meta}>Usable (&gt;15%): <Text style={[s.bold, { color: C.primary }]}>{computeUsableEnergyKwh(vehicle)} kWh</Text></Text>
                <Text style={s.meta}>Pack: <Text style={s.bold}>{vehicle.batteryCapacityKwh} kWh</Text></Text>
                <Text style={s.meta}>SoH: <Text style={s.bold}>{vehicle.batteryHealthPct}%</Text></Text>
              </View>
            </View>

            {/* Offline Sync & Telemetry Sanity Guard */}
            <View style={s.card}>
              <View style={s.rowBetween}>
                <Text style={s.cardTitle}>Offline Sync &amp; Telemetry Guard</Text>
                <TouchableOpacity
                  onPress={() => setIsOfflineMode(!isOfflineMode)}
                  style={{
                    backgroundColor: isOfflineMode ? C.amberSoft : C.primarySoft,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 99,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '700', color: isOfflineMode ? C.amber : C.primaryDark }}>
                    {isOfflineMode ? `Offline (${pendingOffline} queued)` : 'Online'}
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <TouchableOpacity
                  style={[s.primaryBtn, { flex: 1, marginTop: 0 }]}
                  onPress={() => submitDriverTelemetry(vehicle.id, driver.id, Math.max(15, vehicle.currentBatteryPct - 4))}
                >
                  <Text style={s.primaryBtnTxt}>Log -4% SoC</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.primaryBtn, { flex: 1, marginTop: 0, backgroundColor: C.rose }]}
                  onPress={() => submitDriverTelemetry(vehicle.id, driver.id, Math.min(100, vehicle.currentBatteryPct + 55))}
                >
                  <Text style={s.primaryBtnTxt}>Test Tamper (+55%)</Text>
                </TouchableOpacity>
              </View>
              {pendingOffline > 0 && !isOfflineMode && (
                <TouchableOpacity style={[s.primaryBtn, { backgroundColor: C.sky }]} onPress={syncOfflineQueue}>
                  <Ionicons name="cloud-upload" size={15} color="#FFFFFF" />
                  <Text style={s.primaryBtnTxt}>Sync {pendingOffline} Queued Events Now</Text>
                </TouchableOpacity>
              )}
            </View>

            {current && (
              <View style={s.card}>
                <View style={[s.rowBetween, { marginBottom: 10 }]}>
                  <Text style={s.cardTitle}>Current / Next Journey</Text>
                  <StatusBadge status={current.status} />
                </View>
                <RouteCard
                  origin={current.origin}
                  destination={current.destination}
                  station={stationName(current.recommendedStationId)}
                  distanceKm={current.distanceKm}
                />
                <TouchableOpacity style={s.primaryBtn} onPress={() => setTab('journey')}>
                  <Text style={s.primaryBtnTxt}>Open Journey Controls</Text>
                  <Ionicons name="arrow-forward" size={16} color={C.textOnPrimary} />
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity style={s.sosBtn} onPress={triggerSOS}>
              <Ionicons name="warning" size={18} color={C.rose} />
              <Text style={s.sosTxt}>Emergency SOS / Breakdown Report</Text>
            </TouchableOpacity>
          </>
        )}

        {tab === 'vehicle' && (
          <View style={s.card}>
            <View style={s.rowBetween}>
              <View>
                <Text style={s.cardTitle}>{vehicle.model}</Text>
                <Text style={s.meta}>{vehicle.id} • {vehicle.registrationNumber}</Text>
              </View>
              <StatusBadge status={vehicle.status} />
            </View>
            <View style={s.socBox}>
              <Text style={s.socLbl}>State of Charge</Text>
              <Text style={s.socVal}>{vehicle.currentBatteryPct}%</Text>
              <BatteryBar percentage={vehicle.currentBatteryPct} showLabel={false} height={12} />
              <Text style={s.socSub}>{vehicle.estimatedRangeKm} km / {vehicle.maxRangeKm} km max</Text>
            </View>
            <View style={s.specRow}><Text style={s.meta}>Battery Capacity</Text><Text style={s.specVal}>{vehicle.batteryCapacityKwh} kWh</Text></View>
            <View style={s.specRow}><Text style={s.meta}>Charging Type</Text><Text style={s.specVal}>{vehicle.chargingType} ({vehicle.maxChargingPowerKw} kW)</Text></View>
            <View style={s.specRow}><Text style={s.meta}>Efficiency</Text><Text style={s.specVal}>{vehicle.efficiencyKwhPerKm} kWh/km</Text></View>
            <View style={s.specRow}><Text style={s.meta}>Battery Health</Text><Text style={[s.specVal, { color: C.primary }]}>{vehicle.batteryHealthPct}%</Text></View>
          </View>
        )}

        {tab === 'deliveries' && (
          <>
            <Text style={s.sectionTitle}>My Deliveries ({myDeliveries.length})</Text>
            {myDeliveries.map((d) => (
              <View key={d.id} style={s.card}>
                <View style={s.rowBetween}>
                  <Text style={s.cardTitle}>{d.id} • {d.customerName}</Text>
                  <StatusBadge status={d.status} />
                </View>
                <Text style={[s.meta, { marginTop: 4 }]}>{d.pickupLocation} → {d.dropLocation}</Text>
                <Text style={[s.meta, { marginTop: 2, color: C.textMuted }]}>{d.packageDetails}</Text>
                {d.status === 'Assigned' && (
                  <TouchableOpacity style={s.primaryBtn} onPress={() => updateDeliveryStatus(d.id, 'Picked Up')}>
                    <Text style={s.primaryBtnTxt}>Mark Picked Up</Text>
                  </TouchableOpacity>
                )}
                {(d.status === 'Picked Up' || d.status === 'In Transit') && (
                  <TouchableOpacity style={s.primaryBtn} onPress={() => updateDeliveryStatus(d.id, 'Delivered', 'Proof captured (simulated)', true)}>
                    <Text style={s.primaryBtnTxt}>Mark Delivered (Simulated PoD)</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </>
        )}

        {tab === 'charging' && (
          <>
            <Text style={s.sectionTitle}>Compatible Stations ({vehicle.chargingType})</Text>
            {activeSession && (
              <View style={[s.card, { borderColor: C.primary, backgroundColor: C.primarySoft }]}>
                <Text style={[s.cardTitle, { color: C.primary }]}>Active Session • {activeSession.stationName}</Text>
                <Text style={[s.meta, { marginTop: 4 }]}>Started {activeSession.startedAt} • Partial Target: 72% SoC</Text>
                <TouchableOpacity style={s.primaryBtn} onPress={() => endChargingSession(activeSession.id)}>
                  <Text style={s.primaryBtnTxt}>End Charging Session</Text>
                </TouchableOpacity>
              </View>
            )}
            {stations
              .filter((st) => st.chargingTypes.includes(vehicle.chargingType))
              .map((st) => (
                <View key={st.id} style={s.card}>
                  <View style={s.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.cardTitle}>{st.name}</Text>
                      <Text style={s.meta}>
                        {st.distanceFromCenterKm} km • {st.ownerType} • +{st.peakQueueMin ?? 0}m peak queue
                      </Text>
                    </View>
                    <StatusBadge status={st.availability} />
                  </View>
                  <View style={s.dividerRow}>
                    <Text style={s.meta}>{st.maxPowerKw} kW</Text>
                    <Text style={s.meta}>{st.availableConnectors}/{st.totalConnectors} free</Text>
                    <Text style={[s.meta, { color: C.primary, fontWeight: '800' }]}>₹{st.costPerKwh}/kWh</Text>
                  </View>
                  {!activeSession && st.availability !== 'Full' && (
                    <TouchableOpacity style={s.primaryBtn} onPress={() => startChargingSession(vehicle.id, driver.id, st.id)}>
                      <Ionicons name="flash" size={15} color={C.textOnPrimary} />
                      <Text style={s.primaryBtnTxt}>Start Charging (Target 72%)</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
          </>
        )}

        {tab === 'alerts' && (
          <>
            <Text style={s.sectionTitle}>Notifications</Text>
            {myNotifs.map((n) => (
              <TouchableOpacity key={n.id} onPress={() => markNotificationRead(n.id)} style={[s.card, !n.read && { borderColor: C.primary }]}>
                <Text style={s.cardTitle}>{n.title}</Text>
                <Text style={[s.meta, { marginTop: 4 }]}>{n.message}</Text>
                <Text style={[s.meta, { marginTop: 6, color: C.textMuted }]}>{n.timestamp}</Text>
              </TouchableOpacity>
            ))}
          </>
        )}

        {tab === 'history' && (
          <>
            <Text style={s.sectionTitle}>Completed Journeys</Text>
            {history.length === 0 ? (
              <View style={s.card}><Text style={s.meta}>No completed journeys yet.</Text></View>
            ) : (
              history.map((j) => (
                <View key={j.id} style={s.card}>
                  <View style={s.rowBetween}>
                    <Text style={s.cardTitle}>{j.id}</Text>
                    <StatusBadge status={j.status} />
                  </View>
                  <Text style={[s.meta, { marginTop: 6, color: C.text, fontWeight: '600' }]}>{j.origin} → {j.destination}</Text>
                  <View style={s.dividerRow}>
                    <Text style={s.meta}>{j.distanceKm} km</Text>
                    <Text style={s.meta}>{j.actualEnergyKwh ?? j.expectedEnergyKwh} kWh</Text>
                    <Text style={[s.meta, { color: C.primary, fontWeight: '700' }]}>
                      {j.initialBatteryPct}% → {j.finalBatteryPct ?? j.expectedArrivalBatteryPct}%
                    </Text>
                  </View>
                </View>
              ))
            )}
          </>
        )}

        {tab === 'profile' && (
          <>
            <View style={[s.card, { alignItems: 'center' }]}>
              <View style={s.avatar}>
                <Text style={s.avatarTxt}>{driver.name.split(' ').map((n) => n[0]).join('').slice(0, 2)}</Text>
              </View>
              <Text style={[s.cardTitle, { marginTop: 12, fontSize: 19 }]}>{driver.name}</Text>
              <Text style={s.meta}>{driver.email}</Text>
              <View style={{ width: '100%', marginTop: 16 }}>
                <View style={s.specRow}><Text style={s.meta}>Driver ID</Text><Text style={s.specVal}>{driver.id}</Text></View>
                <View style={s.specRow}><Text style={s.meta}>Company ID</Text><Text style={s.specVal}>{company.companyId}</Text></View>
                <View style={s.specRow}><Text style={s.meta}>Assigned EV</Text><Text style={s.specVal}>{vehicle.id} • {vehicle.model}</Text></View>
                <View style={s.specRow}><Text style={s.meta}>Efficiency Score</Text><Text style={[s.specVal, { color: C.primary }]}>{driver.avgEfficiencyScore}/100</Text></View>
              </View>
            </View>
            <TouchableOpacity style={s.logoutBtn} onPress={logout}>
              <Ionicons name="log-out-outline" size={18} color={C.rose} />
              <Text style={s.logoutTxt}>Sign Out</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
      )}

      {/* Bottom Navigation */}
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
    </SafeAreaView>
  );
};

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: TOP_PAD, paddingBottom: 12, backgroundColor: C.sidebar, borderBottomWidth: 1, borderBottomColor: C.border },
  badge: { backgroundColor: C.primarySoft, borderWidth: 1, borderColor: C.primaryBorder, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  badgeTxt: { color: C.primary, fontSize: 11, fontWeight: '700' },
  iconBtn: { padding: 7, borderRadius: 10, backgroundColor: C.surfaceEl, borderWidth: 1, borderColor: C.border },
  hero: { backgroundColor: C.surface, borderRadius: 22, padding: 20, marginBottom: 14, borderWidth: 1, borderColor: C.primaryBorder },
  heroHi: { color: C.textSec, fontSize: 12 },
  heroName: { color: C.text, fontSize: 23, fontWeight: '800', marginTop: 2 },
  heroFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 18, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.border },
  heroLbl: { color: C.textSec, fontSize: 11 },
  heroEv: { color: C.text, fontSize: 14, fontWeight: '700', marginTop: 2 },
  heroReg: { color: C.primary, fontSize: 11, marginTop: 1 },
  heroPct: { color: C.primary, fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: C.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border, marginBottom: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, paddingTop: 9, borderTopWidth: 1, borderTopColor: C.border },
  cardTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  meta: { fontSize: 12, color: C.textSec },
  bold: { fontWeight: '700', color: C.text },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: C.text, marginBottom: 10 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 },
  primaryBtnTxt: { color: C.textOnPrimary, fontSize: 13, fontWeight: '800' },
  sosBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.roseSoft, borderWidth: 1, borderColor: '#9F1239', borderRadius: 14, paddingVertical: 14, marginTop: 4 },
  sosTxt: { color: C.rose, fontSize: 13, fontWeight: '700' },
  socBox: { backgroundColor: C.primarySoft, borderRadius: 14, padding: 16, alignItems: 'center', marginVertical: 14, borderWidth: 1, borderColor: C.primaryBorder },
  socLbl: { fontSize: 12, fontWeight: '600', color: C.primary },
  socVal: { fontSize: 38, fontWeight: '800', color: C.primary, marginVertical: 4 },
  socSub: { fontSize: 12, color: C.textSec, marginTop: 8, fontWeight: '600' },
  specRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.border },
  specVal: { fontSize: 13, fontWeight: '700', color: C.text },
  avatar: { width: 68, height: 68, borderRadius: 34, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: C.textOnPrimary, fontSize: 24, fontWeight: '800' },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.roseSoft, borderRadius: 14, paddingVertical: 14, borderWidth: 1, borderColor: '#9F1239' },
  logoutTxt: { color: C.rose, fontSize: 14, fontWeight: '700' },
  tabBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: C.sidebar, borderTopWidth: 1, borderTopColor: C.border },
  tabBarInner: { flexDirection: 'row', paddingHorizontal: 8, paddingVertical: 7, gap: 4 },
  tabItem: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6, paddingHorizontal: 11, borderRadius: 12, minWidth: 58 },
  tabItemActive: { backgroundColor: C.primarySoft },
  tabLabel: { fontSize: 10, color: C.textMuted, marginTop: 2, fontWeight: '600' },
  floatingNavHud: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    backgroundColor: '#064E3B',
    borderRadius: 18,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    elevation: 6,
    zIndex: 20,
  },
  floatingRiderSheet: {
    position: 'absolute',
    bottom: 66,
    left: 10,
    right: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderWidth: 1,
    borderColor: C.border,
    elevation: 8,
    zIndex: 20,
  },
  navHudIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navHudTop: { color: '#A7F3D0', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  navHudTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', marginTop: 1 },
  mapWrap: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: C.border, marginBottom: 10 },
  riderSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 10,
  },
  dragHandle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 10 },
  socPill: { backgroundColor: C.primarySoft, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99, borderWidth: 1, borderColor: C.primaryBorder },
  socPillTxt: { color: C.primaryDark, fontSize: 11, fontWeight: '800' },
});
