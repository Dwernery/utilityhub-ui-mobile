import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoursesHomeCard } from '@/components/home/courses-home-card';
import { FinancesHomeCard } from '@/components/home/finances-home-card';
import { LibraryHomeCard } from '@/components/home/library-home-card';
import { McuHomeCard } from '@/components/home/mcu-home-card';
import { HomeCompactContext } from '@/components/home/parts';
import { ScreenScrollView } from '@/components/ui/screen-scroll-view';
import { colors, spacing, type } from '@/constants/theme';
import { useToast } from '@/context/toast';
import { useIsShort, useIsWide } from '@/hooks/use-is-wide';
import { haptics } from '@/lib/haptics';
import { clearSession } from '@/lib/session';

/** Usable width at which the three small cards share one row (~280 pt each). */
const THREE_COLUMN_BREAKPOINT = 860;

/** Forgets this phone's session, so the app needs the password again. */
function confirmSignOut() {
  Alert.alert('Sign Out?', "You'll need your password to use Project SHIELD on this device again.", [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign Out', style: 'destructive', onPress: () => void clearSession() },
  ]);
}

export default function Home() {
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const twoColumn = useIsWide();
  // Room for Library | MCU | Courses in one row, as on the web (the unfolded Duo in landscape).
  const threeColumn = useIsWide(THREE_COLUMN_BREAKPOINT);
  // Wide but short (unfolded Duo or iPad in landscape): pack everything onto one screen.
  const short = useIsShort();
  const compact = threeColumn && short;
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const onRefresh = async () => {
    setRefreshing(true);
    haptics.thud();
    try {
      // Cards with data keep it and show a "Couldn’t refresh" notice; the toast says the pull failed.
      await queryClient.refetchQueries({ type: 'active' }, { throwOnError: true });
    } catch {
      toast('Couldn’t refresh. Showing earlier data.', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const cards = threeColumn ? (
    // Widest: Library | MCU | Courses at equal height, then Finances (the web's layout).
    <>
      <View style={[styles.columns, compact && styles.columnsCompact]}>
        <View style={styles.column}>
          <LibraryHomeCard style={styles.fill} />
        </View>
        <View style={styles.column}>
          <McuHomeCard style={styles.fill} />
        </View>
        <View style={styles.column}>
          <CoursesHomeCard style={styles.fill} />
        </View>
      </View>
      <FinancesHomeCard />
    </>
  ) : twoColumn ? (
    // Wide: Library | MCU at equal height, then Courses at the same column width (not stretched
    // across the row), then Finances.
    <>
      <View style={styles.columns}>
        <View style={styles.column}>
          <LibraryHomeCard style={styles.fill} />
        </View>
        <View style={styles.column}>
          <McuHomeCard style={styles.fill} />
        </View>
      </View>
      <View style={styles.columns}>
        <View style={styles.column}>
          <CoursesHomeCard />
        </View>
        <View style={styles.column} />
      </View>
      <FinancesHomeCard />
    </>
  ) : (
    <>
      <LibraryHomeCard />
      <McuHomeCard />
      <CoursesHomeCard />
      <FinancesHomeCard />
    </>
  );

  return (
    <>
      {/*
        Compact: no title, and the content starts at the top of the screen instead of below the
        header, so the cards get the height. The header stays (empty and transparent) because it
        carries the sign-out button, which the Duo shows in its side strip.
      */}
      <Stack.Screen
        options={{ headerLargeTitleEnabled: !compact, headerTitle: compact ? '' : 'Project SHIELD' }}
      />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          icon="rectangle.portrait.and.arrow.right"
          accessibilityLabel="Sign out on this device"
          onPress={confirmSignOut}
        />
      </Stack.Toolbar>
      <HomeCompactContext value={compact}>
        {compact ? (
          // Compact: a fixed page, not a scroll view. It fits on one screen, and iOS kept adding
          // header and home-indicator insets to a scroll view here, so the page scrolled into empty
          // space. An even 20 pt margin all round (the top safe area if larger), cards centred. No
          // pull-to-refresh here; data still refreshes when the app comes back to the front.
          <View
            style={[
              styles.compactPage,
              {
                paddingLeft: spacing.xl + insets.left,
                paddingRight: spacing.xl + insets.right,
                paddingVertical: Math.max(insets.top, spacing.xl),
              },
            ]}>
            {cards}
          </View>
        ) : (
          <ScreenScrollView
            contentContainerStyle={styles.content}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
            <View style={styles.brand}>
              <Image
                source={require('@/assets/images/logo.png')}
                style={styles.logo}
                contentFit="contain"
                accessibilityLabel="Project SHIELD logo"
              />
              <Text style={[type.subheadline, styles.subtitle]}>Your personal command center</Text>
            </View>
            {cards}
          </ScreenScrollView>
        )}
      </HomeCompactContext>
    </>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xs, gap: spacing.lg, paddingBottom: spacing.xxl },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: -spacing.xs },
  logo: { width: 32, height: 32 },
  subtitle: { color: colors.secondaryLabel },
  columns: { flexDirection: 'row', gap: spacing.lg, alignItems: 'stretch' },
  columnsCompact: { gap: spacing.md },
  compactPage: { flex: 1, justifyContent: 'center', gap: spacing.md, backgroundColor: colors.groupedBackground },
  column: { flex: 1, minWidth: 0 },
  // Grow to the row's tallest card, from the card's own height (flex: 1 would start from zero,
  // which collapses the cards on the fixed compact page).
  fill: { flexGrow: 1 },
});
