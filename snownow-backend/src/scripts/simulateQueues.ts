import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Resort } from '../models/Resort.js';
import { SlopeAndLift } from '../models/SlopeAndLift.js';

dotenv.config();

/**
 * MÒDUL 1 · Simulador de cues i ocupació de pistes
 *
 * No hi ha dades públiques de cues ni de gent a les pistes, així que les simulem de manera
 * creïble: un rellotge accelerat (per defecte 1 minut simulat cada 5 s reals) amb hores punta
 * a les 10:30 i a les 14:00. Cada pas escriu a MongoDB només el que ha canviat, i cada escriptura
 * dispara el Change Stream → el WebSocket → l'app i el mapa es mouen sols.
 *
 * Respecta l'operari: les pistes i remuntadors TANCATS no es toquen (i queden a 0).
 *
 * Ús:
 *   npm run simulate:queues                       totes les estacions
 *   npm run simulate:queues -- "La Molina"        només una (recomanat per a la demo)
 *   npm run simulate:queues -- --reset            posa totes les cues i ocupacions a 0 i surt
 * Opcions: --start 10:00 (hora simulada inicial) · --interval 5 (segons reals per pas)
 *
 * Controls amb el teclat mentre funciona (per a la demo):
 *   +  més ràpid   ·   -  més lent   ·   espai  pausa/continua
 *   p  salta a l'hora punta del matí (10:25)   ·   t  hora punta de la tarda (13:55)
 *   0  buida totes les cues   ·   q o Ctrl+C  surt
 */

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const resetOnly = args.includes('--reset');
const SPEEDS = [1, 2, 3, 5, 10]; // segons reals per minut simulat
let intervalSeconds = Math.max(1, Number(flag('interval') ?? 5));
const [startH, startM] = (flag('start') ?? '10:00').split(':').map(Number);
const resortNames = args.filter((a, i) => !a.startsWith('--') && !['--interval', '--start'].includes(args[i - 1] ?? ''));

const DAY_START = 9 * 60;
const DAY_END = 17 * 60;
const MAX_WAIT = 30; // minuts: a partir d'aquí la gent canvia de remuntador
const SKIERS_PER_KM_FULL = 90; // persones per km de pista = pista plena
const DESCENT_METERS_PER_MIN = 350;

