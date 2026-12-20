import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ColorValue, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { Card } from '@/components/ui/card';
import { ProgressBar } from '@/components/ui/progress-bar';
import { colors, radius, spacing, tabularNums, type } from '@/constants/theme';
import { formatDate } from '@/lib/dates';
import type { Target, TargetKind } from '@/lib/finance/types';
import {
  chartTicks,
  formatMoney,
  frequencyLabel,
  KIND_INFO,
  targetChartSeries,
  type TargetProgress,
} from '@/lib/finance/utils/targets';

// The Targets section's pieces. Mirrors utility-hub-ui's components/TargetParts.jsx.

export const KIND_STYLE: Record<TargetKind, { icon: SFSymbol; tint: ColorValue; hex: string; wash: string }> = {
  PAYMENT: { icon: 'creditcard.fill', tint: colors.negative, hex: '#FF3B30', wash: 'rgba(255, 59, 48, 0.14)' },
  CONTRIBUTION: { icon: 'building.columns.fill', tint: colors.positive, hex: '#34C759', wash: 'rgba(52, 199, 89, 0.14)' },
};

export function KindIcon({ kind, size = 16 }: { kind: TargetKind; size?: number }) {
  const style = KIND_STYLE[kind];
  return (
    <View style={[styles.kindIcon, { backgroundColor: style.wash, width: size * 2.1, height: size * 2.1 }]}>
      <SymbolView name={style.icon} size={size} tintColor={style.tint} />
    </View>
  );
}

