import { StyleSheet, Text, View } from 'react-native';

import { financeSurfaces, radius, spacing, tabularNums } from '@/constants/theme';
import { Currencyformatter } from '@/lib/finance/utils/currency';

const fmt = (n: number) => Currencyformatter.format(n);

/** A solid colored summary tile (Income & Expenses, Targets). `color` is a hex from `financeSurfaces.tile`. */
export function ColorTile({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={[styles.tile, { backgroundImage: `linear-gradient(135deg, ${color} 0%, ${color}dd 100%)` }]} accessible accessibilityLabel={`${label}: ${fmt(value)}`}>
      <Text style={styles.tileLabel}>{label.toUpperCase()}</Text>
      <Text style={[styles.tileValue, tabularNums]} numberOfLines={1} adjustsFontSizeToFit>
        {fmt(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { flex: 1, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', alignItems: 'center', gap: 2 },
  tileLabel: { color: financeSurfaces.onTile.secondary, fontSize: 10, fontWeight: '600', letterSpacing: 0.6 },
  tileValue: { color: financeSurfaces.onTile.primary, fontSize: 20, fontWeight: '700' },
});
