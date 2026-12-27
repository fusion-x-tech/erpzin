import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FREQUENCY_LABELS, type PaymentFrequency } from "@/services/AgriService";
import PaymentMethodFields from "./PaymentMethodFields";
import { Chip, Field, inputClass, Segmented } from "./shared";
import {
    buildRows, cents, firstDueOf, fmt, installmentCount, num, planError, type PlanState, type Row,
} from "@/services/agriPayments";

interface Props {
    title: string; total: number; start: string;
    value: PlanState; onChange: (v: PlanState) => void;
}

export default function PlanEditor({ title, total, start, value, onChange }: Props) {
    // أي تغيير في أساس الحساب يرجّع الجدول للتقسيم التلقائي
    const set = (patch: Partial<PlanState>) => onChange({ ...value, custom: null, ...patch });
    const rows = buildRows(total, value, start);
    const rest = Math.max(cents(total) - cents(value.down), 0) / 100;
    const scheduled = rows.reduce((s, r) => s + cents(num(r.amount)), 0) / 100;
    const error = planError(total, value, start);
    const editRow = (i: number, patch: Partial<Row>) =>
        onChange({ ...value, custom: rows.map((r, x) => (x === i ? { ...r, ...patch } : r)) });

    return (
        <section className="overflow-hidden rounded-2xl border bg-card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted/40 px-4 py-3">
                <h3 className="text-base font-bold">{title}</h3>
                <dl className="flex gap-5 text-sm">
                    <div className="flex gap-1.5"><dt className="text-muted-foreground">الإجمالي</dt><dd className="font-bold tabular-nums">{fmt(total)}</dd></div>
                    <div className="flex gap-1.5"><dt className="text-muted-foreground">للتقسيط</dt><dd className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{fmt(rest)}</dd></div>
                </dl>
            </header>

            <div className="space-y-5 p-4">
                <Field label="نظام الدفع">
                    <Segmented<PaymentFrequency> label="نظام الدفع" value={value.frequency} onChange={(frequency) => set({ frequency })}
                        options={(Object.keys(FREQUENCY_LABELS) as PaymentFrequency[]).map((f) => ({ value: f, label: FREQUENCY_LABELS[f].ar }))} />
                </Field>

                <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="عدد السنين">
                        <Input className={inputClass} type="number" min={1} max={10} step={1} value={value.years} onChange={(e) => set({ years: e.target.value })} />
                        <div className="flex gap-1.5">{[1, 2, 3, 5].map((y) => <Chip key={y} active={num(value.years) === y} onClick={() => set({ years: String(y) })}>{y}</Chip>)}</div>
                    </Field>
                    <Field label="تاريخ أول قسط">
                        <Input className={inputClass} type="date" min={start} value={firstDueOf(value, start)} onChange={(e) => set({ firstDue: e.target.value })} />
                    </Field>
                    <Field label="المقدم">
                        <Input className={inputClass} type="number" min={0} value={value.down} onChange={(e) => set({ down: e.target.value })} placeholder="0" />
                        <div className="flex flex-wrap gap-1.5">
                            {[10, 25, 50].map((p) => {
                                const amount = Math.round(total * p) / 100;
                                return <Chip key={p} active={num(value.down) === amount && amount > 0} onClick={() => set({ down: String(amount) })}>{p}%</Chip>;
                            })}
                        </div>
                    </Field>
                </div>

                <Field label="طريقة دفع المقدم">
                    <PaymentMethodFields
                        value={value.payment} noAmount={num(value.down) === 0}
                        onChange={(payment) => onChange(payment.method === "deferred"
                            ? { ...value, payment, down: "", custom: null }
                            : { ...value, payment })}
                    />
                </Field>

                {rows.length > 0 && (
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-bold">جدول الأقساط <span className="font-normal text-muted-foreground">({installmentCount(value)} قسط، عدّل أي تاريخ أو قيمة)</span></p>
                            {value.custom && <Button type="button" size="sm" variant="ghost" onClick={() => set({})}><RotateCcw className="me-1 h-3.5 w-3.5" />تقسيم تلقائي</Button>}
                        </div>
                        <div className="overflow-hidden rounded-xl border">
                            <div className="max-h-64 divide-y overflow-y-auto">
                                {rows.map((r, i) => (
                                    <div key={i} className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-2 p-2">
                                        <span className="mx-auto grid h-7 w-7 place-items-center rounded-full bg-muted text-xs font-bold tabular-nums">{i + 1}</span>
                                        <Input aria-label={`تاريخ القسط ${i + 1}`} type="date" value={r.due_date} onChange={(e) => editRow(i, { due_date: e.target.value })} />
                                        <Input aria-label={`قيمة القسط ${i + 1}`} type="number" min={0} className="font-bold tabular-nums" value={r.amount} onChange={(e) => editRow(i, { amount: e.target.value })} />
                                    </div>
                                ))}
                            </div>
                            <div className="flex justify-between border-t bg-muted/40 px-3 py-2 text-sm">
                                <span>مجموع الأقساط</span>
                                <b className={`tabular-nums ${cents(scheduled) !== cents(rest) ? "text-destructive" : ""}`}>{fmt(scheduled)}</b>
                            </div>
                        </div>
                    </div>
                )}
                {error && <p role="alert" className="flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}
            </div>
        </section>
    );
}