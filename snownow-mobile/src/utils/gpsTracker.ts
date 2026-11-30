import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';

export const GPS_ROUTE_TASK = 'SNOWNOW_GPS_ROUTE_TASK';
const ACTIVE_ROUTE_STORAGE_KEY = '@snownow_active_gps_route_v1';

export interface GpsPoint {
  latitude: number;
  longitude: number;
  altitude?: number | null;
  speed?: number | null;
  timestamp: number;
}

export interface RouteTrackingState {
  isTracking: boolean;
  resortId?: string;
  startTime: number;
  elapsedSeconds: number;
  distanceKm: number;
  currentSpeedKmh: number;
  maxSpeedKmh: number;
  avgSpeedKmh: number;
  currentAltitudeM: number | null;
  elevationGainM: number;
  elevationLossM: number;
  coordinatesCount: number;
  coordinates?: GpsPoint[];
}

export interface CompletedGpsRoute {
  resortId?: string;
  startTime: number;
  endTime: number;
  distance_km: number;
  duration_seconds: number;
  max_speed_kmh: number;
  avg_speed_kmh: number;
  elevation_gain_m: number;
  elevation_loss_m: number;
  max_altitude_m: number | null;
  min_altitude_m: number | null;
  coordinates: GpsPoint[];
}

interface StoredRouteData {
  resortId?: string;
  startTime: number;
  distanceKm: number;
  maxSpeedKmh: number;
  lastCoords: Location.LocationObjectCoords | null;
  lastTimestamp: number;
  lastValidAltM?: number | null;
  coordinates: GpsPoint[];
  elevationGainM: number;
  elevationLossM: number;
  maxAltitudeM: number | null;
  minAltitudeM: number | null;
}

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

let activeRoute: (StoredRouteData & {
  onUpdateCallback: ((state: RouteTrackingState) => void) | null;
}) | null = null;

let foregroundSub: Location.LocationSubscription | null = null;

