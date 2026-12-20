import { daysBetween, isoMonth, isoYear, parseLocalDate, toIsoDate, todayIso } from '../../dates';
import type { Target, TargetFrequency, TargetKind, TargetPayment, TargetPaymentRequest, TargetRequest } from '../types';
import { parseMoney } from './currency';

// Targets: payments (financing, tax bills) and contribution limits, each an amount to reach
// with payments logged against it, optionally on a schedule (monthly, twice a year…).
// Everything here is worked out from the API's list, so nothing is stored. Ported from
// utility-hub-ui's src/domains/finance/utils/targets.js; the shared cases in
// shared-cases.json run against both.

export const TARGET_KINDS: TargetKind[] = ['PAYMENT', 'CONTRIBUTION'];

/** The words each kind uses. The maths is the same for every kind. */
export const KIND_INFO: Record<
  TargetKind,
  { label: string; plural: string; left: string; payment: string; due: string; hint: string }
> = {
  PAYMENT: {
    label: 'Payment',
    plural: 'Payments',
    left: 'left to pay',
    payment: 'Payment',
    due: 'Pay by',
    hint: 'Something you owe, like a financed purchase or property tax. Set how often you pay it.',
  },
  CONTRIBUTION: {
    label: 'Contribution',
    plural: 'Contributions',
    left: 'left to contribute',
    payment: 'Contribution',
    due: 'Deadline',
    hint: 'A yearly limit to fill, like a Roth IRA, by its deadline.',
  },
};

/** How often a target can be paid, in form order. No frequency (null) means no schedule. */
export const FREQUENCIES: { value: TargetFrequency; label: string; months: number }[] = [
  { value: 'MONTHLY', label: 'Monthly', months: 1 },
  { value: 'QUARTERLY', label: 'Quarterly', months: 3 },
  { value: 'SEMIANNUAL', label: 'Twice a year', months: 6 },
  { value: 'ANNUAL', label: 'Yearly', months: 12 },
];

/** "Monthly", "Twice a year"…, or "Flexible" for no schedule. */
export const frequencyLabel = (frequency: TargetFrequency | null | undefined) =>
  FREQUENCIES.find((f) => f.value === frequency)?.label ?? 'Flexible';

/** "MONTHLY" for a payment, no schedule ('') for a contribution: how a new target starts. */
export const defaultFrequency = (kind: TargetKind): TargetFrequency | '' => (kind === 'PAYMENT' ? 'MONTHLY' : '');

export type TargetStatus = 'open' | 'done' | 'closed';

/** See targetProgress. */
export interface TargetProgress {
  paid: number;
  remaining: number;
  fraction: number;
  perPayment: number | null;
  status: TargetStatus;
}

const cents = (n: number) => Math.round(n * 100) / 100;
const sum = (payments: TargetPayment[]) => payments.reduce((t, p) => t + Number(p.amount), 0);

/** Months since year 0, so two dates' months can be subtracted. */
const monthIndex = (iso: string) => isoYear(iso) * 12 + isoMonth(iso) - 1;

/** The date in month `index` on `day` (the 31st becomes the month's last day). */
const dateInMonth = (index: number, day: number) => {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const last = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
};

/**
 * A target's installment dates, latest first: the due date, then every `step` months before it
 * on the same day, back to the start date (or the day the target was added).
 */
function installments(target: Target & { dueDate: string }, step: number): string[] {
  const due = target.dueDate;
  const start = target.startDate ?? target.createdAt.slice(0, 10);
  const day = Number(due.slice(8, 10));
  const dates = [due];
  for (let k = 1; ; k += 1) {
    const date = dateInMonth(monthIndex(due) - k * step, day);
    if (date < start) return dates;
    dates.push(date);
  }
}

/**
 * Where a target stands on `today` (see the web's targetProgress): paid and remaining money,
 * the fraction for progress bars, what each installment from today to the due date needs (to
 * start a new payment's amount; months stand in without a schedule, and payments since the last
 * installment cover the next once they pay its share), and the status: done (paid off or maxed
 * out), closed (a contribution past its deadline with some of the limit unused) or open.
 */
