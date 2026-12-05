import { IResortLocation } from '../models/Resort.js';

export type ResortVisibility = 'good' | 'moderate' | 'poor';

interface ResortWithLocation {
  id: string;
  location?: IResortLocation;
}

interface ResortWithCoordinates extends ResortWithLocation {
  location: IResortLocation;
}

interface OpenMeteoResponse {
  current?: {
    visibility?: number;
  };
}

const CACHE_DURATION_MS = 10 * 60 * 1000;
const GOOD_VISIBILITY_METERS = 10_000;
const MODERATE_VISIBILITY_METERS = 4_000;
const visibilityCache = new Map<string, { value: ResortVisibility | null; expiresAt: number }>();

function visibilityCategory(meters: number): ResortVisibility {
  if (meters >= GOOD_VISIBILITY_METERS) return 'good';
  if (meters >= MODERATE_VISIBILITY_METERS) return 'moderate';
  return 'poor';
}

function isValidLocation(location: IResortLocation | undefined): location is IResortLocation {
  return (
    location?.type === 'Point' &&
    location.coordinates.length === 2 &&
    Number.isFinite(location.coordinates[0]) &&
    Number.isFinite(location.coordinates[1]) &&
    location.coordinates[0] >= -180 &&
    location.coordinates[0] <= 180 &&
    location.coordinates[1] >= -90 &&
    location.coordinates[1] <= 90
  );
}

export async function getCurrentResortVisibility(resorts: ResortWithLocation[]) {
  const now = Date.now();
  const result = new Map<string, ResortVisibility | null>();
  const uncached: ResortWithCoordinates[] = [];

  for (const resort of resorts) {
    const cached = visibilityCache.get(resort.id);
    if (cached && cached.expiresAt > now) {
      result.set(resort.id, cached.value);
    } else {
      const location = resort.location;
      if (isValidLocation(location)) {
        uncached.push({ ...resort, location });
      } else {
        result.set(resort.id, null);
      }
    }
  }

  if (uncached.length === 0) return result;

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set(
    'latitude',
    uncached.map((resort) => String(resort.location.coordinates[1])).join(',')
  );
  url.searchParams.set(
    'longitude',
    uncached.map((resort) => String(resort.location.coordinates[0])).join(',')
  );
  url.searchParams.set('current', 'visibility');

  const response = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) {
    throw new Error(`Open-Meteo ha respost amb l’estat HTTP ${response.status}.`);
  }

  const payload = (await response.json()) as OpenMeteoResponse | OpenMeteoResponse[];
  const observations = Array.isArray(payload) ? payload : [payload];
  if (observations.length !== uncached.length) {
    throw new Error('Open-Meteo no ha retornat una observació per a cada estació.');
  }

  const expiresAt = now + CACHE_DURATION_MS;
  observations.forEach((observation, index) => {
    const meters = observation.current?.visibility;
    const value = typeof meters === 'number' && Number.isFinite(meters) && meters >= 0
      ? visibilityCategory(meters)
      : null;
    const resortId = uncached[index].id;
    visibilityCache.set(resortId, { value, expiresAt });
    result.set(resortId, value);
  });

  return result;
}