async function persistRouteState() {
  if (!activeRoute) return;
  const { onUpdateCallback: _cb, ...snapshot } = activeRoute;
  try {
    await AsyncStorage.setItem(ACTIVE_ROUTE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch (e) {
    console.warn('Error desant estat GPS:', e);
  }
}

export function attachRouteUpdateCallback(cb: ((state: RouteTrackingState) => void) | null) {
  if (activeRoute) {
    activeRoute.onUpdateCallback = cb;
  }
}

if (!TaskManager.isTaskDefined(GPS_ROUTE_TASK)) {
  TaskManager.defineTask(GPS_ROUTE_TASK, async ({ data, error }) => {
    if (error || !data) return;

    if (!activeRoute) {
      try {
        const stored = await AsyncStorage.getItem(ACTIVE_ROUTE_STORAGE_KEY);
        if (stored) {
          const parsed: StoredRouteData = JSON.parse(stored);
          activeRoute = { ...parsed, onUpdateCallback: null };
        } else {
          return;
        }
      } catch {
        return;
      }
    }

    const { locations } = data as { locations: Location.LocationObject[] };
    if (!locations || locations.length === 0) return;

    const sorted = [...locations].sort((a, b) => a.timestamp - b.timestamp);
    for (const loc of sorted) {
      processLocationUpdate(loc);
    }

    await persistRouteState();
  });
}

export function processLocationUpdate(loc: Location.LocationObject) {
  if (!activeRoute) return;
  const coords = loc.coords;

  // 1. Filtre de precisió GPS
  if (coords.accuracy !== null && coords.accuracy !== undefined && coords.accuracy > 120) {
    return;
  }

  // 2. Velocitat Doppler del maquinari (m/s -> km/h)
  const hardwareSpeed =
    coords.speed !== null && coords.speed !== undefined && coords.speed >= 0
      ? coords.speed * 3.6
      : 0;

  if (hardwareSpeed > 0 && hardwareSpeed <= 200) {
    const roundedHw = Number(hardwareSpeed.toFixed(1));
    if (roundedHw > activeRoute.maxSpeedKmh) {
      activeRoute.maxSpeedKmh = roundedHw;
    }
  }

  // 3. Distància acumulada i velocitat de segment (Haversine)
  let segmentSpeed = 0;
  let dist = 0;

  if (activeRoute.lastCoords) {
    const timeDeltaSec = (loc.timestamp - activeRoute.lastTimestamp) / 1000;
    dist = calculateDistanceKm(
      activeRoute.lastCoords.latitude,
      activeRoute.lastCoords.longitude,
      coords.latitude,
      coords.longitude
    );

    if (timeDeltaSec > 0.5) {
      segmentSpeed = dist / (timeDeltaSec / 3600);
    }

    if (segmentSpeed <= 200 && dist >= 0.004) {
      activeRoute.distanceKm = Number((activeRoute.distanceKm + dist).toFixed(3));

      if (hardwareSpeed <= 0 && segmentSpeed > 0 && segmentSpeed <= 200) {
        const roundedSeg = Number(segmentSpeed.toFixed(1));
        if (roundedSeg > activeRoute.maxSpeedKmh) {
          activeRoute.maxSpeedKmh = roundedSeg;
        }
      }
    } else if (dist > 2.0 && segmentSpeed > 200) {
      activeRoute.lastCoords = coords;
      activeRoute.lastTimestamp = loc.timestamp;
      return;
    }
  }

  // 4. Altitud i desnivell (+D / -D) amb suavitzat exponencial i histèresi de 4m
  const altAcc = coords.altitudeAccuracy;
  const isAltReliable = altAcc === null || altAcc === undefined || altAcc <= 35;
  const rawAlt =
    coords.altitude !== null && coords.altitude !== undefined ? Math.round(coords.altitude) : null;

  let currentAlt: number | null = activeRoute.lastValidAltM ?? null;
  if (rawAlt !== null && isAltReliable) {
    const smoothedAlt =
      activeRoute.lastValidAltM !== null && activeRoute.lastValidAltM !== undefined
        ? Math.round(activeRoute.lastValidAltM * 0.65 + rawAlt * 0.35)
        : rawAlt;
    currentAlt = smoothedAlt;

    if (activeRoute.maxAltitudeM === null || smoothedAlt > activeRoute.maxAltitudeM) {
      activeRoute.maxAltitudeM = smoothedAlt;
    }
    if (activeRoute.minAltitudeM === null || smoothedAlt < activeRoute.minAltitudeM) {
      activeRoute.minAltitudeM = smoothedAlt;
    }

    if (activeRoute.lastValidAltM !== null && activeRoute.lastValidAltM !== undefined) {
      const altDelta = smoothedAlt - activeRoute.lastValidAltM;
      if (altDelta >= 4 && altDelta <= 150) {
        activeRoute.elevationGainM += altDelta;
        activeRoute.lastValidAltM = smoothedAlt;
      } else if (altDelta <= -4 && altDelta >= -150) {
        activeRoute.elevationLossM += Math.abs(altDelta);
        activeRoute.lastValidAltM = smoothedAlt;
      }
    } else {
      activeRoute.lastValidAltM = smoothedAlt;
    }
  }

  const effectiveSpeed = Number(
    (hardwareSpeed > 0 ? hardwareSpeed : segmentSpeed).toFixed(1)
  );

  // 5. Punts de la trajectòria per GeoJSON LineString + trackPoints
  const lastPoint = activeRoute.coordinates[activeRoute.coordinates.length - 1];
  const shouldAddPoint =
    activeRoute.coordinates.length === 0 ||
    dist >= 0.008 ||
    (lastPoint && loc.timestamp - lastPoint.timestamp >= 4000);

  if (shouldAddPoint && activeRoute.coordinates.length < 3500) {
    activeRoute.coordinates.push({
      latitude: Number(coords.latitude.toFixed(6)),
      longitude: Number(coords.longitude.toFixed(6)),
      altitude: currentAlt,
      speed: effectiveSpeed,
      timestamp: loc.timestamp,
    });
  }

  activeRoute.lastCoords = coords;
  activeRoute.lastTimestamp = loc.timestamp;

  const elapsedSec = Math.max(1, Math.floor((Date.now() - activeRoute.startTime) / 1000));
  const hours = elapsedSec / 3600;
  const avgSpeed =
    hours > 0 && activeRoute.distanceKm > 0
      ? Number((activeRoute.distanceKm / hours).toFixed(1))
      : 0;

  if (activeRoute.onUpdateCallback) {
    activeRoute.onUpdateCallback({
      isTracking: true,
      resortId: activeRoute.resortId,
      startTime: activeRoute.startTime,
      elapsedSeconds: elapsedSec,
      distanceKm: Number(activeRoute.distanceKm.toFixed(2)),
      currentSpeedKmh: Math.round(effectiveSpeed),
      maxSpeedKmh: activeRoute.maxSpeedKmh,
      avgSpeedKmh: avgSpeed,
      currentAltitudeM: currentAlt,
      elevationGainM: activeRoute.elevationGainM,
      elevationLossM: activeRoute.elevationLossM,
      coordinatesCount: activeRoute.coordinates.length,
    });
  }
}

export async function startGpsTracking(
  onUpdate: (state: RouteTrackingState) => void,
  keepScreenAwake = true,
  resortId?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
    if (fgStatus !== 'granted') {
      return { success: false, error: 'Cal permís de localització (GPS) per gravar la baixada.' };
    }

    let bgGranted = false;
    try {
      const bg = await Location.requestBackgroundPermissionsAsync();
      bgGranted = bg.status === 'granted';
    } catch {
      bgGranted = false;
    }

    const now = Date.now();
    activeRoute = {
      resortId,
      startTime: now,
      distanceKm: 0,
      maxSpeedKmh: 0,
      lastCoords: null,
      lastTimestamp: now,
      lastValidAltM: null,
      coordinates: [],
      elevationGainM: 0,
      elevationLossM: 0,
      maxAltitudeM: null,
      minAltitudeM: null,
      onUpdateCallback: onUpdate,
    };

    await persistRouteState();

    if (keepScreenAwake) {
      await activateKeepAwakeAsync('GPS_TRACKER').catch(() => {});
    }

    // Capturem la posició inicial de manera immediata si està disponible
    try {
      const initial = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      processLocationUpdate(initial);
    } catch {
      // Continuem amb les actualitzacions contínues
    }

    const hasStarted = await Location.hasStartedLocationUpdatesAsync(GPS_ROUTE_TASK).catch(() => false);
    if (hasStarted) {
      await Location.stopLocationUpdatesAsync(GPS_ROUTE_TASK).catch(() => {});
    }

    let startedBackground = false;
    if (bgGranted) {
      try {
        await Location.startLocationUpdatesAsync(GPS_ROUTE_TASK, {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1500,
          distanceInterval: 4,
          deferredUpdatesInterval: 0,
          deferredUpdatesDistance: 0,
          pausesUpdatesAutomatically: false,
          activityType: Location.ActivityType.OtherNavigation,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'SnowNow • Gravant baixada',
            notificationBody: 'Registrant velocitat, trajectòria GPS i desnivell...',
            notificationColor: '#0B6BCB',
            killServiceOnDestroy: false,
          },
        });
        startedBackground = true;
      } catch {
        startedBackground = false;
      }
    }

    // Si estem a Expo Go o sense permís en segon pla, fem servir watchPositionAsync
    if (!startedBackground) {
      if (foregroundSub) {
        foregroundSub.remove();
        foregroundSub = null;
      }
      foregroundSub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1500,
          distanceInterval: 3,
        },
        (loc) => {
          processLocationUpdate(loc);
          void persistRouteState();
        }
      );
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Error iniciant el GPS.' };
  }
}

