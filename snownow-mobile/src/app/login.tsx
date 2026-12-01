import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { listSkiers, SkierLevel, SkierProfile } from '../api/skiers';
import { useAuth } from '../context/AuthContext';
import { Palette, useTheme } from '../theme';

const LEVEL_LABELS: Record<SkierLevel, string> = {
  beginner: 'Debutant',
  intermediate: 'Intermedi',
  advanced: 'Avançat',
  pro: 'Expert / Pro',
};

const LEVELS: SkierLevel[] = ['beginner', 'intermediate', 'advanced', 'pro'];

export default function LoginScreen({ isGate = false }: { isGate?: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { skier, isGuest, login, loginDemo, register, enterGuestMode, logout } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [level, setLevel] = useState<SkierLevel>('intermediate');

  const [demoSkiers, setDemoSkiers] = useState<SkierProfile[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listSkiers()
      .then((all) => {
        if (active) setDemoSkiers(all.filter((s) => s.isDemo));
      })
      .catch(() => {
        // Si el backend no respon, l'usuari ho veurà en intentar autenticar
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const closeIfModal = () => {
    if (!isGate && router.canGoBack()) {
      router.back();
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register({ name: name.trim(), email: email.trim(), password, level });
      }
      closeIfModal();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoSelect = async (skierId: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await loginDemo(skierId);
      closeIfModal();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestContinue = () => {
    enterGuestMode();
    closeIfModal();
  };

  const handleLogout = async () => {
    await logout();
  };

  const Wrapper = isGate ? SafeAreaView : View;

  return (
    <Wrapper style={styles.flex}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {isGate && (
            <View style={styles.hero}>
              <View style={styles.heroBadge}>
                <Ionicons name="snow" size={30} color={colors.onPrimary} />
              </View>
              <Text style={styles.heroTitle}>SnowNow</Text>
              <Text style={styles.heroSubtitle}>
                Identifica’t per gravar baixades GPS, reservar material i aparèixer al rànquing, o explora com a convidat.
              </Text>
            </View>
          )}

          {skier && (
            <View style={styles.card}>
              <View style={styles.activeHeader}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={22} color={colors.onPrimary} />
                </View>
                <View style={styles.activeInfo}>
                  <Text style={styles.activeName}>{skier.name}</Text>
                  <Text style={styles.activeMeta}>
                    ID: {skier.skierId} · {LEVEL_LABELS[skier.level]}
                  </Text>
                  <Text style={styles.activeMeta}>{skier.email}</Text>
                </View>
              </View>
              <Pressable
                onPress={handleLogout}
                style={({ pressed }) => [styles.logoutBtn, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
              >
                <Ionicons name="log-out-outline" size={18} color={colors.danger} />
                <Text style={styles.logoutText}>Tancar sessió</Text>
              </Pressable>
            </View>
          )}

          <View style={styles.card}>
            <View style={styles.segmented}>
              <Pressable
                onPress={() => {
                  setMode('login');
                  setError(null);
                }}
                style={[styles.segment, mode === 'login' && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, mode === 'login' && styles.segmentTextActive]}>
                  Iniciar sessió
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMode('register');
                  setError(null);
                }}
                style={[styles.segment, mode === 'register' && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, mode === 'register' && styles.segmentTextActive]}>
                  Crear compte
                </Text>
              </Pressable>
            </View>

            {mode === 'register' && (
              <>
                <Text style={styles.label}>Nom complet</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Ex. Anna Vidal"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  autoCapitalize="words"
                />
              </>
            )}

            <Text style={styles.label}>Correu electrònic</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="nom@snownow.cat"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            <Text style={styles.label}>Contrasenya</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Mínim 4 caràcters"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              secureTextEntry
            />

            {mode === 'register' && (
              <>
                <Text style={styles.label}>Nivell d’esquí</Text>
                <View style={styles.levelRow}>
                  {LEVELS.map((lvl) => {
                    const active = level === lvl;
                    return (
                      <Pressable
                        key={lvl}
                        onPress={() => setLevel(lvl)}
                        style={[styles.levelChip, active && styles.levelChipActive]}
                      >
                        <Text style={[styles.levelText, active && styles.levelTextActive]}>
                          {LEVEL_LABELS[lvl]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            {error && <Text style={styles.error}>{error}</Text>}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [styles.cta, (submitting || pressed) && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              {submitting ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={styles.ctaText}>
                  {mode === 'login' ? 'Entrar' : 'Registrar-me i entrar'}
                </Text>
              )}
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Accés ràpid (Esquiadors demo)</Text>
            <Text style={styles.hint}>
              Tots els mòduls (Lloguer, Telemetria GPS i Rànquing) comparteixen el mateix `skierId`.
            </Text>

            {loadingList ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 10 }} />
            ) : demoSkiers.length === 0 ? (
              <Text style={styles.hint}>No s’han pogut carregar els esquiadors de prova del servidor.</Text>
            ) : (
              <View style={styles.demoGrid}>
                {demoSkiers.map((item) => {
                  const isCurrent = skier?.skierId === item.skierId;
                  return (
                    <Pressable
                      key={item.skierId}
                      disabled={submitting}
                      onPress={() => handleDemoSelect(item.skierId)}
                      style={[styles.demoChip, isCurrent && styles.demoChipActive]}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.demoName, isCurrent && styles.demoNameActive]}>
                        {item.name}
                      </Text>
                      <Text style={[styles.demoId, isCurrent && styles.demoNameActive]}>
                        {item.skierId}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {!skier && (
            <Pressable
              onPress={handleGuestContinue}
              disabled={submitting}
              style={({ pressed }) => [styles.guestBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
            >
              <Ionicons name="compass-outline" size={18} color={colors.primary} />
              <Text style={styles.guestText}>
                {isGuest ? 'Tornar a l’app com a convidat' : 'Continuar com a convidat (Guest)'}
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Wrapper>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    flex: { flex: 1, backgroundColor: colors.background },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, gap: 14, paddingBottom: 32 },
    hero: { alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 8 },
    heroBadge: {
      width: 58,
      height: 58,
      borderRadius: 18,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroTitle: { fontSize: 26, fontWeight: '800', color: colors.text },
    heroSubtitle: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 20,
    },
    card: {
      padding: 16,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 10,
    },
    activeHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    activeInfo: { flex: 1, gap: 2 },
    activeName: { fontSize: 17, fontWeight: '700', color: colors.text },
    activeMeta: { fontSize: 13, color: colors.textMuted },
    logoutBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.danger,
      marginTop: 4,
    },
    logoutText: { color: colors.danger, fontWeight: '700' },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    hint: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
    demoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    demoChip: {
      width: '48%',
      padding: 10,
      borderRadius: 12,
      backgroundColor: colors.chip,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    demoChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    demoName: { fontSize: 14, fontWeight: '700', color: colors.text },
    demoId: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
    demoNameActive: { color: colors.onPrimary },
    segmented: {
      flexDirection: 'row',
      padding: 4,
      borderRadius: 10,
      backgroundColor: colors.chip,
    },
    segment: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.card },
    segmentText: { fontSize: 14, color: colors.textMuted, fontWeight: '500' },
    segmentTextActive: { color: colors.primary, fontWeight: '700' },
    label: { fontSize: 13, fontWeight: '600', color: colors.text, marginTop: 4 },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.background,
    },
    levelRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    levelChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    levelChipActive: { backgroundColor: colors.primary },
    levelText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    levelTextActive: { color: colors.onPrimary },
    error: { color: colors.danger, fontSize: 13, marginTop: 4 },
    cta: {
      marginTop: 6,
      paddingVertical: 13,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: colors.primary,
    },
    ctaText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
    guestBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 13,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.primary,
      backgroundColor: colors.card,
    },
    guestText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  });
