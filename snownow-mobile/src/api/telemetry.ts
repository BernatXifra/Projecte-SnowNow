import { apiGet, apiPost, toQuery } from './client';
import type { CompletedGpsRoute } from '../utils/gpsTracker';

// Mòdul 3: Telemetria GPS i rànquing (snownow-backend/src/routes/skierSessionRoutes.ts)

export type LeaderboardMetric = 'speed' | 'distance' | 'vertical';

export interface LeaderboardEntry {
  rank: number;
  skierId: string;
  skierName: string;
  resortName: string;
  maxSpeedKmh: number;
  totalDistanceKm: number;
  totalVerticalDropMeters: number;
  sessionsCount: number;
  lastSession: string;
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

export interface GeoLineString {
  type: 'LineString';
  coordinates: [number, number][]; // [[lng, lat], ...]
}

export interface TrackPoint {
  location: GeoPoint;
  timestamp: string;
  altitudeMeters?: number;
  speedKmh?: number;
}

export interface SkierSession {
  _id: string;
  skierId: string;
  skierName: string;
  resortId: string;
  resortName: string;
  date: string;
  startTime: string;
  endTime?: string;
  durationSeconds: number;
  totalDistanceMeters: number;
  topSpeedKmh: number;
  avgSpeedKmh: number;
  verticalDropMeters: number;
  startLocation: GeoPoint;
  trajectory: GeoLineString;
  trackPoints?: TrackPoint[];
  status: 'active' | 'completed';
}

export interface SkierStats {
  skierId: string;
  skierName: string;
  totalSessions: number;
  overallMaxSpeedKmh: number;
  totalDistanceKm: number;
  totalVerticalDropMeters: number;
  totalHours: number;
  resortsVisited: string[];
}

export interface NewSkierSessionPayload {
  skierId: string;
  skierName: string;
  resortId: string;
  resortName: string;
  date: string;
  startTime: string;
  endTime: string;
  durationSeconds: number;
  totalDistanceMeters: number;
  topSpeedKmh: number;
  avgSpeedKmh: number;
  verticalDropMeters: number;
  startLocation: GeoPoint;
  trajectory: GeoLineString;
  trackPoints: TrackPoint[];
  status: 'completed';
}

export function buildSessionPayload(
  route: CompletedGpsRoute,
  skier: { skierId: string; name: string },
  resort: { _id: string; name: string }
): NewSkierSessionPayload {
  const coords = route.coordinates;
  const lineCoords: [number, number][] = coords.map((p) => [p.longitude, p.latitude]);

  // MongoDB 2dsphere requereix almenys 2 vèrtexs en un LineString
  if (lineCoords.length === 1) {
    lineCoords.push([lineCoords[0][0] + 0.00001, lineCoords[0][1] + 0.00001]);
  }

  const verticalDrop =
    route.elevation_loss_m > 0
      ? route.elevation_loss_m
      : route.elevation_gain_m > 0
        ? route.elevation_gain_m
        : 0;

  return {
    skierId: skier.skierId,
    skierName: skier.name,
    resortId: resort._id,
    resortName: resort.name,
    date: new Date(route.endTime).toISOString(),
    startTime: new Date(route.startTime).toISOString(),
    endTime: new Date(route.endTime).toISOString(),
    durationSeconds: route.duration_seconds,
    totalDistanceMeters: Math.round(route.distance_km * 1000),
    topSpeedKmh: route.max_speed_kmh,
    avgSpeedKmh: route.avg_speed_kmh,
    verticalDropMeters: verticalDrop,
    startLocation: {
      type: 'Point',
      coordinates: lineCoords[0],
    },
    trajectory: {
      type: 'LineString',
      coordinates: lineCoords,
    },
    trackPoints: coords.map((p) => ({
      location: { type: 'Point', coordinates: [p.longitude, p.latitude] },
      timestamp: new Date(p.timestamp).toISOString(),
      ...(p.altitude !== null && p.altitude !== undefined ? { altitudeMeters: p.altitude } : {}),
      ...(p.speed !== null && p.speed !== undefined ? { speedKmh: Math.max(0, p.speed) } : {}),
    })),
    status: 'completed',
  };
}

export function getLeaderboard(params: {
  metric: LeaderboardMetric;
  resortId?: string;
  date?: string;
  limit?: number;
}) {
  return apiGet<LeaderboardEntry[]>(
    `/api/skier-sessions/leaderboard${toQuery({
      metric: params.metric,
      resortId: params.resortId,
      date: params.date,
      limit: params.limit ?? 20,
    })}`
  );
}

export function createSkierSession(payload: NewSkierSessionPayload) {
  return apiPost<SkierSession>('/api/skier-sessions', payload);
}

export function getSkierSessions(params: { skierId?: string; resortId?: string; limit?: number } = {}) {
  return apiGet<SkierSession[]>(
    `/api/skier-sessions${toQuery({
      skierId: params.skierId,
      resortId: params.resortId,
      limit: params.limit ?? 20,
    })}`
  );
}

export function getSessionById(id: string) {
  return apiGet<SkierSession>(`/api/skier-sessions/${encodeURIComponent(id)}`);
}

export function getSkierStats(skierId: string) {
  return apiGet<SkierStats>(`/api/skier-sessions/stats/${encodeURIComponent(skierId)}`);
}

export function getNearbySessions(lng: number, lat: number, maxDistance = 5000) {
  return apiGet<SkierSession[]>(
    `/api/skier-sessions/nearby${toQuery({ lng, lat, maxDistance })}`
  );
}