export async function stopGpsTracking(): Promise<CompletedGpsRoute> {
  if (foregroundSub) {
    foregroundSub.remove();
    foregroundSub = null;
  }

  try {
    const hasStarted = await Location.hasStartedLocationUpdatesAsync(GPS_ROUTE_TASK).catch(() => false);
    if (hasStarted) {
      await Location.stopLocationUpdatesAsync(GPS_ROUTE_TASK);
    }
  } catch {
    // ignore
  }

  await deactivateKeepAwake('GPS_TRACKER').catch(() => {});

  if (!activeRoute) {
    try {
      const stored = await AsyncStorage.getItem(ACTIVE_ROUTE_STORAGE_KEY);
      if (stored) {
        activeRoute = JSON.parse(stored);
      }
    } catch {
      // ignore
    }
  }

  // Si només s'ha registrat 1 punt abans d'aturar, provem d'afegir el punt final
  if (activeRoute && activeRoute.coordinates.length < 2) {
    try {
      const lastPos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      processLocationUpdate({ ...lastPos, timestamp: Date.now() });
    } catch {
      // ignore
    }
  }

  const snapshot = activeRoute;
  await AsyncStorage.removeItem(ACTIVE_ROUTE_STORAGE_KEY).catch(() => {});
  activeRoute = null;

  const endTime = Date.now();
  if (!snapshot) {
    return {
      startTime: endTime,
      endTime,
      distance_km: 0,
      duration_seconds: 0,
      max_speed_kmh: 0,
      avg_speed_kmh: 0,
      elevation_gain_m: 0,
      elevation_loss_m: 0,
      max_altitude_m: null,
      min_altitude_m: null,
      coordinates: [],
    };
  }

  const totalElapsedSec = Math.max(1, Math.floor((endTime - snapshot.startTime) / 1000));
  const hours = totalElapsedSec / 3600;
  const distKm = Number(snapshot.distanceKm.toFixed(2));
  const finalAvgSpeed =
    hours > 0 && distKm > 0 ? Number((distKm / hours).toFixed(1)) : 0;

  return {
    resortId: snapshot.resortId,
    startTime: snapshot.startTime,
    endTime,
    distance_km: distKm,
    duration_seconds: totalElapsedSec,
    max_speed_kmh: snapshot.maxSpeedKmh,
    avg_speed_kmh: finalAvgSpeed,
    elevation_gain_m: Math.round(snapshot.elevationGainM),
    elevation_loss_m: Math.round(snapshot.elevationLossM),
    max_altitude_m: snapshot.maxAltitudeM,
    min_altitude_m: snapshot.minAltitudeM,
    coordinates: snapshot.coordinates,
  };
}

