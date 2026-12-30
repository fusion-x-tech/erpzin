import { fmt } from "@/services/agriPayments";

export interface CustomerContract {
    id: number; contract_number: string; state: "active" | "refunding" | "cancelled";
    grand_total: number; paid: number; remaining: number; overdue: number; next_due: string | null; last_due: string | null;
}

/** صف العميل زي ما السيرفر بيحسبه للشهر المختار (AgriReportService::customers) */
export interface CustomerRow {
    id: number; customer_code: string | null; name: string; phone: string | null; email: string | null; address: string | null; notes: string | null;
    active: boolean | null; created_at: string | null;
    contracts: CustomerContract[]; location_ids: number[]; representative_ids: number[];
    total: number; paid: number; remaining: number;
    month_count: number; month_amount: number; month_paid: number; month_remaining: number; month_missed: number; month_collected: number;
    overdue_before: number; overdue: number; overdue_count: number; oldest_due: string | null; next_due: string | null;
    ends_this_month: boolean; refund_due: number;
}
export interface CustomerBoard { month: string; today: string; customers: CustomerRow[] }

const some = (v: number) => v > 0.005;
const has = (r: CustomerRow) => r.contracts.some((c) => c.state !== "cancelled");

/** الفلاتر السريعة. sum = الرقم اللي بيظهر جنب كل فلتر */
export const FILTERS = {
    all: { label: "كل العملاء", test: () => true, sum: (r) => r.remaining, column: "المتبقي" },
    owes: { label: "عليه فلوس الشهر ده", test: (r) => some(r.month_remaining), sum: (r) => r.month_remaining, column: "باقي الشهر" },
    missed: { label: "ميعاده عدى ومدفعش", test: (r) => some(r.month_missed), sum: (r) => r.month_missed, column: "فات ميعاده" },
    upcoming: { label: "لسه هيدفع", test: (r) => some(r.month_remaining - r.month_missed), sum: (r) => r.month_remaining - r.month_missed, column: "لسه جاي" },
    partial: { label: "دفع جزء", test: (r) => some(r.month_paid) && some(r.month_remaining), sum: (r) => r.month_paid, column: "دفع" },
    paid: { label: "دفع الشهر كله", test: (r) => some(r.month_amount) && !some(r.month_remaining), sum: (r) => r.month_paid, column: "دفع" },
    late: { label: "متأخر من شهور قبل كده", test: (r) => some(r.overdue_before), sum: (r) => r.overdue_before, column: "متأخر قبل كده" },
    last: { label: "آخر شهر ليه", test: (r) => r.ends_this_month, sum: (r) => r.remaining, column: "المتبقي" },
    refund: { label: "ليه فلوس عندنا", test: (r) => some(r.refund_due), sum: (r) => r.refund_due, column: "ليه عندنا" },
    settled: { label: "خلص كل اللي عليه", test: (r) => has(r) && !some(r.remaining) && !some(r.refund_due), sum: (r) => r.paid, column: "دفع" },
    idle: { label: "من غير عقد شغال", test: (r) => !has(r), sum: () => 0, column: "" },
} satisfies Record<string, { label: string; test: (r: CustomerRow) => boolean; sum: (r: CustomerRow) => number; column: string }>;
export type FilterKey = keyof typeof FILTERS;

export const SORTS = {
    month: { label: "الأكتر عليه في الشهر", by: (a, b) => b.month_remaining - a.month_remaining || b.overdue - a.overdue },
    overdue: { label: "الأكتر تأخير", by: (a, b) => b.overdue - a.overdue },
    remaining: { label: "الأكتر متبقي", by: (a, b) => b.remaining - a.remaining },
    next: { label: "أقرب ميعاد", by: (a, b) => (a.oldest_due ?? "9999").localeCompare(b.oldest_due ?? "9999") },
    name: { label: "الاسم", by: (a, b) => a.name.localeCompare(b.name, "ar") },
    newest: { label: "الأحدث", by: (a, b) => b.id - a.id },
} satisfies Record<string, { label: string; by: (a: CustomerRow, b: CustomerRow) => number }>;
export type SortKey = keyof typeof SORTS;

/** حالة العميل في الشهر، كلمة واحدة تتقري بسرعة */
export function monthStatus(r: CustomerRow): { label: string; tone: "good" | "bad" | "wait" | "none" } {
    if (!some(r.month_amount)) return { label: "مفيش قسط", tone: "none" };
    if (!some(r.month_remaining)) return { label: "دفع", tone: "good" };
    if (some(r.month_missed)) return { label: some(r.month_paid) ? "دفع جزء" : "مدفعش", tone: "bad" };
    return { label: some(r.month_paid) ? "دفع جزء" : "لسه هيدفع", tone: "wait" };
}

/** بحث بيتجاهل الهمزات والتشكيل والأرقام العربي */
export const normalize = (v: unknown) => String(v ?? "").toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

export const matches = (r: CustomerRow, words: string) => {
    const text = normalize([r.name, r.phone, r.customer_code, r.address, r.email, ...r.contracts.map((c) => c.contract_number)].join(" "));
    return normalize(words).split(/\s+/).every((w) => text.includes(w));
};

export const shiftMonth = (month: string, by: number) => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
};
export const monthName = (month: string) =>
    new Date(`${month}-01T00:00:00`).toLocaleDateString("ar-EG-u-nu-latn", { month: "long", year: "numeric" });

export function reminderLink(r: CustomerRow, month: string, company?: string) {
    const lines = [
        `السلام عليكم أستاذ ${r.name}،`,
        r.month_remaining > 0.005 ? `نفكركم بالمستحق عن ${monthName(month)}: ${fmt(r.month_remaining)}.` : "",
        r.overdue_before > 0.005 ? `ومتأخر من شهور سابقة: ${fmt(r.overdue_before)}.` : "",
        `شكراً لكم${company ? `، ${company}` : ""}.`,
    ].filter(Boolean).join("\n");
    // واتساب محتاج كود الدولة: لو الرقم محلي بنفتح الرسالة والمستخدم يختار العميل
    const digits = String(r.phone ?? "").replace(/[^\d+]/g, "");
    const number = /^(\+|00)/.test(digits) ? digits.replace(/^(\+|00)/, "") : "";
    return `https://wa.me/${number}?text=${encodeURIComponent(lines)}`;
}
