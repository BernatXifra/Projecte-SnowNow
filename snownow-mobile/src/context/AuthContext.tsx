import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  loginWithCredentials,
  loginWithDemoSkier,
  registerSkier,
  SkierLevel,
  SkierProfile,
} from '../api/skiers';

const STORAGE_KEY = '@snownow_active_skier_v1';

interface AuthContextValue {
  skier: SkierProfile | null;
  isGuest: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<SkierProfile>;
  loginDemo: (skierId: string) => Promise<SkierProfile>;
  register: (input: { name: string; email: string; password: string; level?: SkierLevel }) => Promise<SkierProfile>;
  enterGuestMode: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [skier, setSkier] = useState<SkierProfile | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        try {
          const parsed = JSON.parse(raw) as SkierProfile;
          if (parsed?.skierId && parsed?.name) {
            setSkier(parsed);
          }
        } catch {
          // Si hi ha dades invàlides, demanarem login en obrir l'app
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistSkier = useCallback(async (profile: SkierProfile | null) => {
    setSkier(profile);
    setIsGuest(false);
    try {
      if (profile) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } else {
        await AsyncStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Si falla AsyncStorage, la sessió es manté en memòria durant l'execució
    }
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const profile = await loginWithCredentials(email, password);
      await persistSkier(profile);
      return profile;
    },
    [persistSkier]
  );

  const loginDemo = useCallback(
    async (skierId: string) => {
      const profile = await loginWithDemoSkier(skierId);
      await persistSkier(profile);
      return profile;
    },
    [persistSkier]
  );

  const register = useCallback(
    async (input: { name: string; email: string; password: string; level?: SkierLevel }) => {
      const profile = await registerSkier(input);
      await persistSkier(profile);
      return profile;
    },
    [persistSkier]
  );

  const enterGuestMode = useCallback(() => {
    setSkier(null);
    setIsGuest(true);
  }, []);

  const logout = useCallback(async () => {
    await persistSkier(null);
  }, [persistSkier]);

  const value = useMemo(
    () => ({ skier, isGuest, loading, login, loginDemo, register, enterGuestMode, logout }),
    [skier, isGuest, loading, login, loginDemo, register, enterGuestMode, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth s’ha de fer servir dins d’un <AuthProvider>');
  return ctx;
}
