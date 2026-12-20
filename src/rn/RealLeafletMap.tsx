import React, { useMemo, useRef, useEffect } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { Vehicle, ChargingStation } from '../types';
import { VEHICLE_LATLNG, PLACE_LATLNG } from '../services/mock/mockData';
import { statusColors } from './theme';

const NativeWebView = WebView as unknown as React.ComponentType<any>;

export const STATION_LATLNG: Record<string, { latitude: number; longitude: number }> = {
  'CS-01': { latitude: 12.9279, longitude: 77.6762 }, // Bellandur Depot Bay 1
  'CS-02': { latitude: 12.9295, longitude: 77.6790 }, // Bellandur Depot Bay 2
  'CS-03': { latitude: 12.9265, longitude: 77.6738 }, // Bellandur 3W Slow Dock
  'CS-04': { latitude: 12.9698, longitude: 77.7500 }, // Whitefield EZ Charge
  'CS-05': { latitude: 12.8452, longitude: 77.6602 }, // Electronic City Jio-bp
  'CS-06': { latitude: 12.9352, longitude: 77.6245 }, // Koramangala Statiq
  'CS-07': { latitude: 13.0358, longitude: 77.5970 }, // Hebbal Flyover
  'CS-08': { latitude: 13.0285, longitude: 77.5197 }, // Peenya Industrial
};

export interface RealLeafletMapRef {
  zoomIn: () => void;
  zoomOut: () => void;
  recenter: () => void;
}

interface RealLeafletMapProps {
  vehicles?: Vehicle[];
  stations?: ChargingStation[];
  selectedVehicleId?: string | null;
  selectedStationId?: string | null;
  showVehicles?: boolean;
  showStations?: boolean;
  mapStyle?: 'standard' | 'satellite';
  routeStops?: Array<{ label: string; lat: number; lng: number; kind: 'origin' | 'charge' | 'dest' }>;
  height?: number;
  zoomCommand?: number; // increment/decrement triggers
  recenterTrigger?: number;
  onSelectVehicle?: (id: string) => void;
  onSelectStation?: (id: string) => void;
}

