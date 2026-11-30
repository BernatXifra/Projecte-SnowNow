import type { SkierProfile } from './api/skiers';

// Esquiador inicial per a la demo (coincideix amb el seed de MongoDB).
// La sessió activa real es gestiona des de src/context/AuthContext.tsx amb login i registre.
export const DEFAULT_DEMO_SKIER: SkierProfile = {
  skierId: 'skier_001',
  name: 'Marc Soler',
  email: 'marc@snownow.cat',
  level: 'advanced',
  isDemo: true,
};
