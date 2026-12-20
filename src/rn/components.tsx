import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, statusColors, batteryColor } from './theme';
import { useApp } from '../context/AppContext';
import { Vehicle } from '../types';
import { SIMULATED_VEHICLE_COORDS } from '../services/mock/mockData';
import { LiveNativeMap, resolvePlaceLatLng } from './LiveNativeMap';

export const Logo: React.FC<{ light?: boolean; size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const box = size === 'sm' ? 32 : size === 'lg' ? 46 : 38;
  const icon = size === 'sm' ? 17 : size === 'lg' ? 24 : 20;
  const fs = size === 'sm' ? 17 : size === 'lg' ? 26 : 20;

  return (
    <View style={styles.logoRow}>
      <View style={[styles.logoBox, { width: box, height: box, borderRadius: box * 0.3 }]}>
        <Ionicons name="flash" size={icon} color={C.textOnPrimary} />
      </View>
      <Text style={[styles.logoText, { fontSize: fs, color: C.text }]}>
        Volt<Text style={{ color: C.primary }}>Fleet</Text>
      </Text>
    </View>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const sc = statusColors(status);
  return (
    <View style={[styles.badge, { backgroundColor: sc.bg, borderColor: sc.dot + '44' }]}>
      <View style={[styles.badgeDot, { backgroundColor: sc.dot }]} />
      <Text style={[styles.badgeText, { color: sc.text }]}>{status}</Text>
    </View>
  );
};

export const BatteryBar: React.FC<{ percentage: number; showLabel?: boolean; height?: number }> = ({
  percentage,
  showLabel = true,
  height = 8,
}) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  const color = batteryColor(clamped);
  return (
    <View style={styles.batRow}>
      <Ionicons
        name={clamped >= 80 ? 'battery-full' : clamped >= 35 ? 'battery-half' : 'battery-dead'}
        size={15}
        color={color}
      />
      <View style={[styles.batTrack, { height }]}>
        <View style={[styles.batFill, { width: `${clamped}%`, backgroundColor: color, height }]} />
      </View>
      {showLabel && <Text style={[styles.batLabel, { color }]}>{clamped}%</Text>}
    </View>
  );
};

export const RouteCard: React.FC<{ origin: string; destination: string; station?: string; distanceKm: number; showMap?: boolean }> = ({
  origin,
  destination,
  station,
  distanceKm,
  showMap = true,
}) => {
  const origPos = resolvePlaceLatLng(origin);
  const destPos = resolvePlaceLatLng(destination);
  const routeStops: Array<{ label: string; lat: number; lng: number; kind: 'origin' | 'charge' | 'dest' }> = [
    { label: origin.split(' ')[0], lat: origPos.latitude, lng: origPos.longitude, kind: 'origin' },
  ];
  if (station) {
    const chPos = resolvePlaceLatLng(station);
    routeStops.push({ label: `⚡ ${station.split(' ')[0]}`, lat: chPos.latitude, lng: chPos.longitude, kind: 'charge' });
  }
  routeStops.push({ label: destination.split(' ')[0], lat: destPos.latitude, lng: destPos.longitude, kind: 'dest' });

  return (
    <View style={styles.routeBox}>
      <View style={styles.routeHeader}>
        <View style={styles.routeHeaderLeft}>
          <Ionicons name="navigate" size={13} color={C.primary} />
          <Text style={styles.routeHeaderText}>{distanceKm} km</Text>
        </View>
        <Text style={styles.routeTag}>Simulated Route</Text>
      </View>
      {showMap && (
        <View style={{ marginBottom: 10 }}>
          <LiveNativeMap routeStops={routeStops} showVehicles={false} showStations={false} height={175} />
        </View>
      )}
      <View style={styles.routeLineWrap}>
        <View style={styles.routeStop}>
          <View style={[styles.routeDot, { backgroundColor: C.text }]} />
          <Text style={styles.routeStopText} numberOfLines={1}>{origin}</Text>
        </View>
        <View style={styles.routeStem} />
        {station && (
          <>
            <View style={styles.routeStop}>
              <View style={[styles.routeIconWrap, { backgroundColor: C.amberSoft }]}>
                <Ionicons name="flash" size={11} color={C.amber} />
              </View>
              <Text style={[styles.routeStopText, { color: C.amber, fontSize: 12 }]} numberOfLines={1}>
                Charge at {station}
              </Text>
            </View>
            <View style={styles.routeStem} />
          </>
        )}
        <View style={styles.routeStop}>
          <View style={[styles.routeIconWrap, { backgroundColor: C.primarySoft }]}>
            <Ionicons name="location" size={12} color={C.primary} />
          </View>
          <Text style={[styles.routeStopText, { color: C.primary }]} numberOfLines={1}>{destination}</Text>
        </View>
      </View>
    </View>
  );
};

