
import api from "@/lib/api";
import {
  FREQUENCY_LABELS,
  type PaymentFrequency,
} from "@/services/AgriService";

export const METHODS = {
  cash: "كاش",
  bank_transfer: "تحويل بنكي",
  wallet: "محفظة",
  instapay: "إنستاباي",
  cheque: "شيك",
  card: "شبكة",
  deferred: "آجل",
} as const;

export type Method = keyof typeof METHODS;

export interface PaymentInfo {
  method: Method;
  receipt_number: string;
  reference: string;
  bank_name: string;
  cheque_number: string;
  cheque_date: string;
}

export interface Row {
  due_date: string;
  amount: string;
}

export interface PlanState {
  frequency: PaymentFrequency;
  years: string;
  firstDue: string;
  down: string;
  payment: PaymentInfo;
  custom: Row[] | null;
}

export const emptyPayment = (): PaymentInfo => ({
  method: "cash",
  receipt_number: "",
  reference: "",
  bank_name: "",
  cheque_number: "",
  cheque_date: "",
});

export const emptyPlan = (): PlanState => ({
  frequency: "monthly",
  years: "1",
  firstDue: "",
  down: "",
  payment: emptyPayment(),
  custom: null,
});

export const num = (v: unknown) => Number(v) || 0;

export const cents = (v: unknown) =>
  Math.round(num(v) * 100);

export const fmt = (n: unknown) =>
  num(n).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });

export const today = () =>
  new Date().toLocaleDateString("en-CA");

export const needsReference = (m: Method) =>
  ["bank_transfer", "wallet", "instapay", "card"].includes(m);

export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);

  const last = new Date(
    Date.UTC(y, m - 1 + months + 1, 0)
  ).getUTCDate();

  return new Date(
    Date.UTC(y, m - 1 + months, Math.min(d, last))
  )
    .toISOString()
    .slice(0, 10);
}

export const installmentCount = (p: PlanState) =>
  FREQUENCY_LABELS[p.frequency].periods * num(p.years);

export const firstDueOf = (p: PlanState, start: string) =>
  p.firstDue ||
  addMonths(
    start,
    12 / FREQUENCY_LABELS[p.frequency].periods
  );

/** جدول الأقساط: نفس حساب السيرفر */
export function buildRows(
  total: number,
  p: PlanState,
  start: string
): Row[] {
  if (p.custom) return p.custom;

  const rest = cents(total) - cents(p.down);
  const count = installmentCount(p);

  if (rest <= 0 || count < 1 || count > 120 || !start) {
    return [];
  }

  const step =
    12 / FREQUENCY_LABELS[p.frequency].periods;

  const first = firstDueOf(p, start);
  return splitRows(rest, count, first, step);
}

/** تقسيم متساوي بالقرش وآخر قسط ياخد الفرق، نفس حساب السيرفر */
export function splitRows(
  totalCents: number,
  count: number,
  first: string,
  step: number
): Row[] {
  if (count < 1 || totalCents < count || !first) return [];

  const base = Math.floor(totalCents / count);

  return Array.from({ length: count }, (_, i) => ({
    due_date: addMonths(first, i * step),
    amount: String(
      (
        i === count - 1
          ? totalCents - base * (count - 1)
          : base
      ) / 100
    ),
  }));
}

export function paymentError(
  info: PaymentInfo,
  amount: number
): string | null {
  if (info.method === "deferred") {
    return amount > 0
      ? "الآجل لا يسجل معه مبلغ"
      : null;
  }

  if (amount <= 0) return null;

  if (!info.receipt_number.trim()) {
    return "اكتب رقم الإيصال";
  }

  if (
    needsReference(info.method) &&
    !info.reference.trim()
  ) {
    return "اكتب رقم العملية / المرجع";
  }

  if (
    info.method === "cheque" &&
    (
      !info.cheque_number.trim() ||
      !info.cheque_date ||
      !info.bank_name.trim()
    )
  ) {
    return "كمّل بيانات الشيك: الرقم والتاريخ والبنك";
  }

  return null;
}

export function planError(
  total: number,
  p: PlanState,
  start: string
): string | null {
  const down = num(p.down);

  if (down < 0 || cents(down) > cents(total)) {
    return "المقدم أكبر من الإجمالي";
  }

  const years = num(p.years);

  if (
    !Number.isInteger(years) ||
    years < 1 ||
    years > 10
  ) {
    return "عدد السنين رقم صحيح من 1 إلى 10";
  }

  if (p.firstDue && p.firstDue < start) {
    return "تاريخ أول قسط قبل بداية العقد";
  }

  const error = paymentError(p.payment, down);

  if (error) return error;

  const rest = cents(total) - cents(down);

  if (rest <= 0) return null;

  const rows = buildRows(total, p, start);

  if (
    rows.some(
      (r, i) =>
        cents(r.amount) <= 0 ||
        !r.due_date ||
        r.due_date < (i ? rows[i - 1].due_date : start)
    )
  ) {
    return "راجع الأقساط: القيم أكبر من صفر والتواريخ بالترتيب";
  }

  const diff =
    rows.reduce((s, r) => s + cents(r.amount), 0) -
    rest;

  return diff
    ? `مجموع الأقساط ${diff > 0 ? "زيادة" : "ناقص"} ${fmt(
      Math.abs(diff) / 100
    )}`
    : null;
}

// مسار تسجيل دفعة القسط المطابق لـ routes/api.php
const payUrl = (contractId: number) =>
  `/agri/contracts/${contractId}/installments/pay`;

/**
 * تسجيل دفعة قسط.
 *
 * يقبل method أو payment_method،
 * ويرسل payment_method للـ Backend.
 */
export async function collectInstallment(
  contractId: number,
  payload: Record<string, unknown>
) {
  const {
    method,
    payment_method,
    ...details
  } = payload;

  const res = await api.post(payUrl(contractId), {
    ...details,
    payment_method: payment_method ?? method,
  });

  return res.data?.data ?? res.data;
}
export const rescheduleContract = async (
  contractId: number,
  body: {
    type: "crops" | "services";
    frequency: PaymentFrequency;
    reason: string | null;
    schedule: {
      due_date: string;
      amount: number;
    }[];
  }
) => {
  const res = await api.post(
    `/agri/contracts/${contractId}/reschedule`,
    body
  );

  return res.data?.data ?? res.data;
};