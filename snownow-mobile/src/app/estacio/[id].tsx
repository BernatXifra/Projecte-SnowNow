import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../../api/client';
import { getResort, Resort, searchResorts, SlopeColor } from '../../api/resorts';
import { getSlopesSummary, SlopesSummary } from '../../api/slopes';
import { SlopeDot, slopeLabels, slopeOrder } from '../../components/ResortCard';
import { Palette, useTheme } from '../../theme';

// Manté compatibilitat amb versions antigues del backend que encara no tenen la ruta de detall.
async function loadResort(id: string): Promise<Resort | undefined> {
  try {
    return await getResort(id);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e;
    const page = await searchResorts({ limit: 100 });
    return page.data.find((r) => r._id === id);
  }
}

const snowLabels = { powder: 'Pols', packed: 'Dura', spring: 'Primavera', artificial: 'Artificial' };
const visibilityLabels = { good: 'Bona', moderate: 'Moderada', poor: 'Poca' };

export default function EstacioScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();

  const [resort, setResort] = useState<Resort | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Pistes per color i remuntadors reals, del mòdul 1 (agregació a /api/slopes/summary)
  const [summary, setSummary] = useState<SlopesSummary | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [found, slopesSummary] = await Promise.all([
        loadResort(id),
        getSlopesSummary(id).catch(() => null),
      ]);
      setResort(found);
      setSummary(slopesSummary);
      setError(found ? null : 'No s’ha trobat aquesta estació.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading || error || !resort) {
    return (
      <View style={[styles.container, styles.center]}>
        <Stack.Screen options={{ title: 'Estació' }} />
        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <>
            <Text style={styles.error}>{error}</Text>
            <Pressable onPress={load} style={styles.retry} accessibilityRole="button">
              <Text style={styles.retryText}>Torna-ho a provar</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  const { base, summit } = resort.altitudeMeters;
  // Pistes per color: primer les reals del mòdul 1; si no n'hi ha, les del resum de cerca.
  const slopeCounts: Record<SlopeColor, number> | undefined = summary
    ? {
        green: summary.slopes.byDifficulty.green.total,
        blue: summary.slopes.byDifficulty.blue.total,
        red: summary.slopes.byDifficulty.red.total,
        black: summary.slopes.byDifficulty.black.total,
      }
    : resort.slopes;
  const totalSlopes = slopeCounts ? slopeOrder.reduce((sum, s) => sum + slopeCounts[s], 0) : 0;

  const figures = [
    { value: `${resort.skiAreaKm}`, unit: 'km', label: 'Esquiables' },
    { value: `${summit - base}`, unit: 'm', label: 'Desnivell' },
    { value: base.toLocaleString('ca-ES'), unit: 'm', label: 'Cota base' },
    { value: summit.toLocaleString('ca-ES'), unit: 'm', label: 'Cota màxima' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: resort.name }} />

      <View>
        <Text style={styles.name}>{resort.name}</Text>
        <Text style={styles.where}>
          {resort.region} · {resort.country}
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.grid}>
          {figures.map((f) => (
            <View key={f.label} style={styles.figure}>
              <Text style={styles.value}>
                {f.value}
                <Text style={styles.unit}> {f.unit}</Text>
              </Text>
              <Text style={styles.label}>{f.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {slopeCounts && totalSlopes > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {totalSlopes} pistes
            {summary ? <Text style={styles.cardSubtitle}> · {summary.slopes.open} obertes</Text> : null}
          </Text>
          {slopeOrder.map((slope) => {
            const count = slopeCounts[slope];
            return (
              <View key={slope} style={styles.slopeRow}>
                <SlopeDot slope={slope} />
                <Text style={styles.slopeName}>{slopeLabels[slope]}</Text>
                <View style={styles.barTrack}>
                  <View style={[styles.bar, { width: `${(count / totalSlopes) * 100}%` }]} />
                </View>
                <Text style={styles.slopeCount}>{count}</Text>
              </View>
            );
          })}
        </View>
      )}

      {summary && summary.lifts.total > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {summary.lifts.total} remuntadors
            <Text style={styles.cardSubtitle}> · {summary.lifts.open} oberts</Text>
          </Text>
          <Text style={styles.text}>
            Cua mitjana: {summary.lifts.avgWaitMinutes} min · màxima: {summary.lifts.maxWaitMinutes} min
          </Text>
        </View>
      )}

      {(resort.snowType || resort.visibility !== undefined) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Condicions</Text>
          {resort.snowType && <Text style={styles.text}>Neu: {snowLabels[resort.snowType]}</Text>}
          {resort.visibility !== undefined && (
            <Text style={styles.text}>
              Visibilitat: {resort.visibility ? visibilityLabels[resort.visibility] : 'No disponible'}
            </Text>
          )}
        </View>
      )}

      {resort.services.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Serveis</Text>
          <View style={styles.tags}>
            {resort.services.map((s) => (
              <Text key={s} style={styles.tag}>
                {s}
              </Text>
            ))}
          </View>
        </View>
      )}

      {resort.description ? <Text style={styles.description}>{resort.description}</Text> : null}

      <Pressable
        style={styles.cta}
        accessibilityRole="button"
        onPress={() =>
          router.push({ pathname: '/reserva', params: { resortId: resort._id, resortName: resort.name } })
        }
      >
        <Text style={styles.ctaText}>Reserva material</Text>
      </Pressable>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
    content: { padding: 16, gap: 14 },
    name: { fontSize: 26, fontWeight: '700', color: colors.text },
    where: { fontSize: 15, color: colors.textMuted, marginTop: 2 },
    card: {
      backgroundColor: colors.card,
      borderColor: colors.cardBorder,
      borderWidth: 1,
      borderRadius: 16,
      padding: 14,
      gap: 10,
    },
    cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    cardSubtitle: { fontSize: 14, fontWeight: '500', color: colors.textMuted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
    figure: { width: '50%' },
    value: { fontSize: 22, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
    unit: { fontSize: 13, fontWeight: '600' },
    label: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
    slopeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    slopeName: { width: 70, fontSize: 14, color: colors.text },
    barTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.chip, overflow: 'hidden' },
    bar: { height: 6, borderRadius: 3, backgroundColor: colors.primary },
    slopeCount: { width: 28, textAlign: 'right', fontSize: 14, fontWeight: '600', color: colors.text },
    text: { fontSize: 14, color: colors.text },
    tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    tag: {
      fontSize: 12,
      color: colors.text,
      backgroundColor: colors.chip,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      overflow: 'hidden',
    },
    description: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
    cta: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: colors.primary },
    ctaText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
    error: { color: colors.danger, textAlign: 'center', marginBottom: 12 },
    retry: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primary },
    retryText: { color: colors.onPrimary, fontWeight: '600' },
  });
