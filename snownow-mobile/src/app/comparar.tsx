import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { compareResorts, Resort, SlopeColor } from '../api/resorts';
import { Palette, useTheme } from '../theme';

const snowLabels: Record<NonNullable<Resort['snowType']>, string> = {
  powder: 'Pols',
  packed: 'Dura',
  spring: 'Primavera',
  artificial: 'Artificial',
};
const visibilityLabels: Record<NonNullable<Resort['visibility']>, string> = {
  good: 'Bona',
  moderate: 'Moderada',
  poor: 'Poca',
};
const slopeLabels: Record<SlopeColor, string> = {
  green: 'Verdes',
  blue: 'Blaves',
  red: 'Vermelles',
  black: 'Negres',
};
const slopeOrder: SlopeColor[] = ['green', 'blue', 'red', 'black'];

export default function CompareResortsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { ids: rawIds } = useLocalSearchParams<{ ids?: string }>();
  const ids = useMemo(
    () => (typeof rawIds === 'string' ? rawIds.split(',').map((id) => id.trim()).filter(Boolean) : []),
    [rawIds]
  );
  const [resorts, setResorts] = useState<Resort[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (ids.length !== 2) {
        setError('Selecciona exactament dues estacions per comparar.');
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const result = await compareResorts(ids);
        if (!active) return;
        setResorts(result);
        setError(result.length === 2 ? null : 'No s’han trobat les dues estacions.');
      } catch (e) {
        if (!active) return;
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [ids]);

  if (loading || error || resorts.length !== 2) {
    return (
      <View style={[styles.container, styles.center]}>
        <Stack.Screen options={{ title: 'Comparar estacions' }} />
        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} />
        ) : (
          <Text style={styles.error}>{error ?? 'No s’han trobat les dues estacions.'}</Text>
        )}
      </View>
    );
  }

  const [first, second] = resorts;
  const values = (value: (resort: Resort) => string): [string, string] => [value(first), value(second)];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'Comparar estacions' }} />
      <Text style={styles.title}>Comparació d’estacions</Text>
      <Text style={styles.subtitle}>Compara les dades principals de cada domini esquiable.</Text>

      <View style={styles.table}>
        <View style={[styles.row, styles.headerRow]}>
          <Text style={styles.label} />
          <Text style={styles.headerValue}>{first.name}</Text>
          <Text style={styles.headerValue}>{second.name}</Text>
        </View>
        <ComparisonRow label="Ubicació" values={values((resort) => `${resort.region}, ${resort.country}`)} styles={styles} />
        <ComparisonRow
          label="Superfície"
          values={values((resort) => `${resort.skiAreaKm} km`)}
          styles={styles}
        />
        <ComparisonRow
          label="Cota base"
          values={values((resort) => `${resort.altitudeMeters.base.toLocaleString('ca-ES')} m`)}
          styles={styles}
        />
        <ComparisonRow
          label="Cota màxima"
          values={values((resort) => `${resort.altitudeMeters.summit.toLocaleString('ca-ES')} m`)}
          styles={styles}
        />
        {slopeOrder.map((slope) => (
          <ComparisonRow
            key={slope}
            label={`Pistes ${slopeLabels[slope].toLowerCase()}`}
            values={values((resort) => String(resort.slopes[slope]))}
            styles={styles}
          />
        ))}
        <ComparisonRow
          label="Neu"
          values={values((resort) => (resort.snowType ? snowLabels[resort.snowType] : 'No indicada'))}
          styles={styles}
        />
        <ComparisonRow
          label="Visibilitat"
          values={values((resort) =>
            resort.visibility === null
              ? 'No disponible'
              : resort.visibility
                ? visibilityLabels[resort.visibility]
                : 'No indicada'
          )}
          styles={styles}
        />
        <ComparisonRow
          label="Serveis"
          values={values((resort) => (resort.services.length ? resort.services.join(', ') : 'No indicats'))}
          styles={styles}
          last
        />
      </View>
    </ScrollView>
  );
}

function ComparisonRow({
  label,
  values,
  styles,
  last = false,
}: {
  label: string;
  values: [string, string];
  styles: ReturnType<typeof makeStyles>;
  last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{values[0]}</Text>
      <Text style={styles.value}>{values[1]}</Text>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, gap: 8 },
    center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
    title: { fontSize: 24, fontWeight: '700', color: colors.text },
    subtitle: { fontSize: 14, color: colors.textMuted, marginBottom: 8 },
    table: {
      backgroundColor: colors.card,
      borderColor: colors.cardBorder,
      borderWidth: 1,
      borderRadius: 16,
      overflow: 'hidden',
    },
    row: { flexDirection: 'row', alignItems: 'stretch', paddingVertical: 12, paddingHorizontal: 10 },
    headerRow: { backgroundColor: colors.chip },
    divider: { borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
    label: { width: 82, color: colors.textMuted, fontSize: 12, fontWeight: '600', alignSelf: 'center' },
    headerValue: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '700', textAlign: 'center', paddingHorizontal: 3 },
    value: { flex: 1, color: colors.text, fontSize: 13, textAlign: 'center', paddingHorizontal: 3, alignSelf: 'center' },
    error: { color: colors.danger, textAlign: 'center' },
  });
