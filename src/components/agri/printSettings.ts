import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

export interface Company {
    name?: string; phone?: string; address?: string; logo?: string; taxId?: string; register?: string;
}

/** بيانات الشركة: الأدمن حسابه هو الشركة، والموظف بيجيله company_profile */
export function useCompany(): Company {
    const { user } = useAuth();
    return useMemo(() => {
        const source: any = (user as any)?.company_profile ?? user ?? {};
        return {
            name: source.name_ar || source.name || undefined,
            phone: source.phone || undefined,
            address: source.address_ar || source.address || undefined,
            logo: source.logo_url || source.logoUrl || undefined,
            taxId: source.tax_id || undefined,
            register: source.commercial_register || undefined,
        };
    }, [user]);
}

export const SECTIONS = {
    company: "بيانات الشركة",
    parties: "بيانات العميل والعقد",
    totals: "الملخص المالي",
    land: "الأرض والمحاصيل",
    services: "الخدمات",
    schedule: "جدول الأقساط",
    payments: "سجل التحصيلات",
    refunds: "الاسترجاع",
    terms: "الشروط والأحكام",
    signatures: "التوقيعات",
} as const;
export type Section = keyof typeof SECTIONS;

export const PAPER = { A4: "A4", A5: "A5", Letter: "Letter" } as const;
export type Paper = keyof typeof PAPER;
export const VOUCHER_PAPER = { A5: "A5", A4: "A4 نسختين", roll: "رول 80mm" } as const;
export type VoucherPaper = keyof typeof VOUCHER_PAPER;

/** ألوان، أو خطوط بس علشان الحبر */
export type Ink = "color" | "mono";

export const PRESETS: Record<string, { label: string; title: string; sections: Section[] }> = {
    full: { label: "العقد كامل", title: "عقد استثمار زراعي", sections: ["company", "parties", "totals", "land", "services", "schedule", "terms", "signatures"] },
    statement: { label: "كشف حساب", title: "كشف حساب عميل", sections: ["company", "parties", "totals", "payments", "refunds", "schedule"] },
    schedule: { label: "جدول الأقساط", title: "جدول أقساط العقد", sections: ["company", "parties", "schedule"] },
    refund: { label: "اتفاق استرجاع", title: "اتفاق استرجاع مبالغ", sections: ["company", "parties", "totals", "refunds", "signatures"] },
};

export interface PrintSettings {
    paper: Paper; scale: number; title: string; sections: Section[]; terms: string;
    voucherPaper: VoucherPaper; autoPrint: boolean; ink: Ink;
}

const DEFAULTS: PrintSettings = {
    paper: "A4", scale: 100, title: PRESETS.full.title, sections: PRESETS.full.sections,
    terms: "", voucherPaper: "A5", autoPrint: false, ink: "color",
};
const KEY = "agri-print-v1";

function load(): PrintSettings {
    try {
        const saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
        return { ...saved, sections: saved.sections.filter((s: string) => s in SECTIONS) };
    } catch {
        return DEFAULTS;
    }
}

/** اختيارات الطباعة بتتحفظ على الجهاز نفسه */
export function usePrintSettings() {
    const [settings, setSettings] = useState<PrintSettings>(load);
    const update = useCallback((patch: Partial<PrintSettings>) => {
        setSettings((current) => ({ ...current, ...patch }));
        // نقرا المحفوظ تاني: شاشة طباعة العقد وإعداد الإيصالات بيكتبوا في نفس المكان
        try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...patch })); } catch { /* التخزين مقفول: الاختيار يفضل للجلسة دي */ }
    }, []);
    return [settings, update] as const;
}
