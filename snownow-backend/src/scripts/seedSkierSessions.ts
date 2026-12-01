import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { Resort } from '../models/Resort.js';
import { DEMO_SKIERS, ensureDemoSkiers } from '../models/Skier.js';
import { SkierSession } from '../models/SkierSession.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || '';

interface ResortTarget {
  _id: string;
  name: string;
}

interface RawTrackSample {
  lng: number;
  lat: number;
  alt: number;
  spd: number;
}

function findResort(
  resorts: ResortTarget[],
  preferredPattern: RegExp,
  fallbackIndex: number
): ResortTarget {
  return (
    resorts.find((r) => preferredPattern.test(r.name)) ??
    resorts[fallbackIndex % resorts.length]
  );
}

function buildSessionDoc(params: {
  skierId: string;
  skierName: string;
  resort: ResortTarget;
  hoursAgoStart: number;
  durationSeconds: number;
  totalDistanceMeters: number;
  verticalDropMeters: number;
  samples: RawTrackSample[];
}) {
  const now = Date.now();
  const startMs = now - params.hoursAgoStart * 3600 * 1000;
  const endMs = startMs + params.durationSeconds * 1000;
  const topSpeedKmh = Math.max(...params.samples.map((s) => s.spd));
  const avgSpeedKmh = Number(
    (
      params.samples.reduce((sum, s) => sum + s.spd, 0) /
      params.samples.length
    ).toFixed(1)
  );

  return {
    skierId: params.skierId,
    skierName: params.skierName,
    resortId: params.resort._id,
    resortName: params.resort.name,
    date: new Date(endMs),
    startTime: new Date(startMs),
    endTime: new Date(endMs),
    durationSeconds: params.durationSeconds,
    totalDistanceMeters: params.totalDistanceMeters,
    topSpeedKmh,
    avgSpeedKmh,
    verticalDropMeters: params.verticalDropMeters,
    startLocation: {
      type: 'Point' as const,
      coordinates: [params.samples[0].lng, params.samples[0].lat] as [number, number],
    },
    trajectory: {
      type: 'LineString' as const,
      coordinates: params.samples.map((s) => [s.lng, s.lat] as [number, number]),
    },
    trackPoints: params.samples.map((s, idx) => ({
      location: { type: 'Point' as const, coordinates: [s.lng, s.lat] as [number, number] },
      timestamp: new Date(
        startMs + Math.round((idx / (params.samples.length - 1)) * params.durationSeconds * 1000)
      ),
      altitudeMeters: s.alt,
      speedKmh: s.spd,
    })),
    status: 'completed' as const,
  };
}

