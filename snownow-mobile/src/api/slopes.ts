import { API_URL, apiGet, toQuery } from './client';
import { SlopeColor } from './resorts';

// Mòdul 1: Estat de pistes i remuntadors en temps real (col·lecció slopes_and_lifts).
// Encara no existeix al backend: tot aquest contracte és SUPOSAT i està descrit a
// snownow-mobile/docs/suposicions-api.md (mòdul 1).

export type SlopeStatus = 'open' | 'closed';

interface BaseItem {
  _id: string;
  resortId: string;
  name: string;
  status: SlopeStatus;
  updatedAt: string;
}

export interface Slope extends BaseItem {
  type: 'slope';
  difficulty: SlopeColor;
}

export interface Lift extends BaseItem {
  type: 'lift';
  waitMinutes: number; // temps d'espera a la cua
}

export type SlopeOrLift = Slope | Lift;

// Estat inicial de totes les pistes i remuntadors d'una estació
export function getSlopes(resortId: string) {
  return apiGet<SlopeOrLift[]>(`/api/slopes${toQuery({ resortId })}`);
}

// Resum d'una estació calculat amb una agregació ($facet) a GET /api/slopes/summary
export interface SlopesSummary {
  resortId: string;
  slopes: {
    total: number;
    open: number;
    percentOpen: number;
    byDifficulty: Record<SlopeColor, { total: number; open: number }>;
  };
  lifts: { total: number; open: number; avgWaitMinutes: number; maxWaitMinutes: number };
}

export function getSlopesSummary(resortId: string) {
  return apiGet<SlopesSummary>(`/api/slopes/summary${toQuery({ resortId })}`);
}

// Adreça del WebSocket: la mateixa del backend canviant http→ws
export function slopesSocketUrl() {
  return `${API_URL.replace(/^http/, 'ws')}/ws/slopes`;
}

// Missatge que envia el backend (via Change Streams) quan canvia una pista o remuntador
export function parseSlopeMessage(raw: unknown): SlopeOrLift | null {
  if (typeof raw !== 'string') return null;
  try {
    const message = JSON.parse(raw) as { type?: string; data?: SlopeOrLift };
    return message.type === 'slope.updated' && message.data?._id ? message.data : null;
  } catch {
    return null;
  }
}
