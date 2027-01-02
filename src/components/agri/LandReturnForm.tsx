import React, { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Check, MapPin, RotateCcw, Warehouse } from "lucide-react";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { agriService, apiErrorMessage, FREQUENCY_LABELS, type PaymentFrequency } from "@/services/AgriService";
import { cents, fmt, num, splitRows, today, type Row } from "@/services/agriPayments";
import CollectionSchedule from "./CollectionSchedule";
import { activePlots, collectionRows, cropsText, cropValue, installmentsProgress, paidShare, returnEffect } from "./landReturn";
import { Chip, Field, inputClass, Meter, Segmented } from "./shared";

export const outClass = "rounded-xl bg-[#9A3B26] font-bold text-white hover:bg-[#7F2F1D]";
const bigInput = "h-14 rounded-xl !text-3xl font-black tabular-nums";

/** crops = فدادين كل محصول راجع. refund = null يعني المبلغ المقترح (اللي العميل دفعه من تمن الراجع) */
type Pick = { crops: Record<number, string>; refund: string | null };

export default function LandReturnForm({ contract, refundable, onChange, onCancel }: {
    contract: any; refundable: number; onChange: (c: any) => void; onCancel: () => void;
}) {
    const plots = activePlots(contract);
    const progress = installmentsProgress(contract);
    const [closes, setCloses] = useState(true);
    const [payAll, setPayAll] = useState(true);
    const [amountText, setAmountText] = useState(String(refundable));
    const [picked, setPicked] = useState<Record<number, Pick>>({});
    const [count, setCount] = useState("3");
    const [frequency, setFrequency] = useState<PaymentFrequency>("monthly");
    const [first, setFirst] = useState(today());
    const [reason, setReason] = useState("");
    const [custom, setCustom] = useState<Row[] | null>(null);
    const [confirming, setConfirming] = useState(false);

    // أي تغيير في المبلغ أو المواعيد بيرجع التقسيم التلقائي
    const reset = <T,>(set: (v: T) => void) => (v: T) => { setCustom(null); set(v); };
    const setPick = (id: number, change: (pick: Pick) => Pick) => {
        setCustom(null);
        setPicked((all) => {
            const next = change(all[id] ?? { crops: {}, refund: null });
            const { [id]: _, ...rest } = all;
            return Object.keys(next.crops).length ? { ...rest, [id]: next } : rest;
        });
    };
    const toggleCrop = (p: any, crop: any) => setPick(p.id, ({ crops: { [crop.id]: on, ...others } }) => ({ refund: null, crops: on === undefined ? { ...others, [crop.id]: String(crop.feddan) } : others }));
    const togglePlot = (p: any, all: boolean) => setPick(p.id, () => ({ refund: null, crops: all ? Object.fromEntries(p.crops.map((x: any) => [x.id, String(x.feddan)])) : {} }));

    const pieces = plots.filter((p) => closes || picked[p.id]).map((p) => {
        const pick = closes ? null : picked[p.id];
        const crops = p.crops.filter((x: any) => !pick || pick.crops[x.id] !== undefined).map((x: any) => {
            const feddan = pick ? num(pick.crops[x.id]) : num(x.feddan);
            return { ...x, size: num(x.feddan), feddan, value: cropValue(x, feddan) };
        });
        const value = crops.reduce((s: number, x: any) => s + cents(x.value), 0) / 100;
        const share = paidShare(contract, value);
        return {
            plot: p, crops, value, share, feddan: crops.reduce((s: number, x: any) => s + x.feddan, 0),
            whole: crops.length === p.crops.length && crops.every((x: any) => x.size - x.feddan <= 0.0005),
            refund: pick?.refund == null ? share : num(pick.refund),
        };
    });
    const value = pieces.reduce((s, x) => s + cents(x.value), 0) / 100;
    const amount = closes ? (payAll ? refundable : num(amountText)) : pieces.reduce((s, x) => s + cents(x.refund), 0) / 100;
    const effect = returnEffect(contract, { closes, value, refund: amount, refundable });
    const collection = collectionRows(contract, closes ? 0 : Math.max(0, effect.discount - amount));

    const n = num(count);
    const rows = useMemo(
        () => custom ?? (amount > 0 ? splitRows(cents(amount), Number.isInteger(n) && n <= 120 ? n : 0, first, 12 / FREQUENCY_LABELS[frequency].periods) : []),
        [custom, amount, n, first, frequency],
    );
    const editRow = (i: number, patch: Partial<Row>) => setCustom(rows.map((r, x) => (x === i ? { ...r, ...patch } : r)));
    const diff = rows.reduce((s, r) => s + cents(r.amount), 0) - cents(amount);

    function findError(): string | null {
        if (!pieces.length) return "اختار المحاصيل اللي هترجع";
        for (const x of pieces) {
            const name = `قطعة ${x.plot.plot_number}`;
            const wrong = x.crops.find((y: any) => y.feddan <= 0 || y.feddan > y.size + 0.0005);
            if (wrong) return `${name}، ${wrong.product_name}: الفدادين من صفر إلى ${fmt(wrong.size)}`;
            if (!closes && (x.refund < 0 || cents(x.refund) > cents(x.value))) return `${name}: الراجع للعميل من صفر إلى ${fmt(x.value)}`;
        }
        if (!closes && pieces.length === plots.length && pieces.every((x) => x.whole)) return "اخترت كل محاصيل العقد. اختار \"إلغاء العقد كله\" من فوق";
        if (amount < 0 || cents(amount) > cents(refundable)) return `العميل دافع ${fmt(refundable)}، مينفعش يرجعله أكتر منها`;
        if (amount === 0) return null;
        if (!Number.isInteger(n) || n < 1 || n > 120) return "عدد الدفعات من 1 إلى 120";
        if (!first) return "حدد تاريخ أول دفعة";
        if (!rows.length) return "المبلغ أصغر من أن يتقسم على العدد ده";
        if (rows.some((r, i) => cents(r.amount) <= 0 || !r.due_date || (i > 0 && r.due_date < rows[i - 1].due_date))) return "راجع الدفعات: القيم أكبر من صفر والتواريخ بالترتيب";
        return diff ? `مجموع الدفعات ${diff > 0 ? "زيادة" : "ناقص"} ${fmt(Math.abs(diff) / 100)}` : null;
    }
    const error = findError();

    const create = useMutation({
        mutationFn: () => agriService.createRefundPlan(contract.id, {
            amount, closes_contract: closes, reason: reason.trim() || null,
            plots: closes ? [] : pieces.map((x) => ({ id: x.plot.id, refund_amount: x.refund, crops: x.crops.map((y: any) => ({ id: y.id, feddan: y.feddan })) })),
            schedule: rows.map((r) => ({ due_date: r.due_date, amount: num(r.amount) })),
        }),
        onSuccess: (c) => { toast.success(closes ? "اتلغى العقد والأرض رجعت المخزن" : "الأرض رجعت المخزن والخصم اتسجل على العميل"); setConfirming(false); onChange(c); },
        onError: (e) => { setConfirming(false); toast.error(apiErrorMessage(e, "تعذر تنفيذ الارتجاع")); },
    });

    return (
        <form className="grid gap-5 lg:grid-cols-[1fr_20rem]" onSubmit={(e) => { e.preventDefault(); if (!error && !create.isPending) setConfirming(true); }}>
            <div className="min-w-0 space-y-5">
                <section className="space-y-3 rounded-2xl bg-[#0F3D3E] p-4 text-white">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <p className="text-xs text-emerald-100">العميل دفع من الأقساط</p>
                            <p className="text-2xl font-black tabular-nums">{fmt(progress.paid)} <span className="text-sm font-semibold text-emerald-100">من {fmt(progress.total)}</span></p>
                        </div>
                        <p className="text-sm tabular-nums text-emerald-100">{progress.done} من {progress.count} قسط خلصوا</p>
                    </div>
                    <Meter value={progress.total ? (progress.paid / progress.total) * 100 : 0} label="نسبة المدفوع من الأقساط" className="h-2 !bg-white/20 [&>div]:!bg-[#E0A526]" />
                    <p className="text-sm">{progress.down > 0 && <>ومقدم <b className="tabular-nums">{fmt(progress.down)}</b>، </>}المتاح يرجعله <b className="tabular-nums">{fmt(refundable)}</b></p>
                </section>

                <Field label="عايز تعمل إيه؟">
                    <div role="radiogroup" aria-label="نوع الارتجاع" className="grid gap-2 sm:grid-cols-2">
                        {([[true, "إلغاء العقد كله", "كل الأرض ترجع، التحصيل يقف، والعقد يتقفل بعد آخر دفعة للعميل."], [false, "ارتجاع جزئي", "تختار المحاصيل اللي ترجع بأرضها، والباقي يكمل معاه بأقساط أقل."]] as const).map(([v, title, text]) => (
                            <button key={title} type="button" role="radio" aria-checked={closes === v} onClick={() => { setCustom(null); setCloses(v); }}
                                className={`rounded-xl border-2 p-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A3B26] ${closes === v ? "border-[#9A3B26] bg-[#FBF1EE] dark:bg-[#9A3B26]/20" : "hover:border-[#9A3B26]/40"}`}>
                                <span className="flex items-center justify-between font-bold">{title}{closes === v && <Check className="h-4 w-4 text-[#9A3B26]" />}</span>
                                <span className="mt-1 block text-pretty text-xs leading-5 text-muted-foreground">{text}</span>
                            </button>
                        ))}
                    </div>
                </Field>

                <div className="space-y-2">
                    <p className="text-xs font-semibold text-muted-foreground">{closes ? "اللي هيرجع" : "اختار المحاصيل اللي هترجع"}</p>
                    <ul className="space-y-3" aria-label="الأرض والمحاصيل">
                        {plots.map((p) => {
                            const x = pieces.find((y) => y.plot.id === p.id);
                            const pick = picked[p.id];
                            return (
                                <li key={p.id} className={`overflow-hidden rounded-xl border ${x ? "border-[#9A3B26]" : ""}`}>
                                    <label className={`flex min-h-12 items-center gap-3 bg-muted/40 px-3 py-2 ${closes ? "" : "cursor-pointer"}`}>
                                        {closes ? <MapPin className="h-4 w-4 shrink-0 text-[#9A3B26]" />
                                            : <Checkbox checked={x ? (x.whole ? true : "indeterminate") : false} onCheckedChange={() => togglePlot(p, !x?.whole)} aria-label={`قطعة ${p.plot_number} كلها`} />}
                                        <span className="min-w-0 flex-1 font-bold">قطعة {p.plot_number}<span className="ms-2 text-xs font-normal text-muted-foreground">{p.location_name}، {fmt(p.feddan)} فدان</span></span>
                                    </label>
                                    <ul className="divide-y border-t">
                                        {p.crops.map((crop: any) => {
                                            const text = pick?.crops[crop.id];
                                            const on = !closes && text !== undefined;
                                            return (
                                                <li key={crop.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 px-3 ${on ? "bg-[#FBF1EE]/60 dark:bg-[#9A3B26]/10" : ""}`}>
                                                    <label className={`flex min-h-12 min-w-40 flex-1 items-center gap-3 ${closes ? "" : "cursor-pointer"}`}>
                                                        {!closes && <Checkbox checked={on} onCheckedChange={() => toggleCrop(p, crop)} aria-label={`${crop.product_name}، قطعة ${p.plot_number}`} />}
                                                        <span><span className="block font-semibold">{crop.product_name}</span><span className="block text-xs text-muted-foreground">{fmt(crop.feddan)} فدان بسعر {fmt(crop.total_price)}</span></span>
                                                    </label>
                                                    {on && (
                                                        <div className="flex items-center gap-2 py-1.5 text-sm">
                                                            <span className="text-xs text-muted-foreground">يرجع</span>
                                                            <Input aria-label={`فدادين ${crop.product_name} الراجعة`} className="h-10 w-24 rounded-lg text-center font-bold tabular-nums" type="number" min={0} max={num(crop.feddan)} step="0.001" inputMode="decimal" value={text}
                                                                onChange={(e) => { const feddan = e.target.value; setPick(p.id, (k) => ({ ...k, crops: { ...k.crops, [crop.id]: feddan } })); }} />
                                                            <span className="text-xs text-muted-foreground">فدان</span>
                                                            <b className="w-24 text-end tabular-nums">{fmt(cropValue(crop, num(text)))}</b>
                                                        </div>
                                                    )}
                                                </li>
                                            );
                                        })}
                                    </ul>
                                    {!closes && x && (
                                        <div className="grid items-end gap-3 border-t bg-muted/30 p-3 sm:grid-cols-[1fr_12rem]">
                                            <p className="text-sm leading-6">
                                                قيمة الراجع <b className="tabular-nums">{fmt(x.value)}</b>، والعميل دافع منها <b className="tabular-nums">{fmt(x.share)}</b>
                                                {pick.refund !== null && <button type="button" className="flex min-h-8 items-center gap-1 text-xs font-semibold text-[#9A3B26] hover:underline dark:text-[#E9A08D]" onClick={() => setPick(p.id, (k) => ({ ...k, refund: null }))}><RotateCcw className="h-3 w-3" />رجّع المبلغ المقترح</button>}
                                            </p>
                                            <Field label="العميل ياخد عنها">
                                                <Input aria-label={`الراجع للعميل عن قطعة ${p.plot_number}`} className={`${inputClass} font-bold tabular-nums`} type="number" min={0} step="0.01" inputMode="decimal" value={pick.refund ?? String(x.share)} onChange={(e) => { const refund = e.target.value; setPick(p.id, (k) => ({ ...k, refund })); }} />
                                            </Field>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </div>

                {closes && refundable > 0 && (
                    <Field label="العميل هياخد كام؟">
                        <Segmented<"all" | "part"> label="المبلغ الراجع" value={payAll ? "all" : "part"} onChange={(v) => reset(setPayAll)(v === "all")}
                            options={[{ value: "all", label: "كل اللي دفعه" }, { value: "part", label: "جزء أحدده" }]} />
                        {!payAll && (
                            <>
                                <Input aria-label="المبلغ الراجع" type="number" min={0} step="0.01" inputMode="decimal" value={amountText} onChange={(e) => reset(setAmountText)(e.target.value)} className={bigInput} />
                                <div className="flex gap-2">{[25, 50, 75].map((p) => {
                                    const v = Math.round(refundable * p) / 100;
                                    return <Chip key={p} active={num(amountText) === v} onClick={() => reset(setAmountText)(String(v))}>{p}%</Chip>;
                                })}</div>
                            </>
                        )}
                    </Field>
                )}

                {amount > 0 && (
                    <>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="ياخدهم على كام دفعة؟">
                                <Input className={inputClass} type="number" min={1} max={120} step={1} value={count} onChange={(e) => reset(setCount)(e.target.value)} />
                                <div className="flex gap-1.5">{[1, 3, 6, 12].map((x) => <Chip key={x} active={n === x} onClick={() => reset(setCount)(String(x))}>{x === 1 ? "مرة واحدة" : x}</Chip>)}</div>
                            </Field>
                            <Field label="تاريخ أول دفعة"><Input className={inputClass} type="date" value={first} onChange={(e) => reset(setFirst)(e.target.value)} /></Field>
                        </div>
                        {n > 1 && (
                            <Field label="كل قد إيه؟">
                                <Segmented<PaymentFrequency> label="دورية الدفعات" value={frequency} onChange={reset(setFrequency)}
                                    options={(Object.keys(FREQUENCY_LABELS) as PaymentFrequency[]).map((f) => ({ value: f, label: FREQUENCY_LABELS[f].ar }))} />
                            </Field>
                        )}
                    </>
                )}
                {closes
                    ? collection.length > 0 && <p className="rounded-xl border border-dashed p-3 text-sm">{collection.length === 1 ? "قسط واحد باقي هيقف" : `${collection.length} قسط باقيين هيقفوا`} بقيمة <b className="tabular-nums">{fmt(collection.reduce((s, x) => s + cents(x.before), 0) / 100)}</b>، ومش هيتطلبوا من العميل.</p>
                    : pieces.length > 0 && <CollectionSchedule compare rows={collection} title="جدول التحصيل من العميل بعد الارتجاع" />}
                <Field label="سبب الارتجاع (اختياري)"><Input className={inputClass} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            </div>

            <div className="space-y-3 lg:sticky lg:top-0 lg:self-start">
                <div className="overflow-hidden rounded-2xl border">
                    <div className="bg-[#9A3B26] p-4 text-white">
                        <p className="text-xs text-white/80">هيرجع للعميل</p>
                        <p className="text-3xl font-black tabular-nums">{fmt(amount)}</p>
                    </div>
                    <dl className="divide-y text-sm">
                        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="flex items-center gap-1.5 text-muted-foreground"><Warehouse className="h-4 w-4" />يرجع المخزن</dt><dd className="font-bold tabular-nums">{fmt(pieces.reduce((s, x) => s + x.feddan, 0))} فدان</dd></div>
                        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted-foreground">خصم على العميل</dt><dd className="font-bold tabular-nums">{fmt(effect.discount)}</dd></div>
                        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted-foreground">المتبقي عليه</dt><dd className="flex items-center gap-1.5 font-bold tabular-nums"><s className="font-normal text-muted-foreground">{fmt(effect.before)}</s><ArrowLeft className="h-3.5 w-3.5" />{fmt(effect.after)}</dd></div>
                        {effect.kept > 0 && <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted-foreground">يفضل للشركة</dt><dd className="font-bold tabular-nums">{fmt(effect.kept)}</dd></div>}
                    </dl>
                    {rows.length > 0 && <p className="border-t bg-muted/50 px-4 py-2 text-xs font-bold">مواعيد صرف الفلوس للعميل</p>}
                    {rows.length > 0 && (
                        <div className="max-h-72 divide-y overflow-y-auto border-t">
                            {rows.map((r, i) => (
                                <div key={i} className="grid grid-cols-[1.75rem_1fr_6.5rem] items-center gap-1.5 p-2">
                                    <span className="text-center text-xs font-bold tabular-nums text-muted-foreground">{i + 1}</span>
                                    <Input aria-label={`تاريخ الدفعة ${i + 1}`} type="date" className="h-10 px-2 text-xs" value={r.due_date} onChange={(e) => editRow(i, { due_date: e.target.value })} />
                                    <Input aria-label={`قيمة الدفعة ${i + 1}`} type="number" min={0} step="0.01" className="h-10 px-2 font-bold tabular-nums" value={r.amount} onChange={(e) => editRow(i, { amount: e.target.value })} />
                                </div>
                            ))}
                        </div>
                    )}
                    {custom && <button type="button" onClick={() => setCustom(null)} className="flex w-full items-center justify-center gap-1.5 border-t py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted"><RotateCcw className="h-3.5 w-3.5" />رجّع التقسيم المتساوي</button>}
                </div>
                <p aria-live="polite" className="min-h-5 text-center text-xs font-semibold text-destructive">{error}</p>
                <Button type="submit" disabled={!!error || create.isPending} className={`h-12 w-full text-base ${outClass}`}>{closes ? "إلغاء العقد" : "تنفيذ الارتجاع"}</Button>
                <Button type="button" variant="ghost" className="h-10 w-full" onClick={onCancel}>رجوع</Button>
                {amount > 0 && <p className="text-pretty text-center text-xs text-muted-foreground">الخزنة مش هتتأثر دلوقتي. كل دفعة بتخرج منها لما تصرفها.</p>}
            </div>

            <AlertDialog open={confirming} onOpenChange={setConfirming}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader className="text-start sm:text-start">
                        <AlertDialogTitle>{closes ? `تلغي عقد ${contract.customer?.name ?? ""}؟` : "تنفيذ الارتجاع الجزئي؟"}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {!closes && `هيرجع: ${pieces.map((x) => `${cropsText(x.crops)} من قطعة ${x.plot.plot_number}`).join("، ")}. `}الأرض هتروح المخزن وتبقى متاحة للحجز فوراً، وهيتسجل خصم {fmt(effect.discount)} على العميل في الحسابات.
                            {amount > 0 ? ` العميل ياخد ${fmt(amount)} على ${rows.length === 1 ? "دفعة واحدة" : `${rows.length} دفعات`}.` : ` العميل مش هياخد فلوس${closes ? "، والعقد هيتقفل دلوقتي" : ""}، والارتجاع ده مينفعش يتوقف بعد كده.`}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel>رجوع</AlertDialogCancel>
                        <AlertDialogAction className={outClass} disabled={create.isPending} onClick={(e) => { e.preventDefault(); create.mutate(); }}>{create.isPending ? "جاري التنفيذ..." : closes ? "إلغاء العقد" : "تنفيذ الارتجاع"}</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </form>
    );
}