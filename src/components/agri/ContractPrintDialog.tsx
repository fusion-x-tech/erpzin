import React, { useRef } from "react";
import { useReactToPrint } from "react-to-print";
import { Minus, Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmt, METHODS, num, type Method } from "@/services/agriPayments";
import { PAPER, PRESETS, SECTIONS, useCompany, usePrintSettings, type Company, type Paper, type PrintSettings, type Section } from "./printSettings";
import { downPayments } from "./useVoucherPrint";
import { activePlots } from "./landReturn";
import { Chip, Field, inputClass, primaryClass, Segmented } from "./shared";
import { tafqeet } from "./tafqeet";

const METHOD = (m?: string) => METHODS[m as Method] ?? "—";
const STATUS: Record<string, string> = { paid: "مدفوع", partial: "جزئي", pending: "مستحق", cancelled: "ملغي" };

function Table({ title, head, rows, foot }: { title?: string; head: string[]; rows: React.ReactNode[][]; foot?: React.ReactNode[] }) {
    if (!rows.length) return null;
    const cell = "border border-[#cfd6d1] px-[.6em] py-[.35em] text-start";
    return (
        <section className="space-y-[.4em]">
            {title && <h2 className="break-after-avoid text-[1.1em] font-extrabold text-[#0F3D3E]">{title}</h2>}
            <table className="w-full border-collapse tabular-nums">
                <thead className="table-header-group"><tr>{head.map((h) => <th key={h} className={`${cell} bg-[#eaf3ed] font-bold`}>{h}</th>)}</tr></thead>
                <tbody>{rows.map((r, i) => <tr key={i} className="break-inside-avoid">{r.map((v, x) => <td key={x} className={cell}>{v ?? "—"}</td>)}</tr>)}</tbody>
                {foot && <tfoot className="table-row-group"><tr>{foot.map((v, i) => <td key={i} className={`${cell} bg-[#f5f7f5] font-extrabold`}>{v}</td>)}</tr></tfoot>}
            </table>
        </section>
    );
}

