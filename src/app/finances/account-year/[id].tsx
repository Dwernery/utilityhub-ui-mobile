import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { describeSeries, LineChart } from '@/components/ui/charts';
import { ScreenScrollView } from '@/components/ui/screen-scroll-view';
import { SheetCloseButton } from '@/components/ui/sheet-close-button';
import { accentHex, colors, spacing, tabularNums, type } from '@/constants/theme';
import { useNetWorthHistory } from '@/lib/finance/hooks';
import { accountYearHistory, chartStep, compactMoney } from '@/lib/finance/utils/accountChanges';
import { Currencyformatter } from '@/lib/finance/utils/currency';
import { parseIdParam } from '@/lib/routeParams';

const fmt = (n: number) => Currencyformatter.format(n);

/** One account's balance month by month over a year (web AccountYearModal), opened from the dashboard's Accounts view. */
export default function AccountYear() {
  const params = useLocalSearchParams<{ id: string; year: string }>();
  const id = parseIdParam(params.id);
  const year = Number(params.year);
  const { data: history } = useNetWorthHistory();
  const account = useMemo(() => (id ? accountYearHistory(history, id, year) : null), [history, id, year]);

  if (!account) {
    return (
      <>
        <Stack.Screen options={{ title: 'Account' }} />
        <SheetCloseButton />
        <View style={styles.missing}>
          <Text style={[type.subheadline, { color: colors.secondaryLabel }]}>No balances for this account in {year}.</Text>
        </View>
      </>
    );
  }

  // A falling liability is good news.
  const sign = account.category === 'LIABILITY' ? -1 : 1;
  const chart = account.months.map((m) => ({ label: m.month.slice(0, 3), value: m.balance, soFar: m.soFar }));

  return (
    <>
      <Stack.Screen options={{ title: String(year) }} />
      <SheetCloseButton />
      <ScreenScrollView sideInsets={false} contentContainerStyle={styles.content}>
        <View>
          <Text style={[type.title3, { color: colors.label }]} numberOfLines={2} selectable>
            {account.accountName}
          </Text>
          <Text style={[type.footnote, { color: colors.secondaryLabel }]}>
            {account.accountType} · {year}
          </Text>
        </View>

        <Card>
          <LineChart
            data={chart}
            tint={accentHex.library /* the dashboard chart's blue */}
            yStep={chartStep(chart.map((d) => d.value))}
            formatY={compactMoney}
            formatValue={fmt}
            height={200}
            accessibilityLabel={`${account.accountName} balance by month in ${year}: ${describeSeries(chart, fmt)}`}
          />
        </Card>

        <Card padded={false}>
          <View style={styles.header}>
            <Text style={[styles.colLabel, { flex: 1 }]}>MONTH</Text>
            <Text style={[styles.colLabel, styles.amount]}>BALANCE</Text>
            <Text style={[styles.colLabel, styles.amount]}>CHANGE</Text>
          </View>
          {account.months.map((m) => {
            const tone = !m.change ? colors.secondaryLabel : m.change * sign > 0 ? colors.positive : colors.negative;
            return (
              <View
                key={m.key}
                style={styles.row}
                accessible
                accessibilityLabel={`${m.month}${m.soFar ? ' month to date' : ''}: ${fmt(m.balance)}${
                  m.change ? `, ${m.change > 0 ? 'up' : 'down'} ${fmt(Math.abs(m.change))}` : ''
                }`}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.subheadline, { color: colors.label, fontWeight: '600' }]}>{m.month.slice(0, 3)}</Text>
                  {m.soFar && <Text style={[type.caption2, { color: colors.secondaryLabel }]}>MTD</Text>}
                </View>
                <Text style={[type.subheadline, tabularNums, styles.amount, { color: colors.label, fontWeight: '700' }]} numberOfLines={1} adjustsFontSizeToFit>
                  {fmt(m.balance)}
                </Text>
                <View style={styles.amountCol}>
                  <Text style={[type.footnote, tabularNums, { color: tone, fontWeight: '600' }]} numberOfLines={1} adjustsFontSizeToFit>
                    {m.change === null ? '—' : `${m.change > 0 ? '+' : ''}${fmt(m.change)}`}
                  </Text>
                  {m.changePercent !== null && (
                    <Text style={[type.caption2, tabularNums, { color: tone, opacity: 0.8 }]}>
                      {m.changePercent >= 0 ? '+' : '-'}
                      {Math.abs(m.changePercent).toFixed(1)}%
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      </ScreenScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  colLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.6, color: colors.secondaryLabel },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.separator,
  },
  amount: { flex: 1.3, textAlign: 'right' },
  amountCol: { flex: 1.3, alignItems: 'flex-end' },
});
