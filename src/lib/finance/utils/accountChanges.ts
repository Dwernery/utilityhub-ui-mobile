import { byDate, isoMonth, isoYear, previousMonthIso } from '../../dates';
import type { AccountBalance, AccountCategory, NetWorthEntry } from '../types';
import { MONTH_LABELS } from './metrics';

// Each account's change over a year, for the dashboard's Accounts view.
// Mirrors utility-hub-ui's domains/finance/utils/accountChanges.js.

export interface BalanceChange {
  balance: number;
  /** Null when there's nothing to compare with. */
  change: number | null;
  /** Null when there's no change, or it started from $0. */
  changePercent: number | null;
}

export interface AccountChange extends BalanceChange {
  accountId: number;
  accountName: string;
  accountType: string;
  category: AccountCategory;
  status: 'new' | 'closed' | null;
}

export interface AccountChangeSection {
  accounts: AccountChange[];
  total: BalanceChange;
}

export interface YearAccountChanges {
  /** "Dec 2025" */
  from: string;
  to: string;
  /** True when `to` is the current month, so far. */
  soFar: boolean;
  /** True when account balances don't reach back to the end of last year. */
  partial: boolean;
  assets: AccountChangeSection;
  liabilities: AccountChangeSection;
  netWorth: BalanceChange;
}

type AccountEntry = NetWorthEntry & { accounts: AccountBalance[] };

const shortMonth = (date: string) => `${MONTH_LABELS[isoMonth(date) - 1].slice(0, 3)} ${isoYear(date)}`;
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const hasAccounts = (entry: NetWorthEntry | undefined): entry is AccountEntry => (entry?.accounts?.length ?? 0) > 0;

/** `before` is null when there's nothing to compare with. */
const compare = (balance: number, before: number | null): BalanceChange => {
  if (before === null) return { balance, change: null, changePercent: null };
  const change = balance - before;
  // Abs: a balance rising from below zero is still a rise.
  return { balance, change, changePercent: before !== 0 ? (change / Math.abs(before)) * 100 : null };
};

/**
 * Every account's balance and change for `selectedYear`, or null when no month that year has
 * account balances (early years hold only totals).
 *
 * Like the net worth card, it compares last year's final month with this year's latest month, the
 * current one so far included (`soFar`), so the net worth change matches the card's. When last year has no account balances it
 * starts from this year's first month that does, and `partial` is true.
 *
 * An account missing at one end counts as $0 there (status "new" / "closed"). Biggest movers come first.
 */
export function yearAccountChanges(
  history: NetWorthEntry[] | undefined,
  selectedYear: number,
  now = new Date(),
): YearAccountChanges | null {
  const all = [...(history ?? [])].sort(byDate);
  const thisMonth = monthKey(now);
  const months = all.filter((e) => isoYear(e.date) === selectedYear && e.date.slice(0, 7) <= thisMonth).filter(hasAccounts);
  const end = months.at(-1);
  if (!end) return null;

  const lastYear = all.filter((e) => isoYear(e.date) === selectedYear - 1).at(-1);
  const partial = !hasAccounts(lastYear);
  const start = hasAccounts(lastYear) ? lastYear : months[0];
  // A lone first month has nothing to compare with.
  const comparable = start !== end;

  const before = new Map(start.accounts.map((a) => [a.accountId, a]));
  const after = new Map(end.accounts.map((a) => [a.accountId, a]));
  const rows = [...new Map([...before, ...after]).values()].map((account): AccountChange => {
    const { accountId, accountName, accountType, category } = account;
    const from = before.get(accountId);
    const to = after.get(accountId);
    return {
      accountId,
      accountName,
      accountType,
      category,
      ...compare(to?.balance ?? 0, comparable ? (from?.balance ?? 0) : null),
      status: !from ? 'new' : !to ? 'closed' : null,
    };
  });

  const section = (category: AccountCategory): AccountChangeSection => {
    const sum = (accounts: AccountBalance[]) =>
      accounts.filter((a) => a.category === category).reduce((total, a) => total + (a.balance || 0), 0);
    return {
      accounts: rows
        .filter((a) => a.category === category)
        .sort(
          (a, b) =>
            Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) ||
            b.balance - a.balance ||
            a.accountName.localeCompare(b.accountName),
        ),
      total: compare(sum(end.accounts), comparable ? sum(start.accounts) : null),
    };
  };

  return {
    from: shortMonth(start.date),
    to: shortMonth(end.date),
    soFar: end.date.slice(0, 7) === thisMonth,
    partial,
    assets: section('ASSET'),
    liabilities: section('LIABILITY'),
    netWorth: compare(end.netWorth || 0, comparable ? start.netWorth || 0 : null),
  };
}

export interface AccountMonth extends BalanceChange {
  /** `YYYY-MM` */
  key: string;
  month: string;
  /** The current month, so far. */
  soFar: boolean;
}

export interface AccountYear {
  accountName: string;
  accountType: string;
  category: AccountCategory;
  months: AccountMonth[];
}

/**
 * One account's balance in each month of `selectedYear` it has one (the current month so far included,
 * marked `soFar`), each with its change from the month before (null when that month has no balance for
 * it). Null when it has no balance that year.
 */
export function accountYearHistory(
  history: NetWorthEntry[] | undefined,
  accountId: number,
  selectedYear: number,
  now = new Date(),
): AccountYear | null {
  const balanceOn = new Map<string, AccountBalance>();
  for (const entry of history ?? []) {
    const account = entry.accounts?.find((a) => a.accountId === accountId);
    if (account) balanceOn.set(entry.date, account);
  }
  const thisMonth = monthKey(now);
  const dates = [...balanceOn.keys()].filter((date) => isoYear(date) === selectedYear && date.slice(0, 7) <= thisMonth).sort();
  if (dates.length === 0) return null;

  const latest = balanceOn.get(dates.at(-1)!)!;
  return {
    accountName: latest.accountName,
    accountType: latest.accountType,
    category: latest.category,
    months: dates.map((date) => ({
      key: date.slice(0, 7),
      month: MONTH_LABELS[isoMonth(date) - 1],
      soFar: date.slice(0, 7) === thisMonth,
      ...compare(balanceOn.get(date)!.balance, balanceOn.get(previousMonthIso(date))?.balance ?? null),
    })),
  };
}

/** Chart axis money: "$540", "$52.4k", "$1.2M". */
export function compactMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  const short = (n: number, unit: string) => `${sign}$${Number(n.toFixed(1))}${unit}`;
  if (abs >= 1e6) return short(abs / 1e6, 'M');
  if (abs >= 1e3) return short(abs / 1e3, 'k');
  return `${sign}$${Math.round(abs)}`;
}

/** A round gridline step for values spread like these (about 4 lines). */
export function chartStep(values: number[]): number {
  const span = Math.max(...values) - Math.min(...values) || Math.abs(values[0]) || 1;
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((m) => m * pow >= raw)! * pow;
}
