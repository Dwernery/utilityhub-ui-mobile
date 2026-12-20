import { requestJson, requestMaybeJson } from '../http';
import type {
  Account,
  AccountCategory,
  BalanceCopyResult,
  IncomeSource,
  NetWorthEntry,
  Target,
  TargetPayment,
  TargetPaymentRequest,
  TargetRequest,
  Transaction,
  TransactionType,
} from './types';

const BASE = '/api/finance';

export function getNetWorthHistory() {
  return requestJson<NetWorthEntry[]>(`${BASE}/net-worth-history`, {
    errorMessage: 'Failed to fetch net worth history',
  });
}

export function updateAccountBalance(accountId: number, balanceDate: string, balance: number) {
  return requestMaybeJson(`${BASE}/accounts/${accountId}/balances/${balanceDate}`, {
    method: 'PUT',
    body: { balance },
    errorMessage: 'Failed to update account balance',
    includeErrorDetail: true,
  });
}

export function deleteAccountBalance(accountId: number, balanceDate: string) {
  return requestMaybeJson(`${BASE}/accounts/${accountId}/balances/${balanceDate}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete account balance',
    includeErrorDetail: true,
  });
}

/** Fills a month (`YYYY-MM-01`) from the month before it; accounts already in the month are left alone. */
export function copyPreviousMonthBalances(balanceDate: string) {
  return requestJson<BalanceCopyResult>(`${BASE}/balances/${balanceDate}/copy-previous-month`, {
    method: 'POST',
    errorMessage: "Failed to copy last month's balances",
    includeErrorDetail: true,
  });
}

export function getAccounts() {
  return requestJson<Account[]>(`${BASE}/accounts`, { errorMessage: 'Failed to fetch accounts' });
}

/** Renames, retypes or (un)archives an account. The type must stay in the account's category (the API rejects it otherwise). */
export function updateAccount(id: number, body: { accountName: string; accountType: string; archived: boolean }) {
  return requestJson<Account>(`${BASE}/accounts/${id}`, {
    method: 'PUT',
    body,
    errorMessage: 'Failed to update account',
    includeErrorDetail: true,
  });
}

export interface NewAccount {
  accountName: string;
  accountType: string;
  category: AccountCategory;
  /** Balance and date travel together: the API rejects one without the other. */
  initialBalance?: { balance: number; date: string };
}

/**
 * Creates the account and, optionally, its first monthly balance in ONE request.
 * The API does both in a single transaction, so either both exist or neither does.
 */
export function createAccount({ accountName, accountType, category, initialBalance }: NewAccount) {
  return requestJson<Account>(`${BASE}/accounts`, {
    method: 'POST',
    body: {
      accountName,
      accountType,
      category,
      ...(initialBalance && { balance: initialBalance.balance, balanceDate: initialBalance.date }),
    },
    errorMessage: 'Failed to create account',
    includeErrorDetail: true,
  });
}

export function getTransactions() {
  return requestJson<Transaction[]>(`${BASE}/transactions`, { errorMessage: 'Failed to fetch transactions' });
}

export function createTransaction(body: { name: string; transactionType: TransactionType; amount: number; cash: boolean }) {
  return requestJson<Transaction>(`${BASE}/transactions`, {
    method: 'POST',
    body,
    errorMessage: 'Failed to create transaction',
    includeErrorDetail: true,
  });
}

export function deleteTransaction(id: number) {
  return requestMaybeJson(`${BASE}/transactions/${id}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete transaction',
    includeErrorDetail: true,
  });
}

export function updateTransaction(id: number, name: string, amount: number, paid: boolean, cash?: boolean) {
  return requestMaybeJson(`${BASE}/transactions/${id}`, {
    method: 'PUT',
    // Left out (undefined), cash keeps its current value on the server.
    body: { name, amount, paid, cash },
    errorMessage: 'Failed to update transaction',
    includeErrorDetail: true,
  });
}

export function clearAllPaid() {
  return requestMaybeJson(`${BASE}/transactions/clear-paid`, {
    method: 'PUT',
    errorMessage: 'Failed to clear paid status',
    includeErrorDetail: true,
  });
}

export function getIncomeSources() {
  return requestJson<IncomeSource[]>(`${BASE}/income-sources`, { errorMessage: 'Failed to fetch income sources' });
}

export function createIncomeSource(year: number, name: string, amount: number) {
  return requestJson<IncomeSource>(`${BASE}/income-sources`, {
    method: 'POST',
    body: { year, name, amount },
    errorMessage: 'Failed to create income source',
    includeErrorDetail: true,
  });
}

export function updateIncomeSource(id: number, name: string, amount: number) {
  return requestMaybeJson(`${BASE}/income-sources/${id}`, {
    method: 'PUT',
    body: { name, amount },
    errorMessage: 'Failed to update income source',
    includeErrorDetail: true,
  });
}

export function deleteIncomeSource(id: number) {
  return requestMaybeJson(`${BASE}/income-sources/${id}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete income source',
    includeErrorDetail: true,
  });
}

// ── Targets (debts, contribution limits, bills) ──

/** Every target with its payments, newest payment first. */
export function getTargets() {
  return requestJson<Target[]>(`${BASE}/targets`, { errorMessage: 'Failed to fetch targets' });
}

export function createTarget(fields: TargetRequest) {
  return requestJson<Target>(`${BASE}/targets`, {
    method: 'POST',
    body: fields,
    errorMessage: 'Failed to create target',
    includeErrorDetail: true,
  });
}

/** Replaces the target's fields; its payments are kept. */
export function updateTarget(id: number, fields: TargetRequest) {
  return requestJson<Target>(`${BASE}/targets/${id}`, {
    method: 'PUT',
    body: fields,
    errorMessage: 'Failed to update target',
    includeErrorDetail: true,
  });
}

/** Deletes the target and every payment logged against it. */
export function deleteTarget(id: number) {
  return requestMaybeJson(`${BASE}/targets/${id}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete target',
    includeErrorDetail: true,
  });
}

export function addTargetPayment(targetId: number, payment: TargetPaymentRequest) {
  return requestJson<TargetPayment>(`${BASE}/targets/${targetId}/payments`, {
    method: 'POST',
    body: payment,
    errorMessage: 'Failed to log payment',
    includeErrorDetail: true,
  });
}

export function updateTargetPayment(targetId: number, paymentId: number, payment: TargetPaymentRequest) {
  return requestJson<TargetPayment>(`${BASE}/targets/${targetId}/payments/${paymentId}`, {
    method: 'PUT',
    body: payment,
    errorMessage: 'Failed to update payment',
    includeErrorDetail: true,
  });
}

export function deleteTargetPayment(targetId: number, paymentId: number) {
  return requestMaybeJson(`${BASE}/targets/${targetId}/payments/${paymentId}`, {
    method: 'DELETE',
    errorMessage: 'Failed to delete payment',
    includeErrorDetail: true,
  });
}
