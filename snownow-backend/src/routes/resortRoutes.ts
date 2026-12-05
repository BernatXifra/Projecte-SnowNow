import { isValidObjectId, PipelineStage, Types } from 'mongoose';
import { Request, Response, Router } from 'express';
import { IResortLocation, Resort } from '../models/Resort.js';
import { SlopeAndLift, slopeDifficulties, SlopeDifficulty } from '../models/SlopeAndLift.js';
import { getCurrentResortVisibility, ResortVisibility } from '../services/resortVisibility.js';

const router = Router();
const defaultSlopeCounts: Record<SlopeDifficulty, number> = {
  green: 0,
  blue: 0,
  red: 0,
  black: 0,
};

interface ResortSearchResult {
  metadata: { total: number }[];
  data: {
    _id: string;
    name: string;
    country: string;
    region: string;
    description: string;
    skiAreaKm: number;
    altitudeMeters: { base: number; summit: number };
    services: string[];
    location?: IResortLocation;
    snowType?: 'powder' | 'packed' | 'spring' | 'artificial';
    visibility?: ResortVisibility | null;
    score?: number;
  }[];
}

interface ResortVisibilityInput {
  _id: unknown;
  location?: IResortLocation;
  visibility?: ResortVisibility | null;
}

async function addCurrentVisibility<T extends ResortVisibilityInput>(resorts: T[]) {
  let visibilityByResort = new Map<string, ResortVisibility | null>();
  try {
    visibilityByResort = await getCurrentResortVisibility(
      resorts.map((resort) => ({ id: String(resort._id), location: resort.location }))
    );
  } catch (error) {
    console.error(
      '[resorts] No s’ha pogut actualitzar la visibilitat amb Open-Meteo:',
      error instanceof Error ? error.message : 'Error desconegut.'
    );
  }

  return resorts.map(({ location, ...resort }) => {
    const id = String(resort._id);
    const visibility = visibilityByResort.has(id)
      ? visibilityByResort.get(id) ?? null
      : resort.visibility ?? null;
    return { ...resort, visibility };
  });
}

function partialNameRegex(value: string) {
  const accentVariants: Record<string, string> = {
    a: 'aàáâãäåāăą',
    c: 'cçćĉċč',
    d: 'dďđ',
    e: 'eèéêëēĕėęě',
    i: 'iìíîïĩīĭįı',
    l: 'lĺļľł',
    n: 'nñńņň',
    o: 'oòóôõöøōŏő',
    r: 'rŕŗř',
    s: 'sśŝşš',
    t: 'tţť',
    u: 'uùúûüũūŭůűų',
    y: 'yýÿŷ',
    z: 'zźżž',
  };
  const normalized = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const pattern = Array.from(normalized, (character) => {
    if (/\s/.test(character)) return '\\s*';
    const variants = accentVariants[character.toLowerCase()];
    if (variants) return `[${variants}]`;
    return character.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('');

  return new RegExp(pattern, 'i');
}

async function getSlopeCounts(resortIds: string[]) {
  const counts: Record<string, Record<SlopeDifficulty, number>> = {};
  for (const id of resortIds) counts[id] = { ...defaultSlopeCounts };
  if (resortIds.length === 0) return counts;

  const grouped = await SlopeAndLift.aggregate<{
    _id: { resortId: string; difficulty: SlopeDifficulty };
    count: number;
  }>([
    { $match: { resortId: { $in: resortIds }, type: 'slope' } },
    { $group: { _id: { resortId: '$resortId', difficulty: '$difficulty' }, count: { $sum: 1 } } },
  ]);

  for (const group of grouped) {
    const resortCounts = counts[group._id.resortId];
    if (resortCounts && group._id.difficulty in resortCounts) {
      resortCounts[group._id.difficulty] = group.count;
    }
  }
  return counts;
}

async function runSearch(match: Record<string, unknown>, searchText: string, pageNumber: number, pageSize: number) {
  const projection = {
    _id: 1,
    name: 1,
    country: 1,
    region: 1,
    description: 1,
    skiAreaKm: 1,
    altitudeMeters: 1,
    services: 1,
    location: 1,
    snowType: 1,
    visibility: 1,
    ...(searchText ? { score: 1 } : {}),
  };
  const pipeline: PipelineStage[] = [
    { $match: { ...match, ...(searchText ? { $text: { $search: searchText } } : {}) } },
    ...(searchText
      ? [
          { $addFields: { score: { $meta: 'textScore' } } } as PipelineStage,
          {
            $unionWith: {
              coll: Resort.collection.name,
              pipeline: [
                { $match: { ...match, name: partialNameRegex(searchText) } },
                { $addFields: { score: { $literal: 0 } } },
              ],
            },
          } as PipelineStage,
          {
            $group: {
              _id: '$_id',
              resort: { $first: '$$ROOT' },
              score: { $max: '$score' },
            },
          } as PipelineStage,
          {
            $replaceRoot: {
              newRoot: { $mergeObjects: ['$resort', { score: '$score' }] },
            },
          } as PipelineStage,
        ]
      : []),
    {
      $sort: searchText
        ? { score: -1, name: 1 }
        : { name: 1 },
    },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        data: [
          { $skip: (pageNumber - 1) * pageSize },
          { $limit: pageSize },
          { $project: projection },
        ],
      },
    },
  ];

  const [result] = await Resort.aggregate<ResortSearchResult>(pipeline);
  return result ?? { metadata: [], data: [] };
}

