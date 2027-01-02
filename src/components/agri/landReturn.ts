import { cents, fmt, num } from "@/services/agriPayments";

/** نفس حسابات السيرفر (AgriInvestmentService::returnLand) علشان المستخدم يشوف النتيجة قبل ما يعتمد */
const round2 = (v: number) => Math.round(v * 100) / 100;

/** القطع اللي لسه مع العميل */
export const activePlots = (c: any): any[] => c.plots.filter((p: any) => !p.returned);

/** قيمة محصول كامل أو جزء منه بسعره هو */
export function cropValue(crop: any, feddan: number): number {
  const size = num(crop.feddan);
  return size - feddan <= 0.0005 ? cents(crop.total_price) / 100 : round2((num(crop.total_price) * feddan) / size);
}

/** أسماء المحاصيل وفدادينها في سطر واحد */
export const cropsText = (crops: any[]) => crops.map((x) => `${x.product_name ?? "محصول"} ${fmt(x.feddan)} فدان`).join("، ");

const openRows = (c: any, type?: string) =>
  c.installments.filter((i: any) => i.status !== "paid" && i.status !== "cancelled" && (!type || (i.type ?? "crops") === type));
const owed = (rows: any[]) => rows.reduce((s, i) => s + cents(i.remaining), 0) / 100;

/** العميل دفع كام من إجمالي أقساطه */
export function installmentsProgress(c: any) {
  const rows = c.installments.filter((i: any) => i.status !== "cancelled");
  const sum = (key: string) => rows.reduce((s: number, i: any) => s + cents(i[key]), 0) / 100;
  return {
    total: sum("amount"), paid: sum("paid_amount"), count: rows.length,
    done: rows.filter((i: any) => i.status === "paid").length, down: num(c.initial_payment_amount),
  };
}

/** نصيب القطعة من اللي اتدفع في المحاصيل */
export function paidShare(c: any, value: number): number {
  const total = num(c.crops_total);
  const paid = Math.max(0, total - owed(openRows(c, "crops")));
  return total > 0 ? Math.min(value, Math.floor((paid * value / total) * 100) / 100) : 0;
}

/** أثر الارتجاع: الخصم على العميل، والمتبقي عليه بعده، واللي هيفضل عند الشركة */
export function returnEffect(c: any, { closes, value, refund, refundable }: { closes: boolean; value: number; refund: number; refundable: number }) {
  const due = owed(openRows(c, closes ? undefined : "crops"));
  const discount = round2(Math.min(closes ? num(c.grand_total) : value, due + refund));
  return {
    discount,
    before: num(c.remaining_amount),
    after: closes ? 0 : round2(Math.max(0, num(c.remaining_amount) - discount + refund)),
    kept: closes ? round2(refundable - refund) : round2(value - discount),
  };
}

/** نفس توزيع السيرفر (shares): بالقرش وبنسبة الباقي من كل قسط */
function shares(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (total === sum) return weights;
  const parts = weights.map((w) => Math.floor((w / sum) * total));
  let left = total - parts.reduce((s, p) => s + p, 0);
  for (let i = parts.length - 1; left > 0; i = i > 0 ? i - 1 : parts.length - 1) {
    if (weights[i] > 0) { parts[i]++; left--; }
  }
  return parts;
}

export interface CollectionRow { id: number; type: "crops" | "services"; due_date: string; before: number; after: number }

/** جدول التحصيل: كل قسط مفتوح كان كام وهيبقى كام. cut = اللي هينزل من أقساط المحاصيل */
export function collectionRows(c: any, cut = 0): CollectionRow[] {
  const rows = [...openRows(c)].filter((i: any) => num(i.remaining) > 0).sort((a: any, b: any) => a.sequence - b.sequence);
  const crops = rows.filter((i: any) => (i.type ?? "crops") === "crops");
  const cuts = cents(cut) > 0 && crops.length ? shares(cents(cut), crops.map((i: any) => cents(i.remaining))) : [];
  const byId = new Map(crops.map((i: any, x: number) => [i.id, cuts[x] ?? 0]));
  return rows
    .map((i: any) => ({ id: i.id, type: i.type ?? "crops", due_date: String(i.promised_at || i.due_date).slice(0, 10), before: num(i.remaining), after: (cents(i.remaining) - (byId.get(i.id) ?? 0)) / 100 }))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}
