import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme';

export function AccountButton() {
  const { colors } = useTheme();
  const { skier } = useAuth();

  return (
    <Pressable
      onPress={() => router.push('/login')}
      hitSlop={8}
      style={[
        styles.pill,
        {
          backgroundColor: colors.chip,
          borderColor: colors.cardBorder,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={skier ? `Esquiador actiu: ${skier.name}` : 'Inicia sessió'}
    >
      <Ionicons
        name={skier ? 'person-circle' : 'log-in-outline'}
        size={18}
        color={colors.primary}
      />
      <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
        {skier ? skier.name.split(' ')[0] : 'Convidat'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginLeft: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 140,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});
