import React, { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, CalendarClock, Check, HandCoins, Printer, RotateCcw, Undo2 } from "lucide-react";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { agriService, apiErrorMessage, FREQUENCY_LABELS, type PaymentFrequency } from "@/services/AgriService";
import { cents, emptyPayment, fmt, METHODS, num, paymentError, splitRows, today, type Method, type Row } from "@/services/agriPayments";
import PaymentMethodFields from "./PaymentMethodFields";
import Receipt from "./Receipt";
import { Chip, Empty, Field, inputClass, Meter, primaryClass, Segmented } from "./shared";
import { refundReceipt } from "./useVoucherPrint";
import type { ReceiptData } from "./Receipt";
import { useAgriCan } from "./usePermission";

const outClass = "rounded-xl bg-[#9A3B26] font-bold text-white hover:bg-[#7F2F1D]";

interface Props {
    contract: any; refundable: number; onChange: (c: any) => void;
    onPrint: (data: ReceiptData) => void; onVoucher: (data: ReceiptData) => void; onPrintAgreement: () => void;
}

function PlanForm({ contract, refundable, onChange }: Pick<Props, "contract" | "refundable" | "onChange">) {
    const [closes, setCloses] = useState(true);
    const [amountText, setAmountText] = useState(String(refundable));
    const [count, setCount] = useState("3");
    const [frequency, setFrequency] = useState<PaymentFrequency>("monthly");
    const [first, setFirst] = useState(today());
    const [reason, setReason] = useState("");
    const [custom, setCustom] = useState<Row[] | null>(null);

    // إنهاء العقد = كل اللي اتحصل لازم يرجع
    const amount = closes ? refundable : num(amountText);
    const n = num(count);
    const rows = useMemo(
        () => custom ?? splitRows(cents(amount), Number.isInteger(n) && n <= 120 ? n : 0, first, 12 / FREQUENCY_LABELS[frequency].periods),
        [custom, amount, n, first, frequency],
    );
    const reset = <T,>(set: (v: T) => void) => (v: T) => { setCustom(null); set(v); };
    const editRow = (i: number, patch: Partial<Row>) => setCustom(rows.map((r, x) => (x === i ? { ...r, ...patch } : r)));
    const diff = rows.reduce((s, r) => s + cents(r.amount), 0) - cents(amount);

    const error = amount <= 0 || cents(amount) > cents(refundable) ? `المبلغ من 0.01 إلى ${fmt(refundable)}`
        : !Number.isInteger(n) || n < 1 || n > 120 ? "عدد الأقساط من 1 إلى 120"
            : !first ? "حدد تاريخ أول قسط"
                : !rows.length ? "المبلغ أصغر من أن يتقسم على العدد ده"
                    : rows.some((r, i) => cents(r.amount) <= 0 || !r.due_date || (i > 0 && r.due_date < rows[i - 1].due_date)) ? "راجع الأقساط: القيم أكبر من صفر والتواريخ بالترتيب"
                        : diff ? `مجموع الأقساط ${diff > 0 ? "زيادة" : "ناقص"} ${fmt(Math.abs(diff) / 100)}` : null;

    const create = useMutation({
        mutationFn: () => agriService.createRefundPlan(contract.id, {
            amount, closes_contract: closes, reason: reason.trim() || null,
            schedule: rows.map((r) => ({ due_date: r.due_date, amount: num(r.amount) })),
        }),
        onSuccess: (c) => { toast.success("اتعملت خطة الاسترجاع"); onChange(c); },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر إنشاء الخطة")),
    });

    return (
        <form className="grid gap-5 lg:grid-cols-[1fr_20rem]" onSubmit={(e) => { e.preventDefault(); if (!error && !create.isPending) create.mutate(); }}>
            <div className="min-w-0 space-y-5">
                <Field label="العميل عايز إيه؟">
                    <div role="radiogroup" aria-label="نوع الاسترجاع" className="grid gap-2 sm:grid-cols-2">
                        {([[true, "ينهي العقد", "التحصيل يقف، وبعد آخر قسط العقد يتلغي والأرض ترجع متاحة."], [false, "ياخد جزء ويكمل", "العقد شغال، والمبلغ اللي يرجعله يتضاف على أقساطه."]] as const).map(([value, title, text]) => (
                            <button key={title} type="button" role="radio" aria-checked={closes === value} onClick={() => { setCustom(null); setCloses(value); }}
                                className={`rounded-xl border-2 p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3B26] ${closes === value ? "border-[#9A3B26] bg-[#FBF1EE] dark:bg-[#9A3B26]/20" : "hover:border-[#9A3B26]/40"}`}>
                                <span className="flex items-center justify-between font-bold">{title}{closes === value && <Check className="h-4 w-4 text-[#9A3B26]" />}</span>
                                <span className="mt-1 block text-pretty text-xs leading-5 text-muted-foreground">{text}</span>
                            </button>
                        ))}
                    </div>
                </Field>

                {!closes && (
                    <Field label="المبلغ اللي هيرجع">
                        <Input type="number" min={0} step="0.01" inputMode="decimal" value={amountText} onChange={(e) => reset(setAmountText)(e.target.value)} className="h-14 rounded-xl !text-3xl font-black tabular-nums" />
                        <div className="flex gap-2">{[25, 50, 100].map((p) => {
                            const v = Math.round(refundable * p) / 100;
                            return <Chip key={p} active={num(amountText) === v} onClick={() => reset(setAmountText)(String(v))}>{p}%</Chip>;
                        })}</div>
                    </Field>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="يرجع على كام قسط؟">
                        <Input className={inputClass} type="number" min={1} max={120} step={1} value={count} onChange={(e) => reset(setCount)(e.target.value)} />
                        <div className="flex gap-1.5">{[1, 3, 6, 12].map((x) => <Chip key={x} active={n === x} onClick={() => reset(setCount)(String(x))}>{x === 1 ? "مرة واحدة" : x}</Chip>)}</div>
                    </Field>
                    <Field label="تاريخ أول قسط"><Input className={inputClass} type="date" value={first} onChange={(e) => reset(setFirst)(e.target.value)} /></Field>
                </div>
                {n > 1 && (
                    <Field label="كل قد إيه؟">
                        <Segmented<PaymentFrequency> label="دورية الاسترجاع" value={frequency} onChange={reset(setFrequency)}
                            options={(Object.keys(FREQUENCY_LABELS) as PaymentFrequency[]).map((f) => ({ value: f, label: FREQUENCY_LABELS[f].ar }))} />
                    </Field>
                )}
                <Field label="سبب الاسترجاع (اختياري)"><Input className={inputClass} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            </div>

            <div className="space-y-3">
                <div className="overflow-hidden rounded-2xl border">
                    <div className="bg-[#9A3B26] p-4 text-white">
                        <p className="text-xs text-white/80">هيرجع للعميل</p>
                        <p className="text-3xl font-black tabular-nums">{fmt(amount)}</p>
                    </div>
                    <div className="max-h-72 divide-y overflow-y-auto">
                        {rows.map((r, i) => (
                            <div key={i} className="grid grid-cols-[1.75rem_1fr_6.5rem] items-center gap-1.5 p-2">
                                <span className="text-center text-xs font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                                <Input aria-label={`تاريخ قسط الاسترجاع ${i + 1}`} type="date" className="h-10 px-2 text-xs" value={r.due_date} onChange={(e) => editRow(i, { due_date: e.target.value })} />
                                <Input aria-label={`قيمة قسط الاسترجاع ${i + 1}`} type="number" min={0} step="0.01" className="h-10 px-2 font-bold tabular-nums" value={r.amount} onChange={(e) => editRow(i, { amount: e.target.value })} />
                            </div>
                        ))}
                    </div>
                    {custom && <button type="button" onClick={() => setCustom(null)} className="flex w-full items-center justify-center gap-1.5 border-t py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted"><RotateCcw className="h-3.5 w-3.5" />رجّع التقسيم المتساوي</button>}
                </div>
                <p aria-live="polite" className="min-h-5 text-center text-xs font-semibold text-destructive">{error}</p>
                <Button type="submit" disabled={!!error || create.isPending} className={`h-12 w-full text-base ${outClass}`}>{create.isPending ? "جاري الحفظ..." : "اعتماد خطة الاسترجاع"}</Button>
                <p className="text-pretty text-center text-xs text-muted-foreground">الخزنة مش هتتأثر دلوقتي. كل قسط بيخرج منها لما تصرفه.</p>
            </div>
        </form>
    );
}

function PayForm({ contract, row, last, onDone }: { contract: any; row: any; last: boolean; onDone: (c: any) => void }) {
    const [amount, setAmount] = useState(String(row.remaining));
    const [payment, setPayment] = useState(emptyPayment);
    const [notes, setNotes] = useState("");
    const value = num(amount);
    const error = value <= 0 || cents(value) > cents(row.remaining) ? `المبلغ من 0.01 إلى ${fmt(row.remaining)}`
        // رقم السند اختياري هنا: السيرفر بيولده لو فاضي
        : paymentError({ ...payment, receipt_number: payment.receipt_number || "auto" }, value);
    const closing = last && contract.refund_plan.closes_contract && cents(value) === cents(row.remaining);

    const pay = useMutation({
        mutationFn: () => {
            const { method, ...details } = payment;
            return agriService.payRefundInstallment(contract.id, {
                ...details, cheque_date: details.cheque_date || null, payment_method: method,
                refund_installment_id: row.id, amount: value, notes: notes.trim() || null,
            });
        },
        onSuccess: onDone,
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر صرف القسط")),
    });

    return (
        <form className="grid gap-4 border-t bg-muted/30 p-4 md:grid-cols-[1fr_16rem]" onSubmit={(e) => { e.preventDefault(); if (!error && !pay.isPending) pay.mutate(); }}>
            <div className="min-w-0 space-y-4">
                <Field label="المبلغ المصروف للعميل">
                    <Input type="number" min={0} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-14 rounded-xl !text-3xl font-black tabular-nums" />
                </Field>
                <PaymentMethodFields value={payment} onChange={setPayment} exclude={["deferred"]} receiptLabel="رقم سند الصرف" receiptOptional />
                <Field label="ملاحظات"><Input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
            <div className="space-y-3">
                <Receipt data={{
                    direction: "out", title: "سند صرف استرجاع", customer: contract.customer?.name, contract: contract.contract_number, amount: value, date: today(), number: payment.receipt_number || "تلقائي",
                    lines: [["عن", `قسط استرجاع رقم ${row.sequence}`], ["الخزنة", contract.treasury_name], ["طريقة الصرف", METHODS[payment.method as Method]]],
                }} />
                {closing && <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><AlertCircle className="h-4 w-4 shrink-0" />ده آخر قسط: بعد الصرف العقد هيتلغي والأرض هترجع متاحة.</p>}
                <p aria-live="polite" className="min-h-5 text-center text-xs font-semibold text-destructive">{error}</p>
                <Button type="submit" className={`h-12 w-full text-base ${outClass}`} disabled={!!error || pay.isPending}>{pay.isPending ? "جاري الصرف..." : "صرف للعميل"}</Button>
            </div>
        </form>
    );
}

export default function RefundPanel({ contract: c, refundable, onChange, onPrint, onVoucher, onPrintAgreement }: Props) {
    const can = useAgriCan();
    const plan = c.refund_plan;
    const open = Boolean(plan?.open) && c.status === "active";
    const rows: any[] = plan?.installments ?? [];
    const next = rows.find((r) => r.status === "pending" || r.status === "partial");
    const [active, setActive] = useState<number | null>(null);
    const [creating, setCreating] = useState(false);
    const [stopping, setStopping] = useState(false);
    useEffect(() => { setActive(null); }, [c.id]);

    const stop = useMutation({
        mutationFn: () => agriService.cancelRefundPlan(c.id),
        onSuccess: (n) => { toast.success("اتوقفت خطة الاسترجاع والعقد رجع شغال"); setStopping(false); onChange(n); },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر إيقاف الخطة")),
    });

    const paid = (fresh: any) => {
        setActive(null);
        const voucher = fresh.refunds[fresh.refunds.length - 1];
        toast.success(fresh.status === "cancelled" ? "اتصرف آخر قسط واتقفل العقد" : "اتصرف القسط للعميل");
        onVoucher(refundReceipt(fresh, voucher));
        onChange(fresh);
    };

    const history = c.refunds.length > 0 && (
        <section className="overflow-hidden rounded-2xl border">
            <h3 className="flex justify-between bg-muted/50 px-4 py-3 text-sm font-bold"><span>سندات الصرف</span><span className="tabular-nums">{fmt(c.refunded_amount)}</span></h3>
            {[...c.refunds].reverse().map((r: any) => (
                <div key={r.id} className="flex items-center gap-3 border-t py-2 pe-2 ps-4 text-sm">
                    <div className="min-w-0 flex-1">
                        <p className="font-bold tabular-nums">{fmt(r.amount)}</p>
                        <p className="text-xs text-muted-foreground">{METHODS[r.payment_method as Method] ?? "—"}، {r.refunded_at}، سند <bdi dir="ltr">{r.receipt_number ?? "—"}</bdi></p>
                    </div>
                    <Button variant="ghost" className="h-10 gap-2" onClick={() => onPrint(refundReceipt(c, r))}><Printer className="h-4 w-4" />طباعة</Button>
                </div>
            ))}
        </section>
    );

    if (!open) {
        const allowed = c.status === "active" && refundable > 0 && can("refund");
        return (
            <div className="space-y-5">
                {allowed && creating ? <PlanForm contract={c} refundable={refundable} onChange={(n) => { setCreating(false); onChange(n); }} />
                    : allowed ? (
                        <Empty icon={Undo2} title={`المتاح للاسترجاع ${fmt(refundable)}`} text="قسّم المبلغ على دفعات بمواعيد، واصرف كل دفعة بسند مطبوع."
                            action={<Button className={outClass} onClick={() => setCreating(true)}><CalendarClock className="me-2 h-4 w-4" />اعمل خطة استرجاع</Button>} />
                    ) : !history && <Empty icon={Undo2} title="مفيش استرجاع على العقد" text={c.status !== "active" ? "العقد ملغي." : refundable <= 0 ? "لسه مفيش مبلغ متحصل يرجع للعميل." : "محتاج صلاحية الاسترجاع علشان تعمل خطة."} />}
                {history}
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <section className="space-y-3 rounded-2xl bg-[#9A3B26] p-5 text-white">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className="text-sm text-white/80">باقي للعميل</p>
                        <p className="text-4xl font-black tabular-nums">{fmt(plan.remaining)}</p>
                    </div>
                    {next && <p className="text-sm">القسط الجاي <b className="tabular-nums">{fmt(next.remaining)}</b> يوم <b className="tabular-nums">{next.due_date}</b></p>}
                </div>
                <Meter value={(plan.paid / plan.total) * 100} label="نسبة الاسترجاع" className="h-2 !bg-white/20 [&>div]:!bg-white" />
                <p className="text-xs text-white/85">اتصرف {fmt(plan.paid)} من {fmt(plan.total)}. {plan.closes_contract ? "التحصيل واقف، والعقد هيتقفل بعد آخر قسط." : "العقد مستمر."}{plan.reason ? ` السبب: ${plan.reason}` : ""}</p>
            </section>

            <ol className="space-y-2">
                {rows.map((r) => {
                    const done = r.status === "paid";
                    const late = !done && r.due_date < today();
                    const isOpen = active === r.id;
                    return (
                        <li key={r.id} className={`overflow-hidden rounded-xl border ${isOpen ? "border-[#9A3B26] shadow-lg" : late ? "border-amber-500/60" : ""}`}>
                            <div className="flex flex-wrap items-center gap-3 p-3">
                                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-black ${done ? "bg-[#2F7D4F] text-white" : late ? "bg-amber-500 text-white" : "bg-muted"}`}>{done ? <Check className="h-4 w-4" /> : r.sequence}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold tabular-nums">{fmt(r.amount)}{r.status === "partial" && <span className="ms-2 text-xs font-normal text-muted-foreground">اتصرف منه {fmt(r.paid_amount)}</span>}</p>
                                    <p className={`text-xs ${late ? "font-bold text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>{done ? "اتصرف" : late ? "فات معاده" : "معاده"} {r.due_date}</p>
                                </div>
                                {done ? <span className="text-xs font-bold text-[#2F7D4F]">تم</span> : can("refund") && (
                                    <Button className={`h-10 ${isOpen ? "rounded-xl" : outClass}`} variant={isOpen ? "outline" : "default"} aria-expanded={isOpen} onClick={() => setActive(isOpen ? null : r.id)}>
                                        {isOpen ? "إغلاق" : <><HandCoins className="me-2 h-4 w-4" />صرف</>}
                                    </Button>
                                )}
                            </div>
                            {isOpen && <PayForm key={`${r.id}-${r.remaining}`} contract={c} row={r} last={rows.filter((x) => x.status !== "paid").length === 1} onDone={paid} />}
                        </li>
                    );
                })}
            </ol>

            {history}
            <div className="flex flex-wrap justify-between gap-2">
                <Button variant="outline" className="h-10 rounded-xl" onClick={onPrintAgreement}><Printer className="me-2 h-4 w-4" />طباعة اتفاق الاسترجاع</Button>
                {can("refund") && <Button variant="ghost" className="h-10 text-destructive" onClick={() => setStopping(true)}>إيقاف الخطة</Button>}
            </div>

            <AlertDialog open={stopping} onOpenChange={setStopping}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader className="text-start sm:text-start">
                        <AlertDialogTitle>إيقاف خطة الاسترجاع؟</AlertDialogTitle>
                        <AlertDialogDescription>باقي {fmt(plan.remaining)} مش هيتصرف، والعقد يرجع للتحصيل. اللي اتصرف ({fmt(plan.paid)}) بيفضل مسجل ويتضاف على أقساط العميل.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel>رجوع</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={stop.isPending} onClick={(e) => { e.preventDefault(); stop.mutate(); }}>إيقاف الخطة</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