export async function checkActiveRouteOnStartup(): Promise<RouteTrackingState | null> {
  try {
    const stored = await AsyncStorage.getItem(ACTIVE_ROUTE_STORAGE_KEY);
    if (stored) {
      const parsed: StoredRouteData = JSON.parse(stored);
      const existingCb = activeRoute?.onUpdateCallback ?? null;
      if (!activeRoute || parsed.coordinates.length >= activeRoute.coordinates.length) {
        activeRoute = { ...parsed, onUpdateCallback: existingCb };
      }
    }
  } catch {
    // ignore
  }

  if (activeRoute) {
    const elapsedSec = Math.max(1, Math.floor((Date.now() - activeRoute.startTime) / 1000));
    const hours = elapsedSec / 3600;
    const avgSpeed =
      hours > 0 && activeRoute.distanceKm > 0
        ? Number((activeRoute.distanceKm / hours).toFixed(1))
        : 0;
    return {
      isTracking: true,
      resortId: activeRoute.resortId,
      startTime: activeRoute.startTime,
      elapsedSeconds: elapsedSec,
      distanceKm: Number(activeRoute.distanceKm.toFixed(2)),
      currentSpeedKmh: 0,
      maxSpeedKmh: activeRoute.maxSpeedKmh,
      avgSpeedKmh: avgSpeed,
      currentAltitudeM: activeRoute.coordinates[activeRoute.coordinates.length - 1]?.altitude ?? null,
      elevationGainM: activeRoute.elevationGainM,
      elevationLossM: activeRoute.elevationLossM,
      coordinatesCount: activeRoute.coordinates.length,
      coordinates: activeRoute.coordinates,
    };
  }

  return null;
}

/** Genera una baixada simulada realista a l'estació indicada per poder provar en interiors. */
export function buildDemoSkiRun(resortName: string): CompletedGpsRoute {
  const isGrandvalira = /grandvalira/i.test(resortName);
  const isMolina = /molina|masella/i.test(resortName);

  const baseLat = isGrandvalira ? 42.5562 : isMolina ? 42.3368 : 42.6985;
  const baseLng = isGrandvalira ? 1.7335 : isMolina ? 1.9542 : 0.9325;

  const endTime = Date.now();
  const durationSec = 420;
  const startTime = endTime - durationSec * 1000;

  const samples = [
    { dLat: 0.0, dLng: 0.0, alt: 2510, spd: 18 },
    { dLat: 0.0022, dLng: 0.0019, alt: 2385, spd: 46 },
    { dLat: 0.0049, dLng: 0.0041, alt: 2210, spd: 68 },
    { dLat: 0.0076, dLng: 0.0068, alt: 2045, spd: 79 },
    { dLat: 0.0104, dLng: 0.0094, alt: 1890, spd: 64 },
    { dLat: 0.0132, dLng: 0.0121, alt: 1765, spd: 41 },
    { dLat: 0.0155, dLng: 0.0144, alt: 1680, spd: 22 },
  ];

  const coordinates: GpsPoint[] = samples.map((s, idx) => ({
    latitude: Number((baseLat + s.dLat).toFixed(6)),
    longitude: Number((baseLng + s.dLng).toFixed(6)),
    altitude: s.alt,
    speed: s.spd,
    timestamp: startTime + Math.round((idx / (samples.length - 1)) * durationSec * 1000),
  }));

  let distKm = 0;
  for (let i = 1; i < coordinates.length; i++) {
    distKm += calculateDistanceKm(
      coordinates[i - 1].latitude,
      coordinates[i - 1].longitude,
      coordinates[i].latitude,
      coordinates[i].longitude
    );
  }
  distKm = Number(distKm.toFixed(2));

  return {
    startTime,
    endTime,
    distance_km: distKm,
    duration_seconds: durationSec,
    max_speed_kmh: 79,
    avg_speed_kmh: Number((distKm / (durationSec / 3600)).toFixed(1)),
    elevation_gain_m: 0,
    elevation_loss_m: 2510 - 1680,
    max_altitude_m: 2510,
    min_altitude_m: 1680,
    coordinates,
  };
}
