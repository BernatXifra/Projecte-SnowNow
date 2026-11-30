import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RentalItem } from '../api/rentals';
import { Palette, useTheme } from '../theme';
import { fitLabel, itemDetail, itemTitle } from './rentalLabels';

export function RentalItemCard({ item }: { item: RentalItem }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const detail = itemDetail(item);

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Text style={styles.title}>{itemTitle(item)}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <Text style={styles.fit}>{fitLabel(item)}</Text>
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
      gap: 6,
    },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
    title: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
    detail: { fontSize: 15, fontWeight: '700', color: colors.primary, fontVariant: ['tabular-nums'] },
    fit: { fontSize: 13, color: colors.textMuted },
  });
