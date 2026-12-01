import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Resort } from '../models/Resort.js';
import { SlopeAndLift, liftTypes } from '../models/SlopeAndLift.js';
import type { LiftType, SlopeDifficulty } from '../models/SlopeAndLift.js';

dotenv.config();

/**
 * MÒDUL 1 · Importa pistes i remuntadors REALS d'OpenStreetMap (API Overpass) a `slopes_and_lifts`.
 *
 * - Les estacions han d'existir abans a la col·lecció `resorts` (es busquen pel nom).
 * - Es pot executar tantes vegades com calgui: cada element es desa pel seu `osmId`, així que
 *   actualitza el traçat i el nom però NO toca l'estat (`status`, cues...) que ja hi hagi.
 *
 * Ús: npm run seed:slopes                      (totes les estacions)
 *     npm run seed:slopes -- "Vall de Núria"    (només algunes)
 */

// Centre i radi (metres) de la zona esquiable de cada estació, per descarregar només el que toca.
const areas = [
  { name: 'La Molina', lat: 42.336, lon: 1.942, radius: 3500 },
  { name: 'Masella', lat: 42.353, lon: 1.905, radius: 3500 },
  { name: 'Baqueira Beret', lat: 42.7, lon: 0.95, radius: 7000 },
  { name: 'Grandvalira', lat: 42.56, lon: 1.68, radius: 8000 },
  { name: 'Vall de Núria', lat: 42.395, lon: 2.152, radius: 2500 },
];

const overpassServers = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

// Dificultat OSM (escala europea) -> colors de pista de l'app
const difficultyMap: Record<string, SlopeDifficulty> = {
  novice: 'green',
  easy: 'blue',
  intermediate: 'red',
  advanced: 'black',
  expert: 'black',
};

// Capacitat aproximada (persones/hora) si OSM no la indica
const defaultCapacity: Record<LiftType, number> = {
  gondola: 2400, cable_car: 1000, chair_lift: 2200, mixed_lift: 2400, drag_lift: 900,
  't-bar': 900, 'j-bar': 800, platter: 800, rope_tow: 500, magic_carpet: 600,
};

const liftLabel: Record<LiftType, string> = {
  gondola: 'Telecabina', cable_car: 'Telefèric', chair_lift: 'Telecadira', mixed_lift: 'Telemix',
  drag_lift: 'Teleesquí', 't-bar': 'Teleesquí', 'j-bar': 'Teleesquí', platter: 'Teleesquí',
  rope_tow: 'Telecorda', magic_carpet: 'Cinta',
};

