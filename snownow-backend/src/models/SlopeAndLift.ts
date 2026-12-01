import mongoose, { Schema } from 'mongoose';

/**
 * MÒDUL 1 · Estat de pistes i remuntadors en temps real
 *
 * Pistes i remuntadors viuen a la mateixa col·lecció (`slopes_and_lifts`) i es distingeixen
 * pel camp `type`. És un exemple de col·lecció polimòrfica: cada tipus té camps propis
 * (`difficulty` només a les pistes, `waitMinutes` només als remuntadors) sense columnes buides.
 *
 * Els camps `type`, `status`, `difficulty`, `waitMinutes` i `resortId` segueixen el contracte
 * de l'app mòbil (snownow-mobile/docs/suposicions-api.md, punt 10). La resta són extra per al
 * mapa i el simulador: l'app els ignora.
 */

export const slopeDifficulties = ['green', 'blue', 'red', 'black'] as const;
export const liftTypes = [
  'gondola', 'cable_car', 'chair_lift', 'mixed_lift', 'drag_lift',
  't-bar', 'j-bar', 'platter', 'rope_tow', 'magic_carpet',
] as const;

export type SlopeDifficulty = (typeof slopeDifficulties)[number];
export type LiftType = (typeof liftTypes)[number];
export type SlopeOrLiftType = 'slope' | 'lift';
export type SlopeStatus = 'open' | 'closed';

export interface LineString {
  type: 'LineString';
  coordinates: [number, number][]; // [longitud, latitud]
}

export interface ISlopeAndLift {
  resortId: string; // _id de MongoDB de l'estació (col·lecció resorts), en text
  type: SlopeOrLiftType;
  name: string;
  status: SlopeStatus;

  // Només pistes
  difficulty?: SlopeDifficulty;
  occupancy?: number; // 0 (buida) a 1 (plena), la calcula el simulador
  skiersCount?: number;

  // Només remuntadors
  waitMinutes?: number;
  queueLength?: number; // persones a la cua
  liftType?: LiftType;
  capacityPerHour?: number;

  // Comuns: dades geogràfiques i d'origen
  geometry: LineString; // pistes: de dalt a baix · remuntadors: de baix a dalt
  lengthMeters: number;
  osmId?: number; // identificador a OpenStreetMap (per poder tornar a importar sense duplicar)

  createdAt: Date;
  updatedAt: Date;
}

const LineStringSchema = new Schema<LineString>(
  {
    type: { type: String, enum: ['LineString'], required: true, default: 'LineString' },
    coordinates: {
      type: [[Number]],
      required: true,
      validate: {
        validator(coords: number[][]) {
          if (coords.length < 2) return false;
          const valid = coords.every(
            (c) => c.length === 2 && c[0] >= -180 && c[0] <= 180 && c[1] >= -90 && c[1] <= 90
          );
          // MongoDB rebutja (a l'índex 2dsphere) línies on tots els punts són el mateix
          const distinct = new Set(coords.map((c) => c.join(','))).size >= 2;
          return valid && distinct;
        },
        message: 'El traçat ha de tenir com a mínim 2 punts diferents en format [longitud, latitud]',
      },
    },
  },
  { _id: false }
);

const SlopeAndLiftSchema = new Schema<ISlopeAndLift>(
  {
    resortId: { type: String, required: true, trim: true, lowercase: true, match: /^[0-9a-f]{24}$/ },
    type: { type: String, enum: ['slope', 'lift'], required: true },
    name: { type: String, required: true, trim: true },
    status: { type: String, enum: ['open', 'closed'], required: true, default: 'open' },

    difficulty: { type: String, enum: slopeDifficulties },
    occupancy: { type: Number, min: 0, max: 1 },
    skiersCount: { type: Number, min: 0 },

    waitMinutes: { type: Number, min: 0 },
    queueLength: { type: Number, min: 0 },
    liftType: { type: String, enum: liftTypes },
    capacityPerHour: { type: Number, min: 0 },

    geometry: { type: LineStringSchema, required: true },
    lengthMeters: { type: Number, required: true, min: 0 },
    osmId: { type: Number },
  },
  {
    timestamps: true,
    collection: 'slopes_and_lifts',
  }
);

// Cada tipus porta els seus camps: una pista ha de tenir dificultat i un remuntador, espera.
// Així el document queda net (sense camps d'un altre tipus) i l'app sempre rep el que espera.
SlopeAndLiftSchema.pre('validate', function () {
  if (this.type === 'slope') {
    if (!this.difficulty) this.invalidate('difficulty', 'Una pista ha de tenir dificultat');
    this.set({ waitMinutes: undefined, queueLength: undefined, liftType: undefined, capacityPerHour: undefined });
    if (this.occupancy === undefined) this.occupancy = 0;
    if (this.skiersCount === undefined) this.skiersCount = 0;
  } else {
    this.set({ difficulty: undefined, occupancy: undefined, skiersCount: undefined });
    if (this.waitMinutes === undefined) this.waitMinutes = 0;
    if (this.queueLength === undefined) this.queueLength = 0;
  }
});

// ÍNDEXS
// 1. Geoespacial sobre el traçat: permet $geoIntersects amb les trajectòries dels esquiadors
//    (mòdul 3) per saber quanta gent hi ha a cada pista, i $near per trobar la pista més propera.
SlopeAndLiftSchema.index({ geometry: '2dsphere' });

// 2. La consulta principal de l'app: totes les pistes i remuntadors d'una estació.
SlopeAndLiftSchema.index({ resortId: 1, type: 1, name: 1 });

// 3. Evita duplicats en tornar a executar la importació d'OpenStreetMap.
SlopeAndLiftSchema.index(
  { osmId: 1 },
  { unique: true, partialFilterExpression: { osmId: { $exists: true } } }
);

export const SlopeAndLift = mongoose.model<ISlopeAndLift>('SlopeAndLift', SlopeAndLiftSchema);