    import React, { useState } from "react";
    import { useMutation } from "@tanstack/react-query";
    import { toast } from "sonner";
    import { Button } from "@/components/ui/button";
    import { Input } from "@/components/ui/input";
    import { apiErrorMessage, FREQUENCY_LABELS, type PaymentFrequency } from "@/services/AgriService";
    import { Field, inputClass, primaryClass, Segmented } from "./shared";
    import { cents, fmt, num, rescheduleContract, today, type Row } from "@/services/agriPayments";

    const MONTHS: Record<PaymentFrequency, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 };

    /** نفس يوم الشهر، ولو الشهر أقصر ياخد آخر يوم فيه (زي السيرفر) */
    function addMonths(date: string, months: number) {
        const [y, m, d] = date.split("-").map(Number);
        const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
        return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
    }

    /** تقسيم متساوي بالقرش، وآخر قسط ياخد الفرق */
    function split(total: number, count: number, first: string, months: number): Row[] {
        const all = cents(total);
        if (!first || !Number.isInteger(count) || count < 1 || count > 120 || all < count) return [];
        const base = Math.floor(all / count);
        return Array.from({ length: count }, (_, i) => ({
            due_date: addMonths(first, i * months),
            amount: String((i === count - 1 ? all - base * (count - 1) : base) / 100),
        }));
    }

    export default function RescheduleForm({ contract, type, rows: openRows, onDone, onCancel }: {
        contract: any; type: "crops" | "services"; rows: any[];
        onDone: (c: any) => void; onCancel: () => void;
    }) {
        const total = openRows.reduce((s, r) => s + cents(num(r.remaining)), 0) / 100;
        const [frequency, setFrequency] = useState<PaymentFrequency>(
            (type === "services" ? contract.services_payment_frequency : contract.payment_frequency) || "monthly",
        );
        const [count, setCount] = useState(String(openRows.length));
        const [first, setFirst] = useState(() => addMonths(today(), 1));
        const [reason, setReason] = useState("");
        // null = التقسيم التلقائي
        const [custom, setCustom] = useState<Row[] | null>(null);

        const rows = custom ?? split(total, num(count), first, MONTHS[frequency]);
        const scheduled = rows.reduce((s, r) => s + cents(num(r.amount)), 0);
        const editRow = (i: number, patch: Partial<Row>) => setCustom(rows.map((r, x) => (x === i ? { ...r, ...patch } : r)));

        const error = rows.length === 0
            ? "عدد الأقساط من 1 إلى 120، وحدد تاريخ أول قسط"
            : rows.some((r, i) => num(r.amount) <= 0 || !r.due_date || r.due_date < (i ? rows[i - 1].due_date : today()))
                ? "القيم أكبر من صفر، والتواريخ بالترتيب ومش قبل النهارده"
                : scheduled !== cents(total)
                    ? `مجموع الأقساط لازم يساوي ${fmt(total)}`
                    : null;

        const save = useMutation({
            mutationFn: () => rescheduleContract(contract.id, {
                type, frequency, reason: reason.trim() || null,
                schedule: rows.map((r) => ({ due_date: r.due_date, amount: num(r.amount) })),
            }),
            onSuccess: (c: any) => { toast.success("تمت إعادة الجدولة"); onDone(c); },
            onError: (e) => toast.error(apiErrorMessage(e, "تعذرت إعادة الجدولة")),
        });

        return (
            <form className="space-y-4 rounded-2xl border bg-card p-4" onSubmit={(e) => { e.preventDefault(); if (!error && !save.isPending) save.mutate(); }}>
                <p className="font-bold">إعادة جدولة <span className="tabular-nums">{fmt(total)}</span>
                    <span className="ms-2 text-xs font-normal text-muted-foreground">بدل {openRows.length} قسط متبقي</span></p>

                <Field label="نظام الدفع">
                    <Segmented<PaymentFrequency> label="نظام الدفع" value={frequency} onChange={(f) => { setFrequency(f); setCustom(null); }}
                        options={(Object.keys(FREQUENCY_LABELS) as PaymentFrequency[]).map((f) => ({ value: f, label: FREQUENCY_LABELS[f].ar }))} />
                </Field>

                <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="عدد الأقساط">
                        <Input className={inputClass} type="number" min={1} max={120} value={count} onChange={(e) => { setCount(e.target.value); setCustom(null); }} />
                    </Field>
                    <Field label="تاريخ أول قسط">
                        <Input className={inputClass} type="date" min={today()} value={first} onChange={(e) => { setFirst(e.target.value); setCustom(null); }} />
                    </Field>
                    <Field label="سبب الجدولة">
                        <Input className={inputClass} maxLength={150} value={reason} onChange={(e) => setReason(e.target.value)} />
                    </Field>
                </div>

                {rows.length > 0 && (
                    <div className="max-h-64 divide-y overflow-y-auto rounded-xl border">
                        {rows.map((r, i) => (
                            <div key={i} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-2 p-2">
                                <span className="text-center text-xs font-bold tabular-nums">{i + 1}</span>
                                <Input aria-label={`تاريخ القسط ${i + 1}`} type="date" value={r.due_date} onChange={(e) => editRow(i, { due_date: e.target.value })} />
                                <Input aria-label={`قيمة القسط ${i + 1}`} type="number" min={0} step="0.01" className="font-bold tabular-nums" value={r.amount} onChange={(e) => editRow(i, { amount: e.target.value })} />
                            </div>
                        ))}
                    </div>
                )}

                <p aria-live="polite" className="min-h-[1.25rem] text-xs font-semibold text-destructive">{error}</p>
                <div className="flex gap-2">
                    <Button type="submit" className={primaryClass} disabled={!!error || save.isPending}>{save.isPending ? "جاري الحفظ..." : "حفظ الجدولة"}</Button>
                    <Button type="button" variant="ghost" onClick={onCancel}>إلغاء</Button>
                </div>
            </form>
        );
    }