type Coord = [number, number];
interface Lift {
  _id: string;
  resortId: string;
  name: string;
  capPerMin: number;
  popularity: number;
  queue: number;
  wait: number;
  open: boolean;
  bottom: Coord;
  top: Coord;
}
interface Slope {
  _id: string;
  resortId: string;
  lengthMeters: number;
  liftId?: string;
  skiers: number;
  occupancy: number;
  open: boolean;
  start: Coord;
}

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function distanceMeters(a: Coord, b: Coord) {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h =
    Math.sin(rad(b[1] - a[1]) / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

// Número "aleatori" però sempre igual per al mateix remuntador (el fa més o menys popular)
function stableRandom(text: string) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

// Corba de gent durant el dia: punta a les 10:30 i a les 14:00, baixada al migdia i al final
function demand(minuteOfDay: number) {
  const h = minuteOfDay / 60;
  const bump = (center: number, width: number, height: number) => height * Math.exp(-((h - center) ** 2) / (2 * width ** 2));
  return Math.max(0, 0.2 + bump(10.5, 0.6, 1.05) + bump(14, 0.6, 0.95) - (h > 16.3 ? 0.3 : 0));
}

const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

async function resolveResortIds(): Promise<string[] | undefined> {
  if (resortNames.length === 0) return undefined; // totes
  const resorts = await Resort.find({}, { name: 1 }).lean();
  const ids = resortNames.map((name) => {
    const found = resorts.find((r) => normalize(r.name) === normalize(name));
    if (!found) throw new Error(`No trobo l'estació "${name}". Estacions: ${resorts.map((r) => r.name).join(', ')}`);
    return found._id.toString();
  });
  return ids;
}

async function reset(filter: Record<string, unknown>) {
  const lifts = await SlopeAndLift.updateMany({ ...filter, type: 'lift' }, { $set: { waitMinutes: 0, queueLength: 0 } });
  const slopes = await SlopeAndLift.updateMany({ ...filter, type: 'slope' }, { $set: { occupancy: 0, skiersCount: 0 } });
  console.log(`🧹 Cues i ocupacions a 0 (${lifts.modifiedCount} remuntadors, ${slopes.modifiedCount} pistes).`);
}

async function simulate() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('Cal configurar MONGO_URI.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });

  const resortIds = await resolveResortIds();
  const filter: Record<string, unknown> = resortIds ? { resortId: { $in: resortIds } } : {};
  if (resetOnly) return reset(filter);

  // Carrega les dades estàtiques (traçats, capacitats) una sola vegada
  const docs = await SlopeAndLift.find(filter)
    .select('resortId type name status capacityPerHour queueLength waitMinutes lengthMeters geometry skiersCount occupancy')
    .lean();
  const lifts: Lift[] = [];
  const slopes: Slope[] = [];
  for (const d of docs) {
    const coords = d.geometry.coordinates as Coord[];
    if (d.type === 'lift') {
      const id = String(d._id);
      lifts.push({
        _id: id,
        resortId: d.resortId,
        name: d.name,
        capPerMin: (d.capacityPerHour || 1200) / 60,
        popularity: 0.55 + stableRandom(id) * 0.65, // entre 0,55 i 1,2: els més populars fan cua a les hores punta
        queue: d.queueLength ?? 0,
        wait: d.waitMinutes ?? 0,
        open: d.status === 'open',
        bottom: coords[0],
        top: coords[coords.length - 1],
      });
    } else {
      slopes.push({
        _id: String(d._id),
        resortId: d.resortId,
        lengthMeters: d.lengthMeters,
        skiers: d.skiersCount ?? 0,
        occupancy: d.occupancy ?? 0,
        open: d.status === 'open',
        start: coords[0],
      });
    }
  }
  if (lifts.length === 0) throw new Error('No hi ha remuntadors. Has executat npm run seed:slopes?');

  // Cada pista "neix" al cim del remuntador més proper al seu punt inicial (màx. 500 m)
  for (const slope of slopes) {
    let best: Lift | undefined;
    let bestDistance = 500;
    for (const lift of lifts) {
      if (lift.resortId !== slope.resortId) continue;
      const d = distanceMeters(slope.start, lift.top);
      if (d < bestDistance) {
        bestDistance = d;
        best = lift;
      }
    }
    slope.liftId = best?._id;
  }

  let minute = Number.isFinite(startH) ? startH * 60 + (startM || 0) : 10 * 60;
  console.log(`🎿 Simulant ${lifts.length} remuntadors i ${slopes.length} pistes · 1 minut simulat cada ${intervalSeconds} s`);
  console.log('   Tecles:  + més ràpid · - més lent · espai pausa · p punta matí · t punta tarda · 0 buida cues · q surt\n');

  let running = false;
  const tick = async () => {
    if (running) return; // si MongoDB va lent, no encavalquem passos
    running = true;
    try {
      // 1. Llegeix l'estat actual: si l'operari ha obert o tancat alguna cosa, ho respectem
      const statuses = await SlopeAndLift.find(filter).select('status').lean();
      const isOpen = new Map(statuses.map((s) => [String(s._id), s.status === 'open']));
      for (const item of [...lifts, ...slopes]) item.open = isOpen.get(item._id) ?? item.open;

      // 2. Cues dels remuntadors
      const dem = demand(minute);
      const flow = new Map<string, number>(); // persones/minut que arriben a dalt
      const ops: { updateOne: { filter: Record<string, unknown>; update: Record<string, unknown> } }[] = [];

      for (const lift of lifts) {
        let queue = 0;
        let wait = 0;
        if (lift.open) {
          const arrivals = lift.capPerMin * dem * lift.popularity * (0.85 + Math.random() * 0.3);
          queue = Math.max(arrivals * 1.5, lift.queue + arrivals - lift.capPerMin);
          queue = Math.min(queue, lift.capPerMin * MAX_WAIT);
          wait = Math.round(queue / lift.capPerMin);
          flow.set(lift._id, Math.min(lift.capPerMin, arrivals + lift.queue));
        }
        const queueRounded = Math.round(queue);
        if (wait !== lift.wait || Math.abs(queueRounded - lift.queue) >= 10 || (!lift.open && lift.queue !== 0)) {
          ops.push({
            updateOne: {
              filter: { _id: lift._id, status: lift.open ? 'open' : 'closed' },
              update: { $set: { waitMinutes: wait, queueLength: queueRounded } },
            },
          });
        }
        lift.queue = queueRounded;
        lift.wait = wait;
      }

      // 3. Gent a les pistes: la que puja pel remuntador es reparteix entre les pistes que en surten
      const exits = new Map<string, number>();
      for (const s of slopes) if (s.open && s.liftId) exits.set(s.liftId, (exits.get(s.liftId) ?? 0) + 1);
      const flows = [...flow.values()];
      const avgFlow = flows.length ? flows.reduce((a, b) => a + b, 0) / flows.length : 0;

      for (const slope of slopes) {
        let skiers = 0;
        let occupancy = 0;
        if (slope.open) {
          const perMinute = slope.liftId ? (flow.get(slope.liftId) ?? 0) / (exits.get(slope.liftId) ?? 1) : avgFlow * 0.4;
          skiers = Math.round(perMinute * (slope.lengthMeters / DESCENT_METERS_PER_MIN));
          const km = Math.max(0.2, slope.lengthMeters / 1000);
          occupancy = Math.round(Math.min(1, skiers / km / SKIERS_PER_KM_FULL) * 20) / 20; // en passos de 5 %
        }
        if (occupancy !== slope.occupancy || (!slope.open && slope.skiers !== 0)) {
          ops.push({
            updateOne: {
              filter: { _id: slope._id, status: slope.open ? 'open' : 'closed' },
              update: { $set: { skiersCount: skiers, occupancy } },
            },
          });
        }
        slope.skiers = skiers;
        slope.occupancy = occupancy;
      }

      // 4. Una sola escriptura amb tots els canvis (bulkWrite)
      if (ops.length) await SlopeAndLift.bulkWrite(ops, { ordered: false });

      const open = lifts.filter((l) => l.open);
      const avg = open.length ? Math.round(open.reduce((a, l) => a + l.wait, 0) / open.length) : 0;
      const worst = open.reduce<Lift | undefined>((a, l) => (!a || l.wait > a.wait ? l : a), undefined);
      console.log(
        `🕒 ${fmt(minute)} · espera mitjana ${avg} min · màxima ${worst?.wait ?? 0} min (${worst?.name ?? '-'}) · ${ops.length} canvis`
      );
    } catch (error) {
      console.error('⚠️  Error en un pas de la simulació:', error instanceof Error ? error.message : error);
    } finally {
      minute = minute + 1 > DAY_END ? DAY_START : minute + 1;
      running = false;
    }
  };

  // Bucle: un pas cada `intervalSeconds` (es pot canviar en calent amb + i -)
  let paused = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    timer = setTimeout(async () => {
      if (!paused) await tick();
      schedule();
    }, intervalSeconds * 1000);
  };
  await tick();
  schedule();

  await new Promise<void>((resolve) => {
    const stop = () => {
      if (timer) clearTimeout(timer);
      if (process.stdin.isTTY) process.stdin.setRawMode(false);
      process.stdin.pause();
      console.log('\n⏹️  Simulació aturada. (Per posar les cues a 0: npm run simulate:queues -- "Estació" --reset)');
      resolve();
    };
    process.once('SIGINT', stop);

    // Controls de teclat (només si és una terminal interactiva)
    if (!process.stdin.isTTY) return;
    process.stdin.setRawMode(true);
    process.stdin.setEncoding('utf8');
    process.stdin.resume();
    process.stdin.on('data', async (key: string) => {
      if (key === '\u0003' || key === 'q') return stop(); // Ctrl+C o q
      if (key === '+' || key === '-') {
        const i = SPEEDS.findIndex((s) => s >= intervalSeconds);
        const next = key === '+' ? Math.max(0, i - 1) : Math.min(SPEEDS.length - 1, i + 1);
        intervalSeconds = SPEEDS[next];
        console.log(`⏩ Velocitat: 1 minut simulat cada ${intervalSeconds} s`);
      } else if (key === ' ') {
        paused = !paused;
        console.log(paused ? '⏸️  En pausa (espai per continuar)' : '▶️  Continua');
      } else if (key === 'p' || key === 't') {
        minute = key === 'p' ? 10 * 60 + 25 : 13 * 60 + 55;
        console.log(`⏭️  Saltem a les ${fmt(minute)}`);
      } else if (key === '0') {
        for (const l of lifts) Object.assign(l, { queue: 0, wait: 0 });
        for (const sl of slopes) Object.assign(sl, { skiers: 0, occupancy: 0 });
        await reset(filter);
      }
    });
  });
}

simulate()
  .catch((error: unknown) => {
    console.error('❌ Error al simulador:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
