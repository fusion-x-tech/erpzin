import React, { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { Minus, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmt, METHODS, num, type Method } from "@/services/agriPayments";
import { PAPER, PRESETS, SECTIONS, useCompany, usePrintSettings, type Company, type Ink, type Paper, type PrintSettings, type Section } from "./printSettings";
import { EXACT, Figures, Letterhead, pageFooter, PrintTable, SectionTitle, Sheet, SignBox } from "./printKit";
import { downPayments } from "./useVoucherPrint";
import { activePlots } from "./landReturn";
import { Chip, Field, inputClass, primaryClass, Segmented } from "./shared";
import { tafqeet } from "./tafqeet";

const METHOD = (m?: string) => METHODS[m as Method] ?? "—";
const STATUS: Record<string, string> = { paid: "مدفوع", partial: "جزئي", pending: "مستحق", cancelled: "ملغي" };

function Party({ title, items }: { title: string; items: [string, React.ReactNode][] }) {
    return (
        <div className="border border-[color:var(--line)]">
            <p className="bg-[color:var(--tint)] px-[.9em] py-[.35em] font-extrabold text-[color:var(--ink)]">{title}</p>
            <dl className="space-y-[.15em] px-[.9em] py-[.5em]">
                {items.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
                    <div key={k} className="flex gap-[.6em]"><dt className="w-[5.5em] shrink-0 text-[color:var(--soft)]">{k}</dt><dd className="font-bold">{v}</dd></div>
                ))}
            </dl>
        </div>
    );
}

/** بند واحد من العقد: محصول في قطعة، أو خدمة */
interface PrintItem { key: string; type: "crops" | "services"; label: string; name: string; price: number; plot?: any; feddan?: number }

/** all = العقد كله، each = كل بند في ورقة، غير كده مفتاح بند واحد */
export type PrintScope = "all" | "each" | string;

function contractItems(c: any): PrintItem[] {
    return [
        ...activePlots(c).flatMap((p: any) => p.crops.map((x: any) => ({
            key: `crop-${x.id}`, type: "crops", name: x.product_name, label: `${x.product_name}، قطعة ${p.plot_number}`, price: num(x.total_price), plot: p, feddan: num(x.feddan),
        }))),
        ...c.services.map((s: any) => ({ key: `service-${s.id}`, type: "services", name: s.service_name, label: s.service_name, price: num(s.price) })),
    ];
}