function Pairs({ items }: { items: [string, React.ReactNode][] }) {
    return (
        <dl className="grid grid-cols-2 gap-x-[2em]">
            {items.filter(([, v]) => v !== null && v !== undefined && v !== "").map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-[#e3e8e4] py-[.35em]"><dt className="text-[#5c655f]">{k}</dt><dd className="text-end font-bold">{v}</dd></div>
            ))}
        </dl>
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

    return (
        <article dir="rtl" className="space-y-[1.3em] bg-white leading-relaxed text-[#1c2b26]" style={{ fontSize: `${(12 * settings.scale) / 100}px` }}>
            {on("company") && company.name && (
                <header className="flex items-center justify-between gap-4 border-b-2 border-[#174C3C] pb-[.8em]">
                    <div>
                        <p className="text-[1.5em] font-black text-[#174C3C]">{company.name}</p>
                        <p className="text-[#5c655f]">{[company.address, company.phone].filter(Boolean).join("، ")}</p>
                        {(company.taxId || company.register) && <p className="text-[#5c655f]">{[company.taxId && `ض: ${company.taxId}`, company.register && `س.ت: ${company.register}`].filter(Boolean).join("، ")}</p>}
                    </div>
                    {company.logo && <img src={company.logo} alt="" className="h-[5em] max-w-[12em] object-contain" />}
                </header>
            )}
            <div className="text-center">
                <h1 className="text-[1.7em] font-black">{settings.title || PRESETS.full.title}</h1>
                <p className="text-[#5c655f]">رقم <bdi dir="ltr" className="font-bold text-[#1c2b26]">{c.contract_number}</bdi>{c.status === "cancelled" ? " (ملغي)" : ""}</p>
                {item && <p className="mt-[.3em] text-[1.15em] font-bold text-[#174C3C]">{item.type === "crops" ? "محصول" : "خدمة"}: {item.name}</p>}
            </div>

            {on("parties") && <Pairs items={[["العميل", c.customer?.name], ["الهاتف", c.customer?.phone], ["بداية العقد", c.start_date], ["المندوب", c.sales_representative?.name], ["الفرع", c.branch], ["ملاحظات", c.notes]]} />}
            {item && <Table title={item.type === "crops" ? "بيانات المحصول" : "بيانات الخدمة"}
                head={item.type === "crops" ? ["المكان", "القطعة", "المحصول", "الفدادين", "السعر"] : ["الخدمة", "السعر"]}
                rows={[item.type === "crops" ? [item.plot.location_name, item.plot.plot_number, item.name, fmt(item.feddan), fmt(item.price)] : [item.name, fmt(item.price)]]} />}
            {item && on("totals") && <p>السعر كتابةً: <b>فقط {tafqeet(item.price)} لا غير</b></p>}
            {!item && on("totals") && (
                <section className="space-y-[.4em]">
                    <Pairs items={[["إجمالي المحاصيل", fmt(c.crops_total)], ["إجمالي الخدمات", fmt(c.services_total)], ["اتخصم قبل كده عن أرض راجعة", num(c.returned_total) > 0 ? fmt(c.returned_total) : null], ["إجمالي العقد", fmt(grand)], ["المدفوع", fmt(c.paid_amount)],
                    ["المسترد للعميل", num(c.refunded_amount) > 0 ? fmt(c.refunded_amount) : null], ["المتبقي على العميل", fmt(c.remaining_amount)]]} />
                    <p>إجمالي العقد كتابةً: <b>فقط {tafqeet(grand)} لا غير</b></p>
                </section>
            )}
            {!item && on("land") && <Table title="الأرض والمحاصيل" head={["المكان", "القطعة", "المحصول", "الفدادين", "السعر"]}
                rows={activePlots(c).flatMap((p: any) => p.crops.map((x: any) => [p.location_name, p.plot_number, x.product_name, fmt(x.feddan), fmt(x.total_price)]))}
                foot={["الإجمالي", "", "", fmt(activePlots(c).reduce((s: number, p: any) => s + num(p.feddan), 0)), fmt(items.filter((x) => x.type === "crops").reduce((s, x) => s + x.price, 0))]} />}
            {!item && on("services") && <Table title="الخدمات" head={["الخدمة", "السعر"]} rows={c.services.map((s: any) => [s.service_name, fmt(s.price)])} foot={["الإجمالي", fmt(c.services_total)]} />}
            {on("schedule") && (type ? [type] : ["crops", "services"]).map((kind) => {
                const rows = c.installments.filter((i: any) => (i.type ?? "crops") === kind && i.status !== "cancelled");
                return <Table key={kind} title={`${kind === "crops" ? "أقساط المحاصيل" : "أقساط الخدمات"}${shared}`} head={["#", "الاستحقاق", "القيمة", "المدفوع", "الحالة"]}
                    rows={rows.map((r: any, i: number) => [i + 1, r.due_date, fmt(r.amount), fmt(r.paid_amount), STATUS[r.status]])} />;
            })}
            {on("payments") && <Table title={`سجل التحصيلات${shared}`} head={["التاريخ", "البيان", "الطريقة", "رقم الإيصال", "المبلغ"]} rows={payments} foot={["الإجمالي", "", "", "", fmt(collected)]} />}
            {!item && on("refunds") && c.land_returns?.length > 0 && <Table title="أرض رجعت من العميل" head={["التاريخ", "المكان", "القطعة", "الفدادين", "قيمتها", "الراجع للعميل"]}
                rows={c.land_returns.map((r: any) => [r.return_date, r.location_name, r.plot_number, fmt(r.feddan), fmt(r.value), fmt(r.refund_amount)])}
                foot={["الإجمالي", "", "", ...["feddan", "value", "refund_amount"].map((k) => fmt(c.land_returns.reduce((s: number, r: any) => s + num(r[k]), 0)))]} />}
            {!item && on("refunds") && plan && <Table title="خطة الاسترجاع للعميل" head={["#", "الاستحقاق", "القيمة", "المصروف", "الحالة"]}
                rows={plan.installments.map((r: any) => [r.sequence, r.due_date, fmt(r.amount), fmt(r.paid_amount), r.status === "paid" ? "اتصرف" : STATUS[r.status]])} foot={["", "الإجمالي", fmt(plan.total), fmt(plan.paid), ""]} />}
            {!item && on("refunds") && <Table title="مبالغ اتصرفت للعميل" head={["التاريخ", "الطريقة", "رقم السند", "المبلغ"]}
                rows={c.refunds.map((r: any) => [String(r.refunded_at ?? "").slice(0, 10), METHOD(r.payment_method), r.receipt_number, fmt(r.amount)])} foot={["الإجمالي", "", "", fmt(c.refunded_amount)]} />}
            {on("terms") && settings.terms.trim() && (
                <section className="space-y-[.4em]">
                    <h2 className="break-after-avoid text-[1.1em] font-extrabold text-[#0F3D3E]">الشروط والأحكام</h2>
                    <p className="whitespace-pre-line">{settings.terms}</p>
                </section>
            )}
            {on("signatures") && (
                <div className="grid break-inside-avoid grid-cols-2 gap-[4em] pt-[4em]">
                    <p className="border-t border-[#1c2b26] pt-[.5em]">توقيع العميل</p>
                    <p className="border-t border-[#1c2b26] pt-[.5em]">توقيع الشركة</p>
                </div>
            )}
        </article>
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
        pageStyle: `@page { size: ${settings.paper}; margin: 12mm; } body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }`,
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