/* Shared types & utilities used by Manufacturing.tsx and ManufacturingSetup.tsx */

/* ----------------------------- Types ----------------------------- */

export type ApiError = {
    message?: string;
    response?: {
        status?: number;
        data?: {
            message?: string;
            errors?: Record<string, string[]>;
        };
    };
};

export type ProductColor = {
    id?: number;
    name?: string;
    name_ar?: string;
};

export type ProductUnitColor = {
    color_id: number;
    color?: ProductColor;
};

export type ProductUnitUnit = {
    id?: number;
    name?: string;
    name_ar?: string;
    code?: string;
};

export type ProductUnit = {
    id: number;
    unit?: ProductUnitUnit;
    colors?: ProductUnitColor[];
};

export type ProductDimensions = {
    width?: number;
    height?: number;
    depth?: number;
    unit?: string;
};

export type Product = {
    id: number;
    name: string;
    sku?: string;
    product_type?: string;
    stock_unit?: string | null;
    base_unit?: string | null;
    package_unit?: string | null;
    dimensions?: ProductDimensions;
    units?: ProductUnit[];
};

export type BomItem = {
    id?: number;
    component_product_id: number;
    quantity: number;
    scrap_percent?: number;
    unit?: string | null;
    child_bom_version_id?: number | null;
    output_product_unit_id?: number | null;
    output_color_id?: number | null;
    is_optional?: boolean;
    component?: Product;
};

export type Bom = {
    id: number;
    product_id: number;
    version: string;
    status: string;
    yield_quantity: number;
    effective_from?: string | null;
    effective_to?: string | null;
    notes?: string | null;
    branch_id?: number | null;
    product?: Product;
    items?: BomItem[];
};

/* --------------------------- Constants --------------------------- */

// Must match ManufacturingV2Controller::orderStore().
export const FINISHED_TYPES: string[] = [
    'good',
    'finished',
    'semi_finished',
];

// Must match ManufacturingV2Controller::normalizeBomItems().
export const COMPONENT_TYPES: string[] = [
    'material',
    'semi_finished',
];

export const statusLabels: Record<string, string> = {
    draft: 'مسودة',
    planned: 'مخطط',
    reserved: 'تم حجز الخامات',
    in_progress: 'قيد التنفيذ',
    paused: 'متوقف',
    quality_hold: 'موقوف للجودة',
    completed: 'مكتمل',
    closed: 'مغلق',
    cancelled: 'ملغي',
    pending: 'بالانتظار',
};

export type WorkflowStep = {
    key: string;
    label: string;
};

export const workflowSteps: WorkflowStep[] = [
    { key: 'draft', label: 'مسودة' },
    { key: 'planned', label: 'مخطط' },
    { key: 'reserved', label: 'حجز الخامات' },
    { key: 'in_progress', label: 'قيد التنفيذ' },
    { key: 'completed', label: 'مكتمل' },
    { key: 'closed', label: 'مغلق' },
];

/* ---------------------------- Helpers ---------------------------- */

export function unwrapList<T = unknown>(payload: any): T[] {
    if (Array.isArray(payload)) {
        return payload as T[];
    }

    if (Array.isArray(payload?.data)) {
        return payload.data as T[];
    }

    if (Array.isArray(payload?.data?.data)) {
        return payload.data.data as T[];
    }

    if (Array.isArray(payload?.items)) {
        return payload.items as T[];
    }

    if (Array.isArray(payload?.products)) {
        return payload.products as T[];
    }

    return [];
}

export function errorMessage(
    error: unknown,
    fallback: string,
): string {
    const err = error as ApiError | undefined;

    return (
        err?.response?.data?.message ||
        err?.message ||
        fallback
    );
}

export function isFinalClientError(error: unknown): boolean {
    const status = (error as ApiError | undefined)?.response?.status;

    if (typeof status !== 'number') {
        return false;
    }

    if (status < 400 || status >= 500) {
        return false;
    }

    // These errors may succeed on retry.
    if (status === 408 || status === 429) {
        return false;
    }

    return true;
}

export function isBomEffective(
    bom: Bom,
    at?: string | Date,
): boolean {
    if (bom.status !== 'active') {
        return false;
    }

    // Compare calendar days, so a BOM stays valid during its whole last day.
    const day = at instanceof Date ? localDay(at) : at?.slice(0, 10) || localDay(new Date());
    const from = bom.effective_from?.slice(0, 10);
    const to = bom.effective_to?.slice(0, 10);

    return (!from || from <= day) && (!to || to >= day);
}

