import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SkierStats } from '../api/telemetry';
import { Palette, useTheme } from '../theme';

// Targeta "Les meves estadístiques" de l'esquiador de l'app.
// stats === null vol dir que encara no té cap sessió; note és un error de connexió.
export function MyStatsCard({
  name,
  stats,
  loading,
  note,
}: {
  name: string;
  stats: SkierStats | null;
  loading: boolean;
  note: string | null;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const figures = stats
    ? [
        { value: `${stats.overallMaxSpeedKmh}`, unit: 'km/h', label: 'Velocitat màx.' },
        { value: `${stats.totalDistanceKm}`, unit: 'km', label: 'Distància' },
        { value: `${stats.totalVerticalDropMeters}`, unit: 'm', label: 'Desnivell' },
        { value: `${stats.totalSessions}`, unit: '', label: stats.totalSessions === 1 ? 'Sessió' : 'Sessions' },
      ]
    : [];

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Les meves estadístiques</Text>
        <Text style={styles.name}>{name}</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : note ? (
        <Text style={styles.note}>{note}</Text>
      ) : !stats ? (
        <Text style={styles.note}>Encara no tens cap sessió registrada.</Text>
      ) : (
        <>
          <View style={styles.grid}>
            {figures.map((f) => (
              <View key={f.label} style={styles.figure}>
                <Text style={styles.value}>
                  {f.value}
                  {f.unit ? <Text style={styles.unit}> {f.unit}</Text> : null}
                </Text>
                <Text style={styles.label}>{f.label}</Text>
              </View>
            ))}
          </View>
          {stats.resortsVisited.length > 0 && (
            <Text style={styles.note}>
              {stats.totalHours} h esquiant · {stats.resortsVisited.join(', ')}
            </Text>
          )}
        </>
      )}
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
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
    title: { fontSize: 15, fontWeight: '700', color: colors.text },
    name: { fontSize: 13, color: colors.textMuted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
    figure: { width: '50%' },
    value: { fontSize: 22, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
    unit: { fontSize: 13, fontWeight: '600' },
    label: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
    note: { fontSize: 13, color: colors.textMuted },
  });
