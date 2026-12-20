import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { ColorTile } from '@/components/finance/color-tile';
import { FinanceSwitcher } from '@/components/finance/finance-switcher';
import { KIND_STYLE, KindIcon, TargetCard } from '@/components/finance/targets/target-parts';
import { Card } from '@/components/ui/card';
import { ScreenScrollView } from '@/components/ui/screen-scroll-view';
import { Skeleton, SkeletonCard, SkeletonTiles } from '@/components/ui/skeleton';
import { accents, colors, financeSurfaces, spacing, type } from '@/constants/theme';
import { useIsWide } from '@/hooks/use-is-wide';
import { useLayoutKey } from '@/hooks/use-layout-key';
import { todayIso } from '@/lib/dates';
import { useTargets } from '@/lib/finance/hooks';
import type { TargetKind } from '@/lib/finance/types';
import { groupTargets, KIND_INFO, TARGET_KINDS, targetsSummary, type TargetItem } from '@/lib/finance/utils/targets';
import { haptics } from '@/lib/haptics';

const openTarget = (id: number) => router.push({ pathname: '/finances/target/[id]', params: { id: String(id) } });
const addTarget = (kind: TargetKind) => router.push({ pathname: '/finances/target/[id]/edit', params: { id: 'new', kind } });
const logPayment = (id: number) =>
  router.push({ pathname: '/finances/target/[id]/payment', params: { id: String(id), paymentId: 'new' } });

/**
 * Payments (financing, tax bills) and contribution limits, each with payments logged against it. Separate from
 * net worth, balances and expenses. Mirrors the web's Targets page.
 */
