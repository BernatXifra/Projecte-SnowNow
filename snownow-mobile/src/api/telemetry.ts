import { apiGet } from './client';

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

// Resum històric d'un esquiador (agregació a GET /api/skier-sessions/stats/:skierId).
// Si l'esquiador encara no té sessions, el backend respon 404.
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

export function getSkierStats(skierId: string) {
  return apiGet<SkierStats>(`/api/skier-sessions/stats/${encodeURIComponent(skierId)}`);
}

// Sessions que han començat a prop d'un punt: consulta geoespacial $near amb l'índex 2dsphere
// (GET /api/skier-sessions/nearby). Les coordenades són GeoJSON: [longitud, latitud].
export interface NearbySession {
  _id: string;
  skierId: string;
  skierName: string;
  resortName: string;
  startLocation: { type: 'Point'; coordinates: [number, number] };
  topSpeedKmh: number;
  totalDistanceMeters: number;
  date: string;
}

export function getNearbySessions(lng: number, lat: number, maxDistanceMeters: number) {
  return apiGet<NearbySession[]>(
    `/api/skier-sessions/nearby?lng=${lng}&lat=${lat}&maxDistance=${maxDistanceMeters}`
  );
}

export function getLeaderboard(metric: LeaderboardMetric, limit = 20) {
  return apiGet<LeaderboardEntry[]>(
    `/api/skier-sessions/leaderboard?metric=${metric}&limit=${limit}`
  );
}
