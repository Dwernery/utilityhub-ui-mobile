import { MenuView } from '@expo/ui/community/menu';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateRow } from '@/components/finance/targets/date-row';
import { FormControlRow, FormSection, FormTextField } from '@/components/ui/form';
import { FormSheetToolbar } from '@/components/ui/form-sheet-toolbar';
import { SheetCloseButton } from '@/components/ui/sheet-close-button';
import { accents, colors, spacing, type } from '@/constants/theme';
import { useToast } from '@/context/toast';
import { useKeyboardInset } from '@/hooks/use-keyboard-inset';
import { useSaveTarget, useTargets } from '@/lib/finance/hooks';
import type { TargetKind } from '@/lib/finance/types';
import {
  defaultFrequency,
  emptyTargetForm,
  FREQUENCIES,
  frequencyLabel,
  KIND_INFO,
  TARGET_KINDS,
  targetFormToRequest,
  targetToForm,
  type TargetForm,
} from '@/lib/finance/utils/targets';
import { haptics } from '@/lib/haptics';
import { parseIdParam } from '@/lib/routeParams';

/** Add (`id = new`, with `kind`) or edit a target. */
export default function TargetEditSheet() {
  const params = useLocalSearchParams<{ id: string; kind?: string }>();
  const { data: targets = [] } = useTargets();

  if (params.id === 'new') {
    const kind = TARGET_KINDS.includes(params.kind as TargetKind) ? (params.kind as TargetKind) : 'PAYMENT';
    return <Form key="new" title={`New ${KIND_INFO[kind].label}`} initial={emptyTargetForm(kind)} />;
  }

  const existing = targets.find((t) => t.id === parseIdParam(params.id));
  if (!existing) return <Missing />;
  return <Form key={existing.id} id={existing.id} title="Edit Target" initial={targetToForm(existing)} />;
}

function Missing() {
  return (
    <>
      <Stack.Screen options={{ title: 'Target' }} />
      <SheetCloseButton />
      <View style={styles.missing}>
        <Text style={[type.subheadline, { color: colors.secondaryLabel }]}>This target no longer exists.</Text>
      </View>
    </>
  );
}

const AMOUNT_LABEL: Record<TargetKind, string> = { PAYMENT: 'Total to pay', CONTRIBUTION: 'Limit' };
const NAME_PLACEHOLDER: Record<TargetKind, string> = {
  PAYMENT: 'e.g. Couch, Property tax 2026',
  CONTRIBUTION: 'e.g. Roth IRA 2026',
};

function Form({ id, title, initial }: { id?: number; title: string; initial: TargetForm }) {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const save = useSaveTarget();
  const addToast = useToast();
  const [form, setForm] = useState(initial);
  const set = <K extends keyof TargetForm>(key: K, value: TargetForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const busy = save.isPending;
  const dirty = (Object.keys(form) as (keyof TargetForm)[]).some((k) => form[k] !== initial[k]);
  const info = KIND_INFO[form.kind];

  const onSave = () => {
    const parsed = targetFormToRequest(form);
    if (!parsed.ok) return addToast(parsed.error, 'error');
    save.mutate(
      { id, fields: parsed.value },
      {
        onSuccess: (saved) => {
          haptics.success();
          addToast(id ? 'Target updated' : `${saved.name} added`, 'success');
          if (id) router.back();
          // A new one opens in its place, so the first payment is a tap away.
          else router.replace({ pathname: '/finances/target/[id]', params: { id: String(saved.id) } });
        },
        onError: (e) => addToast(e.message || 'Failed to save target', 'error'),
      },
    );
  };

  return (
    <>
      <Stack.Screen options={{ title }} />
      <FormSheetToolbar dirty={dirty} busy={busy} onSave={onSave} tint={accents.finances} />
      <ScrollView
        style={styles.flex}
        contentInsetAdjustmentBehavior="automatic"
        contentInset={{ bottom: keyboardInset }}
        scrollIndicatorInsets={{ bottom: keyboardInset }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={[styles.content, { paddingLeft: spacing.lg + insets.left, paddingRight: spacing.lg + insets.right }]}>
        <FormSection footer={info.hint}>
          <FormControlRow label="Kind" stacked>
            <SegmentedControl
              values={TARGET_KINDS.map((k) => KIND_INFO[k].label)}
              selectedIndex={TARGET_KINDS.indexOf(form.kind)}
              enabled={!busy}
              onChange={(e) => {
                const kind = TARGET_KINDS[e.nativeEvent.selectedSegmentIndex];
                if (!kind) return;
                haptics.selection();
                // A new target starts on its kind's usual schedule.
                setForm((f) => ({ ...f, kind, ...(!id && { frequency: defaultFrequency(kind) }) }));
              }}
            />
          </FormControlRow>
        </FormSection>
        <FormSection>
          <FormTextField
            label="Name"
            required
            value={form.name}
            onChangeText={(t) => set('name', t)}
            placeholder={NAME_PLACEHOLDER[form.kind]}
            maxLength={100}
            editable={!busy}
          />
          <FormTextField
            label={AMOUNT_LABEL[form.kind]}
            required
            value={form.targetAmount}
            onChangeText={(t) => set('targetAmount', t)}
            placeholder="0.00"
            keyboardType="decimal-pad"
            editable={!busy}
          />
          <FormControlRow label="How often">
            <MenuView
              title="How often"
              actions={[
                ...FREQUENCIES.map((f) => ({ id: f.value, title: f.label, state: form.frequency === f.value ? ('on' as const) : ('off' as const) })),
                { id: '', title: 'Flexible (no schedule)', state: form.frequency === '' ? ('on' as const) : ('off' as const) },
              ]}
              onPressAction={(e) => {
                haptics.selection();
                set('frequency', e.nativeEvent.event as TargetForm['frequency']);
              }}>
              <View style={styles.menuValue} accessible accessibilityRole="button" accessibilityLabel={`How often: ${frequencyLabel(form.frequency || null)}`}>
                <Text style={[type.body, { color: colors.secondaryLabel }]}>{frequencyLabel(form.frequency || null)}</Text>
                <SymbolView name="chevron.up.chevron.down" size={13} weight="semibold" tintColor={colors.tertiaryLabel} />
              </View>
            </MenuView>
          </FormControlRow>
        </FormSection>
        <FormSection
          footer={
            form.frequency
              ? "Installments fall on the due date's day. A new payment starts at the next one's amount."
              : 'Log payments whenever you make them, by the due date if there is one.'
          }>
          <DateRow label="Start" value={form.startDate} onChange={(v) => set('startDate', v)} optional disabled={busy} />
          <DateRow label={info.due} value={form.dueDate} onChange={(v) => set('dueDate', v)} optional disabled={busy} />
        </FormSection>
        <FormSection title="Notes">
          <FormTextField
            label="Notes"
            value={form.notes}
            onChangeText={(t) => set('notes', t)}
            placeholder="Anything worth remembering"
            maxLength={1000}
            multiline
            editable={!busy}
          />
        </FormSection>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.groupedBackground },
  content: { paddingTop: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xl },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  menuValue: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
});