/** المقاسات كلها em علشان حجم الخط يكبّر ويصغّر المستند كله */
export function ContractDocument({ contract: c, settings, company, item }: { contract: any; settings: PrintSettings; company: Company; item?: PrintItem }) {
    const on = (s: Section) => settings.sections.includes(s);
    const grand = num(c.grand_total);
    const plan = c.refund_plan;
    // الأقساط متسجلة على نوع البند مش على البند نفسه: لو فيه أكتر من محصول أو خدمة لازم الورقة توضح ده
    const type = item?.type;
    const items = contractItems(c);
    const shared = type && items.filter((x) => x.type === type).length > 1
        ? ` (لكل ${type === "crops" ? "المحاصيل" : "الخدمات"} في العقد)` : "";
    const downs = downPayments(c).filter((d) => !type || d.key === type);
    const paidRows = c.installments.filter((r: any) => !type || (r.type ?? "crops") === type);
    const collected = type
        ? downs.reduce((s, d) => s + d.amount, 0) + paidRows.reduce((s: number, r: any) => s + (r.payments ?? []).reduce((t: number, p: any) => t + num(p.amount), 0), 0)
        : num(c.paid_amount);
    const payments: React.ReactNode[][] = [
        ...downs.map((d) => [String(c.created_at ?? "").slice(0, 10), d.label, METHOD(d.info?.method), d.info?.receipt_number, fmt(d.amount)]),
        ...paidRows.flatMap((r: any) => (r.payments ?? []).map((p: any) =>
            [String(p.paid_at ?? "").slice(0, 10), `قسط ${r.type === "services" ? "خدمات" : "محاصيل"}`, METHOD(p.payment_method), p.receipt_number, fmt(p.amount)])),
    ].sort((a, b) => String(a[0]).localeCompare(String(b[0])));

    const refunded = num(c.refunded_amount);
    const cancelled = c.status === "cancelled";

    return (
        <Sheet ink={settings.ink} fontSize={`${(12 * settings.scale) / 100}px`} className="space-y-[1.5em]">
            {cancelled && <p aria-hidden className="pointer-events-none absolute start-1/2 top-[22em] -translate-x-[-50%] -rotate-[24deg] text-[9em] font-extrabold leading-none text-[#B4432E] opacity-[.13]">ملغي</p>}
            {on("company") && company.name && <Letterhead company={company} />}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-[1em]">
                <p className="text-[color:var(--soft)]">رقم العقد<bdi dir="ltr" className="block w-fit text-[1.1em] font-extrabold text-[#17211C]">{c.contract_number}</bdi></p>
                <div className="text-center">
                    <h1 className="text-[1.9em] font-extrabold leading-tight !text-[color:var(--ink)]">{settings.title || PRESETS.full.title}</h1>
                    {item && <p className="text-[1.1em] font-bold text-[color:var(--accent)]">{item.type === "crops" ? "محصول" : "خدمة"}: {item.name}</p>}
                    {cancelled && <p className="font-bold text-[#B4432E]">العقد ملغي</p>}
                </div>
                <p className="text-end text-[color:var(--soft)]">تاريخ العقد<b className="block text-[1.1em] tabular-nums text-[#17211C]">{c.start_date}</b></p>
            </div>

            {on("parties") && (
                <div className="grid break-inside-avoid grid-cols-2 gap-[1em]">
                    <Party title="الطرف الأول: الشركة" items={[["الاسم", company.name], ["الهاتف", company.phone && <bdi dir="ltr">{company.phone}</bdi>], ["الفرع", c.branch], ["المندوب", c.sales_representative?.name]]} />
                    <Party title="الطرف الثاني: العميل" items={[["الاسم", c.customer?.name], ["الهاتف", c.customer?.phone && <bdi dir="ltr">{c.customer.phone}</bdi>], ["ملاحظات", c.notes]]} />
                </div>
            )}

            {item && <PrintTable title={item.type === "crops" ? "بيانات المحصول" : "بيانات الخدمة"} money={[item.type === "crops" ? 4 : 1]}
                head={item.type === "crops" ? ["المكان", "القطعة", "المحصول", "الفدادين", "السعر"] : ["الخدمة", "السعر"]}
                rows={[item.type === "crops" ? [item.plot.location_name, item.plot.plot_number, item.name, fmt(item.feddan), fmt(item.price)] : [item.name, fmt(item.price)]]} />}
            {item && on("totals") && <p className="border-s-[.28em] border-[color:var(--accent)] ps-[.7em]">السعر كتابةً: <b>فقط {tafqeet(item.price)} لا غير</b></p>}

            {!item && on("totals") && (
                <section className="break-inside-avoid space-y-[.7em]">
                    <Figures items={[
                        { label: "إجمالي العقد", value: fmt(grand), strong: true },
                        { label: "المدفوع", value: fmt(c.paid_amount) },
                        ...(refunded > 0 ? [{ label: "رجع للعميل", value: fmt(refunded) }] : []),
                        { label: "المتبقي على العميل", value: fmt(c.remaining_amount) },
                    ]} />
                    <p className="border-s-[.28em] border-[color:var(--accent)] ps-[.7em]">إجمالي العقد كتابةً: <b>فقط {tafqeet(grand)} لا غير</b></p>
                    <p className="text-[color:var(--soft)]">
                        محاصيل <b className="text-[#17211C]">{fmt(c.crops_total)}</b>، خدمات <b className="text-[#17211C]">{fmt(c.services_total)}</b>
                        {num(c.returned_total) > 0 && <>، واتخصم قبل كده عن أرض راجعة <b className="text-[#17211C]">{fmt(c.returned_total)}</b></>}
                    </p>
                </section>
            )}
            {!item && on("land") && <PrintTable title="الأرض والمحاصيل" money={[4]} head={["المكان", "القطعة", "المحصول", "الفدادين", "السعر"]}
                rows={activePlots(c).flatMap((p: any) => p.crops.map((x: any) => [p.location_name, p.plot_number, x.product_name, fmt(x.feddan), fmt(x.total_price)]))}
                foot={["الإجمالي", "", "", fmt(activePlots(c).reduce((s: number, p: any) => s + num(p.feddan), 0)), fmt(items.filter((x) => x.type === "crops").reduce((s, x) => s + x.price, 0))]} />}
            {!item && on("services") && <PrintTable title="الخدمات" money={[1]} head={["الخدمة", "السعر"]} rows={c.services.map((s: any) => [s.service_name, fmt(s.price)])} foot={["الإجمالي", fmt(c.services_total)]} />}
            {on("schedule") && (type ? [type] : ["crops", "services"]).map((kind) => {
                const rows = c.installments.filter((i: any) => (i.type ?? "crops") === kind && i.status !== "cancelled");
                const sum = (k: string) => fmt(rows.reduce((s: number, r: any) => s + num(r[k]), 0));
                return <PrintTable key={kind} title={`${kind === "crops" ? "أقساط المحاصيل" : "أقساط الخدمات"}${shared}`} money={[2, 3, 4]} head={["القسط", "تاريخ الاستحقاق", "القيمة", "المدفوع", "الباقي", "الحالة"]}
                    rows={rows.map((r: any, i: number) => [i + 1, r.due_date, fmt(r.amount), fmt(r.paid_amount), fmt(r.remaining), STATUS[r.status]])}
                    foot={["الإجمالي", `${rows.length} قسط`, sum("amount"), sum("paid_amount"), sum("remaining"), ""]} />;
            })}
            {on("payments") && <PrintTable title={`سجل التحصيلات${shared}`} money={[4]} head={["التاريخ", "البيان", "الطريقة", "رقم الإيصال", "المبلغ"]} rows={payments} foot={["الإجمالي", "", "", "", fmt(collected)]} />}
            {!item && on("refunds") && c.land_returns?.length > 0 && <PrintTable title="أرض رجعت من العميل" money={[5, 6]} head={["التاريخ", "المكان", "القطعة", "المحاصيل", "الفدادين", "قيمتها", "الراجع للعميل"]}
                rows={c.land_returns.map((r: any) => [r.return_date, r.location_name, r.plot_number, (r.crops ?? []).map((x: any) => x.product_name).filter(Boolean).join("، "), fmt(r.feddan), fmt(r.value), fmt(r.refund_amount)])}
                foot={["الإجمالي", "", "", "", ...["feddan", "value", "refund_amount"].map((k) => fmt(c.land_returns.reduce((s: number, r: any) => s + num(r[k]), 0)))]} />}
            {!item && on("refunds") && plan && <PrintTable title="جدول رد المبالغ للعميل" money={[2, 3, 4]} head={["الدفعة", "تاريخ الاستحقاق", "القيمة", "المصروف", "الباقي", "الحالة"]}
                rows={plan.installments.map((r: any) => [r.sequence, r.due_date, fmt(r.amount), fmt(r.paid_amount), fmt(r.remaining), r.status === "paid" ? "اتصرف" : STATUS[r.status]])}
                foot={["الإجمالي", "", fmt(plan.total), fmt(plan.paid), fmt(plan.remaining), ""]} />}
            {!item && on("refunds") && <PrintTable title="مبالغ اتصرفت للعميل" money={[3]} head={["التاريخ", "الطريقة", "رقم السند", "المبلغ"]}
                rows={c.refunds.map((r: any) => [String(r.refunded_at ?? "").slice(0, 10), METHOD(r.payment_method), r.receipt_number, fmt(r.amount)])} foot={["الإجمالي", "", "", fmt(refunded)]} />}
            {on("terms") && settings.terms.trim() && (
                <section className="space-y-[.6em]">
                    <SectionTitle>الشروط والأحكام</SectionTitle>
                    <ol className="list-inside list-decimal space-y-[.3em] marker:font-extrabold">{settings.terms.split("\n").filter((t) => t.trim()).map((t, i) => <li key={i} className="break-inside-avoid">{t.replace(/^\s*(\d+\s*[-.)]|[-•])\s*/, "")}</li>)}</ol>
                </section>
            )}
            {on("signatures") && (
                <div className="grid break-inside-avoid grid-cols-[1fr_9em_1fr] items-stretch gap-[1em] pt-[1em]">
                    <SignBox title="الطرف الأول" name={company.name} />
                    <div className="grid place-items-center"><span className="grid h-[8em] w-[8em] place-items-center rounded-full border border-dashed border-[color:var(--line)] text-[.9em] text-[color:var(--soft)]">ختم الشركة</span></div>
                    <SignBox title="الطرف الثاني" name={c.customer?.name} />
                </div>
            )}
        </Sheet>
    );
}

