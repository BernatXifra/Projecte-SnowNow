import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import type { Resort } from '../api/resorts';
import {
  buildSessionPayload,
  createSkierSession,
  SkierSession,
} from '../api/telemetry';
import type { SkierProfile } from '../api/skiers';
import { Palette, useTheme } from '../theme';
import {
  attachRouteUpdateCallback,
  buildDemoSkiRun,
  checkActiveRouteOnStartup,
  RouteTrackingState,
  startGpsTracking,
  stopGpsTracking,
} from '../utils/gpsTracker';

interface GpsRouteTrackerModalProps {
  visible: boolean;
  onClose: () => void;
  onSessionSaved: (session: SkierSession) => void;
  resorts: Resort[];
  initialResortId?: string;
  skier: SkierProfile;
}

function formatTime(totalSec: number) {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function GpsRouteTrackerModal({
  visible,
  onClose,
  onSessionSaved,
  resorts,
  initialResortId,
  skier,
}: GpsRouteTrackerModalProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [selectedResortId, setSelectedResortId] = useState<string | undefined>(
    initialResortId ?? resorts[0]?._id
  );
  const [isTracking, setIsTracking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [distanceKm, setDistanceKm] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [maxSpeedKmh, setMaxSpeedKmh] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [currentAltitudeM, setCurrentAltitudeM] = useState<number | null>(null);
  const [elevationGainM, setElevationGainM] = useState(0);
  const [elevationLossM, setElevationLossM] = useState(0);
  const [coordinatesCount, setCoordinatesCount] = useState(0);
  const [keepScreenAwake, setKeepScreenAwake] = useState(true);

  const startTimeRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!selectedResortId && resorts.length > 0) {
      setSelectedResortId(initialResortId ?? resorts[0]._id);
    }
  }, [resorts, initialResortId, selectedResortId]);

  const selectedResort =
    resorts.find((r) => r._id === selectedResortId) ?? resorts[0];

  const startUiTimer = (startMs: number | null) => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (!startMs) return;

    timerRef.current = setInterval(() => {
      const realElapsed = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      setElapsedSeconds(realElapsed);
    }, 1000);
  };

  const applyTrackingState = (state: RouteTrackingState) => {
    setDistanceKm(state.distanceKm);
    setCurrentSpeedKmh(state.currentSpeedKmh);
    setMaxSpeedKmh(state.maxSpeedKmh);
    setCurrentAltitudeM(state.currentAltitudeM);
    setElevationGainM(state.elevationGainM);
    setElevationLossM(state.elevationLossM);
    setCoordinatesCount(state.coordinatesCount);
  };

  useEffect(() => {
    if (!visible) return;
    checkActiveRouteOnStartup().then((existing) => {
      if (existing && existing.isTracking) {
        setIsTracking(true);
        applyTrackingState(existing);
        if (existing.resortId) setSelectedResortId(existing.resortId);
        startTimeRef.current = existing.startTime;
        startUiTimer(existing.startTime);
        attachRouteUpdateCallback(applyTrackingState);
      }
    });
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [visible]);

  const resetMetrics = () => {
    setDistanceKm(0);
    setCurrentSpeedKmh(0);
    setMaxSpeedKmh(0);
    setCurrentAltitudeM(null);
    setElevationGainM(0);
    setElevationLossM(0);
    setCoordinatesCount(0);
    setElapsedSeconds(0);
  };

  const handleStart = async () => {
    if (!selectedResort) {
      Alert.alert('Cap estació disponible', 'Cal que hi hagi almenys una estació per registrar la sessió.');
      return;
    }

    const res = await startGpsTracking(
      applyTrackingState,
      keepScreenAwake,
      selectedResort._id
    );

    if (!res.success) {
      Alert.alert('Error GPS', res.error || 'No s’ha pogut activar el GPS.');
      return;
    }

    const now = Date.now();
    startTimeRef.current = now;
    setIsTracking(true);
    resetMetrics();
    startUiTimer(now);
  };

  const handleFinish = async () => {
    if (!selectedResort) return;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    setSaving(true);
    try {
      const result = await stopGpsTracking();
      setIsTracking(false);
      startTimeRef.current = null;

      if (result.coordinates.length === 0) {
        Alert.alert(
          'Sense punts GPS',
          'No s’ha pogut capturar cap coordenada GPS abans d’aturar. Pots provar la baixada simulada si ets en interiors.'
        );
        return;
      }

      const payload = buildSessionPayload(result, skier, selectedResort);
      const saved = await createSkierSession(payload);
      onSessionSaved(saved);
      onClose();
    } catch (e) {
      Alert.alert(
        'Error desant la sessió',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSimulateDemo = async () => {
    if (!selectedResort) {
      Alert.alert('Cap estació disponible', 'Cal tenir estacions carregades per desar una baixada.');
      return;
    }
    setSaving(true);
    try {
      const demoRoute = buildDemoSkiRun(selectedResort.name);
      const payload = buildSessionPayload(demoRoute, skier, selectedResort);
      const saved = await createSkierSession(payload);
      onSessionSaved(saved);
      onClose();
    } catch (e) {
      Alert.alert(
        'Error desant la baixada simulada',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    Alert.alert('Descartar baixada?', 'Les dades GPS en curs no es desaran.', [
      { text: 'Continuar gravant', style: 'cancel' },
      {
        text: 'Descartar',
        style: 'destructive',
        onPress: async () => {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          await stopGpsTracking();
          setIsTracking(false);
          startTimeRef.current = null;
          resetMetrics();
          onClose();
        },
      },
    ]);
  };

  const hours = elapsedSeconds / 3600;
  const currentAvgSpeed = hours > 0 && distanceKm > 0 ? (distanceKm / hours).toFixed(1) : '0';

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={isTracking ? handleCancel : onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="snow" size={22} color={colors.primary} />
              <View>
                <Text style={styles.headerTitle}>Telemetria GPS en directe</Text>
                <Text style={styles.headerSub}>
                  {skier.name} ({skier.skierId})
                </Text>
              </View>
            </View>
            <Pressable onPress={isTracking ? handleCancel : onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={28} color={colors.textMuted} />
            </Pressable>
          </View>

          {!isTracking && resorts.length > 0 && (
            <View style={styles.resortPicker}>
              <Text style={styles.pickerLabel}>Estació de la baixada</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {resorts.map((r) => {
                  const active = r._id === selectedResort?._id;
                  return (
                    <Pressable
                      key={r._id}
                      onPress={() => setSelectedResortId(r._id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{r.name}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          <View style={styles.speedometer}>
            <Text style={styles.speedNumber}>{currentSpeedKmh}</Text>
            <Text style={styles.speedUnit}>KM/H</Text>
            <Text style={styles.speedLabel}>
              {isTracking
                ? `Gravant a ${selectedResort?.name ?? 'pista'}`
                : 'A punt per començar la sessió'}
            </Text>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricVal}>{distanceKm} km</Text>
              <Text style={styles.metricLabel}>Distància</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.metricCell}>
              <Text style={styles.metricVal}>{formatTime(elapsedSeconds)}</Text>
              <Text style={styles.metricLabel}>Temps real</Text>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricVal}>{maxSpeedKmh} km/h</Text>
              <Text style={styles.metricLabel}>Vel. punta</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.metricCell}>
              <Text style={styles.metricVal}>{currentAvgSpeed} km/h</Text>
              <Text style={styles.metricLabel}>Vel. mitjana</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.metricCell}>
              <Text style={[styles.metricVal, { color: colors.primary }]}>
                -{elevationLossM} m
              </Text>
              <Text style={styles.metricLabel}>Desnivell -D</Text>
            </View>
          </View>

          {isTracking && (
            <View style={styles.statusRow}>
              <View style={styles.statusTag}>
                <Ionicons name="trending-up" size={14} color={colors.primary} />
                <Text style={styles.statusTagText}>
                  Alt: {currentAltitudeM !== null ? `${currentAltitudeM} m` : '--'} · +{elevationGainM} m
                </Text>
              </View>
              <View style={styles.statusTag}>
                <Ionicons name="navigate" size={14} color={colors.primary} />
                <Text style={styles.statusTagText}>{coordinatesCount} punts GPS</Text>
              </View>
            </View>
          )}

          <View style={styles.awakeRow}>
            <Ionicons name="sunny-outline" size={18} color={colors.textMuted} />
            <Text style={styles.awakeText}>Mantenir pantalla encesa</Text>
            <Switch
              value={keepScreenAwake}
              onValueChange={setKeepScreenAwake}
              trackColor={{ false: colors.chip, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.actions}>
            {!isTracking ? (
              <>
                <Pressable
                  onPress={handleStart}
                  disabled={saving}
                  style={({ pressed }) => [styles.primaryBtn, (saving || pressed) && { opacity: 0.8 }]}
                >
                  <Ionicons name="play" size={20} color={colors.onPrimary} />
                  <Text style={styles.primaryBtnText}>Començar baixada GPS</Text>
                </Pressable>

                <Pressable
                  onPress={handleSimulateDemo}
                  disabled={saving}
                  style={({ pressed }) => [styles.demoBtn, (saving || pressed) && { opacity: 0.7 }]}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <>
                      <Ionicons name="flask-outline" size={16} color={colors.primary} />
                      <Text style={styles.demoBtnText}>Simular baixada de prova (sense GPS)</Text>
                    </>
                  )}
                </Pressable>
              </>
            ) : (
              <Pressable
                onPress={handleFinish}
                disabled={saving}
                style={({ pressed }) => [styles.stopBtn, (saving || pressed) && { opacity: 0.8 }]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons name="stop" size={20} color="#FFFFFF" />
                    <Text style={styles.primaryBtnText}>Finalitzar i desar sessió</Text>
                  </>
                )}
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(6, 12, 22, 0.72)',
      justifyContent: 'flex-end',
    },
    modalCard: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 18,
      gap: 14,
      borderTopWidth: 1,
      borderColor: colors.cardBorder,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    headerTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
    headerSub: { fontSize: 12, color: colors.textMuted },
    resortPicker: { gap: 6 },
    pickerLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    chips: { flexDirection: 'row', gap: 6 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: colors.chip,
    },
    chipActive: { backgroundColor: colors.primary },
    chipText: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
    chipTextActive: { color: colors.onPrimary },
    speedometer: {
      alignItems: 'center',
      paddingVertical: 14,
      borderRadius: 16,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    speedNumber: { fontSize: 54, fontWeight: '800', color: colors.primary, lineHeight: 58 },
    speedUnit: { fontSize: 12, fontWeight: '700', color: colors.textMuted, letterSpacing: 1 },
    speedLabel: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.background,
      borderRadius: 14,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    metricCell: { flex: 1, alignItems: 'center', gap: 2 },
    metricVal: { fontSize: 15, fontWeight: '700', color: colors.text },
    metricLabel: { fontSize: 11, color: colors.textMuted },
    divider: { width: 1, height: 24, backgroundColor: colors.border },
    statusRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    statusTag: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: colors.chip,
    },
    statusTagText: { fontSize: 12, fontWeight: '600', color: colors.text },
    awakeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 4,
    },
    awakeText: { flex: 1, fontSize: 13, color: colors.textMuted },
    actions: { gap: 8, paddingBottom: 8 },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.primary,
    },
    stopBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 14,
      borderRadius: 14,
      backgroundColor: colors.danger,
    },
    primaryBtnText: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
    demoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 10,
      borderRadius: 12,
      backgroundColor: colors.chip,
    },
    demoBtnText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  });
