import type { MonthChange, NetWorthEntry } from '../types';
import { byDate, isoMonth, isoYear } from '../../dates';

type History = NetWorthEntry[] | null | undefined;

/** Previous-year ending net worth for years where data collection started mid-way. */
export const PRIOR_YEAR_ENDING_BALANCES: Record<number, number> = {
  2022: 48173.05, // Jan 2022 is the first month of data collection
};

export const MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;


const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/** Whether an entry is the in-progress current month. */
export const isCurrentMonth = (entry: NetWorthEntry, now = new Date()) => entry.date.slice(0, 7) === monthKey(now);

/**
 * Entries up to and including the current month (there shouldn't be later ones). Headline figures use
 * the current month as it stands ("so far"); the per-month stats leave it out, since a part month
 * isn't comparable.
 */
const upToNow = (entries: NetWorthEntry[], now = new Date()) => entries.filter((entry) => entry.date.slice(0, 7) <= monthKey(now));

export const getYears = (netWorthHistory: History): number[] => {
  if (!netWorthHistory || netWorthHistory.length === 0) return [];
  return [...new Set(netWorthHistory.map((entry) => isoYear(entry.date)))].sort((a, b) => a - b);
};

export const getMonthlyChartData = (netWorthHistory: History, year: number) => {
  if (!netWorthHistory || netWorthHistory.length === 0) return [];
  // Sorted so the line runs Jan → Dec whatever order the API sends.
  return upToNow(netWorthHistory.filter((entry) => isoYear(entry.date) === year))
    .sort(byDate)
    .map((entry) => ({
      month: MONTH_LABELS[isoMonth(entry.date) - 1],
      netWorth: entry.netWorth,
      isCurrentMonth: isCurrentMonth(entry),
    }));
};

const sumCategory = (entry: NetWorthEntry | undefined, category: 'ASSET' | 'LIABILITY') =>
  (entry?.accounts || []).reduce((sum, account) => (account.category === category ? sum + (account.balance || 0) : sum), 0);

export const getEntryAssets = (entry: NetWorthEntry | undefined) => sumCategory(entry, 'ASSET');
export const getEntryLiabilities = (entry: NetWorthEntry | undefined) => sumCategory(entry, 'LIABILITY');

export const getYearMetrics = (netWorthHistory: History, selectedYear: number | null | undefined) => {
  if (!netWorthHistory || !selectedYear) {
    return { currentNetWorth: 0, prevYearNetWorth: 0, yoyChange: 0, yoyPercentage: 0 };
  }

  // Latest entry for the selected year, the current month (so far) included
  const yearEntries = upToNow(netWorthHistory.filter((entry) => isoYear(entry.date) === selectedYear)).sort(
    byDate,
  );
  const lastYearEntry = yearEntries[yearEntries.length - 1];

  // Last entry from previous year for YoY comparison
  // Sort first: "last" must mean the latest date, not whatever happened to come last in the array.
  const prevYearEntries = netWorthHistory.filter((entry) => isoYear(entry.date) === selectedYear - 1).sort(byDate);
  const lastPrevYearEntry = prevYearEntries.at(-1);

  const currentNetWorth = lastYearEntry?.netWorth || 0;

  // Use hardcoded prior-year balance if available, otherwise API data
  let prevYearNetWorth = 0;
  if (PRIOR_YEAR_ENDING_BALANCES[selectedYear] !== undefined) {
    prevYearNetWorth = PRIOR_YEAR_ENDING_BALANCES[selectedYear];
  } else if (lastPrevYearEntry) {
    prevYearNetWorth = lastPrevYearEntry.netWorth || 0;
  }

  const yoyChange = currentNetWorth - prevYearNetWorth;
  const yoyPercentage = prevYearNetWorth !== 0 ? (yoyChange / prevYearNetWorth) * 100 : 0;

  return { currentNetWorth, prevYearNetWorth, yoyChange, yoyPercentage };
};

export interface YearStats {
  bestMonth: MonthChange | null;
  worstMonth: MonthChange | null;
  avgChange: number;
  avgChangePercent: number;
  highest: number;
  lowest: number;
}

export const getYearStats = (netWorthHistory: History, selectedYear: number | null | undefined): YearStats => {
  const empty: YearStats = { bestMonth: null, worstMonth: null, avgChange: 0, avgChangePercent: 0, highest: 0, lowest: 0 };
  if (!netWorthHistory || !selectedYear) return empty;

  // High and low include the current month so far; the per-month figures (best, worst, averages)
  // use complete months only.
  const entries = upToNow(netWorthHistory.filter((entry) => isoYear(entry.date) === selectedYear)).sort(byDate);
  if (entries.length === 0) return empty;
  const complete = entries.filter((entry) => !isCurrentMonth(entry));
  const netWorths = entries.map((entry) => entry.netWorth || 0);
  const highest = Math.max(...netWorths);
  const lowest = Math.min(...netWorths);
  if (complete.length === 0) return { ...empty, highest, lowest };

  // Monthly changes; January compares against the prior year's ending balance
  const monthlyChanges: MonthChange[] = complete.map((entry, idx) => {
    const monthIndex = isoMonth(entry.date) - 1;
    let prevNetWorth = 0;

    if (idx > 0) {
      prevNetWorth = complete[idx - 1].netWorth || 0;
    } else if (monthIndex === 0) {
      if (PRIOR_YEAR_ENDING_BALANCES[selectedYear] !== undefined) {
        prevNetWorth = PRIOR_YEAR_ENDING_BALANCES[selectedYear];
      } else {
        const prevYearEntries = netWorthHistory
          .filter((e) => isoYear(e.date) === selectedYear - 1)
          .sort((a, b) => byDate(b, a));
        if (prevYearEntries.length > 0) prevNetWorth = prevYearEntries[0].netWorth || 0;
      }
    }

    const change = (entry.netWorth || 0) - prevNetWorth;
    const changePercent = prevNetWorth !== 0 ? (change / prevNetWorth) * 100 : 0;
    return { month: MONTH_LABELS[monthIndex], change, changePercent };
  });

  const bestMonth = monthlyChanges.reduce((a, b) => (b.change > a.change ? b : a));
  const worstMonth = monthlyChanges.reduce((a, b) => (b.change < a.change ? b : a));

  // Complete past years divide by 12; in-progress years by the actual month count
  const isCompleteYear = selectedYear < new Date().getFullYear() && complete.length === 12;
  const avgDivisor = isCompleteYear ? 12 : monthlyChanges.length;

  const avgChange = monthlyChanges.reduce((sum, m) => sum + m.change, 0) / avgDivisor;
  const avgChangePercent = monthlyChanges.reduce((sum, m) => sum + m.changePercent, 0) / avgDivisor;

  return { bestMonth, worstMonth, avgChange, avgChangePercent, highest, lowest };
};
