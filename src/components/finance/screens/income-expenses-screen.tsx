import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ColorTile } from '@/components/finance/color-tile';
import { FinanceSwitcher } from '@/components/finance/finance-switcher';
import { ScreenScrollView } from '@/components/ui/screen-scroll-view';
import { accents, colors, financeSurfaces, radius, spacing, tabularNums, type } from '@/constants/theme';
import { useToast } from '@/context/toast';
import { haptics } from '@/lib/haptics';
import { useIsWide } from '@/hooks/use-is-wide';
import { useClearAllPaid, useTransactions, useUpdateTransaction } from '@/lib/finance/hooks';
import type { Transaction, TransactionType } from '@/lib/finance/types';
import { Currencyformatter } from '@/lib/finance/utils/currency';
import { SkeletonListGroup, SkeletonTiles } from '@/components/ui/skeleton';
import { transactionTotals } from '@/lib/finance/utils/monthly';

const fmt = (n: number) => Currencyformatter.format(n);
type PaidFilter = 'ALL' | 'PAID' | 'UNPAID';
const FILTERS: { key: PaidFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PAID', label: 'Paid' },
  { key: 'UNPAID', label: 'Unpaid' },
];

function TransactionRow({ t, first, onTogglePaid, busy }: { t: Transaction; first: boolean; onTogglePaid: () => void; busy: boolean }) {
  const income = t.transactionType === 'INCOME';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/finances/transaction/[id]', params: { id: String(t.id) } })}
      accessibilityRole="button"
      accessibilityLabel={`${t.name}, ${fmt(t.amount)}${t.cash ? '' : ', non-cash'}${t.paid ? ', paid' : ''}`}
      accessibilityHint="Edit or delete"
      style={({ pressed }) => [styles.row, !first && styles.rowBorder, pressed && { backgroundColor: colors.fill }]}>
      <Pressable
        onPress={onTogglePaid}
        disabled={busy}
        hitSlop={10}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: t.paid, disabled: busy }}
        accessibilityLabel={`${t.name} paid`}>
        <SymbolView
          name={t.paid ? 'checkmark.circle.fill' : 'circle'}
          size={22}
          tintColor={t.paid ? (income ? colors.positive : colors.negative) : colors.tertiaryLabel}
        />
      </Pressable>
      <View style={styles.nameCol}>
        <Text style={[type.subheadline, styles.name, t.paid && styles.paidName]} numberOfLines={2}>
          {t.name}
        </Text>
        {/* Not counted in Net Cash Flow. */}
        {!t.cash && <Text style={[type.caption2, styles.nonCash]}>Non-cash</Text>}
      </View>
      <Text style={[type.subheadline, tabularNums, { color: income ? colors.positive : colors.negative, fontWeight: '700' }]}>
        {fmt(t.amount)}
      </Text>
      <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.tertiaryLabel} />
    </Pressable>
  );
}

