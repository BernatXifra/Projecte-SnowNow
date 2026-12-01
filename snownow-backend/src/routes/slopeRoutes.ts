import { Request, Response, Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { SlopeAndLift } from '../models/SlopeAndLift.js';

/**
 * MÒDUL 1 · Estat de pistes i remuntadors
 *
 *   GET   /api/slopes?resortId=...&type=slope|lift   Totes les pistes/remuntadors d'una estació
 *   GET   /api/slopes/summary?resortId=...           Resum (Aggregation Framework)
 *   GET   /api/slopes/:id                            Detall d'una pista o remuntador
 *   PATCH /api/slopes/:id                            Obrir/tancar o canviar la cua (operari)
 *
 * Contracte de l'app: snownow-mobile/docs/suposicions-api.md (punts 10, 11 i 13).
 * Cada PATCH modifica MongoDB i el Change Stream ho envia a tots els mòbils pel WebSocket.
 */

const router = Router();
const resortIdPattern = /^[0-9a-f]{24}$/;
const MAX_WAIT_MINUTES = 180;

function readResortId(value: unknown): string | undefined {
  if (typeof value !== 'string') return;
  const id = value.trim().toLowerCase();
  if (resortIdPattern.test(id)) return id;
}

function fail(res: Response, status: number, error: string) {
  return res.status(status).json({ success: false, error });
}

function serverError(res: Response, error: unknown) {
  return fail(res, 500, error instanceof Error ? error.message : 'Error intern del servidor.');
}

/**
 * GET /api/slopes?resortId=...
 * Estat inicial que carrega l'app. Si l'estació no en té, retorna data: [] (no un 404).
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const resortId = readResortId(req.query.resortId);
    if (!resortId) return fail(res, 400, 'Cal un resortId vàlid (l\'_id de l\'estació, 24 caràcters).');

    const filter: Record<string, unknown> = { resortId };
    if (req.query.type !== undefined) {
      if (req.query.type !== 'slope' && req.query.type !== 'lift') {
        return fail(res, 400, 'type ha de ser "slope" o "lift".');
      }
      filter.type = req.query.type;
    }

    // Fa servir l'índex { resortId, type, name }
    const items = await SlopeAndLift.find(filter).sort({ type: 1, name: 1 }).select('-__v').lean();
    res.json({ success: true, count: items.length, data: items });
  } catch (error) {
    serverError(res, error);
  }
});

/**
 * GET /api/slopes/summary?resortId=...
 * Resum de l'estat de l'estació calculat a MongoDB amb una sola canonada d'agregació ($facet).
 */
router.get('/summary', async (req: Request, res: Response) => {
  try {
    const resortId = readResortId(req.query.resortId);
    if (!resortId) return fail(res, 400, 'Cal un resortId vàlid (l\'_id de l\'estació, 24 caràcters).');

    const [result] = await SlopeAndLift.aggregate([
      { $match: { resortId } },
      {
        $facet: {
          slopes: [
            { $match: { type: 'slope' } },
            {
              $group: {
                _id: '$difficulty',
                total: { $sum: 1 },
                open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
              },
            },
          ],
          lifts: [
            { $match: { type: 'lift' } },
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
                // Mitjana i màxim només dels remuntadors oberts
                avgWait: { $avg: { $cond: [{ $eq: ['$status', 'open'] }, '$waitMinutes', null] } },
                maxWait: { $max: { $cond: [{ $eq: ['$status', 'open'] }, '$waitMinutes', null] } },
              },
            },
          ],
        },
      },
    ]);

    const byDifficulty = { green: { total: 0, open: 0 }, blue: { total: 0, open: 0 }, red: { total: 0, open: 0 }, black: { total: 0, open: 0 } };
    let slopesTotal = 0;
    let slopesOpen = 0;
    for (const group of result?.slopes ?? []) {
      if (group._id in byDifficulty) byDifficulty[group._id as keyof typeof byDifficulty] = { total: group.total, open: group.open };
      slopesTotal += group.total;
      slopesOpen += group.open;
    }
    const lifts = result?.lifts?.[0];

    res.json({
      success: true,
      data: {
        resortId,
        slopes: {
          total: slopesTotal,
          open: slopesOpen,
          percentOpen: slopesTotal ? Math.round((slopesOpen / slopesTotal) * 100) : 0,
          byDifficulty,
        },
        lifts: {
          total: lifts?.total ?? 0,
          open: lifts?.open ?? 0,
          avgWaitMinutes: lifts?.avgWait != null ? Math.round(lifts.avgWait) : 0,
          maxWaitMinutes: lifts?.maxWait ?? 0,
        },
      },
    });
  } catch (error) {
    serverError(res, error);
  }
});

/**
 * GET /api/slopes/:id
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) return fail(res, 404, 'Pista o remuntador no trobat.');
    const item = await SlopeAndLift.findById(req.params.id).select('-__v').lean();
    if (!item) return fail(res, 404, 'Pista o remuntador no trobat.');
    res.json({ success: true, data: item });
  } catch (error) {
    serverError(res, error);
  }
});

/**
 * PATCH /api/slopes/:id
 * Body: { "status": "open" | "closed" } i/o { "waitMinutes": 10 } (només remuntadors)
 * Retorna el document actualitzat. El canvi arriba als mòbils pel Change Stream + WebSocket.
 */
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) return fail(res, 404, 'Pista o remuntador no trobat.');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const { status, waitMinutes } = body;

    if (status === undefined && waitMinutes === undefined) {
      return fail(res, 400, 'Cal enviar "status" i/o "waitMinutes".');
    }
    if (status !== undefined && status !== 'open' && status !== 'closed') {
      return fail(res, 400, 'status ha de ser "open" o "closed".');
    }
    if (
      waitMinutes !== undefined &&
      (typeof waitMinutes !== 'number' || !Number.isFinite(waitMinutes) || waitMinutes < 0 || waitMinutes > MAX_WAIT_MINUTES)
    ) {
      return fail(res, 400, `waitMinutes ha de ser un número entre 0 i ${MAX_WAIT_MINUTES}.`);
    }

    const current = await SlopeAndLift.findById(req.params.id).select('type status').lean();
    if (!current) return fail(res, 404, 'Pista o remuntador no trobat.');
    if (waitMinutes !== undefined && current.type !== 'lift') {
      return fail(res, 400, 'waitMinutes només es pot canviar en remuntadors.');
    }

    const update: Record<string, unknown> = {};
    if (status !== undefined) update.status = status;
    if (waitMinutes !== undefined) update.waitMinutes = Math.round(waitMinutes);

    const finalStatus = status ?? current.status;
    if (current.type === 'lift' && finalStatus === 'closed') {
      // Un remuntador tancat no té cua
      update.waitMinutes = 0;
      update.queueLength = 0;
    }
    if (current.type === 'slope' && status === 'closed') {
      // Una pista tancada queda buida
      update.occupancy = 0;
      update.skiersCount = 0;
    }

    const updated = await SlopeAndLift.findByIdAndUpdate(
      req.params.id,
      { $set: update },
      { new: true, runValidators: true }
    )
      .select('-__v')
      .lean();

    res.json({ success: true, data: updated });
  } catch (error) {
    serverError(res, error);
  }
});

export default router;