/** One target in the list: progress and what's left, with a quick "+ Payment". */
export function TargetCard({
  target,
  progress,
  onOpen,
  onLogPayment,
}: {
  target: Target;
  progress: TargetProgress;
  onOpen: () => void;
  onLogPayment?: () => void;
}) {
  const info = KIND_INFO[target.kind];
  const showLeft = progress.remaining > 0 && progress.status !== 'closed';
  return (
    <Card
      onPress={onOpen}
      containerStyle={styles.flex}
      accessibilityLabel={`${target.name}, ${formatMoney(progress.paid)} of ${formatMoney(target.targetAmount)}`}>
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <KindIcon kind={target.kind} />
          <View style={styles.flexText}>
            <Text style={[type.headline, { color: colors.label }]} numberOfLines={1}>
              {target.name}
            </Text>
            <Text style={[type.caption1, { color: colors.secondaryLabel }]} numberOfLines={1}>
              {frequencyLabel(target.frequency)}
              {target.dueDate ? ` · ${info.due} ${formatDate(target.dueDate)}` : ''}
            </Text>
          </View>
          {onLogPayment && progress.remaining > 0 && (
            <Pressable
              onPress={onLogPayment}
              accessibilityRole="button"
              accessibilityLabel={`Log ${info.payment.toLowerCase()} for ${target.name}`}
              hitSlop={6}
              style={({ pressed }) => [styles.logButton, pressed && { opacity: 0.6 }]}>
              <SymbolView name="plus" size={12} weight="bold" tintColor={colors.emphasis} />
              <Text style={[type.footnote, { color: colors.emphasis, fontWeight: '600' }]}>{info.payment}</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.amounts}>
          <Text style={[type.title3, tabularNums, { color: colors.label, flex: 1 }]} numberOfLines={1}>
            {formatMoney(progress.paid)}
            <Text style={[type.subheadline, { color: colors.secondaryLabel }]}> of {formatMoney(target.targetAmount)}</Text>
          </Text>
          <Text style={[type.subheadline, tabularNums, { color: colors.secondaryLabel, fontWeight: '600' }]}>
            {Math.floor(progress.fraction * 100)}%
          </Text>
        </View>
        <ProgressBar value={progress.fraction > 0 ? Math.max(progress.fraction, 0.015) : 0} tint={KIND_STYLE[target.kind].tint} height={7} />

        {showLeft && (
          <Text style={[type.subheadline, tabularNums, { color: colors.label, fontWeight: '600', marginTop: 2 }]}>
            {formatMoney(progress.remaining)} {info.left}
          </Text>
        )}
      </View>
    </Card>
  );
}

// ── Chart ───────────────────────────────────────────────────────────────────

const CHART_H = 190;
const AXIS_W = 46;
const AXIS_H = 20;
const PAD_TOP = 8;
const X_LABEL_W = 60;

const shortMoney = (v: number) => (v >= 1000 ? `$${Math.round(v / 100) / 10}k` : `$${Math.round(v)}`);

/**
 * Paid so far (steps) against the even pace to the due date (dashed) and the target (dotted).
 * Plain SVG: the shared LineChart spaces points evenly, and these are dates.
 */
export function TargetChart({ target }: { target: Target }) {
  const [width, setWidth] = useState(0);
  const { origin, paid, pace } = targetChartSeries(target);
  const lastDay = Math.max(paid.at(-1)!.day, pace?.at(-1)!.day ?? 0, 1);
  const goal = Number(target.targetAmount);
  const yMax = Math.max(goal, ...paid.map((p) => p.value)) * 1.05;
  const plotW = Math.max(0, width - AXIS_W);
  const plotH = CHART_H - AXIS_H - PAD_TOP;
  const x = (day: number) => AXIS_W + (day / lastDay) * plotW;
  const y = (v: number) => PAD_TOP + plotH - (v / yMax) * plotH;

  // Step after: hold each total until the next payment.
  const steps = paid
    .map((p, i) => (i === 0 ? `M${x(p.day)},${y(p.value)}` : `H${x(p.day)} V${y(p.value)}`))
    .join(' ');
  const ticks = chartTicks(origin, lastDay, 3);
  const kind = KIND_STYLE[target.kind];

  return (
    <View
      style={{ height: CHART_H }}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Chart: ${formatMoney(paid.at(-1)!.value)} paid of ${formatMoney(goal)}${pace ? `, against an even pace to ${formatDate(target.dueDate)}` : ''}`}>
      {width > 0 && (
        <>
          {[0, goal].map((v) => (
            <Text key={v} style={[styles.axisLabel, { top: y(v) - 7, width: AXIS_W - 6 }]} numberOfLines={1}>
              {shortMoney(v)}
            </Text>
          ))}
          {ticks.map(({ day, label }, i) => {
            // The first label starts at its tick, the last ends at it, the rest are centred.
            const first = i === 0;
            const last = i === ticks.length - 1 && !first;
            return (
              <Text
                key={day}
                style={[
                  styles.axisLabel,
                  styles.xLabel,
                  {
                    top: CHART_H - AXIS_H + 4,
                    left: x(day) - (first ? 0 : last ? X_LABEL_W : X_LABEL_W / 2),
                    textAlign: first ? 'left' : last ? 'right' : 'center',
                  },
                ]}>
                {label}
              </Text>
            );
          })}
          <Svg width={width} height={CHART_H} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Line x1={AXIS_W} x2={width} y1={y(0)} y2={y(0)} stroke="#8E8E93" strokeOpacity={0.4} strokeWidth={1} />
            <Line x1={AXIS_W} x2={width} y1={y(goal)} y2={y(goal)} stroke="#8E8E93" strokeOpacity={0.6} strokeDasharray="2 4" />
            {pace && (
              <Line
                x1={x(pace[0].day)}
                y1={y(pace[0].value)}
                x2={x(pace[1].day)}
                y2={y(pace[1].value)}
                stroke="#8E8E93"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
            )}
            <Path d={steps} stroke={kind.hex} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
          </Svg>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexText: { flex: 1, minWidth: 0, gap: 1 },
  cardBody: { gap: spacing.sm },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  kindIcon: { borderRadius: radius.sm, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  amounts: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, marginTop: spacing.xs },
  logButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 122, 255, 0.12)',
  },
  axisLabel: { position: 'absolute', left: 0, fontSize: 11, color: colors.secondaryLabel, textAlign: 'right', ...tabularNums },
  xLabel: { width: X_LABEL_W },
});