export default function ContractPrintDialog({ contract, preset, initialScope = "all", onClose }: { contract: any; preset?: string; initialScope?: PrintScope; onClose: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const company = useCompany();
    const [saved, save] = usePrintSettings();
    // قالب جاهز (زي اتفاق الاسترجاع) يتفتح من غير ما يغيّر اختيارات المستخدم المحفوظة
    const [override, setOverride] = React.useState<Partial<PrintSettings> | null>(preset ? { title: PRESETS[preset].title, sections: PRESETS[preset].sections } : null);
    const settings = { ...saved, ...override };
    const [scope, setScope] = React.useState<PrintScope>(initialScope);
    const items = React.useMemo(() => contractItems(contract), [contract]);
    const chosen = scope === "each" ? items : items.filter((x) => x.key === scope);
    const documents: (PrintItem | undefined)[] = chosen.length ? chosen : [undefined];
    const whole = !chosen.length;
    // أقسام مالهاش معنى في ورقة بند واحد: بياناته بتظهر لوحدها والاسترجاع على العقد كله
    const available = (Object.keys(SECTIONS) as Section[]).filter((s) => whole || !["land", "services", "refunds"].includes(s));
    const update = (patch: Partial<PrintSettings>) => { save({ ...override, ...patch }); setOverride(null); };
    const print = useReactToPrint({
        contentRef: ref,
        documentTitle: `${settings.title} ${contract.contract_number}${chosen.length === 1 ? ` ${chosen[0].name}` : ""}`,
        pageStyle: `@page { size: ${settings.paper}; margin: 12mm 12mm 16mm; ${pageFooter(`${settings.title} ${contract.contract_number}`)} } ${EXACT}`,
    });
    const toggle = (s: Section) => update({ sections: settings.sections.includes(s) ? settings.sections.filter((x) => x !== s) : [...settings.sections, s] });
    const same = (list: Section[]) => list.length === settings.sections.length && list.every((s) => settings.sections.includes(s));

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent dir="rtl" className="flex max-h-[94vh] max-w-6xl flex-col gap-0 overflow-hidden p-0">
                <DialogHeader className="border-b p-4 pe-12 ps-12 text-start sm:text-start"><DialogTitle>طباعة العقد</DialogTitle></DialogHeader>
                <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[20rem_1fr] md:overflow-hidden">
                    <div className="space-y-5 border-e p-4 md:overflow-y-auto">
                        <Field label="تطبع إيه؟">
                            <div role="radiogroup" aria-label="نطاق الطباعة" className="divide-y overflow-hidden rounded-xl border">
                                {[
                                    { key: "all", label: "العقد كله", detail: fmt(contract.grand_total) },
                                    ...(items.length > 1 ? [{ key: "each", label: "كل بند في ورقة لوحده", detail: `${items.length} ورقات أو أكتر` }] : []),
                                    ...items.map((x) => ({ key: x.key, label: `${x.type === "crops" ? "محصول" : "خدمة"}: ${x.label}`, detail: fmt(x.price) })),
                                ].map((o) => (
                                    <button key={o.key} type="button" role="radio" aria-checked={scope === o.key} onClick={() => setScope(o.key)}
                                        className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${scope === o.key ? "bg-[#EAF3ED] font-bold text-[#174C3C] dark:bg-emerald-950/60 dark:text-emerald-100" : "hover:bg-muted"}`}>
                                        <span>{o.label}</span><span className="shrink-0 text-xs tabular-nums opacity-75">{o.detail}</span>
                                    </button>
                                ))}
                            </div>
                        </Field>
                        <Field label="نموذج جاهز">
                            <div className="flex flex-wrap gap-1.5">
                                {Object.entries(PRESETS).filter(([key]) => key !== "refund" || (whole && (contract.refund_plan || contract.land_returns?.length))).map(([key, p]) => (
                                    <Chip key={key} active={same(p.sections) && settings.title === p.title} onClick={() => update({ title: p.title, sections: p.sections })}>{p.label}</Chip>
                                ))}
                            </div>
                        </Field>
                        <Field label="عنوان المستند"><Input className={inputClass} value={settings.title} onChange={(e) => update({ title: e.target.value })} /></Field>
                        <Field label="الأقسام اللي تتطبع">
                            <div className="grid gap-1">
                                {available.map((s) => (
                                    <label key={s} className="flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted">
                                        <Checkbox checked={settings.sections.includes(s)} onCheckedChange={() => toggle(s)} />{SECTIONS[s]}
                                    </label>
                                ))}
                            </div>
                        </Field>
                        <Field label="الشروط والأحكام" hint="بتتحفظ على الجهاز ده وتظهر في كل العقود.">
                            <Textarea rows={5} value={settings.terms} onChange={(e) => update({ terms: e.target.value })} placeholder="اكتب كل شرط في سطر" />
                        </Field>
                        <Field label="مقاس الورق">
                            <Segmented<Paper> label="مقاس الورق" value={settings.paper} onChange={(paper) => update({ paper })} options={(Object.keys(PAPER) as Paper[]).map((p) => ({ value: p, label: PAPER[p] }))} />
                        </Field>
                        <Field label="الألوان">
                            <Segmented<Ink> label="ألوان الطباعة" value={settings.ink} onChange={(ink) => update({ ink })} options={[{ value: "color", label: "ملون" }, { value: "mono", label: "توفير حبر" }]} />
                        </Field>
                        <Field label="حجم الخط">
                            <div className="flex items-center gap-3">
                                <Button type="button" size="icon" variant="outline" aria-label="تصغير الخط" disabled={settings.scale <= 80} onClick={() => update({ scale: settings.scale - 10 })}><Minus className="h-4 w-4" /></Button>
                                <span className="w-14 text-center font-bold tabular-nums">{settings.scale}%</span>
                                <Button type="button" size="icon" variant="outline" aria-label="تكبير الخط" disabled={settings.scale >= 140} onClick={() => update({ scale: settings.scale + 10 })}><Plus className="h-4 w-4" /></Button>
                            </div>
                        </Field>
                    </div>
                    <div className="bg-muted p-4 md:overflow-y-auto">
                        <div className={`mx-auto bg-white p-[12mm] shadow-lg ${settings.paper === "A5" ? "max-w-[148mm]" : "max-w-[210mm]"}`}>
                            <div ref={ref}>
                                {documents.map((item, i) => (
                                    <div key={item?.key ?? "all"} className={i > 0 ? "mt-10 break-before-page border-t border-dashed pt-10 print:mt-0 print:border-0 print:pt-0" : ""}>
                                        <ContractDocument contract={contract} settings={settings} company={company} item={item} />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
                <footer className="flex justify-end gap-2 border-t p-3">
                    <Button variant="outline" className="rounded-xl" onClick={onClose}>إغلاق</Button>
                    <Button className={primaryClass} disabled={whole && !settings.sections.length} onClick={() => print()}><Printer className="me-2 h-4 w-4" />طباعة</Button>
                </footer>
            </DialogContent>
        </Dialog>
    );
}