async function seed() {
  try {
    if (!MONGO_URI) {
      throw new Error('Cal configurar MONGO_URI al fitxer .env.');
    }

    console.log('Connectant a MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('Connectat correctament!');

    await ensureDemoSkiers();
    console.log(`Esquiadors de demostració llestos (${DEMO_SKIERS.length}).`);

    const rawResorts = await Resort.find({}, { name: 1 }).sort({ name: 1 }).lean();
    if (rawResorts.length === 0) {
      throw new Error('La base de dades no té cap estació a resorts.');
    }

    const resorts: ResortTarget[] = rawResorts.map((r) => ({
      _id: r._id.toString(),
      name: r.name,
    }));

    const baqueira = findResort(resorts, /baqueira/i, 0);
    const grandvalira = findResort(resorts, /grandvalira/i, 1);
    const molina = findResort(resorts, /molina/i, 2);
    const masella = findResort(resorts, /masella/i, 3);
    const nuria = findResort(resorts, /n[uú]ria/i, 4);

    // Trajectòries realistes amb 9-10 punts per estació per lluir al mapa 3D i perfil altimètric
    const baqueiraRun1: RawTrackSample[] = [
      { lng: 0.9315, lat: 42.6972, alt: 2510, spd: 19.4 },
      { lng: 0.9329, lat: 42.6986, alt: 2435, spd: 44.2 },
      { lng: 0.9346, lat: 42.7001, alt: 2340, spd: 63.8 },
      { lng: 0.9364, lat: 42.7018, alt: 2235, spd: 78.5 },
      { lng: 0.9381, lat: 42.7032, alt: 2140, spd: 82.4 },
      { lng: 0.9396, lat: 42.7049, alt: 2045, spd: 71.0 },
      { lng: 0.9412, lat: 42.7061, alt: 1960, spd: 58.6 },
      { lng: 0.9428, lat: 42.7073, alt: 1875, spd: 46.2 },
      { lng: 0.9441, lat: 42.7085, alt: 1805, spd: 28.0 },
    ];

    const baqueiraRun2: RawTrackSample[] = [
      { lng: 0.9334, lat: 42.6995, alt: 2480, spd: 21.0 },
      { lng: 0.9349, lat: 42.7010, alt: 2390, spd: 51.5 },
      { lng: 0.9368, lat: 42.7024, alt: 2295, spd: 74.8 },
      { lng: 0.9385, lat: 42.7041, alt: 2180, spd: 69.2 },
      { lng: 0.9404, lat: 42.7056, alt: 2070, spd: 62.4 },
      { lng: 0.9421, lat: 42.7070, alt: 1955, spd: 54.0 },
      { lng: 0.9437, lat: 42.7082, alt: 1860, spd: 41.8 },
      { lng: 0.9452, lat: 42.7094, alt: 1765, spd: 24.5 },
    ];

    const baqueiraProRun: RawTrackSample[] = [
      { lng: 0.9308, lat: 42.6965, alt: 2520, spd: 26.0 },
      { lng: 0.9326, lat: 42.6982, alt: 2420, spd: 64.5 },
      { lng: 0.9348, lat: 42.7004, alt: 2305, spd: 83.1 },
      { lng: 0.9371, lat: 42.7028, alt: 2170, spd: 91.2 },
      { lng: 0.9394, lat: 42.7047, alt: 2020, spd: 86.4 },
      { lng: 0.9417, lat: 42.7068, alt: 1885, spd: 72.0 },
      { lng: 0.9439, lat: 42.7087, alt: 1740, spd: 53.5 },
      { lng: 0.9458, lat: 42.7101, alt: 1620, spd: 31.2 },
    ];

    const grandvaliraRun: RawTrackSample[] = [
      { lng: 1.7322, lat: 42.5548, alt: 2560, spd: 20.5 },
      { lng: 1.7341, lat: 42.5564, alt: 2470, spd: 49.0 },
      { lng: 1.7365, lat: 42.5583, alt: 2365, spd: 62.4 },
      { lng: 1.7389, lat: 42.5602, alt: 2245, spd: 68.3 },
      { lng: 1.7414, lat: 42.5621, alt: 2130, spd: 65.1 },
      { lng: 1.7438, lat: 42.5640, alt: 2010, spd: 57.8 },
      { lng: 1.7460, lat: 42.5659, alt: 1895, spd: 48.0 },
      { lng: 1.7481, lat: 42.5676, alt: 1790, spd: 34.6 },
      { lng: 1.7499, lat: 42.5691, alt: 1710, spd: 22.0 },
    ];

    const molinaRun: RawTrackSample[] = [
      { lng: 1.9548, lat: 42.3362, alt: 2537, spd: 18.0 },
      { lng: 1.9531, lat: 42.3378, alt: 2445, spd: 45.2 },
      { lng: 1.9514, lat: 42.3395, alt: 2330, spd: 67.4 },
      { lng: 1.9496, lat: 42.3412, alt: 2210, spd: 76.5 },
      { lng: 1.9478, lat: 42.3429, alt: 2095, spd: 71.2 },
      { lng: 1.9461, lat: 42.3446, alt: 1975, spd: 59.0 },
      { lng: 1.9444, lat: 42.3463, alt: 1850, spd: 46.8 },
      { lng: 1.9429, lat: 42.3478, alt: 1740, spd: 33.4 },
      { lng: 1.9415, lat: 42.3492, alt: 1667, spd: 21.0 },
    ];

    const masellaRun: RawTrackSample[] = [
      { lng: 1.9022, lat: 42.3340, alt: 2515, spd: 22.0 },
      { lng: 1.9038, lat: 42.3358, alt: 2410, spd: 54.0 },
      { lng: 1.9055, lat: 42.3376, alt: 2280, spd: 75.2 },
      { lng: 1.9072, lat: 42.3395, alt: 2140, spd: 80.1 },
      { lng: 1.9089, lat: 42.3414, alt: 1995, spd: 66.8 },
      { lng: 1.9106, lat: 42.3432, alt: 1855, spd: 52.4 },
      { lng: 1.9122, lat: 42.3449, alt: 1720, spd: 39.0 },
      { lng: 1.9137, lat: 42.3465, alt: 1605, spd: 24.5 },
    ];

    const nuriaRun: RawTrackSample[] = [
      { lng: 2.1552, lat: 42.3982, alt: 2252, spd: 16.5 },
      { lng: 2.1546, lat: 42.3974, alt: 2195, spd: 38.4 },
      { lng: 2.1540, lat: 42.3966, alt: 2130, spd: 52.1 },
      { lng: 2.1534, lat: 42.3958, alt: 2070, spd: 56.8 },
      { lng: 2.1528, lat: 42.3950, alt: 2015, spd: 44.0 },
      { lng: 2.1522, lat: 42.3942, alt: 1964, spd: 22.5 },
    ];

    const sampleSessions = [
      // AVUI
      buildSessionDoc({
        skierId: 'skier_001',
        skierName: 'Marc Soler',
        resort: baqueira,
        hoursAgoStart: 2.5,
        durationSeconds: 3420,
        totalDistanceMeters: 14850,
        verticalDropMeters: 2150,
        samples: baqueiraRun1,
      }),
      buildSessionDoc({
        skierId: 'skier_001',
        skierName: 'Marc Soler',
        resort: masella,
        hoursAgoStart: 5.5,
        durationSeconds: 2880,
        totalDistanceMeters: 11200,
        verticalDropMeters: 1650,
        samples: masellaRun,
      }),
      buildSessionDoc({
        skierId: 'skier_002',
        skierName: 'Laia Puig',
        resort: baqueira,
        hoursAgoStart: 3.5,
        durationSeconds: 5100,
        totalDistanceMeters: 22400,
        verticalDropMeters: 3100,
        samples: baqueiraRun2,
      }),
      buildSessionDoc({
        skierId: 'skier_003',
        skierName: 'Jordi Altimira',
        resort: baqueira,
        hoursAgoStart: 1.8,
        durationSeconds: 4320,
        totalDistanceMeters: 18900,
        verticalDropMeters: 2600,
        samples: baqueiraProRun,
      }),
      buildSessionDoc({
        skierId: 'skier_004',
        skierName: 'Clara Font',
        resort: grandvalira,
        hoursAgoStart: 4.0,
        durationSeconds: 5400,
        totalDistanceMeters: 28100,
        verticalDropMeters: 3800,
        samples: grandvaliraRun,
      }),
      // AHIR / HISTÒRIC (per veure diferència entre "Avui" i "Històric")
      buildSessionDoc({
        skierId: 'skier_001',
        skierName: 'Marc Soler',
        resort: molina,
        hoursAgoStart: 27,
        durationSeconds: 4860,
        totalDistanceMeters: 19400,
        verticalDropMeters: 2450,
        samples: molinaRun,
      }),
      buildSessionDoc({
        skierId: 'skier_002',
        skierName: 'Laia Puig',
        resort: nuria,
        hoursAgoStart: 50,
        durationSeconds: 3120,
        totalDistanceMeters: 9600,
        verticalDropMeters: 1150,
        samples: nuriaRun,
      }),
      buildSessionDoc({
        skierId: 'skier_004',
        skierName: 'Clara Font',
        resort: molina,
        hoursAgoStart: 52,
        durationSeconds: 4500,
        totalDistanceMeters: 16500,
        verticalDropMeters: 2200,
        samples: molinaRun,
      }),
    ];

    console.log('Netejant dades anteriors de skier_sessions...');
    await SkierSession.deleteMany({});

    console.log('Inserint sessions de prova amb trajectòries completes...');
    const inserted = await SkierSession.insertMany(sampleSessions);
    console.log(`S'han inserit ${inserted.length} sessions d'esquí!`);

    console.log('Sincronitzant índexs geoespacials 2dsphere...');
    await SkierSession.syncIndexes();
    console.log('Índexs 2dsphere creats i sincronitzats!');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error: any) {
    console.error('Error durant el seeding:', error.message);
    process.exit(1);
  }
}

seed();