export const RealLeafletMap: React.FC<RealLeafletMapProps> = ({
  vehicles = [],
  stations = [],
  selectedVehicleId = null,
  selectedStationId = null,
  showVehicles = true,
  showStations = true,
  mapStyle = 'standard',
  routeStops = [],
  height = 360,
  zoomCommand = 0,
  recenterTrigger = 0,
  onSelectVehicle,
  onSelectStation,
}) => {
  const webRef = useRef<any>(null);
  const prevZoomCmd = useRef(zoomCommand);
  const prevRecenter = useRef(recenterTrigger);

  const payload = useMemo(() => {
    const evList = showVehicles
      ? vehicles.map((v) => {
          const pos = VEHICLE_LATLNG[v.id] || { latitude: 12.9279, longitude: 77.6762 };
          const sc = statusColors(v.status);
          return {
            id: v.id,
            lat: pos.latitude,
            lng: pos.longitude,
            pct: v.currentBatteryPct,
            color: sc.dot,
            selected: v.id === selectedVehicleId,
          };
        })
      : [];

    const stList = showStations
      ? stations.map((st) => {
          const pos = STATION_LATLNG[st.id] || { latitude: 12.9352, longitude: 77.6245 };
          return {
            id: st.id,
            name: st.name,
            lat: pos.latitude,
            lng: pos.longitude,
            selected: st.id === selectedStationId,
          };
        })
      : [];

    return { evList, stList, routeStops, mapStyle };
  }, [vehicles, stations, selectedVehicleId, selectedStationId, showVehicles, showStations, routeStops, mapStyle]);

  const html = useMemo(() => {
    const initialJson = JSON.stringify(payload);
    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #EAF2EF; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
    .leaflet-control-attribution { font-size: 9px !important; opacity: 0.7; }
    .ev-marker {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 3px 7px; border-radius: 99px; background: #ffffff;
      border: 2px solid #059669; box-shadow: 0 2px 8px rgba(15,23,42,0.25);
      font-size: 11px; font-weight: 800; color: #0F172A; white-space: nowrap;
    }
    .ev-marker.selected { background: #0F172A; color: #FFFFFF; transform: scale(1.1); }
    .ev-dot { width: 8px; height: 8px; border-radius: 4px; display: inline-block; }
    .st-marker {
      width: 24px; height: 24px; border-radius: 12px; background: #FFFBEB;
      border: 2px solid #D97706; color: #B45309; display: flex;
      align-items: center; justify-content: center; font-size: 12px; font-weight: 800;
      box-shadow: 0 2px 6px rgba(15,23,42,0.22);
    }
    .st-marker.selected { background: #D97706; color: #FFFFFF; transform: scale(1.15); }
    .stop-pin {
      padding: 3px 8px; border-radius: 8px; font-size: 10px; font-weight: 800;
      color: #fff; box-shadow: 0 2px 6px rgba(0,0,0,0.25); white-space: nowrap;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map', { zoomControl: false }).setView([12.935, 77.645], 11);
    var standardTiles = L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap &copy; CARTO'
    });
    var satTiles = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19, attribution: 'Tiles &copy; Esri'
    });
    var currentLayer = standardTiles.addTo(map);
    var markersLayer = L.layerGroup().addTo(map);

    function sendMsg(msg) {
      var str = JSON.stringify(msg);
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(str);
      else if (window.parent) window.parent.postMessage(str, '*');
    }

    function renderData(data) {
      if (data.mapStyle === 'satellite' && currentLayer !== satTiles) {
        map.removeLayer(currentLayer);
        currentLayer = satTiles.addTo(map);
      } else if (data.mapStyle !== 'satellite' && currentLayer !== standardTiles) {
        map.removeLayer(currentLayer);
        currentLayer = standardTiles.addTo(map);
      }

      markersLayer.clearLayers();

      if (data.routeStops && data.routeStops.length >= 2) {
        var pts = data.routeStops.map(function(s) { return [s.lat, s.lng]; });
        L.polyline(pts, { color: '#059669', weight: 4, opacity: 0.9, dashArray: '8, 6' }).addTo(markersLayer);
        data.routeStops.forEach(function(s) {
          var bg = s.kind === 'origin' ? '#0F172A' : s.kind === 'charge' ? '#D97706' : '#059669';
          var icon = L.divIcon({
            className: '',
            html: '<div class="stop-pin" style="background:' + bg + '">' + s.label + '</div>',
            iconAnchor: [30, 12]
          });
          L.marker([s.lat, s.lng], { icon: icon }).addTo(markersLayer);
        });
      }

      (data.stList || []).forEach(function(st) {
        var icon = L.divIcon({
          className: '',
          html: '<div class="st-marker ' + (st.selected ? 'selected' : '') + '">⚡</div>',
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        var m = L.marker([st.lat, st.lng], { icon: icon }).addTo(markersLayer);
        m.on('click', function() { sendMsg({ type: 'station', id: st.id }); });
      });

      (data.evList || []).forEach(function(ev) {
        var icon = L.divIcon({
          className: '',
          html: '<div class="ev-marker ' + (ev.selected ? 'selected' : '') + '" style="border-color:' + ev.color + '"><span class="ev-dot" style="background:' + ev.color + '"></span>' + ev.id.replace('EV-','') + ' • ' + ev.pct + '%</div>',
          iconAnchor: [34, 14]
        });
        var m = L.marker([ev.lat, ev.lng], { icon: icon }).addTo(markersLayer);
        m.on('click', function() { sendMsg({ type: 'vehicle', id: ev.id }); });
      });
    }

    window.updateMap = renderData;
    window.mapZoomIn = function() { map.zoomIn(); };
    window.mapZoomOut = function() { map.zoomOut(); };
    window.mapRecenter = function(pts) {
      if (pts && pts.length >= 2) map.fitBounds(pts, { padding: [32, 32] });
      else map.setView([12.935, 77.645], 11);
    };

    var initData = ${initialJson};
    renderData(initData);
    if (initData.routeStops && initData.routeStops.length >= 2) {
      map.fitBounds(initData.routeStops.map(function(s){return [s.lat, s.lng];}), { padding: [30, 30] });
    }
  </script>
</body>
</html>`;
  }, []);

  useEffect(() => {
    const js = `window.updateMap && window.updateMap(${JSON.stringify(payload)}); true;`;
    webRef.current?.injectJavaScript(js);
  }, [payload]);

  useEffect(() => {
    if (zoomCommand > prevZoomCmd.current) {
      webRef.current?.injectJavaScript('window.mapZoomIn && window.mapZoomIn(); true;');
    } else if (zoomCommand < prevZoomCmd.current) {
      webRef.current?.injectJavaScript('window.mapZoomOut && window.mapZoomOut(); true;');
    }
    prevZoomCmd.current = zoomCommand;
  }, [zoomCommand]);

  useEffect(() => {
    if (recenterTrigger !== prevRecenter.current) {
      const pts = JSON.stringify(routeStops.map((s) => [s.lat, s.lng]));
      webRef.current?.injectJavaScript(`window.mapRecenter && window.mapRecenter(${pts}); true;`);
      prevRecenter.current = recenterTrigger;
    }
  }, [recenterTrigger, routeStops]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'vehicle' && onSelectVehicle) onSelectVehicle(msg.id);
      if (msg.type === 'station' && onSelectStation) onSelectStation(msg.id);
    } catch {
      // ignore malformed messages
    }
  };

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.container, { height }]}>
        <iframe
          srcDoc={html}
          style={{ width: '100%', height: '100%', border: 'none' }}
          title="VoltFleet Live Map"
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { height }]}>
      <NativeWebView
        ref={webRef}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        style={{ flex: 1, backgroundColor: '#EAF2EF' }}
      />
    </View>
  );
};

export function resolvePlaceLatLng(name: string): { latitude: number; longitude: number } {
  return PLACE_LATLNG[name] || { latitude: 12.9352, longitude: 77.6245 };
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#EAF2EF',
  },
});
