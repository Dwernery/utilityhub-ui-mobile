export type AccountCategory = 'ASSET' | 'LIABILITY';

// These types mirror the API's response DTOs (see /v3/api-docs on the backend).
// IDs are numbers in JSON; values from route params arrive as strings and are
// converted once, at the screen boundary (see lib/routeParams.ts).

export interface Account {
  id: number;
  accountName: string;
  accountType: string;
  category: AccountCategory;
  /** Archived accounts keep their balances (history is unchanged) but aren't offered for new months. */
  archived: boolean;
}

/** One account's balance inside a net-worth snapshot. */
export interface AccountBalance {
  accountId: number;
  accountName: string;
  accountType: string;
  category: AccountCategory;
  balance: number;
}

/**
 * A point on the net-worth chart. "historical" entries are recorded totals from
 * before per-account tracking began, so they have no account breakdown.
 */
export type NetWorthEntry = {
  /** `YYYY-MM-DD` */
  date: string;
  netWorth: number;
} & (
  | { source: 'historical'; accounts: null }
  | { source: 'account-based'; accounts: AccountBalance[] }
);

export type TransactionType = 'INCOME' | 'EXPENSE';

export interface Transaction {
  id: number;
  name: string;
  amount: number;
  paid: boolean;
  cash: boolean;
  transactionType: TransactionType;
}

export interface IncomeSource {
  id: number;
  year: number;
  name: string;
  amount: number;
}

export interface MonthChange {
  month: string;
  change: number;
  changePercent: number;
}

/** What `POST /balances/{date}/copy-previous-month` did. */
export interface BalanceCopyResult {
  /** `YYYY-MM-01`, the month copied from */
  fromDate: string;
  toDate: string;
  /** Balances created; accounts already in `toDate` are skipped. */
  copied: number;
}

/** What a target tracks. It changes only the wording, not the maths. */
export type TargetKind = 'PAYMENT' | 'CONTRIBUTION';

/** How often a target is paid; null for no schedule. */
export type TargetFrequency = 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUAL' | 'ANNUAL';

export interface TargetPayment {
  id: number;
  /** `YYYY-MM-DD` */
  paidOn: string;
  amount: number;
  note: string | null;
}

/** A payment (financing, a tax bill) or contribution limit, with its payments newest first. */
export interface Target {
  id: number;
  name: string;
  kind: TargetKind;
  frequency: TargetFrequency | null;
  targetAmount: number;
  /** `YYYY-MM-DD`; when progress starts counting, for the pace line. */
  startDate: string | null;
  /** `YYYY-MM-DD`; end date, deadline or due date. */
  dueDate: string | null;
  notes: string | null;
  createdAt: string;
  payments: TargetPayment[];
}

/** The body of POST / PUT /api/finance/targets. */
export interface TargetRequest {
  name: string;
  kind: TargetKind;
  frequency: TargetFrequency | null;
  targetAmount: number;
  startDate: string | null;
  dueDate: string | null;
  notes: string | null;
}

/** The body of POST / PUT /api/finance/targets/{id}/payments. */
export interface TargetPaymentRequest {
  paidOn: string;
  amount: number;
  note: string | null;
}
