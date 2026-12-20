import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp, toMlVanId } from '../../context/AppContext';
import { C, batteryColor, statusColors } from '../theme';
import { StatusBadge, BatteryBar } from '../components';
import { VEHICLE_LATLNG } from '../../services/mock/mockData';
import { ChargingStation, Vehicle, VehicleStatus } from '../../types';
import { getLocationCoords } from '../../utils/fleetRecommendations';
import {
  buildTomTomTrafficTileUrl,
  estimateDeliveryEtaFromEnergySpeedTraffic,
} from '../../services/tomtomTraffic';
import { LiveNativeMap, STATION_LATLNG, resolvePlaceLatLng } from '../LiveNativeMap';

type LayerMode = 'both' | 'vehicles' | 'stations';
type FilterMode = 'All' | 'Available' | 'On Journey' | 'Charging' | 'Maintenance';

function mapMlStateToStatus(state: string): VehicleStatus {
  if (state === 'TO_PICKUP' || state === 'TO_DROP') return 'On Journey';
  if (state === 'CHARGING' || state === 'TO_CHARGER' || state === 'QUEUED') return 'Charging';
  if (state === 'BROKEN') return 'Maintenance';
  return 'Available';
}

export const FleetMapExperience: React.FC = () => {
  const {
    vehicles,
    drivers,
    stations,
    journeys,
    tripPlans,
    focusedVehicleId,
    setFocusedVehicleId,
    mlSessionId,
    mlLiveState,
    stepMlLiveSession,
    injectMlLiveOrder,
    liveTraffic,
    trafficLoading,
    showTrafficOnMap,
    setShowTrafficOnMap,
    routeTrafficOverlays,
    trafficZones,
    loadDeliveryRoutesTraffic,
    tomtomApiKey,
  } = useApp();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('All');
  const [layer, setLayer] = useState<LayerMode>('both');
  const [zoomCmd, setZoomCmd] = useState(0);
  const [recenterCmd, setRecenterCmd] = useState(0);
  const [mapStyle, setMapStyle] = useState<'standard' | 'satellite'>('standard');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(
    focusedVehicleId !== 'ALL' ? focusedVehicleId : vehicles[1]?.id || vehicles[0]?.id || null
  );
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  // Built-in attractive live simulation state (works standalone offline OR steps ML server)
  const [simPlaying, setSimPlaying] = useState(true);
  const [simStep, setSimStep] = useState(0);

  useEffect(() => {
    if (focusedVehicleId !== 'ALL') {
      setSelectedVehicleId(focusedVehicleId);
      setSelectedStationId(null);
    }
  }, [focusedVehicleId]);

  useEffect(() => {
    if (!simPlaying) return;
    const id = setInterval(() => {
      setSimStep((s) => s + 1);
      if (mlSessionId && !mlLiveState?.done) {
        stepMlLiveSession(6.0);
      }
    }, 1800);
    return () => clearInterval(id);
  }, [simPlaying, mlSessionId, mlLiveState?.done, stepMlLiveSession]);

  const mlLookup = useMemo(() => {
    const byVanId: Record<string, NonNullable<typeof mlLiveState>['vehicles'][number]> = {};
    mlLiveState?.vehicles.forEach((mv) => {
      byVanId[mv.id.toUpperCase()] = mv;
    });
    return byVanId;
  }, [mlLiveState]);

  // Merge live ML charger status onto local station list so colors always reflect real availability
  const displayStations: ChargingStation[] = useMemo(() => {
    if (!mlLiveState?.chargers?.length) return stations;
    return stations.map((st, idx) => {
      const mc = mlLiveState.chargers.find((c) => c.id === st.id.replace(/^CS-0?/i, 'C')) || mlLiveState.chargers[idx];
      if (!mc) return st;
      const free = Math.max(0, Math.min(mc.total_plugs, mc.free_plugs ?? 0));
      const avail: ChargingStation['availability'] = !mc.operational || free === 0 ? 'Full' : free === 1 ? 'Limited' : 'Available';
      return {
        ...st,
        availableConnectors: free,
        totalConnectors: mc.total_plugs,
        availability: avail,
      };
    });
  }, [stations, mlLiveState]);

  const displayVehicles: Vehicle[] = useMemo(() => {
    return vehicles.map((v, idx) => {
      const mv = mlLookup[v.id.toUpperCase()] || mlLookup[toMlVanId(v.id)];
      if (mv) {
        return {
          ...v,
          currentBatteryPct: Math.max(0, Math.min(100, Math.round(mv.soc_pct))),
          status: mapMlStateToStatus(mv.state),
          location: mv.current_job_id
            ? `Delivering ${mv.current_job_id}`
            : mv.target_charger_id
              ? `Heading to Charger ${mv.target_charger_id}`
              : v.location,
        };
      }
      // Realistic local battery progression during live simulation
      if (v.status === 'On Journey') {
        const drain = Math.floor((simStep + idx) % 7);
        return { ...v, currentBatteryPct: Math.max(20, v.currentBatteryPct - drain) };
      }
      if (v.status === 'Charging') {
        const boost = Math.floor((simStep * 2) % 18);
        return { ...v, currentBatteryPct: Math.min(95, v.currentBatteryPct + boost) };
      }
      return v;
    });
  }, [vehicles, mlLookup, simStep]);

  const coordOverrides = useMemo(() => {
    const out: Record<string, { latitude: number; longitude: number }> = {};
    vehicles.forEach((v, idx) => {
      const mv = mlLookup[v.id.toUpperCase()] || mlLookup[toMlVanId(v.id)];
      if (mv && mv.lat && mv.lon) {
        out[v.id] = { latitude: mv.lat, longitude: mv.lon };
        return;
      }
      const routeOverlay = routeTrafficOverlays.find((rt) => rt.vehicleId === v.id && rt.polyline.length >= 2);
      const plan = tripPlans.find((p) => p.vehicleId === v.id);
      const base = VEHICLE_LATLNG[v.id] || getLocationCoords(v.location);
      if (v.status === 'On Journey' && routeOverlay) {
        const phase = ((simStep + idx * 3) % 30) / 29;
        const ptIdx = Math.min(routeOverlay.polyline.length - 1, Math.floor(phase * (routeOverlay.polyline.length - 1)));
        out[v.id] = routeOverlay.polyline[ptIdx];
      } else if (v.status === 'On Journey' && plan && plan.stops.length > 0) {
        const targetCoord = getLocationCoords(plan.stops[0].location);
        const phase = ((simStep + idx * 3) % 24) / 24;
        out[v.id] = {
          latitude: base.latitude + (targetCoord.latitude - base.latitude) * phase,
          longitude: base.longitude + (targetCoord.longitude - base.longitude) * phase,
        };
      } else {
        out[v.id] = base;
      }
    });
    return out;
  }, [vehicles, mlLookup, routeTrafficOverlays, tripPlans, simStep]);

  const counts = useMemo(() => ({
    All: displayVehicles.length,
    Available: displayVehicles.filter((v) => v.status === 'Available').length,
    'On Journey': displayVehicles.filter((v) => v.status === 'On Journey').length,
    Charging: displayVehicles.filter((v) => v.status === 'Charging').length,
    Maintenance: displayVehicles.filter((v) => v.status === 'Maintenance').length,
  }), [displayVehicles]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return displayVehicles.filter((v) => {
      if (focusedVehicleId !== 'ALL' && v.id !== focusedVehicleId) return false;
      if (filter !== 'All' && v.status !== filter) return false;
      if (!q) return true;
      const driver = drivers.find((d) => d.id === v.assignedDriverId);
      return (
        v.id.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.registrationNumber.toLowerCase().includes(q) ||
        v.location.toLowerCase().includes(q) ||
        (driver?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [displayVehicles, drivers, focusedVehicleId, filter, search]);

  const focusCoord =
    focusedVehicleId !== 'ALL' && coordOverrides[focusedVehicleId]
      ? coordOverrides[focusedVehicleId]
      : focusedVehicleId === 'ALL'
        ? null
        : undefined;

  const selectedVehicle: Vehicle | undefined = displayVehicles.find((v) => v.id === selectedVehicleId);
  const selectedStation: ChargingStation | undefined = displayStations.find((st) => st.id === selectedStationId);
  const selectedDriver = selectedVehicle ? drivers.find((d) => d.id === selectedVehicle.assignedDriverId) : undefined;
  const selectedPlan = selectedVehicle ? tripPlans.find((p) => p.vehicleId === selectedVehicle.id) : undefined;
  const activeJourney = selectedVehicle
    ? journeys.find((j) => j.vehicleId === selectedVehicle.id && (j.status === 'Active' || j.status === 'Scheduled'))
    : undefined;

  const selectedDropPred = useMemo(() => {
    if (!selectedVehicle) return null;
    if (selectedPlan && selectedPlan.stops.length > 0) {
      const eta = estimateDeliveryEtaFromEnergySpeedTraffic({
        vehicle: selectedVehicle,
        distanceKm: selectedPlan.totalDistanceKm,
        traffic: liveTraffic,
        stations: displayStations,
      });
      return {
        dropPct: eta.batteryDropPct,
        arrivalPct: eta.expectedArrivalBatteryPct,
        destName: selectedPlan.stops[selectedPlan.stops.length - 1].location,
        etaMin: eta.totalDeliveryTimeMin,
        etaClock: eta.estimatedArrivalClock,
        speedKmh: eta.effectiveSpeedKmh,
      };
    }
    if (activeJourney) {
      const eta = estimateDeliveryEtaFromEnergySpeedTraffic({
        vehicle: selectedVehicle,
        distanceKm: activeJourney.distanceKm,
        traffic: liveTraffic,
        stations: displayStations,
      });
      return {
        dropPct: eta.batteryDropPct,
        arrivalPct: eta.expectedArrivalBatteryPct,
        destName: activeJourney.destination,
        etaMin: eta.totalDeliveryTimeMin,
        etaClock: eta.estimatedArrivalClock,
        speedKmh: eta.effectiveSpeedKmh,
      };
    }
    return null;
  }, [selectedVehicle, selectedPlan, activeJourney, liveTraffic, displayStations]);

  const activeRouteStops = useMemo(() => {
    if (!selectedVehicle) return [];
    const orig = coordOverrides[selectedVehicle.id] || VEHICLE_LATLNG[selectedVehicle.id] || resolvePlaceLatLng(selectedVehicle.location);

    if (selectedPlan && selectedPlan.stops.length > 0) {
      const stops: Array<{ label: string; lat: number; lng: number; kind: 'origin' | 'charge' | 'dest' }> = [
        { label: selectedVehicle.id, lat: orig.latitude, lng: orig.longitude, kind: 'origin' },
      ];
      selectedPlan.stops.forEach((st, idx) => {
        const c = st.stationId && STATION_LATLNG[st.stationId] ? STATION_LATLNG[st.stationId] : getLocationCoords(st.location);
        stops.push({
          label: st.kind === 'charge' ? `⚡ ${st.title.split(' ').pop()}` : st.location.split(' ')[0],
          lat: c.latitude,
          lng: c.longitude,
          kind: st.kind === 'charge' ? 'charge' : idx === selectedPlan.stops.length - 1 ? 'dest' : 'charge',
        });
      });
      return stops;
    }

    if (!activeJourney) return [];
    const dest = resolvePlaceLatLng(activeJourney.destination);
    const stops: Array<{ label: string; lat: number; lng: number; kind: 'origin' | 'charge' | 'dest' }> = [
      { label: selectedVehicle.id, lat: orig.latitude, lng: orig.longitude, kind: 'origin' },
    ];
    if (activeJourney.recommendedStationId && STATION_LATLNG[activeJourney.recommendedStationId]) {
      const ch = STATION_LATLNG[activeJourney.recommendedStationId];
      stops.push({ label: '⚡ Charge', lat: ch.latitude, lng: ch.longitude, kind: 'charge' });
    }
    stops.push({ label: activeJourney.destination.split(' ')[0], lat: dest.latitude, lng: dest.longitude, kind: 'dest' });
    return stops;
  }, [selectedVehicle, selectedPlan, activeJourney, coordOverrides]);

  const simClock = useMemo(() => {
    if (mlLiveState?.clock_str) return mlLiveState.clock_str;
    const baseMin = 8 * 60 + 30 + simStep * 3;
    const hh24 = Math.floor(baseMin / 60) % 24;
    const mm = baseMin % 60;
    const ampm = hh24 >= 12 ? 'PM' : 'AM';
    const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
    return `${String(hh12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${ampm}`;
  }, [mlLiveState, simStep]);

  const visibleTrafficOverlays = useMemo(() => {
    if (!showTrafficOnMap) return [];
    if (focusedVehicleId === 'ALL') return routeTrafficOverlays;
    return routeTrafficOverlays.filter((rt) => rt.vehicleId === focusedVehicleId);
  }, [showTrafficOnMap, focusedVehicleId, routeTrafficOverlays]);

  const highTrafficRedAreas = useMemo(
    () => trafficZones.filter((z) => z.isHighTraffic),
    [trafficZones]
  );

  const selectedTomTomPolyline = useMemo(() => {
    if (!selectedVehicle) return undefined;
    const match = routeTrafficOverlays.find((rt) => rt.vehicleId === selectedVehicle.id && rt.polyline.length >= 2);
    return match?.polyline;
  }, [selectedVehicle, routeTrafficOverlays]);

  const tomtomTileUrl = tomtomApiKey ? buildTomTomTrafficTileUrl(tomtomApiKey) : undefined;

  const hasSheet = !!(selectedVehicle || selectedStation);

  return (
    <View style={s.fullWrap}>
      {/* Full-Screen Live Native Map */}
      <LiveNativeMap
        fullScreen
        vehicles={filteredVehicles}
        stations={displayStations}
        selectedVehicleId={selectedVehicleId}
        selectedStationId={selectedStationId}
        showVehicles={layer === 'vehicles' || layer === 'both'}
        showStations={layer === 'stations' || layer === 'both'}
        mapStyle={mapStyle}
        coordOverrides={coordOverrides}
        focusCoord={focusCoord}
        showTrafficLayer={showTrafficOnMap}
        routeTrafficOverlays={visibleTrafficOverlays}
        highTrafficZones={trafficZones}
        customPolylineCoords={selectedTomTomPolyline}
        tomtomTileUrl={tomtomTileUrl}
        routeStops={activeRouteStops}
        etaLabel={selectedPlan?.estimatedDurationMin ? `${selectedPlan.estimatedDurationMin} min` : activeJourney ? `${activeJourney.estimatedDurationMin} min` : undefined}
        zoomCommand={zoomCmd}
        recenterTrigger={recenterCmd}
        onSelectVehicle={(id) => {
          setSelectedVehicleId(id);
          setSelectedStationId(null);
        }}
        onSelectStation={(id) => {
          setSelectedStationId(id);
          setSelectedVehicleId(null);
        }}
      />

      {/* Top Floating Search + Focus All/One + Simulation Bar */}
      <View style={s.topOverlay} pointerEvents="box-none">
        <View style={s.searchBar}>
          <Ionicons name="search" size={17} color={C.textMuted} />
          <TextInput
            style={s.searchInput}
            placeholder="Search vehicle, driver, or Nagpur area..."
            placeholderTextColor={C.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          <View style={s.demoTag}>
            <View style={s.demoDot} />
            <Text style={s.demoTxt}>{simClock}</Text>
          </View>
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={C.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Vehicle Focus Bar: All Vehicles vs Focus Single Vehicle */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterRow}>
          <TouchableOpacity
            onPress={() => setFocusedVehicleId('ALL')}
            style={[s.filterChip, focusedVehicleId === 'ALL' && s.filterChipActive]}
          >
            <Ionicons name="apps" size={12} color={focusedVehicleId === 'ALL' ? '#FFFFFF' : C.primary} />
            <Text style={[s.filterTxt, focusedVehicleId === 'ALL' && { color: '#FFFFFF' }]}>
              All ({vehicles.length})
            </Text>
          </TouchableOpacity>
          {displayVehicles.map((v) => {
            const active = focusedVehicleId === v.id;
            const sc = statusColors(v.status);
            return (
              <TouchableOpacity
                key={`map-foc-${v.id}`}
                onPress={() => setFocusedVehicleId(active ? 'ALL' : v.id)}
                style={[s.filterChip, active && s.filterChipActive]}
              >
                <View style={[s.filterDot, { backgroundColor: active ? '#FFFFFF' : sc.dot }]} />
                <Text style={[s.filterTxt, active && { color: '#FFFFFF' }]}>
                  {v.id} ({v.currentBatteryPct}%)
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Live Simulation Controls & Status Filter Bar */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterRow}>
          <TouchableOpacity
            style={[s.simPill, { backgroundColor: simPlaying ? C.amber : C.primary }]}
            onPress={() => setSimPlaying((p) => !p)}
          >
            <Ionicons name={simPlaying ? 'pause' : 'play'} size={12} color="#FFFFFF" />
            <Text style={s.simPillTxt}>{simPlaying ? 'Pause Live Sim' : 'Play Live Sim'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.simPill, { backgroundColor: C.indigo }]}
            onPress={() => {
              setSimStep((st) => st + 2);
              if (mlSessionId) stepMlLiveSession(6.0);
            }}
          >
            <Text style={s.simPillTxt}>+5 min Step</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              s.simPill,
              { backgroundColor: showTrafficOnMap ? C.primary : '#0F172A' },
            ]}
            disabled={trafficLoading}
            onPress={() => {
              if (showTrafficOnMap) {
                setShowTrafficOnMap(false);
              } else {
                loadDeliveryRoutesTraffic();
              }
            }}
          >
            <Ionicons name="speedometer-outline" size={12} color="#FFFFFF" />
            <Text style={s.simPillTxt}>
              {trafficLoading
                ? 'Loading Traffic...'
                : showTrafficOnMap
                  ? `Hide Traffic (${visibleTrafficOverlays.length} routes)`
                  : 'Show Traffic'}
            </Text>
          </TouchableOpacity>

          {mlSessionId && (
            <TouchableOpacity style={[s.simPill, { backgroundColor: '#0F172A' }]} onPress={injectMlLiveOrder}>
              <Text style={s.simPillTxt}>+ New Delivery</Text>
            </TouchableOpacity>
          )}

          {(['All', 'Available', 'On Journey', 'Charging', 'Maintenance'] as FilterMode[]).map((f) => {
            const active = filter === f;
            const dotColor = f === 'All' ? C.primary : statusColors(f).dot;
            return (
              <TouchableOpacity
                key={f}
                activeOpacity={0.85}
                onPress={() => setFilter(f)}
                style={[s.filterChip, active && s.filterChipActive]}
              >
                <View style={[s.filterDot, { backgroundColor: active ? '#FFFFFF' : dotColor }]} />
                <Text style={[s.filterTxt, active && { color: '#FFFFFF' }]}>
                  {f} ({counts[f]})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {highTrafficRedAreas.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterRow}>
            <View style={s.redAlertPill}>
              <Ionicons name="warning" size={12} color="#FFFFFF" />
              <Text style={s.redAlertTxt}>
                High Traffic (Red): {highTrafficRedAreas.map((z) => `${z.areaName.split(' ')[0]} ${z.currentSpeedKmh} km/h`).join(' • ')}
              </Text>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Right Floating Map Controls */}
      <View style={s.controlsCol}>
        <TouchableOpacity style={s.ctrlBtn} onPress={() => setZoomCmd((z) => z + 1)}>
          <Ionicons name="add" size={20} color={C.text} />
        </TouchableOpacity>
        <TouchableOpacity style={s.ctrlBtn} onPress={() => setZoomCmd((z) => z - 1)}>
          <Ionicons name="remove" size={20} color={C.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={s.ctrlBtn}
          onPress={() => {
            setFilter('All');
            setSearch('');
            setFocusedVehicleId('ALL');
            setRecenterCmd((r) => r + 1);
          }}
        >
          <Ionicons name="locate" size={18} color={C.primary} />
        </TouchableOpacity>
        <TouchableOpacity
          style={s.ctrlBtn}
          onPress={() => setMapStyle((m) => (m === 'standard' ? 'satellite' : 'standard'))}
        >
          <Ionicons name="layers" size={17} color={C.text} />
        </TouchableOpacity>
      </View>

      {/* Power Station Availability Color Key + Layer Toggle */}
      <View style={[s.bottomHudRow, { bottom: hasSheet ? 258 : 74 }]}>
        <View style={s.layerRow}>
          {(['both', 'vehicles', 'stations'] as LayerMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setLayer(m)}
              style={[s.layerPill, layer === m && s.layerPillActive]}
            >
              <Text style={[s.layerTxt, layer === m && { color: '#FFFFFF' }]}>
                {m === 'both' ? 'All' : m === 'vehicles' ? 'EVs' : 'Power'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.legendPill}>
          <Text style={s.legendTitle}>{showTrafficOnMap ? 'Traffic:' : '⚡ Power:'}</Text>
          <View style={[s.legendDot, { backgroundColor: C.primary }]} />
          <Text style={s.legendTxt}>{showTrafficOnMap ? 'Fast' : 'Open'}</Text>
          <View style={[s.legendDot, { backgroundColor: C.amber }]} />
          <Text style={s.legendTxt}>{showTrafficOnMap ? 'Mod' : 'Few'}</Text>
          <View style={[s.legendDot, { backgroundColor: C.rose }]} />
          <Text style={s.legendTxt}>{showTrafficOnMap ? 'Heavy' : 'Full'}</Text>
        </View>
      </View>

      {/* Selected Vehicle Porter-Style Bottom Sheet */}
      {selectedVehicle && (
        <View style={s.sheet}>
          <View style={s.dragHandle} />
          <View style={s.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>{selectedVehicle.model}</Text>
              <Text style={s.sheetSub}>
                {selectedVehicle.id} • {selectedDriver?.name || 'Unassigned'} • {selectedVehicle.location}
              </Text>
            </View>
            <StatusBadge status={selectedVehicle.status} />
            <TouchableOpacity
              onPress={() => {
                setSelectedVehicleId(null);
                setFocusedVehicleId('ALL');
              }}
              style={s.closeBtn}
            >
              <Ionicons name="close" size={16} color={C.textSec} />
            </TouchableOpacity>
          </View>

          <View style={{ marginVertical: 9 }}>
            <BatteryBar percentage={selectedVehicle.currentBatteryPct} height={8} />
          </View>

          <View style={s.infoGrid}>
            <View style={s.infoCell}>
              <Text style={s.infoLbl}>Current</Text>
              <Text style={[s.infoVal, { color: batteryColor(selectedVehicle.currentBatteryPct) }]}>
                {selectedVehicle.currentBatteryPct}%
              </Text>
            </View>
            <View style={s.infoCell}>
              <Text style={s.infoLbl}>Expected Drop</Text>
              <Text style={[s.infoVal, { color: C.rose }]}>
                {selectedDropPred ? `-${selectedDropPred.dropPct}%` : '—'}
              </Text>
            </View>
            <View style={s.infoCell}>
              <Text style={s.infoLbl}>At Destination</Text>
              <Text style={[s.infoVal, { color: selectedDropPred ? batteryColor(selectedDropPred.arrivalPct) : C.primary }]}>
                {selectedDropPred ? `${selectedDropPred.arrivalPct}%` : `${selectedVehicle.estimatedRangeKm} km`}
              </Text>
            </View>
          </View>

          <View style={s.metaRow}>
            <Ionicons name="time-outline" size={15} color={C.indigo} />
            <Text style={s.metaTxt} numberOfLines={1}>
              {selectedDropPred
                ? `Est. ETA: ${selectedDropPred.etaMin}m (${selectedDropPred.etaClock}) @ ${selectedDropPred.speedKmh} km/h → ${selectedDropPred.destName}`
                : `${selectedVehicle.location} • Ready for dispatch`}
            </Text>
          </View>
        </View>
      )}

      {/* Selected Colored Power Station Bottom Sheet */}
      {selectedStation && (
        <View style={s.sheet}>
          <View style={s.dragHandle} />
          <View style={s.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={s.sheetTitle}>{selectedStation.name}</Text>
              <Text style={s.sheetSub}>
                {selectedStation.ownerType} Power Station • {selectedStation.chargingTypes.join(', ')}
              </Text>
            </View>
            <StatusBadge status={selectedStation.availability} />
            <TouchableOpacity onPress={() => setSelectedStationId(null)} style={s.closeBtn}>
              <Ionicons name="close" size={16} color={C.textSec} />
            </TouchableOpacity>
          </View>
          <View style={[s.infoGrid, { marginTop: 10 }]}>
            <View style={s.infoCell}>
              <Text style={s.infoLbl}>Free Ports</Text>
              <Text
                style={[
                  s.infoVal,
                  {
                    color:
                      selectedStation.availableConnectors === 0
                        ? C.rose
                        : selectedStation.availableConnectors === 1
                          ? C.amber
                          : C.primary,
                  },
                ]}
              >
                {selectedStation.availableConnectors}/{selectedStation.totalConnectors}
              </Text>
            </View>
            <View style={s.infoCell}>
              <Text style={s.infoLbl}>Power</Text>
              <Text style={s.infoVal}>{selectedStation.maxPowerKw} kW</Text>
            </View>
            <View style={s.infoCell}>
              <Text style={s.infoLbl}>Tariff</Text>
              <Text style={[s.infoVal, { color: C.primary }]}>₹{selectedStation.costPerKwh}/kWh</Text>
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  fullWrap: { flex: 1, position: 'relative', backgroundColor: '#EAF2EF' },
  topOverlay: { position: 'absolute', top: 10, left: 12, right: 12, gap: 7, zIndex: 20 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    elevation: 5,
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 13, color: C.text },
  demoTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.primary },
  demoTxt: { fontSize: 10, fontWeight: '800', color: C.primaryDark },
  filterRow: { flexGrow: 0 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    marginRight: 6,
    elevation: 3,
  },
  filterChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  filterDot: { width: 7, height: 7, borderRadius: 4 },
  filterTxt: { fontSize: 11, fontWeight: '700', color: C.textSec },
  simPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    marginRight: 6,
    elevation: 3,
  },
  simPillTxt: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  controlsCol: { position: 'absolute', top: 145, right: 12, gap: 7, zIndex: 20 },
  ctrlBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  bottomHudRow: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    zIndex: 20,
  },
  layerRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: C.border,
    gap: 3,
    elevation: 4,
  },
  layerPill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  layerPillActive: { backgroundColor: C.primary },
  layerTxt: { fontSize: 11, fontWeight: '700', color: C.textSec },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
    elevation: 4,
  },
  legendTitle: { fontSize: 10, fontWeight: '800', color: C.text },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendTxt: { fontSize: 10, fontWeight: '700', color: C.textSec },
  sheet: {
    position: 'absolute',
    bottom: 66,
    left: 10,
    right: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 15,
    paddingTop: 9,
    paddingBottom: 14,
    borderWidth: 1,
    borderColor: C.border,
    zIndex: 30,
    ...Platform.select({
      ios: { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.14, shadowRadius: 16 },
      android: { elevation: 8 },
    }),
  },
  dragHandle: { width: 38, height: 4, borderRadius: 2, backgroundColor: '#CBD5E1', alignSelf: 'center', marginBottom: 8 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { fontSize: 14, fontWeight: '800', color: C.text },
  sheetSub: { fontSize: 11, color: C.textSec, marginTop: 1 },
  closeBtn: { padding: 5, borderRadius: 8, backgroundColor: '#F1F5F9' },
  infoGrid: { flexDirection: 'row', gap: 8 },
  infoCell: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: 10, padding: 8, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
  infoLbl: { fontSize: 10, color: C.textMuted, fontWeight: '600' },
  infoVal: { fontSize: 13, fontWeight: '800', color: C.text, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  metaTxt: { fontSize: 11, color: C.textSec, flex: 1 },
  redAlertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    elevation: 4,
  },
  redAlertTxt: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
});
