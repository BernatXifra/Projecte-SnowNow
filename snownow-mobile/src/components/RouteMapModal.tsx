import Ionicons from '@expo/vector-icons/Ionicons';
import { createElement, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import type { SkierSession } from '../api/telemetry';
import { useTheme } from '../theme';
import type { GpsPoint } from '../utils/gpsTracker';

interface RouteMapModalProps {
  visible: boolean;
  onClose: () => void;
  session: SkierSession | null;
}

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${m}m ${s}s`;
}

function sessionToPoints(session: SkierSession | null): GpsPoint[] {
  if (!session) return [];

  if (session.trackPoints && session.trackPoints.length > 0) {
    return session.trackPoints.map((tp) => ({
      longitude: tp.location.coordinates[0],
      latitude: tp.location.coordinates[1],
      altitude: tp.altitudeMeters ?? null,
      speed: tp.speedKmh ?? null,
      timestamp: new Date(tp.timestamp).getTime(),
    }));
  }

  if (session.trajectory?.coordinates?.length) {
    return session.trajectory.coordinates.map(([lng, lat], idx) => ({
      longitude: lng,
      latitude: lat,
      altitude: null,
      speed: null,
      timestamp: new Date(session.startTime).getTime() + idx * 1000,
    }));
  }

  return [];
}

export function RouteMapModal({ visible, onClose, session }: RouteMapModalProps) {
  const { scheme } = useTheme();
  const [initialTheme] = useState<'day' | 'night'>(scheme === 'dark' ? 'night' : 'day');

  const coordinates = useMemo(() => sessionToPoints(session), [session]);

  const totalDistKm = session ? Number((session.totalDistanceMeters / 1000).toFixed(2)) : 0;
  const durationSec = session?.durationSeconds ?? 0;
  const maxSpeed = session ? Math.round(session.topSpeedKmh) : 0;
  const avgSpeed = session ? Number(session.avgSpeedKmh.toFixed(1)) : 0;
  const verticalDrop = session?.verticalDropMeters ?? 0;

  const altitudes = coordinates
    .map((p) => p.altitude)
    .filter((a): a is number => typeof a === 'number' && Number.isFinite(a));
  const maxAltitude = altitudes.length > 0 ? Math.max(...altitudes) : null;
  const minAltitude = altitudes.length > 0 ? Math.min(...altitudes) : null;

  const mapHtml = useMemo(() => {
    const safeCoords = JSON.stringify(
      coordinates.map((p) => ({
        lat: p.latitude,
        lng: p.longitude,
        alt: p.altitude ?? 0,
        spd: p.speed ?? 0,
        ts: p.timestamp,
      }))
    );

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.3.0/dist/maplibre-gl.css" />
  <script src="https://unpkg.com/maplibre-gl@5.3.0/dist/maplibre-gl.js" onerror="this.onerror=null;this.src='https://cdn.jsdelivr.net/npm/maplibre-gl@5.3.0/dist/maplibre-gl.js';"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%;
      background: #0F172A; overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      user-select: none; -webkit-user-select: none;
    }
    #map { width: 100%; height: 100%; position: absolute; top: 0; left: 0; }
    .hud-controls {
      position: absolute; top: 14px; right: 14px; z-index: 100;
      display: flex; flex-direction: column; gap: 8px;
    }
    .hud-btn {
      background: rgba(15, 23, 42, 0.88);
      backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.18);
      color: #F8FAFC; padding: 8px 12px; border-radius: 12px;
      font-size: 12px; font-weight: 700; cursor: pointer;
      display: flex; align-items: center; gap: 6px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.5);
    }
    .hud-btn.active {
      border-color: #00E5FF;
      background: rgba(0, 229, 255, 0.25);
      color: #00E5FF;
    }
    .pin-badge {
      display: flex; align-items: center; justify-content: center;
      width: 34px; height: 34px; border-radius: 50%;
      border: 2.5px solid #FFFFFF; box-shadow: 0 4px 12px rgba(0,0,0,0.5);
      font-size: 16px;
    }
    .pin-start { background: #10B981; }
    .pin-end { background: #EF4444; }
    .pin-peak { background: #8B5CF6; }
    #chart-container {
      position: absolute; bottom: 12px; left: 12px; right: 12px;
      background: rgba(15, 23, 42, 0.94);
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 16px; padding: 10px 14px; z-index: 100;
      box-shadow: 0 6px 20px rgba(0,0,0,0.6);
    }
    .chart-header {
      display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;
    }
    .chart-title {
      font-size: 11px; font-weight: 800; color: #94A3B8;
      text-transform: uppercase; letter-spacing: 0.5px;
    }
    .chart-cur-info { font-size: 11px; font-weight: 700; color: #00E5FF; }
    #elevationCanvas { width: 100%; height: 65px; display: block; cursor: crosshair; }
    .maplibregl-ctrl-bottom-left, .maplibregl-ctrl-bottom-right { display: none !important; }
  </style>
</head>
<body>
  <div id="map"></div>
  <div class="hud-controls">
    <button id="tiltBtn" class="hud-btn active" onclick="toggle3D()">
      <span id="tiltIcon">🏔️</span> <span id="tiltText">Relleu 3D</span>
    </button>
    <button id="rotateBtn" class="hud-btn" onclick="rotateCamera()">
      <span>🔄</span> <span>Girar 3D</span>
    </button>
    <button id="themeBtn" class="hud-btn" onclick="cycleTheme()">
      <span>${initialTheme === 'night' ? '🌙' : '☀️'}</span> <span>${initialTheme === 'night' ? 'Mode Nit' : 'Mode Dia'}</span>
    </button>
    <button class="hud-btn" onclick="fitRouteBounds()">
      <span>🎯</span> <span>Centrar</span>
    </button>
  </div>
  <div id="chart-container" style="display: none;">
    <div class="chart-header">
      <span class="chart-title">Perfil Altimètric</span>
      <span id="curElevationText" class="chart-cur-info">Toca el gràfic per explorar</span>
    </div>
    <canvas id="elevationCanvas" width="600" height="130"></canvas>
  </div>

  <script>
    var rawCoords = ${safeCoords};
    var coords = rawCoords.filter(function(p) {
      return p && typeof p.lat === 'number' && typeof p.lng === 'number' && !isNaN(p.lat) && !isNaN(p.lng);
    });

    var map = null;
    var is3D = true;
    var currentTheme = '${initialTheme}';
    var cursorMarker = null;

    function initMap() {
      var defaultCenter = coords.length > 0 ? [coords[0].lng, coords[0].lat] : [0.9325, 42.6985];
      var defaultZoom = coords.length > 0 ? 14 : 10;

      map = new maplibregl.Map({
        container: 'map',
        style: 'https://tiles.openfreemap.org/styles/liberty',
        center: defaultCenter,
        zoom: defaultZoom,
        pitch: 58,
        bearing: 25,
        maxPitch: 75,
        attributionControl: false
      });

      map.touchPitch.enable();
      map.touchZoomRotate.enable();

      map.on('load', function() {
        try {
          map.addSource('terrainSource', {
            type: 'raster-dem',
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
            encoding: 'terrarium',
            tileSize: 256,
            maxzoom: 15
          });
          map.setTerrain({ source: 'terrainSource', exaggeration: 1.55 });

          map.addLayer({
            id: 'terrain-shading',
            type: 'hillshade',
            source: 'terrainSource',
            paint: {
              'hillshade-shadow-color': currentTheme === 'night' ? '#020617' : '#3B7A49',
              'hillshade-highlight-color': '#FFFFFF',
              'hillshade-accent-color': '#5CA96A',
              'hillshade-exaggeration': 0.85
            }
          }, 'water');

          map.addLayer({
            id: 'snow-peaks',
            type: 'color-relief',
            source: 'terrainSource',
            paint: {
              'color-relief-color': [
                'interpolate',
                ['linear'],
                ['elevation'],
                0, 'rgba(0, 0, 0, 0)',
                1480, 'rgba(226, 232, 240, 0)',
                1550, 'rgba(203, 213, 225, 0.6)',
                1950, 'rgba(241, 245, 249, 0.86)',
                2450, 'rgba(255, 255, 255, 0.96)'
              ]
            }
          }, 'water');
        } catch(e) {}

        applyAlpineTheme();

        if (coords.length > 1) {
          drawRouteAndMarkers();
          initElevationProfile();
          fitRouteBounds();
        }
      });
    }

    function applyAlpineTheme() {
      if (!map) return;
      try {
        var isDark = currentTheme === 'night';
        var bgColor = isDark ? '#0F172A' : '#8DD484';
        var parkColor = isDark ? '#172536' : '#7EC874';
        var forestColor = isDark ? '#13202E' : '#5EAF55';
        var waterColor = isDark ? '#0284C7' : '#48CAE4';

        ['building', 'building-3d', 'poi_r20', 'poi_r7', 'poi_r1', 'poi_transit'].forEach(function(l) {
          if (map.getLayer(l)) map.setLayoutProperty(l, 'visibility', 'none');
        });
        if (map.getLayer('background')) map.setPaintProperty('background', 'background-color', bgColor);
        if (map.getLayer('landcover_grass')) map.setPaintProperty('landcover_grass', 'fill-color', parkColor);
        if (map.getLayer('landcover_wood')) map.setPaintProperty('landcover_wood', 'fill-color', forestColor);
        if (map.getLayer('water')) map.setPaintProperty('water', 'fill-color', waterColor);
        if (map.getLayer('terrain-shading')) {
          map.setPaintProperty('terrain-shading', 'hillshade-shadow-color', isDark ? '#020617' : '#3B7A49');
        }
        if (map.setSky) {
          map.setSky({
            'sky-color': isDark ? '#090D16' : '#7EC8E3',
            'sky-horizon-blend': 0.6,
            'horizon-color': isDark ? '#1E293B' : '#EBF7F5',
            'fog-color': isDark ? '#0F172A' : '#D0EAE4'
          });
        }
      } catch(e) {}
    }

    function drawRouteAndMarkers() {
      var lineCoords = coords.map(function(p) { return [p.lng, p.lat]; });
      map.addSource('route-source', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: { type: 'LineString', coordinates: lineCoords }
        }
      });

      map.addLayer({
        id: 'route-glow',
        type: 'line',
        source: 'route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#00B4D8', 'line-width': 10, 'line-opacity': 0.5, 'line-blur': 3 }
      });

      map.addLayer({
        id: 'route-core',
        type: 'line',
        source: 'route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#00E5FF', 'line-width': 4.5, 'line-opacity': 1.0 }
      });

      var startEl = document.createElement('div');
      startEl.className = 'pin-badge pin-start';
      startEl.innerHTML = '🟢';
      new maplibregl.Marker({ element: startEl })
        .setLngLat([coords[0].lng, coords[0].lat])
        .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML('<b>Inici de la baixada</b>'))
        .addTo(map);

      var endEl = document.createElement('div');
      endEl.className = 'pin-badge pin-end';
      endEl.innerHTML = '🏁';
      new maplibregl.Marker({ element: endEl })
        .setLngLat([coords[coords.length - 1].lng, coords[coords.length - 1].lat])
        .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML('<b>Final de la baixada</b>'))
        .addTo(map);

      var maxAlt = -Infinity;
      var peakIdx = -1;
      coords.forEach(function(p, i) {
        if (p.alt && p.alt > maxAlt) { maxAlt = p.alt; peakIdx = i; }
      });
      if (peakIdx >= 0 && maxAlt > 0) {
        var peakEl = document.createElement('div');
        peakEl.className = 'pin-badge pin-peak';
        peakEl.innerHTML = '⛰️';
        new maplibregl.Marker({ element: peakEl })
          .setLngLat([coords[peakIdx].lng, coords[peakIdx].lat])
          .setPopup(new maplibregl.Popup({ offset: 25 }).setHTML('<b>Cota màxima:</b> ' + Math.round(maxAlt) + ' m'))
          .addTo(map);
      }
    }

    function fitRouteBounds() {
      if (coords.length > 1) {
        var bounds = new maplibregl.LngLatBounds();
        coords.forEach(function(p) { bounds.extend([p.lng, p.lat]); });
        map.fitBounds(bounds, {
          padding: { top: 70, bottom: 120, left: 40, right: 40 },
          pitch: is3D ? 58 : 0,
          bearing: is3D ? 25 : 0,
          maxZoom: 16,
          duration: 900
        });
      }
    }

    function toggle3D() {
      is3D = !is3D;
      var tiltBtn = document.getElementById('tiltBtn');
      if (is3D) {
        try { map.setTerrain({ source: 'terrainSource', exaggeration: 1.55 }); } catch(e) {}
        map.easeTo({ pitch: 58, bearing: 25, duration: 800 });
        tiltBtn.classList.add('active');
        document.getElementById('tiltIcon').innerText = '🏔️';
        document.getElementById('tiltText').innerText = 'Relleu 3D';
      } else {
        try { map.setTerrain(null); } catch(e) {}
        map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
        tiltBtn.classList.remove('active');
        document.getElementById('tiltIcon').innerText = '🗺️';
        document.getElementById('tiltText').innerText = 'Vista 2D';
      }
    }

    function rotateCamera() {
      map.easeTo({ bearing: (map.getBearing() + 60) % 360, duration: 800 });
    }

    function cycleTheme() {
      currentTheme = currentTheme === 'day' ? 'night' : 'day';
      applyAlpineTheme();
      var themeBtn = document.getElementById('themeBtn');
      themeBtn.innerHTML = currentTheme === 'night'
        ? '<span>🌙</span> <span>Mode Nit</span>'
        : '<span>☀️</span> <span>Mode Dia</span>';
    }

    function initElevationProfile() {
      var validAlts = coords.map(function(c) { return c.alt || 0; }).filter(function(a) { return a > 0; });
      if (validAlts.length < 2) return;

      document.getElementById('chart-container').style.display = 'block';
      var canvas = document.getElementById('elevationCanvas');
      var ctx = canvas.getContext('2d');
      var W = canvas.width;
      var H = canvas.height;
      var minA = Math.min.apply(null, validAlts) - 20;
      var maxA = Math.max.apply(null, validAlts) + 20;
      var rangeA = Math.max(1, maxA - minA);

      var cursorEl = document.createElement('div');
      cursorEl.innerHTML = '<div style="width:16px;height:16px;border-radius:50%;background:#00E5FF;border:2.5px solid #fff;box-shadow:0 0 12px #00E5FF;"></div>';
      cursorMarker = new maplibregl.Marker({ element: cursorEl });

      function drawProfile(highlightIdx) {
        ctx.clearRect(0, 0, W, H);
        var grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, 'rgba(0, 229, 255, 0.6)');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0.05)');

        ctx.beginPath();
        coords.forEach(function(p, i) {
          var x = (i / Math.max(1, coords.length - 1)) * W;
          var alt = p.alt || minA;
          var y = H - ((alt - minA) / rangeA) * (H - 24) - 12;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.lineTo(W, H);
        ctx.lineTo(0, H);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.beginPath();
        coords.forEach(function(p, i) {
          var x = (i / Math.max(1, coords.length - 1)) * W;
          var alt = p.alt || minA;
          var y = H - ((alt - minA) / rangeA) * (H - 24) - 12;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = '#00E5FF';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        if (highlightIdx !== undefined && highlightIdx >= 0 && highlightIdx < coords.length) {
          var hx = (highlightIdx / Math.max(1, coords.length - 1)) * W;
          var hAlt = coords[highlightIdx].alt || minA;
          var hy = H - ((hAlt - minA) / rangeA) * (H - 24) - 12;
          ctx.beginPath();
          ctx.moveTo(hx, 0);
          ctx.lineTo(hx, H);
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(hx, hy, 5, 0, 2 * Math.PI);
          ctx.fillStyle = '#FFFFFF';
          ctx.fill();
          ctx.strokeStyle = '#00E5FF';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      drawProfile();

      function handleScrub(e) {
        var rect = canvas.getBoundingClientRect();
        var clientX = e.touches ? e.touches[0].clientX : e.clientX;
        var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        var idx = Math.round(ratio * (coords.length - 1));
        var targetPoint = coords[idx];
        if (targetPoint) {
          drawProfile(idx);
          var spdText = targetPoint.spd ? ' · ' + Math.round(targetPoint.spd) + ' km/h' : '';
          var altText = targetPoint.alt ? Math.round(targetPoint.alt) + ' m' : '--';
          document.getElementById('curElevationText').innerText = 'Alt: ' + altText + spdText;
          cursorMarker.setLngLat([targetPoint.lng, targetPoint.lat]).addTo(map);
          map.easeTo({ center: [targetPoint.lng, targetPoint.lat], duration: 250 });
        }
      }

      canvas.addEventListener('touchstart', handleScrub, { passive: true });
      canvas.addEventListener('touchmove', handleScrub, { passive: true });
      canvas.addEventListener('mousemove', function(e) { if (e.buttons === 1) handleScrub(e); });
    }

    function boot() {
      if (typeof maplibregl !== 'undefined' && document.getElementById('map')) {
        initMap();
      } else {
        setTimeout(boot, 40);
      }
    }
    boot();
  </script>
</body>
</html>`;
  }, [coordinates, initialTheme]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.themeIconCircle}>
                <Ionicons name="map" size={18} color="#090D16" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {session ? `${session.resortName} · ${session.skierName}` : 'Mapa 3D'}
                </Text>
                <Text style={styles.headerSubtitle}>
                  Relleu 3D Alpine · Trajectòria GeoJSON ({coordinates.length} punts)
                </Text>
              </View>
            </View>
            <Pressable style={styles.closeBtn} onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.metricsBar}>
            <View style={styles.metricCol}>
              <Text style={styles.metricVal}>{totalDistKm} km</Text>
              <Text style={styles.metricSub}>Distància</Text>
            </View>
            {durationSec > 0 && (
              <>
                <View style={styles.metricDivider} />
                <View style={styles.metricCol}>
                  <Text style={styles.metricVal}>{formatDuration(durationSec)}</Text>
                  <Text style={styles.metricSub}>Temps</Text>
                </View>
              </>
            )}
            {maxSpeed > 0 && (
              <>
                <View style={styles.metricDivider} />
                <View style={styles.metricCol}>
                  <Text style={styles.metricVal}>{maxSpeed} km/h</Text>
                  <Text style={styles.metricSub}>Vel. punta</Text>
                </View>
              </>
            )}
            {verticalDrop > 0 && (
              <>
                <View style={styles.metricDivider} />
                <View style={styles.metricCol}>
                  <Text style={[styles.metricVal, { color: '#38BDF8' }]}>-{verticalDrop} m</Text>
                  <Text style={styles.metricSub}>Desnivell</Text>
                </View>
              </>
            )}
          </View>

          <View style={styles.mapContainer}>
            {coordinates.length > 0 ? (
              Platform.OS === 'web' ? (
                createElement('iframe', {
                  srcDoc: mapHtml,
                  style: { width: '100%', height: '100%', border: 'none' },
                })
              ) : (
                <WebView
                  originWhitelist={['*']}
                  source={{ html: mapHtml, baseUrl: 'https://unpkg.com' }}
                  style={styles.webView}
                  javaScriptEnabled
                  domStorageEnabled
                  mixedContentMode="always"
                  scrollEnabled={false}
                />
              )
            ) : (
              <View style={styles.noRouteContainer}>
                <Ionicons name="map-outline" size={48} color="#94A3B8" />
                <Text style={styles.noRouteTitle}>Sense coordenades GPS</Text>
                <Text style={styles.noRouteSub}>
                  Aquesta sessió no conté punts suficients per mostrar el relleu 3D.
                </Text>
              </View>
            )}
          </View>

          {coordinates.length > 0 && (maxAltitude !== null || minAltitude !== null || avgSpeed > 0) && (
            <View style={styles.footerRow}>
              {maxAltitude !== null && (
                <Text style={styles.footerText}>
                  Cota màx: <Text style={styles.footerBold}>{maxAltitude} m</Text>
                </Text>
              )}
              {minAltitude !== null && (
                <Text style={styles.footerText}>
                  Cota mín: <Text style={styles.footerBold}>{minAltitude} m</Text>
                </Text>
              )}
              {avgSpeed > 0 && (
                <Text style={styles.footerText}>
                  Mitjana: <Text style={styles.footerBold}>{avgSpeed} km/h</Text>
                </Text>
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    paddingTop: Platform.OS === 'ios' ? 44 : 20,
  },
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderColor: '#334155',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#1E293B',
    backgroundColor: '#0F172A',
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  themeIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#38BDF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '800', color: '#F8FAFC' },
  headerSubtitle: { fontSize: 11, color: '#94A3B8', marginTop: 1 },
  closeBtn: { padding: 6, borderRadius: 8, backgroundColor: '#1E293B' },
  metricsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: '#1E293B',
    borderBottomWidth: 1,
    borderColor: '#334155',
  },
  metricCol: { alignItems: 'center' },
  metricVal: { fontSize: 14, fontWeight: '800', color: '#F8FAFC' },
  metricSub: { fontSize: 10, color: '#94A3B8', marginTop: 1, textTransform: 'uppercase' },
  metricDivider: { width: 1, height: 20, backgroundColor: '#334155' },
  mapContainer: { flex: 1, backgroundColor: '#0F172A' },
  webView: { flex: 1, backgroundColor: '#0F172A' },
  noRouteContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    gap: 12,
  },
  noRouteTitle: { fontSize: 18, fontWeight: '700', color: '#F8FAFC' },
  noRouteSub: { fontSize: 13, color: '#94A3B8', textAlign: 'center', lineHeight: 18 },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderColor: '#334155',
  },
  footerText: { fontSize: 12, color: '#94A3B8' },
  footerBold: { fontWeight: '800', color: '#00E5FF' },
});