router.get('/search', async (req: Request, res: Response) => {
  const { q, country, region, service, minSkiAreaKm, maxSkiAreaKm, difficulty, page, limit } = req.query;
  const stringParams = [q, country, region, service, minSkiAreaKm, maxSkiAreaKm, difficulty, page, limit];

  if (stringParams.some((value) => value !== undefined && typeof value !== 'string')) {
    return res.status(400).json({
      success: false,
      error: 'Cada paràmetre de cerca ha de tenir un únic valor de text.',
    });
  }

  const searchText = typeof q === 'string' ? q.trim() : '';
  const countryFilter = typeof country === 'string' ? country.trim() : '';
  const regionFilter = typeof region === 'string' ? region.trim() : '';
  const serviceFilter = typeof service === 'string' ? service.trim() : '';
  const difficultyFilter = typeof difficulty === 'string' ? difficulty.trim() : '';
  const minArea = typeof minSkiAreaKm === 'string' ? Number(minSkiAreaKm) : undefined;
  const maxArea = typeof maxSkiAreaKm === 'string' ? Number(maxSkiAreaKm) : undefined;
  const pageNumber = typeof page === 'string' ? Number(page) : 1;
  const pageSize = typeof limit === 'string' ? Number(limit) : 10;

  if (
    (typeof minSkiAreaKm === 'string' && minSkiAreaKm.trim() === '') ||
    (typeof maxSkiAreaKm === 'string' && maxSkiAreaKm.trim() === '') ||
    (minArea !== undefined && (!Number.isFinite(minArea) || minArea < 0)) ||
    (maxArea !== undefined && (!Number.isFinite(maxArea) || maxArea < 0)) ||
    (minArea !== undefined && maxArea !== undefined && minArea > maxArea) ||
    (difficultyFilter !== '' && !slopeDifficulties.includes(difficultyFilter as SlopeDifficulty)) ||
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    return res.status(400).json({
      success: false,
      error: 'Revisa la superfície, la dificultat, la pàgina i el límit (1–100).',
    });
  }

  try {
    const match: Record<string, unknown> = {};

    if (countryFilter) match.country = countryFilter;
    if (regionFilter) match.region = regionFilter;
    if (serviceFilter) match.services = serviceFilter;
    if (difficultyFilter) {
      const matchingResorts = await SlopeAndLift.aggregate<{ _id: string }>([
        { $match: { type: 'slope', difficulty: difficultyFilter } },
        { $group: { _id: '$resortId' } },
      ]);
      const objectIds = matchingResorts
        .map((item) => item._id)
        .filter(isValidObjectId)
        .map((id) => new Types.ObjectId(id));
      match._id = { $in: objectIds };
    }

    if (minArea !== undefined || maxArea !== undefined) {
      const areaRange: Record<string, number> = {};
      if (minArea !== undefined) areaRange.$gte = minArea;
      if (maxArea !== undefined) areaRange.$lte = maxArea;
      match.skiAreaKm = areaRange;
    }

    const result = await runSearch(match, searchText, pageNumber, pageSize);

    const total = result?.metadata[0]?.total ?? 0;
    const resorts = result?.data ?? [];
    const slopeCounts = await getSlopeCounts(resorts.map((resort) => String(resort._id)));
    const resortsWithVisibility = await addCurrentVisibility(resorts);

    res.json({
      success: true,
      page: pageNumber,
      limit: pageSize,
      total,
      pages: Math.ceil(total / pageSize),
      data: resortsWithVisibility.map((resort) => ({
        ...resort,
        services: resort.services ?? [],
        slopes: slopeCounts[String(resort._id)] ?? { ...defaultSlopeCounts },
      })),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error cercant estacions.',
    });
  }
});

router.get('/compare', async (req: Request, res: Response) => {
  const rawIds = req.query.ids;
  if (typeof rawIds !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Cal indicar exactament dos identificadors d’estació.',
    });
  }

  const ids = rawIds.split(',').map((id) => id.trim().toLowerCase());
  if (ids.length !== 2 || ids.some((id) => !isValidObjectId(id)) || ids[0] === ids[1]) {
    return res.status(400).json({
      success: false,
      error: 'Cal indicar dos identificadors vàlids i diferents.',
    });
  }

  try {
    const resorts = await Resort.find({ _id: { $in: ids } })
      .select('name country region description skiAreaKm altitudeMeters services location snowType visibility')
      .lean();
    const resortById = new Map(resorts.map((resort) => [resort._id.toString(), resort]));
    const orderedResorts = ids.map((id) => resortById.get(id));

    if (orderedResorts.some((resort) => !resort)) {
      return res.status(404).json({
        success: false,
        error: 'No s’han trobat les dues estacions indicades.',
      });
    }

    const foundResorts = orderedResorts.filter((resort) => resort !== undefined);
    const slopeCounts = await getSlopeCounts(foundResorts.map((resort) => resort._id.toString()));
    const resortsWithVisibility = await addCurrentVisibility(foundResorts);

    res.json({
      success: true,
      data: resortsWithVisibility.map((resort) => {
        const id = resort._id.toString();
        return {
          ...resort,
          _id: id,
          services: resort.services ?? [],
          slopes: slopeCounts[id],
        };
      }),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error comparant estacions.',
    });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    if (!isValidObjectId(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Estació no trobada' });
    }

    const resort = await Resort.findById(req.params.id)
      .select('name country region description skiAreaKm altitudeMeters services location snowType visibility')
      .lean();
    if (!resort) {
      return res.status(404).json({ success: false, error: 'Estació no trobada' });
    }

    const id = resort._id.toString();
    const slopeCounts = await getSlopeCounts([id]);
    const [resortWithVisibility] = await addCurrentVisibility([resort]);
    res.json({
      success: true,
      data: {
        ...resortWithVisibility,
        _id: id,
        services: resort.services ?? [],
        slopes: slopeCounts[id],
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error obtenint l’estació.',
    });
  }
});

export default router;
