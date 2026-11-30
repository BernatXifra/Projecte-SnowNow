import * as Location from 'expo-location';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { getNearbySessions, NearbySession } from '../api/telemetry';
import { Palette, useTheme } from '../theme';
import { distanceMeters, formatDistance, LngLat } from '../utils/geo';

// Punt de prova per a la demo: la base de Baqueira, on hi ha les sessions del seed
const DEMO_POINT: LngLat = [0.9325, 42.6985];
const radiusOptions = [1000, 5000, 20000];

type Source = 'me' | 'demo';

// "Esquiadors a prop": consulta $near sobre l'índex 2dsphere de skier_sessions
export function NearbyCard() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [source, setSource] = useState<Source>('demo');
  const [radius, setRadius] = useState(5000);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [results, setResults] = useState<{ origin: LngLat; sessions: NearbySession[] } | null>(null);

  // Retorna [longitud, latitud] o null si no hi ha permís
  const getOrigin = async (): Promise<LngLat | null> => {
    if (source === 'demo') return DEMO_POINT;
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      setMessage(
        permission.canAskAgain
          ? 'Cal donar permís d’ubicació per buscar esquiadors a prop teu.'
          : 'La ubicació està desactivada. Activa-la a Configuració → Expo Go → Ubicació.'
      );
      return null;
    }
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return [position.coords.longitude, position.coords.latitude];
  };

  const search = async () => {
    setSearching(true);
    setMessage(null);
    setResults(null);
    try {
      const origin = await getOrigin();
      if (!origin) return;
      const sessions = await getNearbySessions(origin[0], origin[1], radius);
      setResults({ origin, sessions });
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Esquiadors a prop</Text>

      <View style={styles.segmented}>
        {(['me', 'demo'] as Source[]).map((s) => {
          const active = s === source;
          return (
            <Pressable
              key={s}
              onPress={() => setSource(s)}
              style={[styles.segment, active && styles.segmentActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {s === 'me' ? 'La meva ubicació' : 'Baqueira (prova)'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.row}>
        <View style={styles.chips}>
          {radiusOptions.map((r) => {
            const active = r === radius;
            return (
              <Pressable
                key={r}
                onPress={() => setRadius(r)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{r / 1000} km</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={search}
          disabled={searching}
          style={[styles.button, searching && styles.disabled]}
          accessibilityRole="button"
        >
          {searching ? (
            <ActivityIndicator color={colors.onPrimary} size="small" />
          ) : (
            <Text style={styles.buttonText}>Busca</Text>
          )}
        </Pressable>
      </View>

      {message ? <Text style={styles.warning}>{message}</Text> : null}

      {results &&
        (results.sessions.length === 0 ? (
          <Text style={styles.note}>Ningú ha començat a esquiar a menys de {radius / 1000} km.</Text>
        ) : (
          results.sessions.map((s) => (
            <View key={s._id} style={styles.result}>
              <View style={styles.resultInfo}>
                <Text style={styles.resultName}>{s.skierName}</Text>
                <Text style={styles.note}>
                  {s.resortName} · {s.topSpeedKmh} km/h màx.
                </Text>
              </View>
              <Text style={styles.distance}>
                {formatDistance(distanceMeters(results.origin, s.startLocation.coordinates))}
              </Text>
            </View>
          ))
        ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderColor: colors.cardBorder,
      borderWidth: 1,
      borderRadius: 16,
      padding: 14,
      gap: 12,
      marginBottom: 8,
    },
    title: { fontSize: 15, fontWeight: '700', color: colors.text },
    segmented: { flexDirection: 'row', padding: 4, borderRadius: 10, backgroundColor: colors.chip },
    segment: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.card },
    segmentText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
    segmentTextActive: { color: colors.primary, fontWeight: '700' },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    chips: { flexDirection: 'row', gap: 6 },
    chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.chip },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
    chipTextActive: { color: colors.onPrimary },
    button: {
      paddingHorizontal: 18,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.primary,
      minWidth: 72,
      alignItems: 'center',
    },
    buttonText: { color: colors.onPrimary, fontWeight: '700' },
    disabled: { opacity: 0.6 },
    warning: { fontSize: 13, color: colors.danger },
    note: { fontSize: 13, color: colors.textMuted },
    result: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    resultInfo: { flex: 1 },
    resultName: { fontSize: 15, fontWeight: '600', color: colors.text },
    distance: { fontSize: 14, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
  });
