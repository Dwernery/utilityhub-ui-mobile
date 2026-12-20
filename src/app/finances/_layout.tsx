import { Stack } from 'expo-router';

import { detailSheet, formSheet, largeTitleScreen } from '@/constants/navigation';
import { accents } from '@/constants/theme';

export { RouteError as ErrorBoundary } from '@/components/route-error';

export const unstable_settings = { anchor: 'index' };

export default function FinancesLayout() {
  return (
    <Stack screenOptions={{ ...largeTitleScreen, headerTintColor: accents.finances }}>
      {/* Dashboard / Expenses / History / Targets live in this one screen, switched by `?section=`. */}
      <Stack.Screen name="index" options={{ title: 'Finances' }} />
      <Stack.Screen name="month/[key]" options={{ ...detailSheet, sheetAllowedDetents: [0.75, 1] }} />
      <Stack.Screen name="transaction/[id]" options={formSheet} />
      <Stack.Screen name="income/[id]" options={formSheet} />
      <Stack.Screen name="accounts" options={detailSheet} />
      <Stack.Screen name="account/[id]" options={formSheet} />
      <Stack.Screen name="account-year/[id]" options={detailSheet} />
      <Stack.Screen name="target/[id]/index" options={detailSheet} />
      <Stack.Screen name="target/[id]/edit" options={formSheet} />
      <Stack.Screen name="target/[id]/payment" options={formSheet} />
    </Stack>
  );
}