export function targetProgress(target: Target, today: string = todayIso()): TargetProgress {
  const amount = Number(target.targetAmount);
  const payments = target.payments ?? [];
  const paid = cents(sum(payments));
  const remaining = cents(Math.max(0, amount - paid));
  const fraction = amount > 0 ? Math.min(1, paid / amount) : 0;
  const due = target.dueDate;

  let perPayment: number | null = null;
  if (due && remaining > 0 && due >= today) {
    const step = FREQUENCIES.find((f) => f.value === target.frequency)?.months ?? 1;
    const dates = installments({ ...target, dueDate: due }, step);
    const upcoming = dates.filter((d) => d >= today);
    const lastPassed = dates.find((d) => d < today) ?? '';
    const paidSince = sum(payments.filter((p) => p.paidOn > lastPassed && p.paidOn <= today));
    const covered = upcoming.length > 1 && paidSince >= (remaining + paidSince) / upcoming.length;
    perPayment = cents(remaining / (covered ? upcoming.length - 1 : upcoming.length));
  }

  let status: TargetStatus = 'open';
  if (remaining === 0) status = 'done';
  else if (target.kind === 'CONTRIBUTION' && due && due < today) status = 'closed';

  return { paid, remaining, fraction, perPayment, status };
}

export interface TargetItem {
  target: Target;
  progress: TargetProgress;
}

/** By due date (soonest first, or latest first with `latestFirst`; none last), then name. */
const byDueThenName =
  (latestFirst = false) =>
  (a: TargetItem, b: TargetItem) => {
    const ad = a.target.dueDate;
    const bd = b.target.dueDate;
    if (ad !== bd) {
      if (!ad) return 1;
      if (!bd) return -1;
      return ad < bd !== latestFirst ? -1 : 1;
    }
    return a.target.name.localeCompare(b.target.name);
  };

/**
 * The screen's layout: a section per kind (only kinds with an unfinished target), each
 * soonest due first, then the finished targets, most recently due first.
 */
export function groupTargets(targets: Target[] | null | undefined, today: string = todayIso()) {
  const items: TargetItem[] = (targets ?? []).map((target) => ({ target, progress: targetProgress(target, today) }));
  const active = items.filter((i) => i.progress.status === 'open');
  const sections = TARGET_KINDS.map((kind) => ({
    kind,
    items: active.filter((i) => i.target.kind === kind).sort(byDueThenName()),
  })).filter((s) => s.items.length > 0);
  const finished = items.filter((i) => i.progress.status !== 'open').sort(byDueThenName(true));
  return { sections, finished };
}

/** The summary tiles (see the web's targetsSummary). */
export interface TargetsSummary {
  leftToPay: number;
  leftToContribute: number;
  paidThisYear: number;
  contributedThisYear: number;
}

export function targetsSummary(targets: Target[] | null | undefined, today: string = todayIso()): TargetsSummary {
  const year = isoYear(today);
  const totals: TargetsSummary = { leftToPay: 0, leftToContribute: 0, paidThisYear: 0, contributedThisYear: 0 };
  for (const target of targets ?? []) {
    const { remaining, status } = targetProgress(target, today);
    const thisYear = sum((target.payments ?? []).filter((p) => isoYear(p.paidOn) === year));
    if (target.kind === 'CONTRIBUTION') {
      totals.contributedThisYear += thisYear;
      if (status === 'open') totals.leftToContribute += remaining;
    } else {
      totals.paidThisYear += thisYear;
      totals.leftToPay += remaining;
    }
  }
  return {
    leftToPay: cents(totals.leftToPay),
    leftToContribute: cents(totals.leftToContribute),
    paidThisYear: cents(totals.paidThisYear),
    contributedThisYear: cents(totals.contributedThisYear),
  };
}

export interface ChartPoint {
  date: string;
  /** Days from the series' origin. */
  day: number;
  value: number;
}

/**
 * The detail chart: paid so far over time (a point at the origin, one per day with payments,
 * one for today), and the even pace from the start date to the due date when both are set.
 */
export function targetChartSeries(target: Target, today: string = todayIso()) {
  const payments = [...(target.payments ?? [])].sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : 0));
  const origin = target.startDate ?? payments[0]?.paidOn ?? today;
  const point = (date: string, value: number): ChartPoint => ({ date, day: daysBetween(origin, date), value: cents(value) });

  const paid = [point(origin, 0)];
  let total = 0;
  for (const payment of payments) {
    total += Number(payment.amount);
    const last = paid[paid.length - 1];
    if (last.date === payment.paidOn) last.value = cents(total);
    else paid.push(point(payment.paidOn, total));
  }
  if (today > paid[paid.length - 1].date) paid.push(point(today, total));

  const pace =
    target.startDate && target.dueDate
      ? [point(target.startDate, 0), point(target.dueDate, Number(target.targetAmount))]
      : null;

  return { origin, paid, pace };
}

/** `days` after `iso`, as an ISO date. */
const addDays = (iso: string, days: number) => {
  const d = parseLocalDate(iso)!;
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
};

