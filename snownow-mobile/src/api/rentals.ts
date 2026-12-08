import { apiDelete, apiGet, apiPost, toQuery } from './client';

// Mòdul 4: Lloguer de material (snownow-backend/src/routes/rentalRoutes.ts)
// Format comprovat amb el backend de la PR #6 de l'equip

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
    brand?: string; // totes les peces
    model?: string; // totes les peces
    lengthCm?: number; // esquís i snowboard
    sizeEU?: number; // botes
    size?: string; // casc ("S", "M", "L")
    [key: string]: unknown;
  };
}

export interface Reservation {
  _id: string;
  skierId: string;
  measurement: number;
  startDate: string;
  endDate: string; // exclusiva: primer dia que queda fora de la reserva
  status: 'confirmed' | 'cancelled';
  createdAt: string;
}

// Resposta de reservar, anul·lar i llistar reserves: la peça assignada ve "plana"
// (itemId, name, fit, attributes) al costat de la reserva
export interface ReservationResult {
  itemId: string;
  resortId: string;
  resortName?: string;
  category: RentalCategory;
  name: string;
  fit: RentalItem['fit'];
  attributes: RentalItem['attributes'];
  reservation: Reservation;
}

// La peça assignada en el mateix format que el catàleg, per reutilitzar les etiquetes
export function reservationItem(result: ReservationResult): RentalItem {
  return {
    _id: result.itemId,
    resortId: result.resortId,
    name: result.name,
    category: result.category,
    fit: result.fit,
    attributes: result.attributes,
  };
}

export interface NewReservation {
  resortId: string;
  skierId: string;
  category: RentalCategory;
  measurement: number;
  startDate: string; // AAAA-MM-DD
  endDate: string; // AAAA-MM-DD, exclusiva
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

// Totes les reserves de l'esquiador (també les anul·lades), de la més nova a la més antiga
export function getSkierReservations(skierId: string) {
  return apiGet<ReservationResult[]>(
    `/api/rentals/reservations/${encodeURIComponent(skierId)}${toQuery({ limit: 100 })}`
  );
}
