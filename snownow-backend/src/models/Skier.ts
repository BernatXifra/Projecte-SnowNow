import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import mongoose, { Document, Schema } from 'mongoose';

export type SkierLevel = 'beginner' | 'intermediate' | 'advanced' | 'pro';

export interface ISkier extends Document {
  skierId: string;
  name: string;
  email: string;
  passwordHash: string;
  level: SkierLevel;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SkierSchema = new Schema<ISkier>(
  {
    skierId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'pro'],
      default: 'intermediate',
    },
    isDemo: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
    collection: 'skiers',
  }
);

export const Skier = mongoose.model<ISkier>('Skier', SkierSchema);

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(':');
  if (!salt || !hash) return false;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

export interface PublicSkier {
  skierId: string;
  name: string;
  email: string;
  level: SkierLevel;
  isDemo: boolean;
}

export function toPublicSkier(doc: Pick<ISkier, 'skierId' | 'name' | 'email' | 'level' | 'isDemo'>): PublicSkier {
  return {
    skierId: doc.skierId,
    name: doc.name,
    email: doc.email,
    level: doc.level,
    isDemo: doc.isDemo,
  };
}

export const DEMO_SKIERS: {
  skierId: string;
  name: string;
  email: string;
  password: string;
  level: SkierLevel;
}[] = [
  { skierId: 'skier_001', name: 'Marc Soler', email: 'marc@snownow.cat', password: 'demo1234', level: 'advanced' },
  { skierId: 'skier_002', name: 'Laia Puig', email: 'laia@snownow.cat', password: 'demo1234', level: 'intermediate' },
  { skierId: 'skier_003', name: 'Jordi Altimira', email: 'jordi@snownow.cat', password: 'demo1234', level: 'pro' },
  { skierId: 'skier_004', name: 'Clara Font', email: 'clara@snownow.cat', password: 'demo1234', level: 'advanced' },
];

let demoSeedPromise: Promise<void> | null = null;

/** Assegura que els 4 esquiadors de demostració existeixin a la col·lecció skiers. */
export async function ensureDemoSkiers(): Promise<void> {
  if (!demoSeedPromise) {
    demoSeedPromise = (async () => {
      for (const demo of DEMO_SKIERS) {
        await Skier.updateOne(
          { skierId: demo.skierId },
          {
            $setOnInsert: {
              skierId: demo.skierId,
              name: demo.name,
              email: demo.email,
              passwordHash: hashPassword(demo.password),
              level: demo.level,
              isDemo: true,
            },
          },
          { upsert: true }
        );
      }
    })().catch((err) => {
      demoSeedPromise = null;
      throw err;
    });
  }
  return demoSeedPromise;
}
