import { randomBytes } from 'node:crypto';
import { Request, Response, Router } from 'express';
import {
  ensureDemoSkiers,
  hashPassword,
  Skier,
  SkierLevel,
  toPublicSkier,
  verifyPassword,
} from '../models/Skier.js';

const router = Router();
const VALID_LEVELS: SkierLevel[] = ['beginner', 'intermediate', 'advanced', 'pro'];

/**
 * GET /api/skiers
 * Llista els esquiadors registrats (sense contrasenyes). Garanteix els comptes demo.
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    await ensureDemoSkiers();
    const skiers = await Skier.find()
      .select('skierId name email level isDemo')
      .sort({ isDemo: -1, skierId: 1 })
      .lean();

    res.json({
      success: true,
      count: skiers.length,
      data: skiers.map(toPublicSkier),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error llistant esquiadors.',
    });
  }
});

/**
 * POST /api/skiers/register
 * Crea un nou esquiador amb un skierId unificat (format skier_xxxxxxxx).
 */
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, email, password, level } = req.body ?? {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';
    const chosenLevel: SkierLevel = VALID_LEVELS.includes(level) ? level : 'intermediate';

    if (!trimmedName || !normalizedEmail || !normalizedEmail.includes('@') || rawPassword.length < 4) {
      return res.status(400).json({
        success: false,
        error: 'Cal indicar nom, correu vàlid i una contrasenya d’almenys 4 caràcters.',
      });
    }

    const existing = await Skier.exists({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'Ja existeix un compte amb aquest correu electrònic.',
      });
    }

    const skierId = `skier_${randomBytes(4).toString('hex')}`;
    const created = await Skier.create({
      skierId,
      name: trimmedName,
      email: normalizedEmail,
      passwordHash: hashPassword(rawPassword),
      level: chosenLevel,
      isDemo: false,
    });

    res.status(201).json({
      success: true,
      data: toPublicSkier(created),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error registrant l’esquiador.',
    });
  }
});

/**
 * POST /api/skiers/login
 * Autentica per correu + contrasenya, o per skierId si és un compte demo.
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    await ensureDemoSkiers();
    const { email, password, skierId } = req.body ?? {};

    if (typeof skierId === 'string' && skierId.trim()) {
      const demoSkier = await Skier.findOne({ skierId: skierId.trim(), isDemo: true });
      if (!demoSkier) {
        return res.status(404).json({
          success: false,
          error: 'Esquiador de demostració no trobat.',
        });
      }
      return res.json({ success: true, data: toPublicSkier(demoSkier) });
    }

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';
    if (!normalizedEmail || !rawPassword) {
      return res.status(400).json({
        success: false,
        error: 'Cal indicar correu electrònic i contrasenya.',
      });
    }

    const skier = await Skier.findOne({ email: normalizedEmail });
    if (!skier || !verifyPassword(rawPassword, skier.passwordHash)) {
      return res.status(401).json({
        success: false,
        error: 'Correu o contrasenya incorrectes.',
      });
    }

    res.json({ success: true, data: toPublicSkier(skier) });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error iniciant sessió.',
    });
  }
});

/**
 * GET /api/skiers/:skierId
 * Retorna el perfil públic d'un esquiador pel seu skierId unificat.
 */
router.get('/:skierId', async (req: Request, res: Response) => {
  try {
    await ensureDemoSkiers();
    const skierId = String(req.params.skierId).trim();
    const skier = await Skier.findOne({ skierId }).select('skierId name email level isDemo').lean();

    if (!skier) {
      return res.status(404).json({ success: false, error: 'Esquiador no trobat.' });
    }

    res.json({ success: true, data: toPublicSkier(skier) });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Error obtenint el perfil.',
    });
  }
});

export default router;