export const SimulatedFleetMap: React.FC<{
  vehicles: Vehicle[];
  selectedId?: string;
  onSelect: (id: string) => void;
}> = ({ vehicles, selectedId, onSelect }) => (
  <View style={styles.mapBox}>
    <View style={styles.mapTopBar}>
      <View style={styles.mapLivePill}>
        <View style={styles.mapLiveDot} />
        <Text style={styles.mapLiveTxt}>SIMULATED FLEET MAP (DEMO)</Text>
      </View>
    </View>
    {/* Subtle grid lines */}
    <View style={[styles.gridLineH, { top: '33%' }]} />
    <View style={[styles.gridLineH, { top: '66%' }]} />
    <View style={[styles.gridLineV, { left: '33%' }]} />
    <View style={[styles.gridLineV, { left: '66%' }]} />

    {vehicles.map((v) => {
      const coord = SIMULATED_VEHICLE_COORDS[v.id] || { x: 50, y: 50 };
      const sc = statusColors(v.status);
      const isSelected = selectedId === v.id;
      return (
        <TouchableOpacity
          key={v.id}
          onPress={() => onSelect(v.id)}
          activeOpacity={0.85}
          style={[
            styles.marker,
            {
              left: `${coord.x}%`,
              top: `${coord.y}%`,
              backgroundColor: isSelected ? C.primary : '#FFFFFF',
              borderColor: sc.dot,
              transform: [{ translateX: -24 }, { translateY: -14 }],
            },
          ]}
        >
          <Ionicons name="car-sport" size={11} color={isSelected ? C.textOnPrimary : sc.dot} />
          <Text style={[styles.markerTxt, { color: isSelected ? C.textOnPrimary : C.text }]}>
            {v.id.replace('EV-', '')}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

export const ToastBanner: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;
  const latest = toasts[toasts.length - 1];
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={() => dismissToast(latest.id)} style={styles.toast}>
      <Ionicons
        name={latest.type === 'error' ? 'alert-circle' : latest.type === 'info' ? 'information-circle' : 'checkmark-circle'}
        size={20}
        color={latest.type === 'error' ? C.rose : latest.type === 'info' ? C.sky : C.primary}
      />
      <View style={{ flex: 1 }}>
        <Text style={styles.toastTitle}>{latest.title}</Text>
        {latest.description ? <Text style={styles.toastDesc}>{latest.description}</Text> : null}
      </View>
      <Ionicons name="close" size={16} color={C.textMuted} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: {
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: { shadowColor: C.primary, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.35, shadowRadius: 8 },
      android: { elevation: 4 },
    }),
  },
  logoText: { fontWeight: '800', letterSpacing: -0.5 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  batRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  batTrack: { flex: 1, backgroundColor: '#E2E8F0', borderRadius: 99, overflow: 'hidden' },
  batFill: { borderRadius: 99 },
  batLabel: { fontSize: 12, fontWeight: '800', minWidth: 36, textAlign: 'right' },
  routeBox: {
    backgroundColor: C.surfaceEl,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: C.border,
  },
  routeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  routeHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  routeHeaderText: { fontSize: 12, fontWeight: '700', color: C.text },
  routeTag: { fontSize: 10, fontWeight: '700', color: C.primary, backgroundColor: C.primarySoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  routeLineWrap: { paddingLeft: 2 },
  routeStop: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  routeDot: { width: 10, height: 10, borderRadius: 5, marginHorizontal: 4 },
  routeIconWrap: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  routeStem: { width: 2, height: 12, backgroundColor: C.primaryBorder, marginLeft: 8, marginVertical: 2 },
  routeStopText: { fontSize: 13, fontWeight: '600', color: C.text, flex: 1 },
  mapBox: {
    height: 220,
    borderRadius: 16,
    backgroundColor: '#EAF3F0',
    borderWidth: 1,
    borderColor: C.primaryBorder,
    overflow: 'hidden',
    position: 'relative',
  },
  mapTopBar: { position: 'absolute', top: 10, left: 10, zIndex: 10 },
  mapLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: C.primaryBorder,
  },
  mapLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.primary },
  mapLiveTxt: { fontSize: 9, fontWeight: '800', color: C.primaryDark, letterSpacing: 0.6 },
  gridLineH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#D1E5DE' },
  gridLineV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: '#D1E5DE' },
  marker: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  markerTxt: { fontSize: 10, fontWeight: '800' },
  toast: {
    position: 'absolute',
    bottom: 84,
    left: 16,
    right: 16,
    backgroundColor: '#18181B',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 999,
    elevation: 10,
  },
  toastTitle: { color: C.text, fontSize: 13, fontWeight: '700' },
  toastDesc: { color: C.textSec, fontSize: 11, marginTop: 1 },
});
