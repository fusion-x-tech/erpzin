import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Check, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import api from "@/lib/api";
import { agriService, apiErrorMessage } from "@/services/AgriService";
import BudgetMeter from "./BudgetMeter";
import PlanEditor from "./PlanEditor";
import QuickPersonDialog from "./QuickPersonDialog";
import DraftSheet from "./DraftSheet";
import { Chip, Field, inputClass, primaryClass, selectClass } from "./shared";
import {
    buildRows, emptyPlan, fmt, num, planError, today, type PlanState,
} from "@/services/agriPayments";

const STEPS = ["البيانات", "الأرض والمحاصيل", "الخدمات", "الدفع"];
const HINTS = ["مين العميل وميزانيته كام", "القطع ومحاصيل كل قطعة", "اختياري، خارج الميزانية", "المقدم وجدول الأقساط"];
const newCrop = () => ({ product_id: "", feddan: "", total_price: "" });
const newPlot = () => ({ agri_location_id: "", plot_number: "", feddan: "", crops: [newCrop()] });
type Plot = ReturnType<typeof newPlot>;

function Pick({ label, value, onChange, options, onAdd }: {
    label: string; value: string; onChange: (v: string) => void;
    options: { id: number; label: string }[]; onAdd?: () => void;
}) {
    return (
        <Field label={label}>
            <div className="flex gap-2">
                <select aria-label={label} className={selectClass} value={value} onChange={(e) => onChange(e.target.value)}>
                    <option value="">اختر</option>
                    {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                {onAdd && <Button type="button" size="icon" variant="outline" className="h-11 w-11 shrink-0 rounded-xl" aria-label={`إضافة ${label}`} onClick={onAdd}><Plus className="h-4 w-4" /></Button>}
            </div>
        </Field>
    );
}

const useList = (key: string, url: string, perPage = 200) =>
    useQuery({
        queryKey: [key],
        queryFn: async () => (await api.post(url, { page: 1, per_page: perPage })).data?.data ?? [],
    });
const toOptions = (list: any[] = []) => list.map((x) => ({ id: x.id, label: x.name || x.code }));

interface Props {
    onClose: () => void; onCreated: (contract: any) => void;
    onOpenSettings: () => void; onNavigate: (path: string) => void;
}

export default function ContractFormDialog({ onClose, onCreated, onOpenSettings, onNavigate }: Props) {
    const queryClient = useQueryClient();
    const [step, setStep] = useState(0);
    const [quick, setQuick] = useState<"customer" | "representative" | null>(null);
    const [head, setHead] = useState({
        customer_id: "", sales_representative_id: "", branch_id: "", treasury_id: "",
        currency_id: "", start_date: today(), budget: "", notes: "",
    });
    const [plots, setPlots] = useState<Plot[]>([newPlot()]);
    const [serviceRows, setServiceRows] = useState<{ agri_service_id: string; price: string }[]>([]);
    const [cropsPlan, setCropsPlan] = useState<PlanState>(emptyPlan);
    const [servicesPlan, setServicesPlan] = useState<PlanState>(emptyPlan);

    const customers = useList("agri-customers", "/customer/index");
    const reps = useList("agri-reps", "/sales-representative/index");
    const branches = useList("agri-branches", "/branch/index");
    const treasuries = useList("agri-treasuries", "/treasury/index");
    const currencies = useList("agri-currencies", "/currency/index");
    const products = useList("agri-products", "/product/index", 500);
    const locations = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() }).data ?? [];
    const services = useQuery({ queryKey: ["agri-services"], queryFn: () => agriService.getServices() }).data ?? [];

    const crops = plots.flatMap((p) => p.crops);
    const cropsTotal = crops.reduce((s, c) => s + Math.round(num(c.total_price) * 100), 0) / 100;
    const servicesTotal = serviceRows.reduce((s, r) => s + Math.round(num(r.price) * 100), 0) / 100;
    const budget = num(head.budget);

    const setField = (key: keyof typeof head) => (value: string) => setHead((h) => ({ ...h, [key]: value }));
    const setPlot = (i: number, patch: Partial<Plot>) => setPlots((all) => all.map((p, x) => (x === i ? { ...p, ...patch } : p)));
    const setCrop = (pi: number, ci: number, key: string, value: string) =>
        setPlot(pi, { crops: plots[pi].crops.map((c, x) => (x === ci ? { ...c, [key]: value } : c)) });

    function stepError(s: number): string | null {
        if (s === 0) {
            if (!head.customer_id) return "اختر العميل";
            if (!head.treasury_id) return "اختر خزنة العقد";
            if (!head.start_date) return "حدد تاريخ البداية";
            if (budget <= 0) return "اكتب ميزانية العميل";
        }
        if (s === 1) {
            const seen = new Set<string>();
            const requested: Record<string, number> = {};
            for (const p of plots) {
                const number = p.plot_number.trim();
                if (!p.agri_location_id || !number || num(p.feddan) <= 0) return "كمّل بيانات كل قطعة: المكان والرقم والفدادين";
                const key = `${p.agri_location_id}|${number}`;
                if (seen.has(key)) return `قطعة ${number} مكررة`;
                seen.add(key);
                requested[p.agri_location_id] = (requested[p.agri_location_id] ?? 0) + num(p.feddan);
                const loc = locations.find((l) => String(l.id) === p.agri_location_id);
                if (loc && requested[p.agri_location_id] > num(loc.available_feddan) + 0.0005)
                    return `المتاح في ${loc.name} هو ${fmt(loc.available_feddan)} فدان فقط`;
                if (p.crops.some((c) => !c.product_id || num(c.feddan) <= 0 || num(c.total_price) < 0))
                    return "كمّل بيانات كل محصول";
                if (Math.abs(p.crops.reduce((a, c) => a + num(c.feddan), 0) - num(p.feddan)) > 0.0005)
                    return `فدادين محاصيل قطعة ${number} لازم تساوي ${p.feddan}`;
            }
            if (cropsTotal > budget + 0.005) return `المحاصيل زيادة عن الميزانية بـ ${fmt(cropsTotal - budget)}`;
        }
        if (s === 2 && serviceRows.some((r) => !r.agri_service_id || num(r.price) <= 0)) return "اختر كل خدمة واكتب سعرها";
        if (s === 3) {
            return planError(cropsTotal, cropsPlan, head.start_date)
                ?? (servicesTotal > 0 ? planError(servicesTotal, servicesPlan, head.start_date) : null);
        }
        return null;
    }

    const planPayload = (plan: PlanState, total: number, prefix: string) => ({
        [`${prefix}payment_frequency`]: plan.frequency,
        [`${prefix}duration_years`]: num(plan.years),
        [`${prefix}first_due_date`]: plan.firstDue || null,
        [`${prefix}paid_amount`]: num(plan.down),
        [`${prefix}down_payment`]: plan.payment,
        [`${prefix}schedule`]: plan.custom ? buildRows(total, plan, head.start_date).map((r) => ({ due_date: r.due_date, amount: num(r.amount) })) : null,
    });

    const create = useMutation({
        mutationFn: () => {
            const id = (v: string) => (v ? Number(v) : null);
            const services_ = planPayload(servicesPlan, servicesTotal, "services_") as Record<string, unknown>;
            return agriService.createContract({
                ...head,
                customer_id: Number(head.customer_id), treasury_id: Number(head.treasury_id),
                sales_representative_id: id(head.sales_representative_id), branch_id: id(head.branch_id),
                currency_id: id(head.currency_id), budget,
                plots: plots.map((p) => ({
                    agri_location_id: Number(p.agri_location_id), plot_number: p.plot_number.trim(), feddan: num(p.feddan),
                    crops: p.crops.map((c) => ({ product_id: Number(c.product_id), feddan: num(c.feddan), total_price: num(c.total_price) })),
                })),
                services: serviceRows.map((r) => ({ agri_service_id: Number(r.agri_service_id), price: num(r.price) })),
                ...planPayload(cropsPlan, cropsTotal, ""),
                ...(servicesTotal > 0 ? services_ : {}),
            } as any);
        },
        onSuccess: (contract) => {
            toast.success("تم إنشاء العقد");
            ["agri-contracts", "agri-locations", "agri-summary", "agri-report"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
            onCreated(contract);
        },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر إنشاء العقد")),
    });

    function goTo(target: number) {
        for (let s = 0; s < target; s++) {
            const error = stepError(s);
            if (error) { setStep(s); return toast.error(error); }
        }
        setStep(target);
    }
    function submit() {
        for (let s = 0; s < STEPS.length; s++) {
            const error = stepError(s);
            if (error) { setStep(s); return toast.error(error); }
        }
        create.mutate();
    }

    const dirty = !!(head.customer_id || head.budget || head.notes || plots[0].plot_number || serviceRows.length);
    const close = () => {
        if (create.isPending) return;
        if (!dirty || window.confirm("تقفل من غير ما تحفظ العقد؟")) onClose();
    };
    const pending = stepError(step);

    return (
        <>
            <Dialog open onOpenChange={(o) => !o && close()}>
                <DialogContent dir="rtl" className="flex h-[94vh] w-[96vw] max-w-[88rem] flex-col gap-0 overflow-hidden p-0 md:flex-row">
                    <aside className="shrink-0 border-b bg-muted/40 p-4 md:w-60 md:border-b-0 md:border-e">
                        <DialogHeader className="pe-8 ps-8 text-start sm:text-start md:pe-0 md:ps-0 md:pt-6">
                            <DialogTitle>عقد استثمار جديد</DialogTitle>
                        </DialogHeader>
                        <ol className="mt-4 grid grid-cols-4 gap-1 md:grid-cols-1">
                            {STEPS.map((label, i) => (
                                <li key={label}>
                                    <button type="button" onClick={() => goTo(i)} aria-current={i === step ? "step" : undefined}
                                        className={`flex w-full flex-col items-center gap-2 rounded-xl p-2 text-center transition-colors md:flex-row md:gap-3 md:text-start ${i === step ? "bg-background shadow-sm" : "hover:bg-background/60"}`}>
                                        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${i < step ? "bg-emerald-600 text-white" : i === step ? "border-2 border-emerald-600 text-emerald-700" : "border-2 text-muted-foreground"}`}>
                                            {i < step ? <Check className="h-4 w-4" /> : i + 1}
                                        </span>
                                        <span className="min-w-0"><span className="block text-xs font-bold md:text-sm">{label}</span><span className="hidden text-xs text-muted-foreground md:block">{HINTS[i]}</span></span>
                                    </button>
                                </li>
                            ))}
                        </ol>
                    </aside>

                    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                        <div key={step} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 md:p-6">
                            <h2 className="pe-8 text-lg font-extrabold">{STEPS[step]}</h2>

                            {step === 0 && (
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Pick label="العميل *" value={head.customer_id} onChange={setField("customer_id")} options={toOptions(customers.data)} onAdd={() => setQuick("customer")} />
                                    <Pick label="المندوب" value={head.sales_representative_id} onChange={setField("sales_representative_id")} options={toOptions(reps.data)} onAdd={() => setQuick("representative")} />
                                    <Pick label="الفرع" value={head.branch_id} onChange={setField("branch_id")} options={toOptions(branches.data)} onAdd={() => onNavigate("/settings")} />
                                    <Pick label="خزنة العقد *" value={head.treasury_id} onChange={setField("treasury_id")} options={toOptions(treasuries.data)} onAdd={() => onNavigate("/finance")} />
                                    <Pick label="العملة" value={head.currency_id} onChange={setField("currency_id")} options={toOptions(currencies.data)} onAdd={() => onNavigate("/settings")} />
                                    <Field label="تاريخ بداية العقد *"><Input className={inputClass} type="date" value={head.start_date} onChange={(e) => setField("start_date")(e.target.value)} /></Field>
                                    <Field label="ميزانية العميل *" hint={budget > 0 ? `${fmt(budget)} متاحة للمحاصيل` : undefined}><Input className="h-12 rounded-xl text-xl font-bold tabular-nums" type="number" min={0} inputMode="decimal" value={head.budget} onChange={(e) => setField("budget")(e.target.value)} /></Field>
                                    <Field label="ملاحظات"><Input className="h-12 rounded-xl" value={head.notes} onChange={(e) => setField("notes")(e.target.value)} /></Field>
                                </div>
                            )}

                            {step === 1 && (
                                <>
                                    <div className="sticky -top-4 z-10 rounded-2xl border bg-card p-4 shadow-sm md:-top-6">
                                        <BudgetMeter budget={budget} items={crops.map((c) => ({
                                            label: (products.data ?? []).find((p: any) => String(p.id) === c.product_id)?.name ?? "محصول",
                                            value: num(c.total_price),
                                        }))} />
                                    </div>
                                    {plots.map((plot, pi) => {
                                        const planted = plot.crops.reduce((s, c) => s + num(c.feddan), 0);
                                        const left = num(plot.feddan) - planted;
                                        const ok = num(plot.feddan) > 0 && Math.abs(left) <= 0.0005;
                                        const stored = (locations.find((l) => String(l.id) === plot.agri_location_id)?.returned_plots ?? [])
                                            .filter((r) => !plots.some((p, x) => x !== pi && p.agri_location_id === plot.agri_location_id && p.plot_number.trim() === r.plot_number));
                                        return (
                                            <section key={pi} className="overflow-hidden rounded-2xl border bg-card">
                                                <header className="flex items-center justify-between border-b bg-muted/40 px-4 py-2">
                                                    <b className="text-sm">قطعة {plot.plot_number || pi + 1}</b>
                                                    <Button type="button" variant="ghost" size="icon" aria-label="حذف القطعة" disabled={plots.length === 1} onClick={() => setPlots((all) => all.filter((_, x) => x !== pi))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                </header>
                                                <div className="space-y-3 p-4">
                                                    <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
                                                        <Pick label="المكان *" value={plot.agri_location_id} onChange={(v) => setPlot(pi, { agri_location_id: v })} onAdd={onOpenSettings}
                                                            options={locations.map((l) => ({ id: l.id, label: `${l.name} (متاح ${fmt(l.available_feddan)})` }))} />
                                                        <Field label="رقم القطعة *"><Input className={inputClass} value={plot.plot_number} onChange={(e) => setPlot(pi, { plot_number: e.target.value })} /></Field>
                                                        <Field label="الفدادين *"><Input className={inputClass} type="number" min={0} step="0.001" value={plot.feddan} onChange={(e) => setPlot(pi, { feddan: e.target.value })} /></Field>
                                                    </div>
                                                    {stored.length > 0 && (
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="text-xs text-muted-foreground">راجعة في المخزن:</span>
                                                            {stored.map((r) => <Chip key={r.id} active={plot.plot_number.trim() === r.plot_number} onClick={() => setPlot(pi, { plot_number: r.plot_number, feddan: String(r.feddan) })}>قطعة {r.plot_number} ({fmt(r.feddan)} فدان)</Chip>)}
                                                        </div>
                                                    )}
                                                    {plot.crops.map((crop, ci) => (
                                                        <div key={ci} className="grid items-end gap-3 rounded-xl bg-muted/40 p-3 sm:grid-cols-[2fr_1fr_1fr_auto]">
                                                            <Pick label="المحصول *" value={crop.product_id} onChange={(v) => setCrop(pi, ci, "product_id", v)} options={toOptions(products.data)} onAdd={() => onNavigate("/inventory")} />
                                                            <Field label="الفدادين *"><Input className={inputClass} type="number" min={0} step="0.001" value={crop.feddan} onChange={(e) => setCrop(pi, ci, "feddan", e.target.value)} /></Field>
                                                            <Field label="السعر الإجمالي"><Input className={inputClass} type="number" min={0} value={crop.total_price} onChange={(e) => setCrop(pi, ci, "total_price", e.target.value)} /></Field>
                                                            <Button type="button" variant="ghost" size="icon" aria-label="حذف المحصول" disabled={plot.crops.length === 1} onClick={() => setPlot(pi, { crops: plot.crops.filter((_, x) => x !== ci) })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                                        </div>
                                                    ))}
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <Button type="button" size="sm" variant="outline" className="rounded-lg" onClick={() => setPlot(pi, { crops: [...plot.crops, newCrop()] })}><Plus className="me-1 h-4 w-4" />محصول</Button>
                                                        <p className={`rounded-full px-3 py-1 text-xs font-bold ${ok ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"}`}>
                                                            {num(plot.feddan) <= 0 ? "اكتب فدادين القطعة" : left > 0.0005 ? `ناقص توزيع ${fmt(left)} فدان` : left < -0.0005 ? `زيادة ${fmt(-left)} فدان` : "توزيع الفدادين مظبوط"}
                                                        </p>
                                                    </div>
                                                </div>
                                            </section>
                                        );
                                    })}
                                    <Button type="button" variant="outline" className="h-11 w-full rounded-xl border-dashed" onClick={() => setPlots((all) => [...all, newPlot()])}><Plus className="me-1 h-4 w-4" />قطعة أخرى</Button>
                                </>
                            )}

                            {step === 2 && (
                                <section className="space-y-3">
                                    <p className="text-sm text-muted-foreground">الخدمات برا الميزانية، وليها إجمالي وأقساط لوحدها. لو مفيش خدمات اضغط التالي.</p>
                                    {serviceRows.map((row, i) => {
                                        const patch = (p: Partial<typeof row>) => setServiceRows((all) => all.map((r, x) => (x === i ? { ...r, ...p } : r)));
                                        return (
                                            <div key={i} className="grid items-end gap-3 rounded-2xl border bg-card p-3 sm:grid-cols-[2fr_1fr_auto]">
                                                <Pick label="الخدمة *" value={row.agri_service_id} onChange={(v) => patch({ agri_service_id: v })} onAdd={onOpenSettings}
                                                    options={services.map((s) => ({ id: s.id, label: s.name_ar || s.name }))} />
                                                <Field label="السعر *"><Input className={inputClass} type="number" min={0} value={row.price} onChange={(e) => patch({ price: e.target.value })} /></Field>
                                                <Button type="button" variant="ghost" size="icon" aria-label="حذف الخدمة" onClick={() => setServiceRows((all) => all.filter((_, x) => x !== i))}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                                            </div>
                                        );
                                    })}
                                    <Button type="button" variant="outline" className="h-11 w-full rounded-xl border-dashed" onClick={() => setServiceRows((all) => [...all, { agri_service_id: "", price: "" }])}><Plus className="me-1 h-4 w-4" />إضافة خدمة</Button>
                                </section>
                            )}

                            {step === 3 && (
                                <>
                                    <PlanEditor title="خطة المحاصيل" total={cropsTotal} start={head.start_date} value={cropsPlan} onChange={setCropsPlan} />
                                    {servicesTotal > 0 && <PlanEditor title="خطة الخدمات" total={servicesTotal} start={head.start_date} value={servicesPlan} onChange={setServicesPlan} />}
                                </>
                            )}
                        </div>

                        <footer className="flex flex-wrap items-center gap-3 border-t p-3">
                            <Button variant="outline" className="h-11 rounded-xl" onClick={() => (step ? setStep(step - 1) : close())}>{step ? <><ChevronRight className="me-1 h-4 w-4" />السابق</> : "إلغاء"}</Button>
                            <p aria-live="polite" className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">{pending && <><AlertCircle className="h-4 w-4 shrink-0 text-amber-600" /><span className="truncate">{pending}</span></>}</p>
                            <p className="text-sm font-bold tabular-nums xl:hidden">{fmt(cropsTotal + servicesTotal)}</p>
                            {step < 3
                                ? <Button className={`h-11 px-6 ${primaryClass}`} onClick={() => goTo(step + 1)}>التالي<ChevronLeft className="ms-1 h-4 w-4" /></Button>
                                : <Button className={`h-11 px-6 ${primaryClass}`} disabled={create.isPending} onClick={submit}>{create.isPending ? "جاري الحفظ..." : "إنشاء العقد"}</Button>}
                        </footer>
                    </div>

                    <DraftSheet
                        customer={toOptions(customers.data).find((o) => String(o.id) === head.customer_id)?.label}
                        start={head.start_date} cropsTotal={cropsTotal} servicesTotal={servicesTotal}
                        down={num(cropsPlan.down) + (servicesTotal > 0 ? num(servicesPlan.down) : 0)}
                        plots={plots.map((pl) => ({
                            number: pl.plot_number, feddan: pl.feddan,
                            location: locations.find((l) => String(l.id) === pl.agri_location_id)?.name,
                            crops: pl.crops.map((c) => (products.data ?? []).find((x: any) => String(x.id) === c.product_id)?.name).filter(Boolean) as string[],
                        }))}
                    />
                </DialogContent>
            </Dialog>

            {quick && (
                <QuickPersonDialog type={quick} branchId={head.branch_id} onClose={() => setQuick(null)}
                    onSaved={async (id) => {
                        const isCustomer = quick === "customer";
                        await (isCustomer ? customers : reps).refetch();
                        setField(isCustomer ? "customer_id" : "sales_representative_id")(String(id));
                        setQuick(null);
                    }} />
            )}
        </>
    );
}