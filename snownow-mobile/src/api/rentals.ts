import { apiDelete, apiGet, apiPost, toQuery } from './client';

// Mòdul 4: Lloguer de material (snownow-backend/src/routes/rentalRoutes.ts)
// Els camps i rutes marcats com a SUPOSAT estan descrits a snownow-mobile/docs/suposicions-api.md

export type RentalCategory = 'skis' | 'snowboard' | 'boots' | 'helmet';

// Quina mida demana el backend per a cada categoria (rentalMeasurements del backend)
export const measurementFields = {
  skis: 'heightCm',
  snowboard: 'weightKg',
  boots: 'footLengthCm',
  helmet: 'headCircumferenceCm',
} as const satisfies Record<RentalCategory, string>;

export interface RentalItem {
  _id: string;
  resortId: string; // _id de MongoDB de l'estació
  name: string;
  category: RentalCategory;
  fit: { min: number; max: number }; // rang de la mida de measurementFields
  attributes: {
    brand?: string; // SUPOSAT: totes les peces
    model?: string; // SUPOSAT: totes les peces
    lengthCm?: number; // SUPOSAT: esquís i snowboard
    sizeEU?: number; // SUPOSAT: botes
    size?: string; // SUPOSAT: casc ("S", "M", "L")
    [key: string]: unknown;
  };
}

export interface Reservation {
  _id: string;
  skierId: string;
  measurement: number;
  startDate: string;
  endDate: string; // exclusiva: és el dia que es retorna el material
  status: 'confirmed' | 'cancelled';
  createdAt: string;
}

export interface ReservationResult {
  itemId: string;
  resortId: string;
  category: RentalCategory;
  reservation: Reservation;
  item?: RentalItem; // SUPOSAT: la peça assignada sencera
}

export interface NewReservation {
  resortId: string;
  skierId: string;
  category: RentalCategory;
  measurement: number;
  startDate: string; // AAAA-MM-DD
  endDate: string; // AAAA-MM-DD
}

export function getInventory(resortId: string, category?: RentalCategory) {
  return apiGet<RentalItem[]>(`/api/rentals/inventory${toQuery({ resortId, category, limit: 100 })}`);
}

export function createReservation(input: NewReservation) {
  const { measurement, ...rest } = input;
  return apiPost<ReservationResult>('/api/rentals/reservations', {
    ...rest,
    measurements: { [measurementFields[input.category]]: measurement },
  });
}

export function cancelReservation(reservationId: string) {
  return apiDelete<ReservationResult>(`/api/rentals/reservations/${encodeURIComponent(reservationId)}`);
}

// SUPOSAT: GET /api/rentals/reservations/skier/:skierId
export function getSkierReservations(skierId: string) {
  return apiGet<ReservationResult[]>(`/api/rentals/reservations/skier/${encodeURIComponent(skierId)}`);
}
