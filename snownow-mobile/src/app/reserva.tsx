import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { createReservation, RentalCategory, ReservationResult } from '../api/rentals';
import { categoryLabels, categoryOrder, itemDetail, itemTitle, measurementInfo } from '../components/rentalLabels';
import { currentSkier } from '../session';
import { Palette, useTheme } from '../theme';
import { addDays, dayFromToday, formatDay } from '../utils/dates';

const startOptions = [
  { label: 'Avui', offset: 0 },
  { label: 'Demà', offset: 1 },
  { label: 'Passat demà', offset: 2 },
];
const MAX_DAYS = 14;

const isCategory = (value: unknown): value is RentalCategory =>
  typeof value === 'string' && (categoryOrder as string[]).includes(value);

// Formulari de reserva. El backend tria sol una peça compatible amb la mida i lliure aquells dies.
export default function ReservaScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const params = useLocalSearchParams<{ resortId: string; resortName?: string; category?: string }>();

  const [category, setCategory] = useState<RentalCategory>(isCategory(params.category) ? params.category : 'skis');
  const [measurementText, setMeasurementText] = useState('');
  const [startOffset, setStartOffset] = useState(0);
  const [days, setDays] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReservationResult | null>(null);

  const info = measurementInfo[category];
  const measurement = Number(measurementText.replace(',', '.'));
  const validMeasurement = measurementText.trim() !== '' && Number.isFinite(measurement) && measurement > 0;
  const startDate = dayFromToday(startOffset);
  const endDate = addDays(startDate, days); // dia de retorn

  const submit = async () => {
    if (!validMeasurement || !params.resortId) return;
    setSubmitting(true);
    setError(null);
    try {
      const reservation = await createReservation({
        resortId: params.resortId,
        skierId: currentSkier.id,
        category,
        measurement,
        startDate,
        endDate,
      });
      setResult(reservation);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const detail = result.item ? itemDetail(result.item) : undefined;
    return (
      <View style={[styles.container, styles.done]}>
        <Ionicons name="checkmark-circle" size={56} color={colors.primary} />
        <Text style={styles.doneTitle}>Reserva confirmada</Text>
        <Text style={styles.doneText}>
          {result.item ? `T'hem assignat: ${itemTitle(result.item)}` : `T'hem assignat material de ${categoryLabels[result.category].toLowerCase()}`}
          {detail ? ` · ${detail}` : ''}
        </Text>
        <Text style={styles.doneText}>
          Recollida {formatDay(result.reservation.startDate)} · retorn {formatDay(result.reservation.endDate)}
        </Text>
        <Pressable style={styles.cta} onPress={() => router.back()} accessibilityRole="button">
          <Text style={styles.ctaText}>Fet</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {params.resortName ? <Text style={styles.resort}>{params.resortName}</Text> : null}

      <View style={styles.field}>
        <Text style={styles.label}>Què vols llogar?</Text>
        <View style={styles.segmented}>
          {categoryOrder.map((c) => {
            const active = c === category;
            return (
              <Pressable
                key={c}
                onPress={() => setCategory(c)}
                style={[styles.segment, active && styles.segmentActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{categoryLabels[c]}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{info.question}</Text>
        <View style={styles.inputRow}>
          <TextInput
            value={measurementText}
            onChangeText={setMeasurementText}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            accessibilityLabel={`${info.question} en ${info.unit}`}
          />
          <Text style={styles.unit}>{info.unit}</Text>
        </View>
        <Text style={styles.hint}>Amb aquesta mida et triem una peça que et vagi bé.</Text>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Quan la recolliràs?</Text>
        <View style={styles.chips}>
          {startOptions.map((option) => {
            const active = option.offset === startOffset;
            return (
              <Pressable
                key={option.label}
                onPress={() => setStartOffset(option.offset)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>Quants dies?</Text>
        <View style={styles.stepper}>
          <Pressable
            onPress={() => setDays((d) => Math.max(1, d - 1))}
            disabled={days <= 1}
            style={[styles.stepButton, days <= 1 && styles.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Un dia menys"
          >
            <Ionicons name="remove" size={20} color={colors.primary} />
          </Pressable>
          <Text style={styles.stepValue}>{days === 1 ? '1 dia' : `${days} dies`}</Text>
          <Pressable
            onPress={() => setDays((d) => Math.min(MAX_DAYS, d + 1))}
            disabled={days >= MAX_DAYS}
            style={[styles.stepButton, days >= MAX_DAYS && styles.disabled]}
            accessibilityRole="button"
            accessibilityLabel="Un dia més"
          >
            <Ionicons name="add" size={20} color={colors.primary} />
          </Pressable>
        </View>
        <Text style={styles.hint}>
          Recollida {formatDay(startDate)} · retorn {formatDay(endDate)}
        </Text>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        onPress={submit}
        disabled={!validMeasurement || submitting}
        style={[styles.cta, (!validMeasurement || submitting) && styles.disabled]}
        accessibilityRole="button"
      >
        {submitting ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <Text style={styles.ctaText}>Confirma la reserva</Text>
        )}
      </Pressable>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, gap: 22 },
    resort: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
    field: { gap: 8 },
    label: { fontSize: 15, fontWeight: '700', color: colors.text },
    hint: { fontSize: 13, color: colors.textMuted },
    segmented: { flexDirection: 'row', padding: 4, borderRadius: 10, backgroundColor: colors.chip },
    segment: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.card },
    segmentText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
    segmentTextActive: { color: colors.primary, fontWeight: '700' },
    inputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    input: { flex: 1, paddingVertical: 12, fontSize: 20, fontWeight: '600', color: colors.text },
    unit: { fontSize: 16, color: colors.textMuted },
    chips: { flexDirection: 'row', gap: 6 },
    chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.chip },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
    chipTextActive: { color: colors.onPrimary },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    stepButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.chip,
    },
    stepValue: { fontSize: 17, fontWeight: '600', color: colors.text, minWidth: 70, textAlign: 'center' },
    disabled: { opacity: 0.4 },
    error: { color: colors.danger, fontSize: 14 },
    cta: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', backgroundColor: colors.primary, alignSelf: 'stretch' },
    ctaText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
    done: { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    doneTitle: { fontSize: 22, fontWeight: '700', color: colors.text },
    doneText: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  });