interface OsmWay {
  type: 'way';
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

type Coord = [number, number];

// "Baqueira-Beret", "baqueira beret" i "Baqueira Beret" es consideren el mateix nom
const normalize = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function distanceMeters(a: Coord, b: Coord): number {
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

function lineLength(coords: Coord[]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += distanceMeters(coords[i - 1], coords[i]);
  return Math.round(total);
}

// Treu punts repetits seguits (MongoDB no els vol a l'índex 2dsphere)
function cleanCoords(way: OsmWay): Coord[] {
  const coords: Coord[] = [];
  for (const p of way.geometry ?? []) {
    const c: Coord = [Number(p.lon.toFixed(6)), Number(p.lat.toFixed(6))];
    const last = coords.at(-1);
    if (!last || last[0] !== c[0] || last[1] !== c[1]) coords.push(c);
  }
  return coords;
}

async function downloadArea(area: (typeof areas)[number]): Promise<OsmWay[]> {
  const around = `(around:${area.radius},${area.lat},${area.lon})`;
  const query = `[out:json][timeout:60];
    (
      way["piste:type"="downhill"]${around};
      way["aerialway"~"^(${liftTypes.join('|')})$"]${around};
    );
    out geom;`;

  // Cada servidor té 90 s per respondre. Si cap respon, es torna a provar fins a 3 rondes,
  // esperant una mica més cada cop (els servidors públics limiten les peticions seguides).
  let lastError: unknown;
  for (let round = 1; round <= 3; round++) {
    for (const server of overpassServers) {
      try {
        const response = await fetch(server, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'SnowNow (projecte academic SGBD)',
          },
          body: 'data=' + encodeURIComponent(query),
          signal: AbortSignal.timeout(90_000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = (await response.json()) as { elements: OsmWay[] };
        return json.elements.filter((e) => e.type === 'way');
      } catch (error) {
        lastError = error;
        const reason = error instanceof Error && error.name === 'TimeoutError' ? 'no respon' : error instanceof Error ? error.message : 'error';
        console.warn(`  ⚠️  ${new URL(server).host}: ${reason}`);
      }
    }
    if (round < 3) {
      console.warn(`  ⏳ Cap servidor ha respost. Torno a provar d'aquí a ${round * 15} s...`);
      await sleep(round * 15_000);
    }
  }
  throw lastError;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Target = (typeof areas)[number] & { resortId: string };

// Converteix els elements d'OSM en operacions d'escriptura per a MongoDB
function buildOperations(ways: OsmWay[], target: Target, allTargets: Target[]) {
  const stats = { slopes: 0, lifts: 0, skipped: 0, otherResort: 0 };
  const operations = [];

  for (const way of ways) {
    const tags = way.tags ?? {};
    const coords = cleanCoords(way);
    if (coords.length < 2) continue;

    // Algunes zones es toquen (La Molina i Masella comparteixen domini): cada element
    // es queda a l'estació amb el centre més proper i les altres se'l salten.
    const middle = coords[Math.floor(coords.length / 2)];
    const nearest = allTargets.reduce((a, b) =>
      distanceMeters(middle, [a.lon, a.lat]) <= distanceMeters(middle, [b.lon, b.lat]) ? a : b
    );
    if (nearest.resortId !== target.resortId) {
      stats.otherResort++;
      continue;
    }

    const base = {
      resortId: target.resortId,
      geometry: { type: 'LineString' as const, coordinates: coords },
      lengthMeters: lineLength(coords),
    };

    if (tags['piste:type'] === 'downhill') {
      const difficulty = difficultyMap[tags['piste:difficulty'] ?? ''];
      // Fora pista, zones (area=yes) i pistes sense dificultat no les fem servir
      if (!difficulty || tags.area === 'yes') {
        stats.skipped++;
        continue;
      }
      stats.slopes++;
      operations.push({
        updateOne: {
          filter: { osmId: way.id },
          update: {
            $set: { ...base, type: 'slope', difficulty, name: tags['piste:name'] || tags.name || tags.ref || `Pista ${way.id}` },
            $setOnInsert: { status: 'open', occupancy: 0, skiersCount: 0 },
          },
          upsert: true,
        },
      });
    } else {
      const liftType = tags.aerialway as LiftType;
      const capacity = Number.parseInt(tags['aerialway:capacity'] ?? '', 10);
      stats.lifts++;
      operations.push({
        updateOne: {
          filter: { osmId: way.id },
          update: {
            $set: {
              ...base,
              type: 'lift',
              liftType,
              name: tags.name || (tags.ref ? `${liftLabel[liftType]} ${tags.ref}` : liftLabel[liftType]),
              capacityPerHour: Number.isFinite(capacity) && capacity > 0 ? capacity : defaultCapacity[liftType],
            },
            $setOnInsert: { status: 'open', waitMinutes: 0, queueLength: 0 },
          },
          upsert: true,
        },
      });
    }
  }
  return { operations, stats };
}

async function seedSlopes() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('Cal configurar MONGO_URI.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });

  // Crea la col·lecció i els índexs (2dsphere, resortId+type, osmId) si encara no hi són
  await SlopeAndLift.createCollection().catch(() => undefined);
  await SlopeAndLift.createIndexes();

  // Busca l'_id de cada estació pel nom (sense distingir majúscules ni accents)
  const resorts = await Resort.find({}, { name: 1 }).lean();
  const resortIdByName = new Map(resorts.map((r) => [normalize(r.name), r._id.toString()]));

  const allTargets: Target[] = areas.flatMap((area) => {
    const resortId = resortIdByName.get(normalize(area.name));
    if (!resortId) {
      console.warn(`⚠️  "${area.name}" no és a la col·lecció resorts: se salta.`);
      return [];
    }
    return [{ ...area, resortId }];
  });
  if (allTargets.length === 0) throw new Error('No hi ha cap de les estacions a la base de dades.');

  // Opcional: importar només algunes estacions → npm run seed:slopes -- "Vall de Núria" Masella
  const onlyNames = process.argv.slice(2).map(normalize);
  const targets = onlyNames.length ? allTargets.filter((t) => onlyNames.includes(normalize(t.name))) : allTargets;
  if (targets.length === 0) throw new Error(`Cap estació coincideix amb: ${process.argv.slice(2).join(', ')}`);

  // Cada estació es descarrega i es desa de seguida: si una falla, les altres ja queden guardades.
  const failed: string[] = [];
  for (const [i, target] of targets.entries()) {
    if (i > 0) await sleep(5_000); // respecte als servidors públics d'OpenStreetMap
    console.log(`⬇️  ${target.name}: descarregant d'OpenStreetMap...`);
    try {
      const ways = await downloadArea(target);
      const { operations, stats } = buildOperations(ways, target, allTargets);
      const result = operations.length
        ? await SlopeAndLift.bulkWrite(operations, { ordered: false })
        : { upsertedCount: 0, modifiedCount: 0 };
      console.log(
        `   ✅ ${stats.slopes} pistes i ${stats.lifts} remuntadors ` +
          `(${result.upsertedCount} nous, ${result.modifiedCount} actualitzats; ` +
          `${stats.skipped} descartats sense dificultat o fora pista)`
      );
    } catch (error) {
      failed.push(target.name);
      console.error(`   ❌ No s'ha pogut importar: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (failed.length) {
    console.log(`\n⚠️  Han fallat: ${failed.join(', ')}. Torna-ho a provar només amb aquestes:`);
    console.log(`   npm run seed:slopes -- ${failed.map((n) => `"${n}"`).join(' ')}`);
    process.exitCode = 1;
  } else {
    console.log('\n✅ Importació acabada');
  }
}

seedSlopes()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error('❌ Error important les pistes:', message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