/**
 * The chart's x-axis: up to `max` evenly spaced { day, label }. Labels are months ("Jan '27") over
 * more than 3 months, days ("Jan 5") otherwise, and never repeat.
 */
export function chartTicks(origin: string, lastDay: number, max: number) {
  const long = lastDay > 90;
  const count = Math.max(2, Math.min(max, lastDay + 1, long ? Math.floor(lastDay / 31) + 1 : max));
  const ticks: { day: number; label: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    const day = Math.round((i * lastDay) / (count - 1));
    const date = parseLocalDate(addDays(origin, day))!;
    const label = long
      ? `${date.toLocaleDateString('en-US', { month: 'short' })} '${String(date.getFullYear()).slice(2)}`
      : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (!ticks.some((t) => t.label === label)) ticks.push({ day, label });
  }
  return ticks;
}

/** A target form's values, as typed. Dates are `YYYY-MM-DD` or ''; frequency '' is no schedule. */
export interface TargetForm {
  name: string;
  kind: TargetKind;
  frequency: TargetFrequency | '';
  targetAmount: string;
  startDate: string;
  dueDate: string;
  notes: string;
}

/** A blank form for a new target of `kind`; a payment starts today, on a monthly schedule. */
export const emptyTargetForm = (kind: TargetKind, today: string = todayIso()): TargetForm => ({
  name: '',
  kind,
  frequency: defaultFrequency(kind),
  targetAmount: '',
  startDate: kind === 'PAYMENT' ? today : '',
  dueDate: '',
  notes: '',
});

/** A target's fields as form strings, for editing. */
export const targetToForm = (target: Target): TargetForm => ({
  name: target.name,
  kind: target.kind,
  frequency: target.frequency ?? '',
  targetAmount: String(target.targetAmount),
  startDate: target.startDate ?? '',
  dueDate: target.dueDate ?? '',
  notes: target.notes ?? '',
});

type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

/** Checks the target form and builds the API request. */
export function targetFormToRequest(form: Partial<TargetForm>): Checked<TargetRequest> {
  const name = (form.name ?? '').trim();
  if (!name) return { ok: false, error: 'Enter a name' };
  if (name.length > 100) return { ok: false, error: 'Use at most 100 characters for the name' };
  if (!form.kind || !TARGET_KINDS.includes(form.kind)) return { ok: false, error: 'Pick a kind' };
  const frequency = form.frequency || null;
  if (frequency && !FREQUENCIES.some((f) => f.value === frequency)) return { ok: false, error: "Pick how often it's paid" };
  const amount = parseMoney(form.targetAmount);
  if (!amount.ok) return amount;
  if (amount.value <= 0) return { ok: false, error: 'The target must be more than $0' };
  const startDate = form.startDate || null;
  const dueDate = form.dueDate || null;
  if (startDate && dueDate && startDate > dueDate) {
    return { ok: false, error: 'The start date must be on or before the due date' };
  }
  const notes = (form.notes ?? '').trim();
  return {
    ok: true,
    value: { name, kind: form.kind, frequency, targetAmount: amount.value, startDate, dueDate, notes: notes || null },
  };
}

/** A payment form's values, as typed. */
export interface PaymentForm {
  paidOn: string;
  amount: string;
  note?: string;
}

/**
 * A new payment's form: dated today, for the last payment's amount (a monthly payment is usually
 * the same each time), or else what the next installment needs.
 */
export function newPaymentForm(target: Target, today: string = todayIso()): PaymentForm {
  const amount = target.payments?.[0]?.amount ?? targetProgress(target, today).perPayment;
  return { paidOn: today, amount: amount != null ? String(amount) : '', note: '' };
}

/** A payment's fields as form strings, for editing. */
export const paymentToForm = (payment: TargetPayment): PaymentForm => ({
  paidOn: payment.paidOn,
  amount: String(payment.amount),
  note: payment.note ?? '',
});

/** Checks the payment form and builds the API request. */
export function paymentFormToRequest(form: PaymentForm): Checked<TargetPaymentRequest> {
  if (!form.paidOn) return { ok: false, error: 'Pick a date' };
  const amount = parseMoney(form.amount);
  if (!amount.ok) return amount;
  if (amount.value <= 0) return { ok: false, error: 'The amount must be more than $0' };
  const note = (form.note ?? '').trim();
  return { ok: true, value: { paidOn: form.paidOn, amount: amount.value, note: note || null } };
}

const moneyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** "$1,250" for whole dollars, "$1,250.50" otherwise. */
export const formatMoney = (n: number) => moneyFormatter.format(Number(n)).replace(/\.(\d)$/, '.$10');
