import React from "react";
import type { Company, Ink } from "./printSettings";

/**
 * شكل واحد لكل الورق اللي بيطلع من الاستثمار الزراعي: عقد، سندات، وكشوف.
 * المقاسات em علشان المستند كله يكبر ويصغر مع حجم الخط.
 */
const INK: Record<Ink, React.CSSProperties> = {
    color: { "--ink": "#174C3C", "--accent": "#B4862A", "--tint": "#F1F6F2", "--line": "#CBD8CF", "--soft": "#56635C", "--on-ink": "#FFFFFF" } as React.CSSProperties,
    // توفير حبر: خطوط وأسود بس، من غير مساحات ملونة
    mono: { "--ink": "#111111", "--accent": "#111111", "--tint": "#FFFFFF", "--line": "#9A9A9A", "--soft": "#444444", "--on-ink": "#FFFFFF" } as React.CSSProperties,
};

export function Sheet({ ink = "color", fontSize, children, className = "" }: { ink?: Ink; fontSize?: string; children: React.ReactNode; className?: string }) {
    return (
        <article dir="rtl" className={`relative bg-white leading-relaxed text-[#17211C] ${className}`} style={{ ...INK[ink], fontSize, fontFamily: "Cairo, sans-serif" }}>
            {children}
        </article>
    );
}

export function Letterhead({ company, aside }: { company: Company; aside?: React.ReactNode }) {
    return (
        <div>
            <div className="flex items-center justify-between gap-[1.5em] pb-[.8em]">
                <div className="flex min-w-0 items-center gap-[1em]">
                    {company.logo && <img src={company.logo} alt="" className="h-[4.6em] max-w-[11em] shrink-0 object-contain" />}
                    <div className="min-w-0">
                        <p className="text-[1.6em] font-extrabold leading-tight text-[color:var(--ink)]">{company.name}</p>
                        {company.address && <p className="text-[.92em] text-[color:var(--soft)]">{company.address}</p>}
                        {company.phone && <p className="text-[.92em] text-[color:var(--soft)]">هاتف <bdi dir="ltr">{company.phone}</bdi></p>}
                    </div>
                </div>
                <div className="shrink-0 text-end text-[.88em] text-[color:var(--soft)]">
                    {company.taxId && <p>الرقم الضريبي <bdi dir="ltr" className="font-bold text-[#17211C]">{company.taxId}</bdi></p>}
                    {company.register && <p>السجل التجاري <bdi dir="ltr" className="font-bold text-[#17211C]">{company.register}</bdi></p>}
                    {aside}
                </div>
            </div>
            <div className="h-[.28em] bg-[color:var(--ink)]" />
            <div className="mt-[.16em] h-px bg-[color:var(--accent)]" />
        </div>
    );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
    return (
        <h2 className="flex break-after-avoid items-center gap-[.6em] text-[1.12em] font-extrabold !text-[color:var(--ink)]">
            <span className="h-[1em] w-[.28em] bg-[color:var(--accent)]" />{children}<span className="h-px flex-1 bg-[color:var(--line)]" />
        </h2>
    );
}

/** money = أرقام الأعمدة دي فلوس: محاذاة للآخر وخط أتقل */
export function PrintTable({ title, head, rows, foot, money = [] }: {
    title?: string; head: string[]; rows: React.ReactNode[][]; foot?: React.ReactNode[]; money?: number[];
}) {
    if (!rows.length) return null;
    const side = (i: number) => (money.includes(i) ? "text-end" : "text-start");
    const cell = "px-[.7em] py-[.42em]";
    return (
        <section className="space-y-[.6em]">
            {title && <SectionTitle>{title}</SectionTitle>}
            <table className="w-full border-collapse border-y-2 border-[color:var(--ink)] tabular-nums">
                <thead className="table-header-group">
                    <tr className="bg-[color:var(--ink)] text-[color:var(--on-ink)]">{head.map((h, i) => <th key={`${h}-${i}`} className={`${cell} whitespace-nowrap font-bold ${side(i)}`}>{h}</th>)}</tr>
                </thead>
                <tbody>
                    {rows.map((r, i) => (
                        <tr key={i} className="break-inside-avoid border-b border-[color:var(--line)] even:bg-[color:var(--tint)]">
                            {r.map((v, x) => <td key={x} className={`${cell} ${side(x)} ${money.includes(x) ? "font-bold" : ""}`}>{v || v === 0 ? v : "—"}</td>)}
                        </tr>
                    ))}
                </tbody>
                {foot && <tfoot className="table-row-group"><tr className="break-inside-avoid border-t-2 border-[color:var(--ink)] bg-[color:var(--tint)] text-[color:var(--ink)]">{foot.map((v, i) => <td key={i} className={`${cell} font-extrabold ${side(i)}`}>{v}</td>)}</tr></tfoot>}
            </table>
        </section>
    );
}

/** أهم الأرقام في شريط واحد، والرقم الأهم بخلفية ملونة */
export function Figures({ items }: { items: { label: string; value: string; strong?: boolean }[] }) {
    return (
        <dl className="grid break-inside-avoid border border-[color:var(--ink)]" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map((f, i) => (
                <div key={f.label} className={`px-[.9em] py-[.6em] ${i ? "border-s border-[color:var(--line)]" : ""} ${f.strong ? "bg-[color:var(--ink)] text-[color:var(--on-ink)]" : ""}`}>
                    <dt className={`text-[.88em] ${f.strong ? "opacity-85" : "text-[color:var(--soft)]"}`}>{f.label}</dt>
                    <dd className="text-[1.45em] font-extrabold leading-snug tabular-nums">{f.value}</dd>
                </div>
            ))}
        </dl>
    );
}

export function SignBox({ title, name }: { title: string; name?: string | null }) {
    const line = "min-w-0 flex-1 border-b border-dotted border-[#17211C]";
    return (
        <div className="break-inside-avoid border border-[color:var(--line)] p-[.9em]">
            <p className="mb-[.5em] font-extrabold text-[color:var(--ink)]">{title}</p>
            <p className="flex items-end gap-[.5em]">الاسم <span className={`${line} font-bold`}>{name}</span></p>
            <p className="flex items-end gap-[.5em] pt-[1.6em]">التوقيع <span className={line} /></p>
            <p className="flex items-end gap-[.5em] pt-[.9em]">التاريخ <span className={line} /></p>
        </div>
    );
}

/** رقم المستند ورقم الصفحة في هامش كل ورقة (المتصفحات اللي مابتدعمهاش بتتجاهلها) */
export const pageFooter = (text: string) => {
    const safe = text.replace(/["\\\n]/g, " ");
    const font = "font-family: Cairo, sans-serif; font-size: 8pt; color: #56635C;";
    return `@bottom-right { content: "${safe}"; ${font} } @bottom-left { content: counter(page) " / " counter(pages); ${font} }`;
};
export const EXACT = "html, body { background: #fff !important; } body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }";
