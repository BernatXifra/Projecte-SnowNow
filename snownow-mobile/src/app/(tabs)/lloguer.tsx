import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiError } from '../../api/client';
import {
  cancelReservation,
  getInventory,
  getSkierReservations,
  RentalCategory,
  RentalItem,
  reservationItem,
  ReservationResult,
} from '../../api/rentals';
import { Resort, searchResorts } from '../../api/resorts';
import { RentalItemCard } from '../../components/RentalItemCard';
import { categoryLabels, categoryOrder, itemTitle } from '../../components/rentalLabels';
import { useAuth } from '../../context/AuthContext';
import { Palette, useTheme } from '../../theme';
import { dayFromToday, formatDay, formatRentalReturnDay } from '../../utils/dates';

export default function LloguerScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { skier } = useAuth();

  const [resorts, setResorts] = useState<Resort[]>([]);
  const [resortId, setResortId] = useState<string>();
  const [category, setCategory] = useState<RentalCategory>('skis');

  const [items, setItems] = useState<RentalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reservations, setReservations] = useState<ReservationResult[]>([]);
  const [reservationsNote, setReservationsNote] = useState<string | null>(null);
  const [reservationToCancel, setReservationToCancel] = useState<ReservationResult | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const cancelledIds = useRef(new Set<string>());

  const resort = resorts.find((r) => r._id === resortId);
  const today = dayFromToday(0);
  // endDate és exclusiva: si coincideix amb avui, l'últim dia d'ús va ser ahir.
  const activeReservations = reservations.filter((r) => r.reservation.endDate.slice(0, 10) > today);
  const pastReservations = reservations.filter((r) => r.reservation.endDate.slice(0, 10) <= today);

  // Les estacions per triar on es lloga (fa servir la cerca del mòdul 2)
  const loadResorts = useCallback(async () => {
    const page = await searchResorts({ limit: 100 });
    setResorts(page.data);
    setResortId((current) => current ?? page.data[0]?._id);
    if (page.data.length === 0) setLoading(false);
  }, []);

  const loadItems = useCallback(async () => {
    if (!resortId) return;
    try {
      setItems(await getInventory(resortId, category));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [resortId, category]);

  const loadReservations = useCallback(async () => {
    if (!skier) {
      setReservations([]);
      setReservationsNote(null);
      return;
    }
    try {
      const all = await getSkierReservations(skier.skierId);
      setReservations(all.filter((r) => r.reservation.status === 'confirmed' && !cancelledIds.current.has(r.reservation._id)));
      setReservationsNote(null);
    } catch (e) {
      setReservationsNote(
        e instanceof ApiError && e.status === 404
          ? 'La llista de reserves no està disponible al servidor.'
          : 'No s’han pogut carregar les teves reserves.'
      );
    }
  }, [skier]);

  useEffect(() => {
    loadResorts().catch((e) => {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    });
  }, [loadResorts]);

  useEffect(() => {
    if (!resortId) return;
    setLoading(true);
    loadItems().finally(() => setLoading(false));
  }, [loadItems, resortId]);

  // En tornar del formulari de reserva, la llista de reserves s'actualitza
  useFocusEffect(
    useCallback(() => {
      loadReservations();
    }, [loadReservations])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (resorts.length === 0) await loadResorts();
      await Promise.all([loadItems(), loadReservations()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setRefreshing(false);
  };

  const closeCancellation = () => {
    if (!cancelling) setReservationToCancel(null);
  };

  const confirmCancel = async () => {
    if (!reservationToCancel || cancelling) return;
    const id = reservationToCancel.reservation._id;
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelReservation(id);
      // Un llistat en curs encara pot portar la reserva amb l'estat anterior.
      cancelledIds.current.add(id);
      setReservations((current) => current.filter((r) => r.reservation._id !== id));
      setReservationToCancel(null);
    } catch (e) {
      setCancelError(e instanceof Error ? e.message : 'No s’ha pogut anul·lar la reserva.');
    } finally {
      setCancelling(false);
    }
  };

  const openForm = () => {
    if (!skier) {
      Alert.alert(
        'Cal identificar-se',
        'Estàs en mode convidat. Inicia sessió per poder reservar material de lloguer.',
        [
          { text: 'Cancel·la', style: 'cancel' },
          { text: 'Identificar-me', onPress: () => router.push('/login') },
        ]
      );
      return;
    }
    if (!resort) return;
    router.push({
      pathname: '/reserva',
      params: { resortId: resort._id, resortName: resort.name, category },
    });
  };

  const renderReservation = (r: ReservationResult, canCancel: boolean) => (
    <View key={r.reservation._id} style={styles.reservation}>
      <View style={styles.reservationInfo}>
        <Text style={styles.reservationTitle}>{itemTitle(reservationItem(r))}</Text>
        <Text style={styles.note}>
          {categoryLabels[r.category]} · {r.resortName ?? resorts.find((station) => station._id === r.resortId)?.name ?? 'Estació no disponible'}
        </Text>
        <Text style={styles.note}>
          {formatDay(r.reservation.startDate)} → {formatRentalReturnDay(r.reservation.endDate)}
        </Text>
      </View>
      {canCancel ? (
        <Pressable
          onPress={() => {
            setCancelError(null);
            setReservationToCancel(r);
          }}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Text style={styles.cancel}>Anul·la</Text>
        </Pressable>
      ) : null}
    </View>
  );

  const header = (
    <View style={styles.header}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {resorts.map((r) => {
          const active = r._id === resortId;
          return (
            <Pressable
              key={r._id}
              onPress={() => setResortId(r._id)}
              style={[styles.chip, active && styles.chipActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{r.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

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

      <Pressable
        onPress={openForm}
        disabled={!resort}
        style={({ pressed }) => [styles.cta, (!resort || pressed) && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        <Text style={styles.ctaText}>Reserva {categoryLabels[category].toLowerCase()}</Text>
      </Pressable>

      <View style={styles.section}>
        <Text style={styles.cardTitle}>Les meves reserves</Text>
        {!skier ? (
          <View style={styles.guestBox}>
            <Text style={styles.note}>
              Mode convidat: identifica’t per veure i gestionar les teves reserves.
            </Text>
            <Pressable
              onPress={() => router.push('/login')}
              style={styles.guestLoginBtn}
              accessibilityRole="button"
            >
              <Text style={styles.guestLoginText}>Identificar-me</Text>
            </Pressable>
          </View>
        ) : reservationsNote ? (
          <Text style={styles.note}>{reservationsNote}</Text>
        ) : (
          <>
            <View style={styles.reservationGroup}>
              <Text style={styles.reservationGroupTitle} accessibilityRole="header">Reserves actives</Text>
              {activeReservations.length > 0
                ? activeReservations.map((r) => renderReservation(r, true))
                : <Text style={styles.note}>No tens cap reserva activa.</Text>}
            </View>
            {pastReservations.length > 0 ? (
              <View style={styles.reservationGroup}>
                <Text style={styles.reservationGroupTitle} accessibilityRole="header">Reserves passades</Text>
                {pastReservations.map((r) => renderReservation(r, false))}
              </View>
            ) : null}
          </>
        )}
      </View>

      <Text style={styles.sectionTitle}>
        Catàleg {resort ? `· ${resort.name}` : ''}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <Modal visible={reservationToCancel !== null} transparent onRequestClose={closeCancellation}>
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog} accessibilityViewIsModal>
            <Text style={styles.cardTitle}>Anul·lar la reserva?</Text>
            <Text style={styles.note}>
              {reservationToCancel ? itemTitle(reservationItem(reservationToCancel)) : ''}
            </Text>
            {cancelError ? <Text style={styles.cancel} accessibilityRole="alert">{cancelError}</Text> : null}
            <View style={styles.dialogActions}>
              <Pressable onPress={closeCancellation} disabled={cancelling} style={styles.dialogButton} accessibilityRole="button">
                <Text style={styles.cardTitle}>Torna enrere</Text>
              </Pressable>
              <Pressable onPress={confirmCancel} disabled={cancelling} style={styles.dialogButton} accessibilityRole="button">
                {cancelling ? <ActivityIndicator color={colors.danger} /> : <Text style={styles.cancel}>Confirma l’anul·lació</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {error && items.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <Pressable onPress={onRefresh} style={styles.retry}>
            <Text style={styles.retryText}>Torna-ho a provar</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={loading ? [] : items}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator style={styles.loader} color={colors.primary} />
            ) : (
              <Text style={styles.empty}>
                {resorts.length === 0
                  ? 'Encara no hi ha estacions registrades.'
                  : `Aquesta estació encara no té ${categoryLabels[category].toLowerCase()} de lloguer.`}
              </Text>
            )
          }
          renderItem={({ item }) => (
            <View style={styles.itemRow}>
              <RentalItemCard item={item} />
            </View>
          )}
        />
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { paddingBottom: 24, gap: 10 },
    header: { paddingTop: 4, gap: 14 },
    chips: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.chip },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
    chipTextActive: { color: colors.onPrimary },
    segmented: {
      flexDirection: 'row',
      marginHorizontal: 16,
      padding: 4,
      borderRadius: 10,
      backgroundColor: colors.chip,
    },
    segment: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.card },
    segmentText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
    segmentTextActive: { color: colors.primary, fontWeight: '700' },
    cta: {
      marginHorizontal: 16,
      paddingVertical: 13,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: colors.primary,
    },
    ctaText: { color: colors.onPrimary, fontSize: 16, fontWeight: '700' },
    section: {
      marginHorizontal: 16,
      padding: 14,
      gap: 10,
      borderRadius: 16,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginHorizontal: 16 },
    cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    itemRow: { marginHorizontal: 16 },
    reservationGroup: { gap: 8 },
    reservationGroupTitle: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
    reservation: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    reservationInfo: { flex: 1 },
    reservationTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
    cancel: { color: colors.danger, fontWeight: '600' },
    dialogBackdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(0, 0, 0, 0.55)' },
    dialog: { width: '100%', maxWidth: 400, gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.card },
    dialogActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
    dialogButton: { padding: 8 },
    note: { fontSize: 13, color: colors.textMuted },
    guestBox: { gap: 8 },
    guestLoginBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.primary,
    },
    guestLoginText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    loader: { marginTop: 24 },
    error: { color: colors.danger, textAlign: 'center', marginBottom: 12 },
    retry: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primary },
    retryText: { color: colors.onPrimary, fontWeight: '600' },
    empty: { textAlign: 'center', color: colors.textMuted, marginTop: 16, marginHorizontal: 16 },
  });
