import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import MapView, { Marker, Polyline, Circle, UrlTile, Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { Vehicle, ChargingStation } from '../types';
import { VEHICLE_LATLNG, PLACE_LATLNG } from '../services/mock/mockData';
import { RouteTrafficOverlay, HighTrafficArea } from '../services/tomtomTraffic';
import { C, statusColors } from './theme';

export const STATION_LATLNG: Record<string, { latitude: number; longitude: number }> = {
  'CS-01': { latitude: 21.0456, longitude: 79.0410 }, // MIHAN Depot Bay 1
  'CS-02': { latitude: 21.0470, longitude: 79.0430 }, // MIHAN Depot Bay 2
  'CS-03': { latitude: 21.0442, longitude: 79.0390 }, // MIHAN 3W Slow Dock
  'CS-04': { latitude: 21.1066, longitude: 78.9722 }, // Hingna MIDC EZ Charge
  'CS-05': { latitude: 21.1458, longitude: 79.0882 }, // Sitabuldi Zero Mile Jio-bp
  'CS-06': { latitude: 21.1433, longitude: 79.0598 }, // Dharampeth Statiq Hub
  'CS-07': { latitude: 21.2227, longitude: 79.1886 }, // Kamptee Road Charge Point
  'CS-08': { latitude: 20.9221, longitude: 78.9998 }, // Butibori Industrial Hub
};

// Porter / Zomato inspired clean silver-mint Google Maps style (declutters noisy POIs)
const CLEAN_PORTER_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#f5f7f6' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#475569' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#ffffff' }] },
  { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#e9efec' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#d4eddf' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#e2e8f0' }] },
  { featureType: 'road.highway', elementType: 'geometry.stroke', stylers: [{ color: '#cbd5e1' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#cbe4f2' }] },
];

export interface RouteStopPin {
  label: string;
  lat: number;
  lng: number;
  kind: 'origin' | 'charge' | 'dest';
}

interface LiveNativeMapProps {
  vehicles?: Vehicle[];
  stations?: ChargingStation[];
  selectedVehicleId?: string | null;
  selectedStationId?: string | null;
  showVehicles?: boolean;
  showStations?: boolean;
  mapStyle?: 'standard' | 'satellite';
  routeStops?: RouteStopPin[];
  customPolylineCoords?: Array<{ latitude: number; longitude: number }>;
  coordOverrides?: Record<string, { latitude: number; longitude: number }>;
  focusCoord?: { latitude: number; longitude: number } | null;
  showTrafficLayer?: boolean;
  routeTrafficOverlays?: RouteTrafficOverlay[];
  highTrafficZones?: HighTrafficArea[];
  tomtomTileUrl?: string;
  etaLabel?: string;
  height?: number;
  fullScreen?: boolean;
  zoomCommand?: number;
  recenterTrigger?: number;
  followLiveRider?: boolean;
  onSelectVehicle?: (id: string) => void;
  onSelectStation?: (id: string) => void;
}

const DEFAULT_REGION: Region = {
  latitude: 21.125,
  longitude: 79.065,
  latitudeDelta: 0.18,
  longitudeDelta: 0.18,
};

function computeBearing(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export const LiveNativeMap: React.FC<LiveNativeMapProps> = ({
  vehicles = [],
  stations = [],
  selectedVehicleId = null,
  selectedStationId = null,
  showVehicles = true,
  showStations = true,
  mapStyle = 'standard',
  routeStops = [],
  customPolylineCoords,
  coordOverrides,
  focusCoord,
  showTrafficLayer = false,
  routeTrafficOverlays = [],
  highTrafficZones = [],
  tomtomTileUrl,
  etaLabel,
  height = 460,
  fullScreen = false,
  zoomCommand = 0,
  recenterTrigger = 0,
  followLiveRider = false,
  onSelectVehicle,
  onSelectStation,
}) => {
  const mapRef = useRef<MapView>(null);
  const currentRegion = useRef<Region>(DEFAULT_REGION);
  const prevZoomCmd = useRef(zoomCommand);
  const prevRecenter = useRef(recenterTrigger);

  const [tick, setTick] = useState(0);
  const [roadPolyline, setRoadPolyline] = useState<Array<{ latitude: number; longitude: number }>>([]);

  // Smooth 1.5s live rider movement tick along actual road path
  useEffect(() => {
    const id = setInterval(() => {
      setTick((t) => (t + 1) % 60);
    }, 1500);
    return () => clearInterval(id);
  }, []);

  // Fetch real Nagpur street-snapped driving route geometry from OSRM (unless ML polyline supplied)
  useEffect(() => {
    if (customPolylineCoords && customPolylineCoords.length >= 2) {
      setRoadPolyline(customPolylineCoords);
      return;
    }
    if (routeStops.length < 2) {
      setRoadPolyline([]);
      return;
    }
    const fallback = routeStops.map((s) => ({ latitude: s.lat, longitude: s.lng }));
    setRoadPolyline(fallback);

    const coordsStr = routeStops.map((s) => `${s.lng},${s.lat}`).join(';');
    let cancelled = false;
    fetch(`https://router.project-osrm.org/route/v1/driving/${coordsStr}?overview=full&geometries=geojson`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const coords = data?.routes?.[0]?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length > 2) {
          setRoadPolyline(coords.map(([lng, lat]: [number, number]) => ({ latitude: lat, longitude: lng })));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [routeStops, customPolylineCoords]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (routeStops.length >= 2 && mapRef.current) {
      setTimeout(() => {
        mapRef.current?.fitToCoordinates(
          routeStops.map((s) => ({ latitude: s.lat, longitude: s.lng })),
          { edgePadding: { top: 55, right: 48, bottom: 55, left: 48 }, animated: true }
        );
      }, 280);
    }
  }, [routeStops]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (zoomCommand !== prevZoomCmd.current && mapRef.current) {
      const factor = zoomCommand > prevZoomCmd.current ? 0.55 : 1.75;
      const r = currentRegion.current;
      const next: Region = {
        latitude: r.latitude,
        longitude: r.longitude,
        latitudeDelta: Math.max(0.008, Math.min(1.2, r.latitudeDelta * factor)),
        longitudeDelta: Math.max(0.008, Math.min(1.2, r.longitudeDelta * factor)),
      };
      currentRegion.current = next;
      mapRef.current.animateToRegion(next, 240);
    }
    prevZoomCmd.current = zoomCommand;
  }, [zoomCommand]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (recenterTrigger !== prevRecenter.current && mapRef.current) {
      if (routeStops.length >= 2) {
        mapRef.current.fitToCoordinates(
          routeStops.map((s) => ({ latitude: s.lat, longitude: s.lng })),
          { edgePadding: { top: 55, right: 48, bottom: 55, left: 48 }, animated: true }
        );
      } else {
        currentRegion.current = DEFAULT_REGION;
        mapRef.current.animateToRegion(DEFAULT_REGION, 300);
      }
      prevRecenter.current = recenterTrigger;
    }
  }, [recenterTrigger, routeStops]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (focusCoord && mapRef.current) {
      const next: Region = {
        latitude: focusCoord.latitude,
        longitude: focusCoord.longitude,
        latitudeDelta: 0.055,
        longitudeDelta: 0.055,
      };
      currentRegion.current = next;
      mapRef.current.animateToRegion(next, 350);
    } else if (focusCoord === null && mapRef.current) {
      currentRegion.current = DEFAULT_REGION;
      mapRef.current.animateToRegion(DEFAULT_REGION, 350);
    }
  }, [focusCoord]);

  // Split roadPolyline into completed trail & remaining active path, plus live rider head coordinate & heading
  const riderTrack = useMemo(() => {
    if (roadPolyline.length < 2) return null;
    const progress = (tick % 30) / 29;
    const idx = Math.min(roadPolyline.length - 1, Math.floor(progress * (roadPolyline.length - 1)));
    const nextIdx = Math.min(roadPolyline.length - 1, idx + 1);
    const pos = roadPolyline[idx];
    const nextPos = roadPolyline[nextIdx];
    const bearing = idx < nextIdx ? computeBearing(pos, nextPos) : 0;
    return {
      pos,
      bearing,
      covered: roadPolyline.slice(0, idx + 1),
      remaining: roadPolyline.slice(idx),
    };
  }, [roadPolyline, tick]);

  const liveVehicleCoords = useMemo(() => {
    const out: Record<string, { latitude: number; longitude: number; heading: number }> = {};
    vehicles.forEach((v, idx) => {
      const mlPos = coordOverrides?.[v.id];
      if (mlPos) {
        out[v.id] = { ...mlPos, heading: 0 };
        return;
      }
      const base = VEHICLE_LATLNG[v.id] || resolvePlaceLatLng(v.location);
      if (v.id === selectedVehicleId && riderTrack) {
        out[v.id] = { ...riderTrack.pos, heading: riderTrack.bearing };
      } else if (v.status === 'On Journey') {
        const phase = ((tick + idx * 5) % 40) / 40;
        const p1 = { latitude: base.latitude + Math.sin(phase * Math.PI * 2) * 0.005, longitude: base.longitude + Math.cos(phase * Math.PI * 2) * 0.004 };
        const p2 = { latitude: base.latitude + Math.sin((phase + 0.05) * Math.PI * 2) * 0.005, longitude: base.longitude + Math.cos((phase + 0.05) * Math.PI * 2) * 0.004 };
        out[v.id] = { ...p1, heading: computeBearing(p1, p2) };
      } else {
        out[v.id] = { ...base, heading: 0 };
      }
    });
    return out;
  }, [vehicles, coordOverrides, tick, selectedVehicleId, riderTrack]);

  const stationTheme = (st: ChargingStation) => {
    if (st.availability === 'Offline' || st.availability === 'Full' || st.availableConnectors === 0) {
      return { color: C.rose, bg: '#FFF1F2', halo: 'rgba(225, 29, 72, 0.14)' };
    }
    if (st.availability === 'Limited' || st.availableConnectors === 1) {
      return { color: C.amber, bg: '#FFFBEB', halo: 'rgba(217, 119, 6, 0.14)' };
    }
    return { color: C.primary, bg: '#ECFDF5', halo: 'rgba(5, 150, 105, 0.14)' };
  };

  if (Platform.OS === 'web') {
    const stationData = showStations
      ? stations.map((st) => {
          const c = STATION_LATLNG[st.id] || { latitude: 21.1458, longitude: 79.0882 };
          const th = stationTheme(st);
          return { ...c, name: st.name, avail: st.availableConnectors, total: st.totalConnectors, color: th.color, kw: st.maxPowerKw };
        })
      : [];
    const evData = showVehicles
      ? vehicles.map((v) => {
          const c = liveVehicleCoords[v.id] || { latitude: 21.0456, longitude: 79.0410 };
          return { lat: c.latitude, lng: c.longitude, id: v.id, soc: v.currentBatteryPct, status: v.status, color: statusColors(v.status).dot };
        })
      : [];
    const linePts = roadPolyline.map((p) => [p.latitude, p.longitude]);
    const trafficRoutes = showTrafficLayer
      ? routeTrafficOverlays.map((rt) => ({
          pts: rt.polyline.map((p) => [p.latitude, p.longitude]),
          redSegs: (rt.highTrafficSegments || []).map((seg) => seg.map((p) => [p.latitude, p.longitude])),
          mid: rt.polyline[Math.floor(rt.polyline.length / 2)] || rt.polyline[0],
          color: rt.color,
          label: rt.label,
          speed: rt.speedKmh,
          delay: rt.delayMin,
          level: rt.congestionLevel,
          dest: rt.destination,
        }))
      : [];
    const redZones = highTrafficZones
      .filter((z) => z.isHighTraffic)
      .map((z) => ({
        lat: z.latitude,
        lon: z.longitude,
        name: z.areaName,
        speed: z.currentSpeedKmh,
      }));
    const centerLat = focusCoord?.latitude ?? 21.125;
    const centerLon = focusCoord?.longitude ?? 79.065;
    const zoom = focusCoord ? 13 : 12;

    const webHtml = `<!DOCTYPE html><html><head>
      <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
      <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
      <style>html,body,#m{margin:0;height:100%;width:100%;}</style></head>
      <body><div id="m"></div><script>
        var m=L.map('m',{zoomControl:false}).setView([${centerLat},${centerLon}],${zoom});
        L.tileLayer('${
          mapStyle === 'satellite'
            ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
            : 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
        }',{maxZoom:19}).addTo(m);
        ${showTrafficLayer && tomtomTileUrl ? `L.tileLayer('${tomtomTileUrl}',{maxZoom:19,opacity:0.75}).addTo(m);` : ''}
        ${JSON.stringify(redZones)}.forEach(function(rz){
          L.circle([rz.lat,rz.lon],{radius:720,color:'#DC2626',weight:2,fillColor:'#DC2626',fillOpacity:0.22})
           .bindPopup('<b>High Traffic Area: '+rz.name+'</b><br>Speed: '+rz.speed+' km/h').addTo(m);
          L.circleMarker([rz.lat,rz.lon],{radius:6,color:'#fff',weight:2,fillColor:'#DC2626',fillOpacity:1})
           .bindTooltip('HIGH: '+rz.name.split(' ')[0]+' ('+rz.speed+' km/h)',{permanent:true,direction:'bottom'}).addTo(m);
        });
        ${JSON.stringify(trafficRoutes)}.forEach(function(tr){
          if(tr.pts.length>=2){
            L.polyline(tr.pts,{color:tr.color,weight:6,opacity:0.9})
             .bindPopup('<b>'+tr.label+'</b><br>'+tr.level+' Traffic: '+tr.speed+' km/h (+'+tr.delay+'m delay)<br>To: '+tr.dest).addTo(m);
          }
          tr.redSegs.forEach(function(rs){
            if(rs.length>=2){L.polyline(rs,{color:'#DC2626',weight:8,opacity:0.95}).addTo(m);}
          });
          if(tr.mid){
            L.circleMarker([tr.mid.latitude,tr.mid.longitude],{radius:5,color:'#fff',weight:2,fillColor:tr.color,fillOpacity:1})
             .bindTooltip(tr.speed+' km/h ('+tr.level+')',{permanent:true,direction:'top'}).addTo(m);
          }
        });
        var pts=${JSON.stringify(linePts)};
        if(pts.length>=2){L.polyline(pts,{color:'#059669',weight:4,opacity:0.85}).addTo(m);}
        ${JSON.stringify(stationData)}.forEach(function(st){
          L.circleMarker([st.latitude,st.longitude],{radius:8,color:'#fff',weight:2,fillColor:st.color,fillOpacity:0.95})
           .bindPopup('<b>⚡ '+st.name+'</b><br>'+st.avail+'/'+st.total+' free • '+st.kw+' kW').addTo(m);
        });
        ${JSON.stringify(evData)}.forEach(function(ev){
          L.circleMarker([ev.lat,ev.lng],{radius:7,color:'#0f172a',weight:2,fillColor:ev.color,fillOpacity:1})
           .bindPopup('<b>'+ev.id+'</b> • '+ev.soc+'% ('+ev.status+')').addTo(m);
        });
      </script></body></html>`;
    return (
      <View style={fullScreen ? styles.fullContainer : [styles.container, { height }]}>
        <iframe srcDoc={webHtml} style={{ width: '100%', height: '100%', border: 'none' }} title="Live Map" />
      </View>
    );
  }

  return (
    <View style={fullScreen ? styles.fullContainer : [styles.container, { height }]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={DEFAULT_REGION}
        customMapStyle={mapStyle === 'standard' ? CLEAN_PORTER_MAP_STYLE : undefined}
        mapType={mapStyle === 'satellite' ? 'hybrid' : 'standard'}
        showsTraffic
        showsBuildings={false}
        showsCompass={false}
        onRegionChangeComplete={(r) => {
          currentRegion.current = r;
        }}
      >
        {/* Live TomTom Traffic Flow Tile Layer */}
        {showTrafficLayer && tomtomTileUrl && (
          <UrlTile urlTemplate={tomtomTileUrl} maximumZ={19} flipY={false} zIndex={1} />
        )}

        {/* High-Traffic Red Area Zones (Nagpur Congested Hotspots) */}
        {highTrafficZones
          .filter((z) => z.isHighTraffic)
          .map((z) => (
            <React.Fragment key={`hz-${z.id}`}>
              <Circle
                center={{ latitude: z.latitude, longitude: z.longitude }}
                radius={720}
                fillColor="rgba(220, 38, 38, 0.22)"
                strokeColor="#DC2626"
                strokeWidth={2.5}
                zIndex={2}
              />
              <Marker
                coordinate={{ latitude: z.latitude, longitude: z.longitude }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
              >
                <View style={styles.redZonePill}>
                  <Ionicons name="warning" size={11} color="#FFFFFF" />
                  <Text style={styles.redZoneTxt}>
                    {z.areaName.split(' ')[0]} • {z.currentSpeedKmh} km/h
                  </Text>
                </View>
              </Marker>
            </React.Fragment>
          ))}

        {/* Per-Delivery-Route Live TomTom Traffic Polylines, Red Jam Segments & Speed Badges */}
        {showTrafficLayer &&
          routeTrafficOverlays.map((rt) => {
            if (rt.polyline.length < 2) return null;
            const mid = rt.polyline[Math.floor(rt.polyline.length / 2)] || rt.polyline[0];
            return (
              <React.Fragment key={`tr-${rt.routeId}`}>
                <Polyline
                  coordinates={rt.polyline}
                  strokeColor={rt.color}
                  strokeWidth={6}
                  zIndex={3}
                />
                {(rt.highTrafficSegments || []).map((seg, sIdx) =>
                  seg.length >= 2 ? (
                    <Polyline
                      key={`redseg-${rt.routeId}-${sIdx}`}
                      coordinates={seg}
                      strokeColor="#DC2626"
                      strokeWidth={8}
                      zIndex={4}
                    />
                  ) : null
                )}
                <Marker coordinate={mid} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
                  <View style={[styles.trafficBadge, { borderColor: rt.color }]}>
                    <View style={[styles.trafficDot, { backgroundColor: rt.color }]} />
                    <Text style={styles.trafficBadgeTxt}>
                      {rt.vehicleId} • {rt.speedKmh} km/h{rt.delayMin > 0 ? ` +${rt.delayMin}m` : ''}
                    </Text>
                  </View>
                </Marker>
              </React.Fragment>
            );
          })}

        {/* Two-Tone Porter/Zomato Route Polyline */}
        {riderTrack ? (
          <>
            {riderTrack.covered.length >= 2 && (
              <Polyline coordinates={riderTrack.covered} strokeColor="#94A3B8" strokeWidth={4} />
            )}
            {riderTrack.remaining.length >= 2 && (
              <Polyline coordinates={riderTrack.remaining} strokeColor={C.primary} strokeWidth={5} />
            )}
          </>
        ) : (
          roadPolyline.length >= 2 && (
            <Polyline coordinates={roadPolyline} strokeColor={C.primary} strokeWidth={5} />
          )
        )}

        {/* Route Origin / Charge / Destination Pins with ETA pill */}
        {routeStops.map((stop, idx) => (
          <Marker
            key={`stop-${idx}-${stop.label}`}
            coordinate={{ latitude: stop.lat, longitude: stop.lng }}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            {stop.kind === 'dest' ? (
              <View style={styles.destPill}>
                <Ionicons name="location" size={13} color="#FFFFFF" />
                <Text style={styles.destTxt}>{etaLabel ? `${stop.label} • ${etaLabel}` : stop.label}</Text>
              </View>
            ) : stop.kind === 'charge' ? (
              <View style={styles.stPin}>
                <Ionicons name="flash" size={13} color={C.amber} />
              </View>
            ) : (
              <View style={styles.originDot} />
            )}
          </Marker>
        ))}

        {/* Live Moving Rider Pin on Route (Driver App Mode) */}
        {followLiveRider && riderTrack && (
          <>
            <Circle
              center={riderTrack.pos}
              radius={420}
              fillColor="rgba(5, 150, 105, 0.16)"
              strokeColor={C.primary}
              strokeWidth={1.5}
            />
            <Marker coordinate={riderTrack.pos} anchor={{ x: 0.5, y: 0.5 }} flat rotation={riderTrack.bearing}>
              <View style={styles.riderBeacon}>
                <Ionicons name="navigate" size={16} color="#FFFFFF" />
              </View>
            </Marker>
          </>
        )}

        {/* Colored Power Station Markers (Green Available, Amber Limited, Red Full/Busy) */}
        {showStations &&
          stations.map((st) => {
            const coord = STATION_LATLNG[st.id] || { latitude: 21.1458, longitude: 79.0882 };
            const isSel = st.id === selectedStationId;
            const th = stationTheme(st);
            return (
              <React.Fragment key={st.id}>
                <Circle
                  center={coord}
                  radius={isSel ? 550 : 320}
                  fillColor={th.halo}
                  strokeColor={th.color}
                  strokeWidth={1}
                />
                <Marker
                  coordinate={coord}
                  onPress={() => onSelectStation?.(st.id)}
                  tracksViewChanges={isSel}
                  anchor={{ x: 0.5, y: 0.5 }}
                >
                  <View
                    style={[
                      styles.stColorPill,
                      {
                        backgroundColor: isSel ? th.color : th.bg,
                        borderColor: th.color,
                      },
                    ]}
                  >
                    <Ionicons name="flash" size={12} color={isSel ? '#FFFFFF' : th.color} />
                    <Text style={[styles.stPortTxt, { color: isSel ? '#FFFFFF' : th.color }]}>
                      {st.availableConnectors}/{st.totalConnectors}
                    </Text>
                  </View>
                </Marker>
              </React.Fragment>
            );
          })}

        {/* Fleet EV Markers with Directional Heading */}
        {showVehicles &&
          vehicles.map((v) => {
            const coord = liveVehicleCoords[v.id] || { latitude: 21.0456, longitude: 79.0410, heading: 0 };
            const sc = statusColors(v.status);
            const isSel = v.id === selectedVehicleId;
            return (
              <React.Fragment key={v.id}>
                {(isSel || v.status === 'On Journey') && (
                  <Circle
                    center={{ latitude: coord.latitude, longitude: coord.longitude }}
                    radius={isSel ? 500 : 300}
                    fillColor={isSel ? 'rgba(5, 150, 105, 0.16)' : 'rgba(2, 132, 199, 0.12)'}
                    strokeColor={isSel ? C.primary : C.sky}
                    strokeWidth={1.5}
                  />
                )}
                <Marker
                  coordinate={{ latitude: coord.latitude, longitude: coord.longitude }}
                  onPress={() => onSelectVehicle?.(v.id)}
                  tracksViewChanges={v.status === 'On Journey' || isSel}
                  anchor={{ x: 0.5, y: 0.5 }}
                >
                  <View style={[styles.evPill, { borderColor: sc.dot }, isSel && styles.evPillSel]}>
                    <View style={[styles.evNavCircle, { backgroundColor: sc.dot, transform: [{ rotate: `${Math.round(coord.heading)}deg` }] }]}>
                      <Ionicons name={v.status === 'On Journey' ? 'navigate' : 'car-sport'} size={10} color="#FFFFFF" />
                    </View>
                    <Text style={[styles.evTxt, isSel && { color: '#FFFFFF' }]}>
                      {v.id.replace('EV-', '')} • {v.currentBatteryPct}%
                    </Text>
                  </View>
                </Marker>
              </React.Fragment>
            );
          })}
      </MapView>
    </View>
  );
};

export function resolvePlaceLatLng(name: string): { latitude: number; longitude: number } {
  return PLACE_LATLNG[name] || { latitude: 21.1458, longitude: 79.0882 };
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#EAF2EF',
  },
  fullContainer: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#EAF2EF',
  },
  evPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 2,
    elevation: 5,
  },
  evPillSel: { backgroundColor: '#0F172A' },
  evNavCircle: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  evTxt: { fontSize: 11, fontWeight: '800', color: '#0F172A' },
  stPin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFBEB',
    borderWidth: 2,
    borderColor: C.amber,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  stPinSel: { backgroundColor: C.amber },
  stColorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 2,
    elevation: 4,
  },
  stPortTxt: { fontSize: 10, fontWeight: '800' },
  originDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#0F172A',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 4,
  },
  destPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: C.primary,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 5,
  },
  destTxt: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  trafficBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.96)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 2,
    elevation: 5,
  },
  trafficDot: { width: 7, height: 7, borderRadius: 4 },
  trafficBadgeTxt: { fontSize: 10, fontWeight: '800', color: '#0F172A' },
  redZonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    elevation: 6,
  },
  redZoneTxt: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  riderBeacon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.primary,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
});
