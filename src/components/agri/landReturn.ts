import { cents, num } from "@/services/agriPayments";

/** نفس حسابات السيرفر (AgriInvestmentService::returnLand) علشان المستخدم يشوف النتيجة قبل ما يعتمد */
const round2 = (v: number) => Math.round(v * 100) / 100;

/** القطع اللي لسه مع العميل */
export const activePlots = (c: any): any[] => c.plots.filter((p: any) => !p.returned);

/** قيمة قطعة كاملة أو جزء منها بنسبة الفدادين */
export function pieceValue(plot: any, feddan: number): number {
  const size = num(plot.feddan);
  if (size - feddan <= 0.0005) return plot.crops.reduce((s: number, x: any) => s + cents(x.total_price), 0) / 100;
  return plot.crops.reduce((s: number, x: any) => s + Math.round((num(x.total_price) * feddan / size) * 100), 0) / 100;
}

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