export default function Targets() {
  const { data: targets, isPending, isError, error, refetch, isRefetching } = useTargets();
  const [showFinished, setShowFinished] = useState(false);
  const wide = useIsWide();
  const layoutKey = useLayoutKey();
  const today = todayIso();
  const { sections, finished } = useMemo(() => groupTargets(targets, today), [targets, today]);
  const summary = useMemo(() => targetsSummary(targets, today), [targets, today]);

  const cards = (items: TargetItem[], withLog: boolean) => {
    // Wide: two cards a row.
    const rows = wide ? Array.from({ length: Math.ceil(items.length / 2) }, (_, i) => items.slice(i * 2, i * 2 + 2)) : items.map((i) => [i]);
    return rows.map((row) => (
      <View key={row[0].target.id} style={styles.cardRow}>
        {row.map(({ target, progress }) => (
          <TargetCard
            key={target.id}
            target={target}
            progress={progress}
            onOpen={() => openTarget(target.id)}
            onLogPayment={withLog ? () => logPayment(target.id) : undefined}
          />
        ))}
        {row.length === 1 && wide && <View style={styles.flex} />}
      </View>
    ));
  };

  return (
    <>
      {!isPending && !isError && (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="plus" accessibilityLabel="Add target">
            {TARGET_KINDS.map((kind) => (
              <Stack.Toolbar.MenuAction key={kind} icon={KIND_STYLE[kind].icon} onPress={() => addTarget(kind)}>
                {`New ${KIND_INFO[kind].label}`}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      )}
      <ScreenScrollView
        key={layoutKey}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}>
        <FinanceSwitcher current="Targets" />

        {isPending ? (
          <View style={styles.gap} accessibilityLabel="Loading" accessibilityRole="progressbar">
            <SkeletonTiles count={4} perRow={wide ? 4 : 2} />
            <Skeleton height={16} width={90} r={4} />
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </View>
        ) : isError ? (
          <View style={styles.state}>
            <Text style={[type.subheadline, { color: colors.negative, textAlign: 'center' }]}>
              Failed to load targets: {error?.message || 'Unknown error'}
            </Text>
            <Pressable onPress={() => refetch()} accessibilityRole="button">
              <Text style={[type.headline, { color: accents.finances }]}>Retry</Text>
            </Pressable>
          </View>
        ) : targets.length === 0 ? (
          <Card>
            <View style={styles.empty}>
              <Text style={[type.title3, { color: colors.label }]}>Track the big stuff</Text>
              <Text style={[type.subheadline, { color: colors.secondaryLabel, textAlign: 'center' }]}>
                Anything with an amount to reach: a purchase you financed, a yearly contribution limit, a tax bill. Log
                payments as you make them and see what’s left.
              </Text>
              <View style={styles.gap}>
                {TARGET_KINDS.map((kind) => (
                  <Pressable
                    key={kind}
                    onPress={() => addTarget(kind)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.starter, pressed && { backgroundColor: colors.fill }]}>
                    <KindIcon kind={kind} />
                    <View style={styles.flexText}>
                      <Text style={[type.headline, { color: colors.label }]}>Add a {KIND_INFO[kind].label.toLowerCase()}</Text>
                      <Text style={[type.caption1, { color: colors.secondaryLabel }]}>{KIND_INFO[kind].hint}</Text>
                    </View>
                    <SymbolView name="chevron.right" size={12} weight="semibold" tintColor={colors.tertiaryLabel} />
                  </Pressable>
                ))}
              </View>
            </View>
          </Card>
        ) : (
          <>
            <View style={[styles.tiles, wide && styles.tilesWide]}>
              <View style={styles.tileRow}>
                <ColorTile label="Left to pay" value={summary.leftToPay} color={financeSurfaces.tile.expense} />
                <ColorTile label="Left to contribute" value={summary.leftToContribute} color={financeSurfaces.tile.income} />
              </View>
              <View style={styles.tileRow}>
                <ColorTile label={`Paid in ${today.slice(0, 4)}`} value={summary.paidThisYear} color={financeSurfaces.tile.positive} />
                <ColorTile
                  label={`Contributed in ${today.slice(0, 4)}`}
                  value={summary.contributedThisYear}
                  color={financeSurfaces.tile.positive}
                />
              </View>
            </View>

            {sections.length === 0 && (
              <Text style={[type.subheadline, styles.allDone]}>Everything’s finished. Nice.</Text>
            )}

            {sections.map(({ kind, items }) => (
              <View key={kind} style={styles.section}>
                <Text style={[type.footnote, styles.sectionTitle]}>{KIND_INFO[kind].plural.toUpperCase()}</Text>
                {cards(items, true)}
              </View>
            ))}

            {finished.length > 0 && (
              <View style={styles.section}>
                <Pressable
                  onPress={() => {
                    haptics.selection();
                    setShowFinished((v) => !v);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showFinished }}
                  style={styles.finishedHeader}>
                  <SymbolView
                    name={showFinished ? 'chevron.down' : 'chevron.right'}
                    size={11}
                    weight="semibold"
                    tintColor={colors.secondaryLabel}
                  />
                  <Text style={[type.footnote, { color: colors.secondaryLabel }]}>FINISHED ({finished.length})</Text>
                </Pressable>
                {showFinished && cards(finished, false)}
              </View>
            )}
          </>
        )}
      </ScreenScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingBottom: spacing.xxl },
  flex: { flex: 1 },
  flexText: { flex: 1, minWidth: 0, gap: 2 },
  gap: { gap: spacing.md },
  state: { alignItems: 'center', gap: spacing.md, paddingVertical: 48 },
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  starter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: colors.tertiaryFill,
  },
  tiles: { gap: spacing.sm },
  tilesWide: { flexDirection: 'row' },
  tileRow: { flex: 1, flexDirection: 'row', gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.secondaryLabel, marginLeft: spacing.xs },
  cardRow: { flexDirection: 'row', gap: spacing.md },
  finishedHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: spacing.xs, paddingVertical: 4 },
  allDone: { color: colors.secondaryLabel, textAlign: 'center', paddingVertical: spacing.lg },
});
