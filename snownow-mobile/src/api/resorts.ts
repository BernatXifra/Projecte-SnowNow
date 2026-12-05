import { apiGet, apiGetPage, toQuery } from './client';

// Mòdul 2: Cercador d'estacions (snownow-backend/src/routes/resortRoutes.ts)

export type SlopeColor = 'green' | 'blue' | 'red' | 'black';
export type SnowType = 'powder' | 'packed' | 'spring' | 'artificial';
export type Visibility = 'good' | 'moderate' | 'poor';

export interface Resort {
  _id: string;
  name: string;
  country: string;
  region: string;
  description: string;
  skiAreaKm: number;
  altitudeMeters: { base: number; summit: number };
  services: string[];
  slopes: Record<SlopeColor, number>;
  snowType?: SnowType;
  visibility?: Visibility | null;
}

export interface ResortSearchParams {
  q?: string;
  minSkiAreaKm?: number;
  difficulty?: SlopeColor;
  page?: number;
  limit?: number;
}

export function searchResorts(params: ResortSearchParams = {}) {
  return apiGetPage<Resort[]>(`/api/resorts/search${toQuery({ ...params })}`);
}

export function getResort(id: string) {
  return apiGet<Resort>(`/api/resorts/${encodeURIComponent(id)}`);
}

export function compareResorts(ids: string[]) {
  return apiGet<Resort[]>(`/api/resorts/compare${toQuery({ ids: ids.join(',') })}`);
}
