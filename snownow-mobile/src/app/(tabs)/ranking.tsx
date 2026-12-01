import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Resort, searchResorts } from '../../api/resorts';
import {
  getLeaderboard,
  getNearbySessions,
  getSessionById,
  getSkierSessions,
  getSkierStats,
  LeaderboardEntry,
  LeaderboardMetric,
  SkierSession,
  SkierStats,
} from '../../api/telemetry';
import { GpsRouteTrackerModal } from '../../components/GpsRouteTrackerModal';
import { RouteMapModal } from '../../components/RouteMapModal';
import { useAuth } from '../../context/AuthContext';
import { Palette, useTheme } from '../../theme';
import { dayFromToday, formatDay } from '../../utils/dates';

type ScreenTab = 'leaderboard' | 'sessions' | 'nearby';

const metrics: { key: LeaderboardMetric; label: string; format: (e: LeaderboardEntry) => string }[] = [
  { key: 'speed', label: 'Velocitat', format: (e) => `${e.maxSpeedKmh} km/h` },
  { key: 'distance', label: 'Distància', format: (e) => `${e.totalDistanceKm} km` },
  { key: 'vertical', label: 'Desnivell', format: (e) => `${e.totalVerticalDropMeters} m` },
];

function formatDurationShort(sec: number) {
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

export default function RankingScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const medalColors = [colors.gold, colors.silver, colors.bronze];
  const { skier } = useAuth();

  const [activeTab, setActiveTab] = useState<ScreenTab>('leaderboard');

  // Estacions compartides (filtre + selector de gravació)
  const [resorts, setResorts] = useState<Resort[]>([]);
  const [selectedResortId, setSelectedResortId] = useState<string | undefined>();

  // Rànquing
  const [metric, setMetric] = useState<LeaderboardMetric>('speed');
  const [onlyToday, setOnlyToday] = useState(true);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);

  // Les meves baixades i estadístiques
  const [mySessions, setMySessions] = useState<SkierSession[]>([]);
  const [myStats, setMyStats] = useState<SkierStats | null>(null);

  // Consultes 2dsphere ($near)
  const [nearbySessions, setNearbySessions] = useState<SkierSession[]>([]);
  const [nearbyLabel, setNearbyLabel] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modals de gravació GPS i Mapa 3D
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [mapSession, setMapSession] = useState<SkierSession | null>(null);
  const [loadingMap, setLoadingMap] = useState(false);

  const loadResorts = useCallback(async () => {
    try {
      const page = await searchResorts({ limit: 50 });
      setResorts(page.data);
    } catch {
      // Si falla, la resta del rànquing continua funcionant
    }
  }, []);

  const loadLeaderboard = useCallback(async () => {
    setError(null);
    const data = await getLeaderboard({
      metric,
      resortId: selectedResortId,
      date: onlyToday ? dayFromToday(0) : undefined,
      limit: 20,
    });
    setEntries(data);
  }, [metric, selectedResortId, onlyToday]);

  const loadMySessions = useCallback(async () => {
    if (!skier) {
      setMySessions([]);
      setMyStats(null);
      setError(null);
      return;
    }
    setError(null);
    const [sessions, stats] = await Promise.all([
      getSkierSessions({ skierId: skier.skierId, limit: 30 }),
      getSkierStats(skier.skierId).catch(() => null),
    ]);
    setMySessions(sessions);
    setMyStats(stats);
  }, [skier]);

  const loadNearby = useCallback(async (useBaqueiraDemo = false) => {
    setError(null);
    let lng = 0.9325;
    let lat = 42.6985;
    let label = 'Baqueira Beret (coords demo)';

    if (!useBaqueiraDemo) {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === 'granted') {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        lng = pos.coords.longitude;
        lat = pos.coords.latitude;
        label = `La teva ubicació (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
      }
    }

    setNearbyLabel(label);
    const found = await getNearbySessions(lng, lat, 25000);
    setNearbySessions(found);
  }, []);

  useEffect(() => {
    loadResorts();
  }, [loadResorts]);

  const refreshActiveTab = useCallback(async () => {
    try {
      if (activeTab === 'leaderboard') await loadLeaderboard();
      else if (activeTab === 'sessions') await loadMySessions();
      else await loadNearby();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [activeTab, loadLeaderboard, loadMySessions, loadNearby]);

  useEffect(() => {
    setLoading(true);
    refreshActiveTab().finally(() => setLoading(false));
  }, [refreshActiveTab]);

  useFocusEffect(
    useCallback(() => {
      if (activeTab === 'sessions') {
        loadMySessions().catch(() => {});
      }
    }, [activeTab, loadMySessions])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshActiveTab();
    setRefreshing(false);
  };

  const openRecorder = () => {
    if (!skier) {
      Alert.alert(
        'Cal iniciar sessió',
        'Inicia sessió o tria un esquiador demo per gravar una baixada al teu perfil.',
        [
          { text: 'Cancel·la', style: 'cancel' },
          { text: 'Inicia sessió', onPress: () => router.push('/login') },
        ]
      );
      return;
    }
    setTrackerOpen(true);
  };

  const openSessionMap = async (sessionId: string) => {
    setLoadingMap(true);
    try {
      const full = await getSessionById(sessionId);
      setMapSession(full);
    } catch (e) {
      Alert.alert('No s’ha pogut obrir el mapa', e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMap(false);
    }
  };

  const handleSessionSaved = (saved: SkierSession) => {
    setActiveTab('sessions');
    setMapSession(saved);
    void loadMySessions();
    void loadLeaderboard();
  };

  const currentMetric = metrics.find((m) => m.key === metric)!;

  return (
    <View style={styles.container}>
      {/* Botó principal d'enregistrament GPS */}
      <View style={styles.topAction}>
        <Pressable
          onPress={openRecorder}
          style={({ pressed }) => [styles.recordCta, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Ionicons name="navigate-circle" size={20} color={colors.onPrimary} />
          <Text style={styles.recordCtaText}>Gravar baixada GPS</Text>
        </Pressable>
      </View>

      {/* Selector de sub-vista: Rànquing / Les meves baixades / A prop */}
      <View style={styles.selector}>
        {(
          [
            { key: 'leaderboard', label: 'Rànquing' },
            { key: 'sessions', label: 'Baixades' },
            { key: 'nearby', label: 'A prop ($near)' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.segment, active && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab === 'leaderboard' && (
        <View style={styles.filtersBlock}>
          {/* Mètrica */}
          <View style={styles.selectorCompact}>
            {metrics.map((m) => (
              <Pressable
                key={m.key}
                onPress={() => setMetric(m.key)}
                style={[styles.segment, m.key === metric && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, m.key === metric && styles.segmentTextActive]}>
                  {m.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Període (Avui vs Històric) + Estacions */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Pressable
              onPress={() => setOnlyToday(true)}
              style={[styles.chip, onlyToday && styles.chipActive]}
            >
              <Text style={[styles.chipText, onlyToday && styles.chipTextActive]}>Avui</Text>
            </Pressable>
            <Pressable
              onPress={() => setOnlyToday(false)}
              style={[styles.chip, !onlyToday && styles.chipActive]}
            >
              <Text style={[styles.chipText, !onlyToday && styles.chipTextActive]}>Històric</Text>
            </Pressable>
            <Pressable
              onPress={() => setSelectedResortId(undefined)}
              style={[styles.chip, !selectedResortId && styles.chipActive]}
            >
              <Text style={[styles.chipText, !selectedResortId && styles.chipTextActive]}>
                Totes les estacions
              </Text>
            </Pressable>
            {resorts.map((r) => {
              const active = selectedResortId === r._id;
              return (
                <Pressable
                  key={r._id}
                  onPress={() => setSelectedResortId(active ? undefined : r._id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{r.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {loading ? (
        <ActivityIndicator style={styles.center} size="large" color={colors.primary} />
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <Pressable onPress={onRefresh} style={styles.retry}>
            <Text style={styles.retryText}>Torna-ho a provar</Text>
          </Pressable>
        </View>
      ) : activeTab === 'leaderboard' ? (
        <FlatList
          data={entries}
          keyExtractor={(item) => item.skierId}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {onlyToday
                ? 'Avui encara no hi ha sessions registrades. Prova "Històric" o grava una baixada!'
                : 'Encara no hi ha sessions registrades.'}
            </Text>
          }
          renderItem={({ item }) => {
            const medal = medalColors[item.rank - 1];
            const isMe = skier?.skierId === item.skierId;
            return (
              <View style={[styles.row, isMe && styles.rowHighlight]}>
                <View style={[styles.rank, { backgroundColor: medal ?? colors.chip }]}>
                  <Text style={[styles.rankText, { color: medal ? '#FFFFFF' : colors.text }]}>
                    {item.rank}
                  </Text>
                </View>
                <View style={styles.info}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name}>{item.skierName}</Text>
                    {isMe && (
                      <View style={styles.meBadge}>
                        <Text style={styles.meBadgeText}>Tu</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.resort}>
                    {item.resortName} · {item.sessionsCount} {item.sessionsCount === 1 ? 'sessió' : 'sessions'}
                  </Text>
                </View>
                <Text style={styles.value}>{currentMetric.format(item)}</Text>
              </View>
            );
          }}
        />
      ) : activeTab === 'sessions' ? (
        !skier ? (
          <View style={styles.center}>
            <Ionicons name="person-circle-outline" size={44} color={colors.textMuted} />
            <Text style={styles.empty}>
              Mode convidat: identifica’t per veure les teves baixades i estadístiques personals.
            </Text>
            <Pressable onPress={() => router.push('/login')} style={styles.retry}>
              <Text style={styles.retryText}>Identificar-me</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={mySessions}
            keyExtractor={(item) => item._id}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
            }
            ListHeaderComponent={
              myStats ? (
                <View style={styles.statsCard}>
                  <Text style={styles.statsTitle}>Resum de {myStats.skierName}</Text>
                  <View style={styles.statsGrid}>
                    <View style={styles.statBox}>
                      <Text style={styles.statVal}>{myStats.totalSessions}</Text>
                      <Text style={styles.statLbl}>Baixades</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statVal}>{myStats.overallMaxSpeedKmh} km/h</Text>
                      <Text style={styles.statLbl}>Vel. màx</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statVal}>{myStats.totalDistanceKm} km</Text>
                      <Text style={styles.statLbl}>Distància</Text>
                    </View>
                    <View style={styles.statBox}>
                      <Text style={styles.statVal}>{myStats.totalVerticalDropMeters} m</Text>
                      <Text style={styles.statLbl}>Desnivell</Text>
                    </View>
                  </View>
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <Text style={styles.empty}>
                Encara no tens baixades registrades amb aquest perfil. Prem "Gravar baixada GPS"!
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => openSessionMap(item._id)}
                style={({ pressed }) => [styles.sessionCard, pressed && { opacity: 0.75 }]}
              >
                <View style={styles.sessionTop}>
                  <Text style={styles.name}>{item.resortName}</Text>
                  <Text style={styles.sessionDate}>{formatDay(item.date)}</Text>
                </View>
                <View style={styles.sessionMetrics}>
                  <Text style={styles.sessionMetric}>
                    ⚡ {Math.round(item.topSpeedKmh)} km/h
                  </Text>
                  <Text style={styles.sessionMetric}>
                    📏 {(item.totalDistanceMeters / 1000).toFixed(2)} km
                  </Text>
                  <Text style={styles.sessionMetric}>
                    ⛰️ -{item.verticalDropMeters} m
                  </Text>
                  <Text style={styles.sessionMetric}>
                    ⏱️ {formatDurationShort(item.durationSeconds)}
                  </Text>
                </View>
                <View style={styles.mapHintRow}>
                  <Ionicons name="map-outline" size={14} color={colors.primary} />
                  <Text style={styles.mapHint}>Veure trajectòria en mapa 3D</Text>
                </View>
              </Pressable>
            )}
          />
        )
      ) : (
        <FlatList
          data={nearbySessions}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
          ListHeaderComponent={
            <View style={styles.nearbyHeader}>
              <Text style={styles.resort}>
                Consulta geoespacial `2dsphere` ($near · radi 25 km)
              </Text>
              {nearbyLabel && <Text style={styles.nearbyCoord}>{nearbyLabel}</Text>}
              <Pressable
                onPress={() => {
                  setLoading(true);
                  loadNearby(true).finally(() => setLoading(false));
                }}
                style={styles.demoGeoBtn}
              >
                <Ionicons name="location-outline" size={15} color={colors.primary} />
                <Text style={styles.demoGeoText}>Provar a prop de Baqueira Beret</Text>
              </Pressable>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              No s’han trobat sessions a menys de 25 km d’aquestes coordenades.
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openSessionMap(item._id)}
              style={({ pressed }) => [styles.sessionCard, pressed && { opacity: 0.75 }]}
            >
              <View style={styles.sessionTop}>
                <Text style={styles.name}>{item.skierName}</Text>
                <Text style={styles.sessionDate}>{item.resortName}</Text>
              </View>
              <View style={styles.sessionMetrics}>
                <Text style={styles.sessionMetric}>⚡ {Math.round(item.topSpeedKmh)} km/h</Text>
                <Text style={styles.sessionMetric}>
                  📏 {(item.totalDistanceMeters / 1000).toFixed(2)} km
                </Text>
                <Text style={styles.sessionMetric}>📅 {formatDay(item.date)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}

      {loadingMap && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      )}

      {skier && (
        <GpsRouteTrackerModal
          visible={trackerOpen}
          onClose={() => setTrackerOpen(false)}
          onSessionSaved={handleSessionSaved}
          resorts={resorts}
          initialResortId={selectedResortId}
          skier={skier}
        />
      )}

      <RouteMapModal
        visible={mapSession !== null}
        onClose={() => setMapSession(null)}
        session={mapSession}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    topAction: { paddingHorizontal: 16, paddingTop: 6 },
    recordCta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    recordCtaText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
    selector: {
      flexDirection: 'row',
      marginHorizontal: 16,
      marginTop: 10,
      marginBottom: 8,
      padding: 4,
      borderRadius: 10,
      backgroundColor: colors.chip,
    },
    selectorCompact: {
      flexDirection: 'row',
      marginHorizontal: 16,
      padding: 4,
      borderRadius: 10,
      backgroundColor: colors.chip,
    },
    filtersBlock: { gap: 8, marginBottom: 8 },
    chips: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
    chip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    chipTextActive: { color: colors.onPrimary },
    segment: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.card },
    segmentText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
    segmentTextActive: { color: colors.primary, fontWeight: '700' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
    error: { color: colors.danger, textAlign: 'center', marginBottom: 8 },
    retry: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primary },
    retryText: { color: colors.onPrimary, fontWeight: '600' },
    list: { paddingHorizontal: 16, paddingBottom: 24, gap: 8 },
    empty: { textAlign: 'center', color: colors.textMuted, marginTop: 24, paddingHorizontal: 12 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    rowHighlight: { borderColor: colors.primary, borderWidth: 1.5 },
    rank: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    rankText: { fontWeight: '700' },
    info: { flex: 1, marginHorizontal: 12 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    name: { fontSize: 16, fontWeight: '600', color: colors.text },
    meBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 6,
      backgroundColor: colors.chip,
    },
    meBadgeText: { fontSize: 11, fontWeight: '700', color: colors.primary },
    resort: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
    value: { fontSize: 16, fontWeight: '700', color: colors.primary },
    statsCard: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 10,
      marginBottom: 4,
    },
    statsTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
    statsGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
    statBox: {
      flex: 1,
      alignItems: 'center',
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.background,
    },
    statVal: { fontSize: 14, fontWeight: '700', color: colors.primary },
    statLbl: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
    sessionCard: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 8,
    },
    sessionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sessionDate: { fontSize: 12, color: colors.textMuted },
    sessionMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    sessionMetric: { fontSize: 13, fontWeight: '600', color: colors.text },
    mapHintRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    mapHint: { fontSize: 12, fontWeight: '600', color: colors.primary },
    nearbyHeader: {
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 6,
      marginBottom: 4,
    },
    nearbyCoord: { fontSize: 12, fontWeight: '600', color: colors.text },
    demoGeoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 999,
      backgroundColor: colors.chip,
      marginTop: 2,
    },
    demoGeoText: { fontSize: 12, fontWeight: '600', color: colors.primary },
    loadingOverlay: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.35)',
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
