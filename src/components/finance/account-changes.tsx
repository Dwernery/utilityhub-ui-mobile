import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card } from '@/components/ui/card';
import { colors, spacing, tabularNums, type } from '@/constants/theme';
import { haptics } from '@/lib/haptics';
import type { AccountChange, BalanceChange, YearAccountChanges } from '@/lib/finance/utils/accountChanges';
import { Currencyformatter } from '@/lib/finance/utils/currency';

const fmt = (n: number) => Currencyformatter.format(n);

const VIEWS = ['Months', 'Accounts'] as const;
export type BreakdownView = (typeof VIEWS)[number];

/** Switches the dashboard's list between the year by month and by account. */
export function BreakdownSwitch({ view, onChange }: { view: BreakdownView; onChange: (view: BreakdownView) => void }) {
  return (
    <SegmentedControl
      values={[...VIEWS]}
      selectedIndex={VIEWS.indexOf(view)}
      onChange={(e) => {
        const next = VIEWS[e.nativeEvent.selectedSegmentIndex];
        if (!next || next === view) return;
        haptics.selection();
        onChange(next);
      }}
      accessibilityLabel="Break down the year by"
    />
  );
}

const SECTIONS = [
  { key: 'assets', title: 'Assets', tone: colors.positive, sign: 1 },
  // A falling liability is good news.
  { key: 'liabilities', title: 'Liabilities', tone: colors.negative, sign: -1 },
] as const;

const STATUS = { new: 'New', closed: 'Closed' } as const;

function Row({ label, detail, item, status = null, sign = 1, heading, onOpen }: {
  label: string;
  detail?: string;
  item: BalanceChange;
  status?: AccountChange['status'];
  /** -1: going down is good. */
  sign?: 1 | -1;
  /** Section heading color; also shades the row. */
  heading?: typeof colors.label;
  onOpen?: () => void;
}) {
  const { balance, change, changePercent } = item;
  const tone = !change ? colors.secondaryLabel : change * sign > 0 ? colors.positive : colors.negative;
  const percent = changePercent === null ? null : `${changePercent >= 0 ? '+' : '-'}${Math.abs(changePercent).toFixed(1)}%`;
  const note = status ? STATUS[status] : percent;
  const spoken = change === null ? '' : change === 0 ? ', no change' : `, ${change > 0 ? 'up' : 'down'} ${fmt(Math.abs(change))}`;
  return (
    <Pressable
      disabled={!onOpen}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, heading ? styles.shaded : null, pressed && { backgroundColor: colors.fill }]}
      accessibilityRole={onOpen ? 'button' : undefined}
      accessibilityLabel={`${label}${status ? `, ${STATUS[status]}` : ''}: ${fmt(balance)}${spoken}`}>
      <View style={styles.name}>
        <Text style={[type.subheadline, { color: heading ?? colors.label, fontWeight: '600' }]} numberOfLines={1}>
          {label}
        </Text>
        {detail && (
          <Text style={[type.caption2, { color: colors.secondaryLabel }]} numberOfLines={1}>
            {detail}
          </Text>
        )}
      </View>
      <Text style={[type.footnote, tabularNums, styles.amount, { color: colors.label, fontWeight: '700' }]} numberOfLines={1} adjustsFontSizeToFit>
        {fmt(balance)}
      </Text>
      <View style={styles.amount}>
        <Text style={[type.footnote, tabularNums, styles.right, { color: tone, fontWeight: '600' }]} numberOfLines={1} adjustsFontSizeToFit>
          {change === null ? '—' : `${change > 0 ? '+' : ''}${fmt(change)}`}
        </Text>
        {change !== null && note && (
          <Text style={[type.caption2, tabularNums, styles.right, { color: tone, opacity: 0.8 }]}>{note}</Text>
        )}
      </View>
      <View style={styles.chevron}>
        {onOpen && <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.tertiaryLabel} />}
      </View>
    </Pressable>
  );
}

/** Each account's change over the year (web AccountChangesTable). `data` is null when the year has no account balances. */
export function AccountChangesList({ data, year }: { data: YearAccountChanges | null; year: number | null }) {
  if (!data) {
    return (
      <Card>
        <Text style={[type.subheadline, styles.empty]}>No account balances in {year}.</Text>
      </Card>
    );
  }
  return (
    <Card padded={false}>
      <View style={styles.header}>
        <Text style={[styles.colLabel, styles.name]}>ACCOUNT</Text>
        <Text style={[styles.colLabel, styles.amount, styles.right]}>BALANCE</Text>
        <Text style={[styles.colLabel, styles.amount, styles.right]}>CHANGE</Text>
        <View style={styles.chevron} />
      </View>
      <Text style={[type.caption1, styles.period]}>
        {data.from === data.to ? data.to : `${data.from} to ${data.to}`}
        {data.soFar && ' so far'}
        {data.partial && `. Account balances start in ${data.from}, so this won't match the yearly change in net worth.`}
      </Text>
      {SECTIONS.map(({ key, title, tone, sign }) => {
        const { accounts, total } = data[key];
        if (accounts.length === 0) return null;
        return (
          <View key={key}>
            <Row label={title} item={total} sign={sign} heading={tone} />
            {accounts.map((a) => (
              <Row
                key={a.accountId}
                label={a.accountName}
                detail={a.accountType}
                item={a}
                status={a.status}
                sign={sign}
                onOpen={() =>
                  router.push({ pathname: '/finances/account-year/[id]', params: { id: String(a.accountId), year: String(year) } })
                }
              />
            ))}
          </View>
        );
      })}
      <Row label="Net worth" item={data.netWorth} heading={colors.label} />
    </Card>
  );
}

const styles = StyleSheet.create({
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
  period: { color: colors.secondaryLabel, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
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
  shaded: { backgroundColor: colors.tertiaryFill },
  name: { flex: 1.2, minWidth: 0 },
  amount: { flex: 1, textAlign: 'right' },
  right: { textAlign: 'right' },
  chevron: { width: 14, alignItems: 'flex-end' },
  empty: { color: colors.secondaryLabel, textAlign: 'center', paddingVertical: spacing.xl },
});
