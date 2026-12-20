import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FormControlRow } from '@/components/ui/form';
import { accents, colors, spacing, type } from '@/constants/theme';
import { parseLocalDate, toIsoDate, todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';

/**
 * A date in a form. `optional` adds "Add" when it's empty ('') and a clear button when set,
 * since a date picker alone can't say "no date".
 */
export function DateRow({
  label,
  value,
  onChange,
  optional,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (iso: string) => void;
  optional?: boolean;
  disabled?: boolean;
}) {
  if (optional && !value) {
    return (
      <FormControlRow label={label}>
        <Pressable
          onPress={() => {
            haptics.selection();
            onChange(todayIso());
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={`Add ${label.toLowerCase()}`}
          hitSlop={8}>
          <Text style={[type.body, { color: accents.finances }]}>Add</Text>
        </Pressable>
      </FormControlRow>
    );
  }
  return (
    <FormControlRow label={label}>
      <View style={styles.row}>
        <DateTimePicker
          value={parseLocalDate(value) ?? new Date()}
          mode="date"
          display="compact"
          accentColor={accents.finances as string}
          disabled={disabled}
          onValueChange={(_, date) => onChange(toIsoDate(date))}
        />
        {optional && (
          <Pressable
            onPress={() => {
              haptics.selection();
              onChange('');
            }}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${label.toLowerCase()}`}
            hitSlop={8}>
            <SymbolView name="xmark.circle.fill" size={20} tintColor={colors.tertiaryLabel} />
          </Pressable>
        )}
      </View>
    </FormControlRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
