import { Router, Request, Response } from 'express';
import { Resort } from '../models/Resort.js';
import { Skier } from '../models/Skier.js';
import { SkierSession } from '../models/SkierSession.js';

const router = Router();

function parseDayRange(dateParam: string): { startOfDay: Date; endOfDay: Date } | null {
  const trimmed = dateParam.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const startOfDay = new Date(`${trimmed}T00:00:00.000Z`);
    const endOfDay = new Date(`${trimmed}T23:59:59.999Z`);
    if (Number.isFinite(startOfDay.getTime())) {
      return { startOfDay, endOfDay };
    }
    return null;
  }

  const parsed = new Date(trimmed);
  if (!Number.isFinite(parsed.getTime())) return null;
  const isoDay = parsed.toISOString().slice(0, 10);
  return {
    startOfDay: new Date(`${isoDay}T00:00:00.000Z`),
    endOfDay: new Date(`${isoDay}T23:59:59.999Z`),
  };
}

/**
 * 1. GET /api/skier-sessions/leaderboard
 * Utilitza l'AGGREGATION FRAMEWORK de MongoDB per calcular el rànquing d'esquiadors.
 * Permet filtrar per data, estació i ordenar per velocitat màxima, distància o desnivell.
 */
router.get('/leaderboard', async (req: Request, res: Response) => {
  try {
    const { resortId, metric = 'speed', date, limit = '10' } = req.query;

    const matchStage: Record<string, any> = {};

    if (resortId && String(resortId).trim()) {
      matchStage.resortId = String(resortId).trim();
    }

    if (date && String(date).trim()) {
      const range = parseDayRange(String(date));
      if (!range) {
        return res.status(400).json({
          success: false,
          error: 'Format de data invàlid. Utilitza AAAA-MM-DD.',
        });
      }
      matchStage.date = { $gte: range.startOfDay, $lte: range.endOfDay };
    }

    // Determinem el camp principal d'ordenació segons la mètrica
    let sortField = 'maxSpeedKmh';
    if (metric === 'distance') sortField = 'totalDistanceMeters';
    if (metric === 'vertical') sortField = 'totalVerticalDropMeters';

    // CANONADA D'AGREGACIÓ (MongoDB Aggregation Pipeline)
    const pipeline: any[] = [
      { $match: matchStage },
      {
        $group: {
          _id: '$skierId',
          skierName: { $first: '$skierName' },
          resortName: { $last: '$resortName' },
          maxSpeedKmh: { $max: '$topSpeedKmh' },
          totalDistanceMeters: { $sum: '$totalDistanceMeters' },
          totalVerticalDropMeters: { $sum: '$verticalDropMeters' },
          sessionsCount: { $sum: 1 },
          lastSession: { $max: '$date' },
        },
      },
      {
        $sort: { [sortField]: -1 },
      },
      {
        $limit: Math.max(1, parseInt(String(limit), 10) || 10),
      },
      {
        $project: {
          _id: 0,
          skierId: '$_id',
          skierName: 1,
          resortName: 1,
          maxSpeedKmh: { $round: ['$maxSpeedKmh', 2] },
          totalDistanceKm: {
            $round: [{ $divide: ['$totalDistanceMeters', 1000] }, 2],
          },
          totalVerticalDropMeters: 1,
          sessionsCount: 1,
          lastSession: 1,
        },
      },
    ];

    const leaderboard = await SkierSession.aggregate(pipeline);

    // Afegim la posició numèrica (rank) al resultat
    const rankedLeaderboard = leaderboard.map((item, index) => ({
      rank: index + 1,
      ...item,
    }));

    res.json({
      success: true,
      metric,
      resortId: resortId || 'all',
      date: date || 'all',
      count: rankedLeaderboard.length,
      data: rankedLeaderboard,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 2. GET /api/skier-sessions/nearby
 * Utilitza la consulta GEOESPACIAL amb operador $near sobre l'índex 2dsphere.
 * Troba esquiadors que han iniciat sessió a prop d'unes coordenades GPS.
 */
router.get('/nearby', async (req: Request, res: Response) => {
  try {
    const { lng, lat, maxDistance = '5000' } = req.query;

    if (lng === undefined || lat === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Cal especificar la longitud (lng) i latitud (lat) numèriques.',
      });
    }

    const longitude = parseFloat(String(lng));
    const latitude = parseFloat(String(lat));
    const distanceInMeters = parseFloat(String(maxDistance));

    if (
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(distanceInMeters) || distanceInMeters <= 0
    ) {
      return res.status(400).json({
        success: false,
        error: 'Les coordenades (lng, lat) o maxDistance no són vàlides.',
      });
    }

    // Consulta Geoespacial MongoDB ($near requereix índex 2dsphere)
    const nearbySessions = await SkierSession.find({
      startLocation: {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [longitude, latitude],
          },
          $maxDistance: distanceInMeters,
        },
      },
    })
      .select('skierId skierName resortId resortName startLocation topSpeedKmh totalDistanceMeters verticalDropMeters durationSeconds date')
      .limit(20);

    res.json({
      success: true,
      queryCenter: { longitude, latitude },
      maxDistanceMeters: distanceInMeters,
      found: nearbySessions.length,
      data: nearbySessions,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 3. POST /api/skier-sessions/intersects-zone
 * Utilitza l'operador geoespacial $geoIntersects sobre trajectòries LineString.
 * Determina quins esquiadors han travessat una zona (polígon GeoJSON), per exemple una pista o zona de perill.
 */
router.post('/intersects-zone', async (req: Request, res: Response) => {
  try {
    const { polygonCoordinates } = req.body;

    if (!polygonCoordinates || !Array.isArray(polygonCoordinates)) {
      return res.status(400).json({
        success: false,
        error: 'polygonCoordinates ha de ser un array de coordenades [lng, lat] tancat en bucle.',
      });
    }

    // Consulta Geoespacial $geoIntersects sobre la trajectòria LineString
    const intersectingSessions = await SkierSession.find({
      trajectory: {
        $geoIntersects: {
          $geometry: {
            type: 'Polygon',
            coordinates: [polygonCoordinates],
          },
        },
      },
    }).select('skierId skierName resortName topSpeedKmh date');

    res.json({
      success: true,
      found: intersectingSessions.length,
      data: intersectingSessions,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 4. GET /api/skier-sessions/stats/:skierId
 * Canonada d'Agregació per al resum històric i mètriques personals d'un esquiador.
 */
router.get('/stats/:skierId', async (req: Request, res: Response) => {
  try {
    const { skierId } = req.params;

    const statsPipeline = [
      { $match: { skierId } },
      {
        $group: {
          _id: '$skierId',
          skierName: { $first: '$skierName' },
          totalSessions: { $sum: 1 },
          overallMaxSpeedKmh: { $max: '$topSpeedKmh' },
          totalDistanceMeters: { $sum: '$totalDistanceMeters' },
          totalVerticalDropMeters: { $sum: '$verticalDropMeters' },
          totalDurationSeconds: { $sum: '$durationSeconds' },
          resortsVisited: { $addToSet: '$resortName' },
        },
      },
      {
        $project: {
          _id: 0,
          skierId: '$_id',
          skierName: 1,
          totalSessions: 1,
          overallMaxSpeedKmh: { $round: ['$overallMaxSpeedKmh', 2] },
          totalDistanceKm: {
            $round: [{ $divide: ['$totalDistanceMeters', 1000] }, 2],
          },
          totalVerticalDropMeters: 1,
          totalHours: {
            $round: [{ $divide: ['$totalDurationSeconds', 3600] }, 2],
          },
          resortsVisited: 1,
        },
      },
    ];

    const result = await SkierSession.aggregate(statsPipeline);

    if (result.length === 0) {
      return res.status(404).json({ success: false, error: 'Esquiador no trobat' });
    }

    res.json({ success: true, data: result[0] });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 5. POST /api/skier-sessions
 * Registra una nova sessió amb telemetria i trajectòria GeoJSON.
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const sessionData = { ...(req.body ?? {}) };

    if (
      !sessionData.trajectory ||
      !Array.isArray(sessionData.trajectory.coordinates) ||
      sessionData.trajectory.coordinates.length < 2
    ) {
      return res.status(400).json({
        success: false,
        error: 'Cal una trajectòria GeoJSON LineString amb almenys 2 punts.',
      });
    }

    // Si no s'especifica startLocation però hi ha trajectory, l'obtenim del primer punt
    if (!sessionData.startLocation || !sessionData.startLocation.coordinates) {
      sessionData.startLocation = {
        type: 'Point',
        coordinates: sessionData.trajectory.coordinates[0],
      };
    }

    // Resolem skierName i resortName des de la BD si s'han omès
    if (!sessionData.skierName && sessionData.skierId) {
      const skier = await Skier.findOne({ skierId: String(sessionData.skierId).trim() }).select('name').lean();
      if (skier) sessionData.skierName = skier.name;
    }
    if (!sessionData.resortName && sessionData.resortId && /^[0-9a-f]{24}$/i.test(String(sessionData.resortId))) {
      const resort = await Resort.findById(sessionData.resortId).select('name').lean();
      if (resort) sessionData.resortName = resort.name;
    }

    const session = new SkierSession(sessionData);
    await session.save();

    res.status(201).json({
      success: true,
      message: 'Sessió enregistrada correctament',
      sessionId: session._id,
      data: session,
    });
  } catch (error: any) {
    res.status(400).json({ success: false, error: error.message });
  }
});

/**
 * 6. GET /api/skier-sessions/:id
 * Retorna el detall complet d'una sessió, incloent la geometria per pintar al mapa.
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const session = await SkierSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ success: false, error: 'Sessió no trobada' });
    }
    res.json({ success: true, data: session });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * 7. GET /api/skier-sessions
 * Llista les darreres sessions enregistrades (filtrable per skierId i resortId).
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '15'), 10) || 15));
    const filter: Record<string, string> = {};
    if (req.query.skierId && String(req.query.skierId).trim()) {
      filter.skierId = String(req.query.skierId).trim();
    }
    if (req.query.resortId && String(req.query.resortId).trim()) {
      filter.resortId = String(req.query.resortId).trim();
    }

    const sessions = await SkierSession.find(filter)
      .select('-trackPoints') // Ometem el detall de telemetria massiva al llistat general
      .sort({ date: -1 })
      .limit(limit);

    res.json({ success: true, count: sessions.length, data: sessions });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