export default function IncomeExpenses() {
  const { data: transactions = [], isPending, isError, error, refetch, isRefetching } = useTransactions();
  const update = useUpdateTransaction();
  const clearPaid = useClearAllPaid();
  const addToast = useToast();
  const [filter, setFilter] = useState<PaidFilter>('ALL');
  const wide = useIsWide();

  const filtered = transactions.filter((t) => (filter === 'PAID' ? t.paid : filter === 'UNPAID' ? !t.paid : true));
  const totals = transactionTotals(filtered);

  const togglePaid = (t: Transaction) => {
    haptics.tap();
    update.mutate(
      { id: t.id, name: t.name, amount: t.amount, paid: !t.paid },
      { onError: (e) => addToast(e.message || 'Failed to update transaction', 'error') },
    );
  };

  const changeFilter = (next: PaidFilter) => {
    if (next === filter) return;
    haptics.selection();
    setFilter(next);
  };

  const confirmClear = () =>
    Alert.alert('Clear paid status from all income and expense transactions?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All Paid',
        style: 'destructive',
        onPress: () =>
          clearPaid.mutate(undefined, {
            onSuccess: () => addToast('Cleared paid status from all transactions', 'success'),
            onError: (e) => addToast(e.message || 'Failed to clear paid status', 'error'),
          }),
      },
    ]);

  return (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon={filter === 'ALL' ? 'line.3.horizontal.decrease.circle' : 'line.3.horizontal.decrease.circle.fill'}
          accessibilityLabel={`Filter, ${FILTERS.find((f) => f.key === filter)?.label}`}>
          <Stack.Toolbar.Menu inline title="Show">
            {FILTERS.map((f) => (
              <Stack.Toolbar.MenuAction key={f.key} isOn={filter === f.key} onPress={() => changeFilter(f.key)}>
                {f.label}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More">
          <Stack.Toolbar.MenuAction icon="xmark.circle" destructive onPress={confirmClear}>
            Clear All Paid
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <ScreenScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}>
        <FinanceSwitcher current="Expenses" />

        {isPending ? (
          <View style={styles.stack} accessibilityLabel="Loading" accessibilityRole="progressbar">
            <SkeletonTiles count={4} perRow={wide ? 4 : 2} />
            <View style={wide ? styles.columns : styles.stack}>
              <View style={wide ? styles.flex : undefined}>
                <SkeletonListGroup rows={4} cover={false} />
              </View>
              <View style={wide ? styles.flex : undefined}>
                <SkeletonListGroup rows={6} cover={false} />
              </View>
            </View>
          </View>
        ) : isError ? (
          <View style={styles.state}>
            <Text style={[type.subheadline, { color: colors.negative, textAlign: 'center' }]}>
              Failed to load transactions: {error?.message || 'Unknown error'}
            </Text>
            <Pressable onPress={() => refetch()} accessibilityRole="button">
              <Text style={[type.headline, { color: accents.finances }]}>Retry</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={[styles.tiles, wide && styles.tileRow]}>
              <View style={[styles.tileRow, wide && styles.flex]}>
                <ColorTile label="Total Income" value={totals.income} color={financeSurfaces.tile.income} />
                <ColorTile label="Total Expenses" value={totals.expenses} color={financeSurfaces.tile.expense} />
              </View>
              <View style={[styles.tileRow, wide && styles.flex]}>
                <ColorTile label="Net Cash Flow" value={totals.netCashFlow} color={totals.netCashFlow >= 0 ? financeSurfaces.tile.positive : financeSurfaces.tile.negative} />
                <ColorTile label="Net Income" value={totals.netIncome} color={totals.netIncome >= 0 ? financeSurfaces.tile.positive : financeSurfaces.tile.negative} />
              </View>
            </View>

            {/* Wide: Income and Expenses side by side, as on the web. */}
            <View style={wide ? styles.columns : styles.stack}>
              {(['INCOME', 'EXPENSE'] as TransactionType[]).map((dir) => {
                const list = filtered.filter((t) => t.transactionType === dir);
                const income = dir === 'INCOME';
                return (
                  <View key={dir} style={[{ gap: 6 }, wide && styles.flex]}>
                    <View style={styles.sectionHeader}>
                      <SymbolView
                        name={income ? 'chart.line.uptrend.xyaxis' : 'chart.line.downtrend.xyaxis'}
                        size={14}
                        tintColor={income ? colors.positive : colors.negative}
                      />
                      <Text style={[styles.sectionTitle, { color: income ? colors.positive : colors.negative, flex: 1 }]}>
                        {income ? 'INCOME' : 'EXPENSES'}
                      </Text>
                      <Pressable
                        onPress={() => {
                          haptics.tap();
                          router.push({ pathname: '/finances/transaction/[id]', params: { id: 'new', type: dir } });
                        }}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel={income ? 'Add income' : 'Add expense'}
                        style={({ pressed }) => [styles.addButton, pressed && { opacity: 0.6 }]}>
                        <SymbolView name="plus.circle.fill" size={20} tintColor={income ? colors.positive : colors.negative} />
                      </Pressable>
                    </View>
                    <View style={styles.group}>
                      {list.length === 0 ? (
                        <Text style={[type.subheadline, styles.empty]}>No {income ? 'income' : 'expenses'} yet. Tap + to add one.</Text>
                      ) : (
                        list.map((t, i) => (
                          <TransactionRow
                            key={t.id}
                            t={t}
                            first={i === 0}
                            busy={update.isPending && update.variables?.id === t.id}
                            onTogglePaid={() => togglePaid(t)}
                          />
                        ))
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </ScreenScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.xxl },
  state: { alignItems: 'center', gap: spacing.sm, paddingVertical: 64 },
  tiles: { gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: spacing.lg },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  tileRow: { flexDirection: 'row', gap: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.xs },
  addButton: { padding: 2 },
  sectionTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.8 },
  group: { borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.secondaryGroupedBackground },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
  nameCol: { flex: 1, gap: 1 },
  name: { color: colors.label, fontWeight: '500' },
  nonCash: { color: colors.secondaryLabel },
  paidName: { color: colors.secondaryLabel },
  empty: { color: colors.tertiaryLabel, padding: spacing.lg },
});
