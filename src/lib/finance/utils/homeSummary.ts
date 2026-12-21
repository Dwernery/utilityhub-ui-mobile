import type { AccountBalance, NetWorthEntry, Transaction } from '../types';
import { byDate, isoYear, previousMonthIso } from '../../dates';


export interface AccountChange extends AccountBalance {
  change: number | null;
  percentChange: number | null;
}

export interface FinanceHomeSummary {
  /** Latest month this year, the current one so far included (before this year has one, last year's latest). */
  netWorth: number;
  /** vs. previous year's December snapshot */
  dollarChange: number;
  percentChange: number;
  /** netWorth + unpaid income − unpaid expenses */
  projectedNetWorth: number;
  /** projectedNetWorth vs. the last complete month: the whole month's change, not just what's unpaid */
  projectedDollarChange: number;
  projectedPercentChange: number;
  /** Non-liability accounts in the latest snapshot vs. the calendar month before it */
  accountChanges: AccountChange[];
}

/** Ported 1:1 from the web FinancesHomeCard so the numbers match. */
export function financeHomeSummary(
  history: NetWorthEntry[] | undefined,
  transactions: Transaction[] | undefined,
  now = new Date(),
): FinanceHomeSummary {
  const all = history ?? [];
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const thisMonth = `${currentYear}-${String(currentMonth).padStart(2, '0')}`;
  const upToNow = all.filter((e) => e.date.slice(0, 7) <= thisMonth).sort(byDate);
  const latestEntry = upToNow.filter((e) => isoYear(e.date) === currentYear).at(-1) ?? null;

  // Account changes vs. the calendar month directly before the latest snapshot
  let accountChanges: AccountChange[] = [];
  if (latestEntry?.accounts?.length) {
    const prevDate = previousMonthIso(latestEntry.date);
    const prevEntry = all.find((e) => e.date === prevDate);

    accountChanges = latestEntry.accounts
      .filter((a) => a.category !== 'LIABILITY')
      .map((account) => {
        const prevAccount = prevEntry?.accounts?.find((a) => a.accountId === account.accountId);
        if (!prevAccount) return { ...account, change: null, percentChange: null };
        const prevBalance = prevAccount.balance || 0;
        const change = (account.balance || 0) - prevBalance;
        return { ...account, change, percentChange: prevBalance !== 0 ? (change / prevBalance) * 100 : 0 };
      });
  }

  const headline = latestEntry ?? upToNow.at(-1) ?? null;
  if (!headline) {
    return { netWorth: 0, dollarChange: 0, percentChange: 0, projectedNetWorth: 0, projectedDollarChange: 0, projectedPercentChange: 0, accountChanges };
  }

  const netWorth = headline.netWorth;
  const prevYearEnd = [...all].sort(byDate).find((e) => e.date === `${currentYear - 1}-12-01`);
  const prevYearEndNetWorth = prevYearEnd?.netWorth || netWorth;
  const dollarChange = netWorth - prevYearEndNetWorth;
  const percentChange = prevYearEndNetWorth !== 0 ? (dollarChange / prevYearEndNetWorth) * 100 : 0;

  let unpaidIncome = 0;
  let unpaidExpenses = 0;
  for (const t of transactions ?? []) {
    if (t.paid) continue;
    if (t.transactionType === 'INCOME') unpaidIncome += t.amount;
    else if (t.transactionType === 'EXPENSE') unpaidExpenses += t.amount;
  }
  const projectedNetWorth = netWorth + unpaidIncome - unpaidExpenses;
  const lastComplete = upToNow.filter((e) => e.date.slice(0, 7) < thisMonth).at(-1);
  const projectedFrom = (lastComplete ?? headline).netWorth;
  const projectedDollarChange = projectedNetWorth - projectedFrom;
  const projectedPercentChange = projectedFrom !== 0 ? (projectedDollarChange / projectedFrom) * 100 : 0;

  return { netWorth, dollarChange, percentChange, projectedNetWorth, projectedDollarChange, projectedPercentChange, accountChanges };
}

/** Whole-dollar currency (the web's phone-width format). */
export const wholeDollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const centsDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Dollar formatters: whole dollars for the cramped phone card (web parity), cents when there's room. */
export function dollarFormat(withCents: boolean) {
  const f = withCents ? centsDollars : wholeDollars;
  return {
    plain: (n: number) => f.format(n),
    /** `+$1,234` / `-$1,234` */
    signed: (n: number) => `${n >= 0 ? '+' : '-'}${f.format(Math.abs(n))}`,
  };
}

/** `+$1,234` / `-$1,234` */
export const signedDollars = dollarFormat(false).signed;
/** `+1.2%` / `-1.2%` */
export const signedPercent = (n: number) => `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(1)}%`;
