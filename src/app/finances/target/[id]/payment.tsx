import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DateRow } from '@/components/finance/targets/date-row';
import { FormSection, FormTextField } from '@/components/ui/form';
import { FormSheetToolbar } from '@/components/ui/form-sheet-toolbar';
import { SheetCloseButton } from '@/components/ui/sheet-close-button';
import { accents, colors, spacing, type } from '@/constants/theme';
import { useToast } from '@/context/toast';
import { useKeyboardInset } from '@/hooks/use-keyboard-inset';
import { formatDate } from '@/lib/dates';
import { useDeleteTargetPayment, useSaveTargetPayment, useTargets } from '@/lib/finance/hooks';
import type { Target } from '@/lib/finance/types';
import { formatMoney, KIND_INFO, newPaymentForm, paymentFormToRequest, paymentToForm, type PaymentForm } from '@/lib/finance/utils/targets';
import { haptics } from '@/lib/haptics';
import { parseIdParam } from '@/lib/routeParams';

/** Log (`paymentId = new`) or edit/delete a payment toward target `id`. */
export default function TargetPaymentSheet() {
  const params = useLocalSearchParams<{ id: string; paymentId?: string }>();
  const { data: targets = [] } = useTargets();
  const target = targets.find((t) => t.id === parseIdParam(params.id));
  if (!target) return <Missing message="This target no longer exists." />;

  if (!params.paymentId || params.paymentId === 'new') {
    return <Form key="new" target={target} initial={newPaymentForm(target)} />;
  }
  const payment = target.payments.find((p) => p.id === parseIdParam(params.paymentId));
  if (!payment) return <Missing message="This payment no longer exists." />;
  return (
    <Form
      key={payment.id}
      target={target}
      paymentId={payment.id}
      initial={paymentToForm(payment)}
    />
  );
}

function Missing({ message }: { message: string }) {
  return (
    <>
      <Stack.Screen options={{ title: 'Payment' }} />
      <SheetCloseButton />
      <View style={styles.missing}>
        <Text style={[type.subheadline, { color: colors.secondaryLabel }]}>{message}</Text>
      </View>
    </>
  );
}

function Form({ target, paymentId, initial }: { target: Target; paymentId?: number; initial: PaymentForm }) {
  const insets = useSafeAreaInsets();
  const keyboardInset = useKeyboardInset();
  const save = useSaveTargetPayment();
  const remove = useDeleteTargetPayment();
  const addToast = useToast();
  const [form, setForm] = useState(initial);
  const set = <K extends keyof PaymentForm>(key: K, value: PaymentForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const busy = save.isPending || remove.isPending;
  const dirty = form.paidOn !== initial.paidOn || form.amount !== initial.amount || form.note !== initial.note;
  const word = KIND_INFO[target.kind].payment;

  const onSave = () => {
    const parsed = paymentFormToRequest(form);
    if (!parsed.ok) return addToast(parsed.error, 'error');
    save.mutate(
      { targetId: target.id, paymentId, payment: parsed.value },
      {
        onSuccess: () => {
          haptics.success();
          addToast(paymentId ? `${word} updated` : `${word} logged`, 'success');
          router.back();
        },
        onError: (e) => addToast(e.message || 'Failed to save payment', 'error'),
      },
    );
  };

  const onDelete = () =>
    Alert.alert(`Delete the ${formatMoney(Number(initial.amount))} ${word.toLowerCase()} from ${formatDate(initial.paidOn)}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(
            { targetId: target.id, paymentId: paymentId! },
            {
              onSuccess: () => {
                addToast(`${word} deleted`, 'success');
                router.back();
              },
              onError: (e) => addToast(e.message || 'Failed to delete payment', 'error'),
            },
          ),
      },
    ]);

  return (
    <>
      <Stack.Screen options={{ title: paymentId ? `Edit ${word}` : `Log ${word}` }} />
      <FormSheetToolbar
        dirty={dirty}
        busy={busy}
        onSave={onSave}
        tint={accents.finances}
        onDelete={paymentId ? onDelete : undefined}
        deleteLabel={`Delete ${word.toLowerCase()}`}
      />
      <ScrollView
        style={styles.flex}
        contentInsetAdjustmentBehavior="automatic"
        contentInset={{ bottom: keyboardInset }}
        scrollIndicatorInsets={{ bottom: keyboardInset }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingLeft: spacing.lg + insets.left, paddingRight: spacing.lg + insets.right }]}>
        <FormSection title={target.name}>
          <FormTextField
            label="Amount"
            required
            value={form.amount}
            onChangeText={(t) => set('amount', t)}
            placeholder="0.00"
            keyboardType="decimal-pad"
            editable={!busy}
          />
          <DateRow label="Date" value={form.paidOn} onChange={(v) => set('paidOn', v)} disabled={busy} />
          <FormTextField
            label="Note"
            value={form.note}
            onChangeText={(t) => set('note', t)}
            placeholder="Optional"
            maxLength={255}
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
});
