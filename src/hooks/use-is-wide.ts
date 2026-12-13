import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Usable width (minus side chrome) at which screens switch to their wide, multi-column layout. */
export const WIDE_BREAKPOINT = 700;

/**
 * True on wide screens: the unfolded iPhone Duo, iPad, landscape. Usable width excludes side safe
 * areas such as the Duo's side tab bar.
 */
export function useIsWide(breakpoint = WIDE_BREAKPOINT) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return width - insets.left - insets.right >= breakpoint;
}

/** Usable width above which there's room for full-precision numbers (any unfolded/iPad posture). */
export const ROOMY_BREAKPOINT = 600;

/** Usable height below which wide screens pack the Home page to fit without scrolling. */
export const SHORT_BREAKPOINT = 750;

/**
 * True on short screens: the unfolded iPhone Duo or iPad in landscape. Usable height excludes the
 * top and bottom safe areas.
 */
export function useIsShort(breakpoint = SHORT_BREAKPOINT) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return height - insets.top - insets.bottom < breakpoint;
}