function localDay(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Server decimals arrive as strings such as "42.000000". */
export function formatQty(value: unknown): string {
    return Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 6 });
}

export function stepIndex(status: string): number {
    if (status === 'cancelled') {
        return -1;
    }

    if (status === 'paused' || status === 'quality_hold') {
        const idx = workflowSteps.findIndex(
            (step) => step.key === 'in_progress',
        );

        return idx >= 0 ? idx : 0;
    }

    const idx = workflowSteps.findIndex(
        (step) => step.key === status,
    );

    return idx >= 0 ? idx : 0;
}

export function nextStepHint(status: string): string | null {
    switch (status) {
        case 'draft':
        case 'planned':
            return 'احجز الخامات لبدء دورة الإنتاج.';

        case 'reserved':
            return 'ابدأ الإنتاج ثم أصدر الخامات وشغّل المراحل.';

        case 'in_progress':
            return 'أصدر الخامات، أنجز المراحل، سجّل فحص الجودة، ثم استلم المنتج التام.';

        case 'paused':
            return 'استأنف الأمر لمتابعة التنفيذ.';

        case 'quality_hold':
            return 'راجع فحص الجودة ثم قرر الاستئناف أو الإلغاء.';

        case 'completed':
            return 'أغلق الأمر لتسوية التكلفة النهائية.';

        case 'closed':
            return 'الأمر مغلق ولا يحتاج إجراءات إضافية.';

        default:
            return null;
    }
}

export function statusTone(status: string): string {
    switch (status) {
        case 'completed':
        case 'closed':
            return 'border-emerald-200 bg-emerald-50 text-emerald-700';

        case 'cancelled':
            return 'border-rose-200 bg-rose-50 text-rose-700';

        case 'paused':
        case 'quality_hold':
            return 'border-amber-200 bg-amber-50 text-amber-700';

        case 'in_progress':
            return 'border-violet-200 bg-violet-50 text-violet-700';

        case 'reserved':
            return 'border-sky-200 bg-sky-50 text-sky-700';

        default:
            return 'border-slate-200 bg-slate-50 text-slate-600';
    }
}

export function remainingToIssue(material: {
    required_quantity?: number;
    issued_quantity?: number;
    reserved_quantity?: number;
    product?: Product;
}): number {
    let remaining =
        Number(material.required_quantity || 0) -
        Number(material.issued_quantity || 0);

    // Stock items can only be issued from what is reserved; services have no reservation.
    if (material.product?.product_type !== 'service') {
        remaining = Math.min(remaining, Number(material.reserved_quantity || 0));
    }

    return remaining > 0 ? Number(remaining.toFixed(6)) : 0;
}

export function returnableQuantity(material: {
    issued_quantity?: number;
    returned_quantity?: number;
    scrapped_quantity?: number;
}): number {
    const remaining =
        Number(material.issued_quantity || 0) -
        Number(material.returned_quantity || 0) -
        Number(material.scrapped_quantity || 0);

    return remaining > 0 ? Number(remaining.toFixed(6)) : 0;
}

/* -------------------------- Idempotency -------------------------- */

// In-memory storage prevents duplicate requests during the current page session.
const idempotencyStore = new Map<string, string>();

export function logicalActionFingerprint(input: unknown): string {
    try {
        return JSON.stringify(input);
    } catch {
        return String(input);
    }
}

export function getStableIdempotencyKey(
    fingerprint: string,
    action: string,
    orderId: number,
): string {
    const existing = idempotencyStore.get(fingerprint);

    if (existing) {
        return existing;
    }

    const key = `${action}-${orderId}-${generateId()}`;

    idempotencyStore.set(fingerprint, key);

    return key;
}

export function clearStableIdempotencyKey(
    fingerprint: string,
): void {
    idempotencyStore.delete(fingerprint);
}

function generateId(): string {
    const cryptoApi = globalThis.crypto as Crypto | undefined;

    if (
        cryptoApi &&
        typeof cryptoApi.randomUUID === 'function'
    ) {
        return cryptoApi.randomUUID();
    }

    return (
        Math.random().toString(36).slice(2) +
        Date.now().toString(36)
    );
}