import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { KIND_STYLE, KindIcon, TargetChart } from '@/components/finance/targets/target-parts';
import { ProgressBar } from '@/components/ui/progress-bar';
import { ScreenScrollView } from '@/components/ui/screen-scroll-view';
import { SheetCloseButton } from '@/components/ui/sheet-close-button';
import { StatTile } from '@/components/ui/stat-tile';
import { colors, radius, spacing, tabularNums, type } from '@/constants/theme';
import { useToast } from '@/context/toast';
import { formatDate } from '@/lib/dates';
import { useDeleteTarget, useTargets } from '@/lib/finance/hooks';
import { formatMoney, frequencyLabel, KIND_INFO, targetProgress } from '@/lib/finance/utils/targets';
import { haptics } from '@/lib/haptics';
import { parseIdParam } from '@/lib/routeParams';

/** One target: stats, chart and payments (the web's target window). */
export default function TargetDetail() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = parseIdParam(params.id);
  const { data: targets = [] } = useTargets();
  const deleteTarget = useDeleteTarget();
  const addToast = useToast();
  const target = targets.find((t) => t.id === id);

  if (!target) {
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

  const info = KIND_INFO[target.kind];
  const progress = targetProgress(target);
  const contribution = target.kind === 'CONTRIBUTION';
  const idParam = String(target.id);

  const onDelete = () => {
    haptics.warning();
    const count = target.payments.length;
    Alert.alert(
      `Delete “${target.name}”?`,
      count ? `Its ${count} ${count === 1 ? 'payment goes' : 'payments go'} too. This can't be undone.` : "This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            deleteTarget.mutate(target.id, {
              onSuccess: () => {
                addToast(`${target.name} deleted`, 'success');
                router.back();
              },
              onError: (e) => addToast(e.message || 'Failed to delete target', 'error'),
            }),
        },
      ],
    );
  };

  return (
    <>
      <Stack.Screen options={{ title: info.label }} />
      <SheetCloseButton />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="More">
          <Stack.Toolbar.MenuAction
            icon="pencil"
            onPress={() => router.push({ pathname: '/finances/target/[id]/edit', params: { id: idParam } })}>
            Edit
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="trash" destructive onPress={onDelete}>
            Delete
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>

      <ScreenScrollView sideInsets={false} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <KindIcon kind={target.kind} size={20} />
          <View style={styles.flexText}>
            <Text style={[type.title3, { color: colors.label }]} numberOfLines={2} selectable>
              {target.name}
            </Text>
            <Text style={[type.footnote, { color: colors.secondaryLabel }]}>
              {frequencyLabel(target.frequency)}
              {target.dueDate ? ` · ${info.due.toLowerCase()} ${formatDate(target.dueDate)}` : ''}
            </Text>
          </View>
        </View>

        <View style={styles.tiles}>
          <StatTile label={contribution ? 'Contributed' : 'Paid'} value={formatMoney(progress.paid)} />
          <StatTile label="Left" value={formatMoney(progress.remaining)} />
          <StatTile label={contribution ? 'Limit' : 'Target'} value={formatMoney(target.targetAmount)} />
        </View>
        <View style={styles.gapSm}>
          <ProgressBar value={progress.fraction > 0 ? Math.max(progress.fraction, 0.015) : 0} tint={KIND_STYLE[target.kind].tint} height={9} />
          {target.notes && (
            <Text style={[type.footnote, { color: colors.secondaryLabel }]} selectable>
              {target.notes}
            </Text>
          )}
        </View>

        {target.payments.length > 0 && (
          <View style={styles.panel}>
            <TargetChart target={target} />
          </View>
        )}

        <View style={styles.gapSm}>
          <View style={styles.listHeader}>
            <Text style={[type.footnote, { color: colors.secondaryLabel, flex: 1 }]}>{info.plural.toUpperCase()}</Text>
            <Pressable
              onPress={() => router.push({ pathname: '/finances/target/[id]/payment', params: { id: idParam, paymentId: 'new' } })}
              accessibilityRole="button"
              hitSlop={6}
              style={({ pressed }) => [styles.logButton, pressed && { opacity: 0.7 }]}>
              <SymbolView name="plus" size={12} weight="bold" tintColor={colors.white} />
              <Text style={[type.footnote, { color: colors.white, fontWeight: '600' }]}>Log {info.payment}</Text>
            </Pressable>
          </View>
          <View style={styles.panelList}>
            {target.payments.length === 0 ? (
              <Text style={[type.subheadline, styles.emptyList]}>Nothing logged yet.</Text>
            ) : (
              target.payments.map((p, i) => (
                <Pressable
                  key={p.id}
                  onPress={() =>
                    router.push({ pathname: '/finances/target/[id]/payment', params: { id: idParam, paymentId: String(p.id) } })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDate(p.paidOn)}, ${formatMoney(p.amount)}${p.note ? `, ${p.note}` : ''}`}
                  accessibilityHint="Edit or delete"
                  style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && { backgroundColor: colors.fill }]}>
                  <View style={styles.flexText}>
                    <Text style={[type.subheadline, { color: colors.label }]}>{formatDate(p.paidOn)}</Text>
                    {p.note ? (
                      <Text style={[type.caption1, { color: colors.secondaryLabel }]} numberOfLines={1}>
                        {p.note}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[type.subheadline, tabularNums, { color: colors.label, fontWeight: '600' }]}>{formatMoney(p.amount)}</Text>
                  <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.tertiaryLabel} />
                </Pressable>
              ))
            )}
          </View>
        </View>
      </ScreenScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flexText: { flex: 1, minWidth: 0, gap: 2 },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  gapSm: { gap: spacing.sm },
  panel: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.secondaryGroupedBackground,
  },
  panelList: {
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.secondaryGroupedBackground,
  },
  listHeader: { flexDirection: 'row', alignItems: 'center', marginLeft: spacing.xs },
  logButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.emphasis,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  emptyList: { color: colors.secondaryLabel, textAlign: 'center', paddingVertical: spacing.xl },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
