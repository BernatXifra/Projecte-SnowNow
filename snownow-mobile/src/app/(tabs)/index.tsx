import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { API_URL, toQuery } from '../../api/client';
import { Resort, searchResorts } from '../../api/resorts';
import { Lift, Slope, SlopeOrLift } from '../../api/slopes';
import { SlopeDot, slopeOrder } from '../../components/ResortCard';
import { useSlopesLive } from '../../hooks/useSlopesLive';
import { Palette, useTheme } from '../../theme';

type View3D = 'list' | 'map';

// Mòdul 1: estat de pistes i remuntadors en temps real (WebSocket + Change Streams)
export default function PistesScreen() {
  const { colors, scheme } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [view, setView] = useState<View3D>('list');
  const [mapError, setMapError] = useState(false);
  const [resorts, setResorts] = useState<Resort[]>([]);
  const [resortId, setResortId] = useState<string>();
  const [resortsError, setResortsError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { items, loading, error, unavailable, live, refresh } = useSlopesLive(resortId);

  const loadResorts = async () => {
    try {
      const page = await searchResorts({ limit: 100 });
      setResorts(page.data);
      setResortId((current) => current ?? page.data[0]?._id);
      setResortsError(null);
    } catch (e) {
      setResortsError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    loadResorts();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([resorts.length === 0 ? loadResorts() : null, refresh()]);
    setRefreshing(false);
  };

  // Remuntadors primer (per la cua) i després pistes, de verda a negra
  const lifts = items.filter((i): i is Lift => i.type === 'lift').sort((a, b) => a.name.localeCompare(b.name));
  const slopes = items
    .filter((i): i is Slope => i.type === 'slope')
    .sort((a, b) => slopeOrder.indexOf(a.difficulty) - slopeOrder.indexOf(b.difficulty) || a.name.localeCompare(b.name));
  const sections = [
    { title: 'Remuntadors', data: lifts as SlopeOrLift[] },
    { title: 'Pistes', data: slopes as SlopeOrLift[] },
  ].filter((s) => s.data.length > 0);

  const openSlopes = slopes.filter((s) => s.status === 'open').length;
  const openLifts = lifts.filter((l) => l.status === 'open').length;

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

      {!unavailable && (
        <View style={styles.segmented}>
          {(['list', 'map'] as View3D[]).map((v) => {
            const active = v === view;
            return (
              <Pressable
                key={v}
                onPress={() => setView(v)}
                style={[styles.segment, active && styles.segmentActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {v === 'list' ? 'Llista' : 'Mapa 3D'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {!unavailable && items.length > 0 && (
        <View style={styles.summary}>
          <Text style={styles.summaryText}>
            <Text style={styles.strong}>{openSlopes}</Text>/{slopes.length} pistes obertes ·{' '}
            <Text style={styles.strong}>{openLifts}</Text>/{lifts.length} remuntadors
          </Text>
          <View style={styles.live} accessibilityLabel={live ? 'Actualitzant en directe' : 'Sense connexió en directe'}>
            <View style={[styles.liveDot, { backgroundColor: live ? colors.slopeGreen : colors.tabInactive }]} />
            <Text style={styles.liveText}>{live ? 'En directe' : 'Sense directe'}</Text>
          </View>
        </View>
      )}
    </View>
  );

  if (resortsError || (error && items.length === 0)) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.error}>{resortsError ?? error}</Text>
        <Pressable onPress={onRefresh} style={styles.retry} accessibilityRole="button">
          <Text style={styles.retryText}>Torna-ho a provar</Text>
        </Pressable>
      </View>
    );
  }

  // Mapa 3D: la pàgina /mapa del backend (mòdul 1) dins un WebView, amb l'estació i el tema de l'app.
  // La pàgina ja s'actualitza sola pel WebSocket.
  if (view === 'map' && resortId) {
    const mapUrl = `${API_URL}/mapa${toQuery({ resortId, embed: 1, theme: scheme === 'dark' ? 'dark' : undefined })}`;
    return (
      <View style={styles.container}>
        {header}
        {mapError ? (
          <View style={[styles.mapBox, styles.center]}>
            <Text style={styles.error}>No s’ha pogut carregar el mapa.</Text>
            <Pressable onPress={() => setMapError(false)} style={styles.retry} accessibilityRole="button">
              <Text style={styles.retryText}>Torna-ho a provar</Text>
            </Pressable>
          </View>
        ) : (
          <WebView
            key={mapUrl}
            source={{ uri: mapUrl }}
            style={styles.mapBox}
            javaScriptEnabled
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator style={StyleSheet.absoluteFill} color={colors.primary} size="large" />
            )}
            onError={() => setMapError(true)}
            onHttpError={() => setMapError(true)}
          />
        )}
      </View>
    );
  }

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.list}
      sections={sections}
      keyExtractor={(item) => item._id}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      ListHeaderComponent={header}
      renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator style={styles.loader} color={colors.primary} />
        ) : unavailable ? (
          <View style={styles.emptyBox}>
            <Ionicons name="construct-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Encara no disponible</Text>
            <Text style={styles.empty}>
              El servidor encara no té l’estat de les pistes. Quan estigui fet, aquí veuràs quines pistes i
              remuntadors estan oberts i les cues, actualitzat en directe.
            </Text>
          </View>
        ) : (
          <Text style={styles.empty}>Aquesta estació encara no té pistes registrades.</Text>
        )
      }
      renderItem={({ item }) => <SlopeRow item={item} styles={styles} colors={colors} />}
    />
  );
}

function SlopeRow({ item, styles, colors }: { item: SlopeOrLift; styles: Styles; colors: Palette }) {
  const open = item.status === 'open';
  const statusLabel = item.type === 'lift' ? (open ? 'Obert' : 'Tancat') : open ? 'Oberta' : 'Tancada';
  return (
    <View style={styles.row}>
      {item.type === 'slope' ? (
        <SlopeDot slope={item.difficulty} size={12} />
      ) : (
        <Ionicons name="git-commit-outline" size={16} color={colors.textMuted} />
      )}
      <Text style={styles.rowName}>{item.name}</Text>
      {item.type === 'lift' && open ? (
        <Text style={styles.wait}>{item.waitMinutes} min</Text>
      ) : null}
      <Text style={[styles.status, { color: open ? colors.slopeGreen : colors.danger }]}>{statusLabel}</Text>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
    list: { paddingBottom: 24 },
    header: { paddingTop: 4, gap: 12, marginBottom: 4 },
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
    segment: { flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
    segmentActive: { backgroundColor: colors.card },
    segmentText: { fontSize: 13, color: colors.textMuted, fontWeight: '500' },
    segmentTextActive: { color: colors.primary, fontWeight: '700' },
    mapBox: { flex: 1, marginTop: 8, backgroundColor: colors.background },
    summary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: 16,
      gap: 8,
    },
    summaryText: { flex: 1, fontSize: 13, color: colors.textMuted },
    strong: { color: colors.text, fontWeight: '700' },
    live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    liveDot: { width: 8, height: 8, borderRadius: 4 },
    liveText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginHorizontal: 16,
      marginTop: 16,
      marginBottom: 8,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginHorizontal: 16,
      marginBottom: 6,
      paddingHorizontal: 14,
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    rowName: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.text },
    wait: { fontSize: 13, color: colors.textMuted, fontVariant: ['tabular-nums'] },
    status: { fontSize: 13, fontWeight: '700' },
    loader: { marginTop: 32 },
    emptyBox: { alignItems: 'center', gap: 8, padding: 24, marginTop: 24 },
    emptyTitle: { fontSize: 18, fontWeight: '600', color: colors.text },
    empty: { textAlign: 'center', color: colors.textMuted, marginHorizontal: 16, marginTop: 16, lineHeight: 20 },
    error: { color: colors.danger, textAlign: 'center', marginBottom: 12 },
    retry: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.primary },
    retryText: { color: colors.onPrimary, fontWeight: '600' },
  });
