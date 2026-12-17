import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Factory,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  Save,
  Settings2,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import MainLayout from '@/components/layout/MainLayout';
import { useApp } from '@/contexts/AppContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

import api from '@/lib/api';
import {
  type ApiError,
  type Product,
  type ProductUnit,
  COMPONENT_TYPES,
  FINISHED_TYPES,
  errorMessage,
  formatQty,
  unwrapList,
} from './manufacturingShared';

/* -------------------------------------------------------------------------- */
/*                                    Types                                   */
/* -------------------------------------------------------------------------- */

type UnitOption = {
  id: number;
  name: string;
  name_ar?: string;
  code: string;
};

type BomItem = {
  id?: number;
  component_product_id: string;
  quantity: string;
  scrap_percent: string;
  unit: string;
  child_bom_version_id: string;
  output_product_unit_id?: string;
  output_color_id?: string;
  is_optional: boolean;
  specifications?: Record<string, string | number | undefined>;
  notes?: string | null;
  component?: Product;
};

type Bom = {
  id: number;
  product_id: number;
  version: string;
  status: string;
  yield_quantity: number;
  effective_from?: string | null;
  effective_to?: string | null;
  notes?: string | null;
  product?: Product;
  items: BomItem[];
};

type Equipment = {
  id: number;
  code: string;
  name: string;
  status: string;
  hourly_rate: number;
  notes?: string | null;
};

type BomForm = {
  product_id: string;
  version: string;
  status: string;
  yield_quantity: string;
  effective_from: string;
  effective_to: string;
  notes: string;
  items: BomItem[];
};

type EquipmentForm = {
  code: string;
  name: string;
  status: string;
  hourly_rate: string;
  notes: string;
};

type ComponentForm = {
  name: string;
  sku: string;
  product_type: 'material' | 'semi_finished';
  base_unit: string;
  stock_unit: string;
  cost: string;
};

type ReportSummary = {
  scrap_quantity?: number;
  stop_events?: number;
  stop_minutes?: number;
  inspection_count?: number;
  rejected_inspections?: number;
  rework_inspections?: number;
};

type ManufacturingReports = {
  summary?: ReportSummary;
  scrap?: Array<{
    id: number;
    order?: { order_number?: string };
    product?: { name?: string };
    quantity?: number;
    operation?: { name?: string };
    reason?: string | null;
  }>;
  stops?: Array<{
    id: number;
    order?: { order_number?: string };
    created_at?: string;
    reason?: string | null;
    duration_minutes?: number;
    still_stopped?: boolean;
  }>;
  quality?: Array<{
    id: number;
    order?: { order_number?: string };
    operation?: { name?: string };
    result: string;
    quantity?: number;
    reason?: string | null;
  }>;
};

type ArchiveTarget = {
  kind: 'bom' | 'equipment';
  id: number;
  label: string;
};

/* -------------------------------------------------------------------------- */
/*                                  Constants                                 */
/* -------------------------------------------------------------------------- */

const emptyProducts: Product[] = [];
const emptyBoms: Bom[] = [];
const emptyEquipmentList: Equipment[] = [];

const newBomItem = (): BomItem => ({
  component_product_id: '',
  quantity: '',
  scrap_percent: '0',
  unit: '',
  child_bom_version_id: '',
  output_product_unit_id: '',
  output_color_id: '',
  is_optional: false,
  specifications: { unit: 'mm' },
});

const emptyBom: BomForm = {
  product_id: '',
  version: '',
  status: 'draft',
  yield_quantity: '1',
  effective_from: '',
  effective_to: '',
  notes: '',
  items: [newBomItem()],
};

const emptyEquipment: EquipmentForm = {
  code: '',
  name: '',
  status: 'available',
  hourly_rate: '0',
  notes: '',
};

const emptyComponent: ComponentForm = {
  name: '',
  sku: '',
  product_type: 'material',
  base_unit: 'kg',
  stock_unit: 'kg',
  cost: '0',
};

const bomStatusNames: Record<string, string> = {
  draft: 'مسودة',
  active: 'فعال',
  obsolete: 'قديم',
};

const equipmentStatusNames: Record<string, string> = {
  available: 'متاحة',
  maintenance: 'صيانة',
  inactive: 'متوقفة',
};

const qualityNames: Record<string, string> = {
  pass: 'مقبول',
  reject: 'مرفوض',
  rework: 'إعادة تشغيل',
};

/* -------------------------------------------------------------------------- */
/*                                  Helpers                                   */
/* -------------------------------------------------------------------------- */

function unitFamily(unit?: string | null): string | null {
  const code = unit?.trim().toLowerCase();

  if (!code) return null;

  if (['mm', 'millimeter', 'cm', 'm', 'meter'].includes(code)) {
    return 'length';
  }

  if (['mg', 'g', 'kg'].includes(code)) {
    return 'mass';
  }

  if (['ml', 'cc', 'l', 'liter', 'litre', 'cm3', 'm3'].includes(code)) {
    return 'volume';
  }

  if (['piece', 'pieces', 'pc', 'pcs', 'ea', 'unit', 'units'].includes(code)) {
    return 'count';
  }

  if (['cm2', 'm2'].includes(code)) {
    return 'area';
  }

  return null;
}

function allowedUnits(component?: Product): string[] {
  if (!component) return [];

  const stockFamily = unitFamily(component.stock_unit || component.base_unit);

  const candidates = [
    component.base_unit,
    component.stock_unit,
    component.package_unit,
  ].filter((unit): unit is string => Boolean(unit));

  return [
    ...new Set(
      candidates.filter(
        (unit) =>
          unit === component.base_unit ||
          unit === component.stock_unit ||
          (stockFamily !== null && unitFamily(unit) === stockFamily),
      ),
    ),
  ];
}

const defaultUnitOf = (product?: Product) =>
  product?.base_unit || product?.stock_unit || '';

function bomStatusClass(status: string): string {
  if (status === 'active') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }

  if (status === 'draft') {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }

  return 'border-slate-200 bg-slate-100 text-slate-600';
}

function equipmentStatusClass(status: string): string {
  if (status === 'available') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }

  if (status === 'maintenance') {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }

  return 'border-slate-200 bg-slate-100 text-slate-600';
}

function SectionHeading({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
          <Icon size={19} />
        </div>

        <div>
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {description}
          </p>
        </div>
      </div>

      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  hint,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
            {value}
          </p>
          {hint && (
            <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
          )}
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Icon size={19} />
        </div>
      </div>
    </div>
  );
}

function EmptyState({
  title,
  description,
  icon: Icon = ClipboardList,
}: {
  title: string;
  description: string;
  icon?: React.ElementType;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm">
        <Icon size={23} />
      </div>

      <p className="text-sm font-semibold text-slate-700">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
        {description}
      </p>
    </div>
  );
}

function LoadingState({ text }: { text: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-8 text-sm text-slate-500">
      <RefreshCw size={16} className="animate-spin" />
      {text}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Main Component                                */
/* -------------------------------------------------------------------------- */

export default function ManufacturingSetup() {
  const queryClient = useQueryClient();
  const { currentBranch } = useApp();

  const [bomForm, setBomForm] = useState<BomForm>(emptyBom);
  const [equipmentForm, setEquipmentForm] =
    useState<EquipmentForm>(emptyEquipment);

  const [componentForm, setComponentForm] =
    useState<ComponentForm>(emptyComponent);
  const [showComponentDialog, setShowComponentDialog] = useState(false);

  const [editingBomId, setEditingBomId] = useState<number | null>(null);
  const [editingEquipmentId, setEditingEquipmentId] =
    useState<number | null>(null);

  const [archiveTarget, setArchiveTarget] =
    useState<ArchiveTarget | null>(null);

  const [activeTab, setActiveTab] = useState<
    'overview' | 'boms' | 'equipment'
  >('overview');

  /* ------------------------------------------------------------------------ */
  /*                                  Queries                                 */
  /* ------------------------------------------------------------------------ */

  const productsQuery = useQuery<Product[]>({
    queryKey: ['manufacturing-setup-products'],
    queryFn: async () =>
      unwrapList<Product>(
        (
          await api.get('/manufacturing/v2/products', {
            params: {
              per_page: 500,
              types: 'good,finished,semi_finished,material',
            },
          })
        ).data,
      ),
  });

  const unitsQuery = useQuery<UnitOption[]>({
    queryKey: ['manufacturing-unit-options'],
    queryFn: async () =>
      (await api.post('/unit/index', {
        filters: {},
        orderBy: 'id',
        orderByDirection: 'asc',
        perPage: 500,
        paginate: false,
      })).data.data || [],
  });

  const bomsQuery = useQuery<Bom[]>({
    queryKey: ['manufacturing-v2-boms', 'all'],
    queryFn: async () =>
      unwrapList<Bom>(
        (
          await api.get('/manufacturing/v2/boms', {
            params: { per_page: 200 },
          })
        ).data,
      ),
  });

  const reportsQuery = useQuery<ManufacturingReports>({
    queryKey: ['manufacturing-v2-reports'],
    queryFn: async () =>
      (await api.get('/manufacturing/v2/reports')).data.data,
  });

  const equipmentQuery = useQuery<Equipment[]>({
    queryKey: ['manufacturing-v2-equipment'],
    queryFn: async () =>
      unwrapList<Equipment>(
        (
          await api.get('/manufacturing/v2/equipment', {
            params: { per_page: 500 },
          })
        ).data,
      ),
  });

  const products = productsQuery.data ?? emptyProducts;
  const boms = bomsQuery.data ?? emptyBoms;
  const equipment = equipmentQuery.data ?? emptyEquipmentList;

  const outputProduct = products.find(
    (product) => product.id === Number(bomForm.product_id),
  );
  const finishedProducts = useMemo(
    () =>
      products.filter((product) => {
        const type = product.product_type;
        return !type || FINISHED_TYPES.includes(type);
      }),
    [products],
  );

  const componentProducts = useMemo(
    () =>
      products.filter((product) => {
        const type = product.product_type;
        const isComponent =
          type === 'material' ||
          type === 'semi_finished' ||
          !type; // ⚠️ اقبل null كـ material ضمنياً
        return isComponent && String(product.id) !== bomForm.product_id;
      }),
    [products, bomForm.product_id],
  );

  const unitName = (code?: string | null) => {
    if (!code) return 'وحدة غير محددة في المنتج';

    const known = unitsQuery.data?.find((unit) => unit.code === code);

    return known?.name_ar || known?.name || code;
  };

  const productLabel = (product: Product) =>
    `${product.name}${product.sku ? ` · ${product.sku}` : ''}`;

  const refresh = () => {
    for (const key of [
      'manufacturing-v2-boms',
      'manufacturing-v2-equipment',
      'manufacturing-v2-overview',
      'manufacturing-v2-reports',
      'manufacturing-v2-products',
      'manufacturing-setup-products',
    ]) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  /* ------------------------------------------------------------------------ */
  /*                                  BOM                                     */
  /* ------------------------------------------------------------------------ */

  const saveBom = useMutation({
    mutationFn: () => {
      const items = bomForm.items.map((item) => {
        const component = componentProducts.find(
          (product) => product.id === Number(item.component_product_id),
        );

        return {
          component_product_id: Number(item.component_product_id),
          quantity: Number(item.quantity),
          scrap_percent: Number(item.scrap_percent || 0),
          unit: item.unit || defaultUnitOf(component) || null,
          child_bom_version_id: item.child_bom_version_id
            ? Number(item.child_bom_version_id)
            : null,
          output_product_unit_id: item.output_product_unit_id
            ? Number(item.output_product_unit_id)
            : null,
          output_color_id: item.output_color_id
            ? Number(item.output_color_id)
            : null,
          is_optional: item.is_optional,
          notes: item.notes || null,
          specifications: Object.keys(item.specifications ?? {}).some(
            (key) => key !== 'unit',
          )
            ? item.specifications
            : null,
        };
      });

      const common = {
        version: bomForm.version.trim(),
        status: bomForm.status,
        yield_quantity: Number(bomForm.yield_quantity),
        effective_from: bomForm.effective_from || null,
        effective_to: bomForm.effective_to || null,
        notes: bomForm.notes || null,
        items,
      };

      // ✅ بس ضيف branch_id لو موجود فعلاً
      const payload: Record<string, unknown> = {
        ...common,
        product_id: Number(bomForm.product_id),
      };
      if (currentBranch?.id) {
        payload.branch_id = Number(currentBranch.id);
      }

      return editingBomId
        ? api.put(`/manufacturing/v2/boms/${editingBomId}`, common)
        : api.post('/manufacturing/v2/boms', payload);
    },

    onSuccess: () => {
      toast.success(
        editingBomId ? 'تم تحديث إصدار BOM' : 'تم إنشاء إصدار BOM',
      );

      setBomForm(emptyBom);
      setEditingBomId(null);
      refresh();
    },

    onError: (error: ApiError) =>
      toast.error(errorMessage(error, 'تعذر حفظ إصدار BOM')),
  });
  const changeBomStatus = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: number;
      action: 'activate' | 'obsolete';
    }) => api.post(`/manufacturing/v2/boms/${id}/${action}`),

    onSuccess: (_response, variables) => {
      toast.success(
        variables.action === 'activate'
          ? 'تم تفعيل الإصدار؛ وأُوقف الإصدار الفعال السابق'
          : 'تم إيقاف الإصدار',
      );

      refresh();
    },

    onError: (error: ApiError) =>
      toast.error(errorMessage(error, 'تعذر تغيير حالة الإصدار')),
  });

  const deleteBom = useMutation({
    mutationFn: (id: number) =>
      api.delete(`/manufacturing/v2/boms/${id}`),

    onSuccess: () => {
      toast.success('تم حذف إصدار BOM غير المستخدم');
      refresh();
    },

    onError: (error: ApiError) =>
      toast.error(errorMessage(error, 'لا يمكن حذف هذا الإصدار')),
  });

  /* ------------------------------------------------------------------------ */
  /*                                Component                                 */
  /* ------------------------------------------------------------------------ */

  const saveComponent = useMutation({
    mutationFn: () =>
      api.post('/manufacturing/v2/products', {
        name: componentForm.name.trim(),
        sku: componentForm.sku.trim() || null,
        product_type: componentForm.product_type,
        base_unit: componentForm.base_unit.trim() || null,
        stock_unit: componentForm.stock_unit.trim() || null,
        cost: Number(componentForm.cost || 0),
      }),

    onSuccess: () => {
      toast.success('تمت إضافة المكون بنجاح');

      setComponentForm(emptyComponent);
      setShowComponentDialog(false);
      refresh();
    },

    onError: (error: ApiError) =>
      toast.error(errorMessage(error, 'تعذر إضافة المكون')),
  });

  const componentFormValid = Boolean(
    componentForm.name.trim() &&
    componentForm.base_unit.trim() &&
    componentForm.stock_unit.trim() &&
    Number.isFinite(Number(componentForm.cost)) &&
    Number(componentForm.cost) >= 0,
  );

  /* ------------------------------------------------------------------------ */
  /*                                Equipment                                 */
  /* ------------------------------------------------------------------------ */

  const saveEquipment = useMutation({
    mutationFn: () => {
      const { code, ...fields } = equipmentForm;
      const payload = {
        ...fields,
        hourly_rate: Number(equipmentForm.hourly_rate),
      };

      return editingEquipmentId
        ? api.put(
          `/manufacturing/v2/equipment/${editingEquipmentId}`,
          payload,
        )
        : api.post('/manufacturing/v2/equipment', {
          ...payload,
          code,
          // The branch is set once, so editing never moves a machine.
          branch_id: currentBranch?.id ? Number(currentBranch.id) : null,
        });
    },

    onSuccess: () => {
      toast.success(
        editingEquipmentId ? 'تم تحديث المعدة' : 'تمت إضافة المعدة',
      );

      setEquipmentForm(emptyEquipment);
      setEditingEquipmentId(null);
      refresh();
    },

    onError: (error: ApiError) =>
      toast.error(errorMessage(error, 'تعذر حفظ المعدة')),
  });

  const deleteEquipment = useMutation({
    mutationFn: (id: number) =>
      api.delete(`/manufacturing/v2/equipment/${id}`),

    onSuccess: () => {
      toast.success('تمت أرشفة المعدة');
      refresh();
    },

    onError: (error: ApiError) =>
      toast.error(errorMessage(error, 'تعذر أرشفة المعدة')),
  });

  /* ------------------------------------------------------------------------ */
  /*                                Form Utils                                */
  /* ------------------------------------------------------------------------ */

  const patchItem = (index: number, patch: Partial<BomItem>) => {
    setBomForm((form) => ({
      ...form,
      items: form.items.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...patch } : row,
      ),
    }));
  };

  const resetBom = () => {
    setBomForm(emptyBom);
    setEditingBomId(null);
  };

  const itemToForm = (item: BomItem, keepId: boolean): BomItem => ({
    ...item,
    id: keepId ? item.id : undefined,
    component_product_id: String(item.component_product_id),
    quantity: String(Number(item.quantity)),
    scrap_percent: String(Number(item.scrap_percent || 0)),
    unit: item.unit || '',
    child_bom_version_id: item.child_bom_version_id
      ? String(item.child_bom_version_id)
      : '',
    output_product_unit_id: item.output_product_unit_id
      ? String(item.output_product_unit_id)
      : '',
    output_color_id: item.output_color_id
      ? String(item.output_color_id)
      : '',
    is_optional: Boolean(item.is_optional),
    specifications: item.specifications || { unit: 'mm' },
  });

  const editDraft = (bom: Bom) => {
    if (bom.status === 'active') {
      toast.error('الإصدارات الفعالة غير قابلة للتعديل. استخدم "إنشاء نسخة" بدلاً منها.');
      return;
    }

    setEditingBomId(bom.id);

    setBomForm({
      product_id: String(bom.product_id),
      version: bom.version,
      status: bom.status,
      yield_quantity: String(Number(bom.yield_quantity || 1)),
      effective_from: bom.effective_from?.slice(0, 10) || '',
      effective_to: bom.effective_to?.slice(0, 10) || '',
      notes: bom.notes || '',
      items: bom.items.length
        ? bom.items.map((item) => itemToForm(item, true))
        : [newBomItem()],
    });

    setActiveTab('boms');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const createRevision = (bom: Bom) => {
    const numericVersions = boms
      .filter((row) => row.product_id === bom.product_id)
      .map((row) => Number(row.version))
      .filter(Number.isFinite);

    setEditingBomId(null);

    setBomForm({
      product_id: String(bom.product_id),
      version: String(Math.max(0, ...numericVersions) + 1),
      status: 'draft',
      yield_quantity: String(Number(bom.yield_quantity || 1)),
      effective_from: '',
      effective_to: '',
      notes: bom.notes || '',
      items: bom.items.map((item) => itemToForm(item, false)),
    });

    setActiveTab('boms');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ------------------------------------------------------------------------ */
  /*                                Validation                                */
  /* ------------------------------------------------------------------------ */

  const duplicateVersion =
    !editingBomId &&
    boms.some(
      (bom) =>
        String(bom.product_id) === bomForm.product_id &&
        bom.version === bomForm.version.trim(),
    );

  const bomFormValid = Boolean(
    bomForm.product_id &&
    bomForm.version.trim() &&
    !duplicateVersion &&
    Number(bomForm.yield_quantity) > 0 &&
    bomForm.items.length > 0 &&
    (!bomForm.effective_from ||
      !bomForm.effective_to ||
      bomForm.effective_to >= bomForm.effective_from) &&
    bomForm.items.every((item) => {
      const scrap = Number(item.scrap_percent || 0);

      return (
        item.component_product_id &&
        Number(item.quantity) > 0 &&
        Number.isFinite(scrap) &&
        scrap >= 0 &&
        scrap <= 100
      );
    }),
  );

  const equipmentFormValid = Boolean(
    equipmentForm.code.trim() &&
    equipmentForm.name.trim() &&
    Number.isFinite(Number(equipmentForm.hourly_rate)) &&
    Number(equipmentForm.hourly_rate) >= 0,
  );

  const summary = reportsQuery.data?.summary;

  const activeBoms = boms.filter((bom) => bom.status === 'active').length;
  const draftBoms = boms.filter((bom) => bom.status === 'draft').length;
  const availableEquipment = equipment.filter(
    (item) => item.status === 'available',
  ).length;

  /* ------------------------------------------------------------------------ */
  /*                                   UI                                     */
  /* ------------------------------------------------------------------------ */

  return (
    <MainLayout activeItem="manufacturing">
      <div
        className="mx-auto max-w-[1600px] space-y-5 p-3 sm:p-5 lg:p-7"
        dir="rtl"
      >
        {/* Header */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Settings2 size={23} />
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    إعدادات التصنيع
                  </h1>

                  <Badge
                    variant="outline"
                    className="border-slate-200 bg-slate-50 text-slate-600"
                  >
                    Manufacturing Setup
                  </Badge>
                </div>

                <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                  إدارة وصفات الإنتاج، إصدارات قوائم المواد، معدات المصنع،
                  ومتابعة مؤشرات الهالك والتوقف والجودة.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  refresh();
                  void reportsQuery.refetch();
                  void equipmentQuery.refetch();
                  void bomsQuery.refetch();
                }}
              >
                <RefreshCw size={15} className="ml-2" />
                تحديث البيانات
              </Button>

              <Button
                size="sm"
                onClick={() => {
                  resetBom();
                  setActiveTab('boms');
                }}
              >
                <Plus size={16} className="ml-2" />
                وصفة جديدة
              </Button>
            </div>
          </div>
        </section>

        {/* Overview Stats */}
        <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="إجمالي الوصفات"
            value={boms.length}
            icon={Boxes}
            hint="جميع إصدارات BOM"
          />

          <StatCard
            label="الوصفات الفعالة"
            value={activeBoms}
            icon={CheckCircle2}
            hint="جاهزة للاستخدام في الإنتاج"
          />

          <StatCard
            label="مسودات الوصفات"
            value={draftBoms}
            icon={ClipboardList}
            hint="تحتاج إلى مراجعة أو تفعيل"
          />

          <StatCard
            label="المعدات المتاحة"
            value={availableEquipment}
            icon={Wrench}
            hint={`من إجمالي ${equipment.length} معدة`}
          />
        </div>

        {/* Navigation */}
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
          {[
            {
              id: 'overview',
              label: 'نظرة عامة والتقارير',
              icon: ClipboardList,
            },
            {
              id: 'boms',
              label: 'الوصفات وقوائم المواد',
              icon: Boxes,
            },
            {
              id: 'equipment',
              label: 'معدات التصنيع',
              icon: Wrench,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setActiveTab(
                    tab.id as 'overview' | 'boms' | 'equipment',
                  )
                }
                className={`flex min-w-fit items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${selected
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                  }`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Reports                                                            */}
        {/* ------------------------------------------------------------------ */}

        {activeTab === 'overview' && (
          <div className="space-y-5">
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-white px-5 py-4">
                <SectionHeading
                  icon={ClipboardList}
                  title="مؤشرات أداء التصنيع"
                  description="ملخص الهالك والتوقفات وفحوص الجودة المسجلة."
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reportsQuery.isFetching}
                      onClick={() => void reportsQuery.refetch()}
                    >
                      <RefreshCw
                        size={14}
                        className={`ml-2 ${reportsQuery.isFetching ? 'animate-spin' : ''
                          }`}
                      />
                      تحديث التقارير
                    </Button>
                  }
                />
              </CardHeader>

              <CardContent className="space-y-5 p-5">
                {reportsQuery.isLoading ? (
                  <LoadingState text="جارٍ تحميل تقارير التصنيع..." />
                ) : reportsQuery.isError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    تعذر تحميل تقارير التصنيع.
                    <Button
                      size="sm"
                      variant="outline"
                      className="mr-3 border-red-200"
                      onClick={() => void reportsQuery.refetch()}
                    >
                      إعادة المحاولة
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                      <StatCard
                        label="كمية الهالك"
                        value={summary?.scrap_quantity ?? 0}
                        icon={Archive}
                      />

                      <StatCard
                        label="مرات التوقف"
                        value={summary?.stop_events ?? 0}
                        icon={Power}
                      />

                      <StatCard
                        label="دقائق التوقف"
                        value={summary?.stop_minutes ?? 0}
                        icon={Clock3}
                      />

                      <StatCard
                        label="الفحوص"
                        value={summary?.inspection_count ?? 0}
                        icon={ClipboardList}
                      />

                      <StatCard
                        label="مرفوض"
                        value={summary?.rejected_inspections ?? 0}
                        icon={X}
                      />

                      <StatCard
                        label="إعادة تشغيل"
                        value={summary?.rework_inspections ?? 0}
                        icon={RefreshCw}
                      />
                    </div>

                    <div className="grid gap-4 xl:grid-cols-3">
                      {/* Scrap */}
                      <div className="min-w-0 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Archive
                              size={17}
                              className="text-slate-500"
                            />
                            <h3 className="text-sm font-bold text-slate-800">
                              أحدث الهالك
                            </h3>
                          </div>

                          <Badge variant="secondary">
                            {reportsQuery.data?.scrap?.length || 0}
                          </Badge>
                        </div>

                        <div className="max-h-[390px] space-y-2 overflow-y-auto p-3">
                          {reportsQuery.data?.scrap?.slice(0, 8).map((row) => (
                            <div
                              key={row.id}
                              className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  {row.order?.order_number || 'أمر إنتاج'}
                                </span>

                                <Badge
                                  variant="outline"
                                  className="border-amber-200 bg-amber-50 text-amber-700"
                                >
                                  {row.quantity ?? 0}
                                </Badge>
                              </div>

                              <p className="mt-2 text-sm font-medium text-slate-700">
                                {row.product?.name || 'منتج غير محدد'}
                              </p>

                              <p className="mt-1 text-xs text-slate-500">
                                {row.operation?.name || 'بدون مرحلة'}
                                {' · '}
                                {row.reason || 'بدون سبب'}
                              </p>
                            </div>
                          ))}

                          {!reportsQuery.data?.scrap?.length && (
                            <EmptyState
                              title="لا توجد سجلات هالك"
                              description="ستظهر هنا عمليات تسجيل الهالك عند تنفيذ أوامر الإنتاج."
                              icon={Archive}
                            />
                          )}
                        </div>
                      </div>

                      {/* Stops */}
                      <div className="min-w-0 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Clock3
                              size={17}
                              className="text-slate-500"
                            />
                            <h3 className="text-sm font-bold text-slate-800">
                              أحدث التوقفات
                            </h3>
                          </div>

                          <Badge variant="secondary">
                            {reportsQuery.data?.stops?.length || 0}
                          </Badge>
                        </div>

                        <div className="max-h-[390px] space-y-2 overflow-y-auto p-3">
                          {reportsQuery.data?.stops?.slice(0, 8).map((row) => (
                            <div
                              key={row.id}
                              className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  {row.order?.order_number || 'أمر إنتاج'}
                                </span>

                                {row.still_stopped && (
                                  <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">
                                    متوقف حاليًا
                                  </Badge>
                                )}
                              </div>

                              <p className="mt-2 text-xs text-slate-500">
                                {row.created_at
                                  ? new Date(row.created_at).toLocaleString()
                                  : 'تاريخ غير محدد'}
                              </p>

                              <p className="mt-1 text-sm text-slate-700">
                                {row.reason || 'بدون سبب مسجل'}
                              </p>

                              <p className="mt-2 text-xs font-semibold text-slate-500">
                                مدة التوقف: {row.duration_minutes ?? 0} دقيقة
                              </p>
                            </div>
                          ))}

                          {!reportsQuery.data?.stops?.length && (
                            <EmptyState
                              title="لا توجد توقفات"
                              description="ستظهر هنا سجلات توقف أوامر الإنتاج."
                              icon={Clock3}
                            />
                          )}
                        </div>
                      </div>

                      {/* Quality */}
                      <div className="min-w-0 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                          <div className="flex items-center gap-2">
                            <CheckCircle2
                              size={17}
                              className="text-slate-500"
                            />
                            <h3 className="text-sm font-bold text-slate-800">
                              أحدث فحوص الجودة
                            </h3>
                          </div>

                          <Badge variant="secondary">
                            {reportsQuery.data?.quality?.length || 0}
                          </Badge>
                        </div>

                        <div className="max-h-[390px] space-y-2 overflow-y-auto p-3">
                          {reportsQuery.data?.quality?.slice(0, 8).map((row) => (
                            <div
                              key={row.id}
                              className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-800">
                                  {row.order?.order_number || 'أمر إنتاج'}
                                </span>

                                <Badge
                                  variant="outline"
                                  className={
                                    row.result === 'pass'
                                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      : row.result === 'reject'
                                        ? 'border-red-200 bg-red-50 text-red-700'
                                        : 'border-amber-200 bg-amber-50 text-amber-700'
                                  }
                                >
                                  {qualityNames[row.result] || row.result}
                                </Badge>
                              </div>

                              <p className="mt-2 text-sm text-slate-700">
                                {row.operation?.name || 'فحص نهائي'}
                              </p>

                              <p className="mt-1 text-xs text-slate-500">
                                الكمية: {row.quantity ?? 0}
                                {' · '}
                                {row.reason || 'بدون ملاحظات'}
                              </p>
                            </div>
                          ))}

                          {!reportsQuery.data?.quality?.length && (
                            <EmptyState
                              title="لا توجد فحوص جودة"
                              description="ستظهر هنا نتائج فحوص الجودة المسجلة."
                              icon={CheckCircle2}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* BOM                                                                */}
        {/* ------------------------------------------------------------------ */}

        {activeTab === 'boms' && (
          <div className="space-y-5">
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-white px-5 py-4">
                <SectionHeading
                  icon={Boxes}
                  title={editingBomId ? 'تعديل إصدار BOM' : 'إنشاء وصفة إنتاج جديدة'}
                  description="حدد المنتج النهائي، الإصدار، الكميات، المكونات، ونسب الهالك."
                  action={
                    (editingBomId || bomForm.product_id) && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={resetBom}
                      >
                        <X size={14} className="ml-2" />
                        إلغاء
                      </Button>
                    )
                  }
                />
              </CardHeader>

              <CardContent className="space-y-6 p-5">
                {/* Basic Information */}
                <div>
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600">
                      1
                    </span>
                    <h3 className="text-sm font-bold text-slate-800">
                      البيانات الأساسية
                    </h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        المنتج النهائي *
                      </label>

                      <select
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition focus:border-slate-400 focus:ring-2 focus:ring-slate-100 disabled:bg-slate-100"
                        value={bomForm.product_id}
                        disabled={Boolean(editingBomId)}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            product_id: event.target.value,
                            items: bomForm.items.map((item) => ({
                              ...item,
                              output_product_unit_id: '',
                              output_color_id: '',
                            })),
                          })
                        }
                      >
                        <option value="">اختر المنتج النهائي</option>
                        {finishedProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {productLabel(product)}
                          </option>
                        ))}
                      </select>

                      <p className="text-[11px] text-slate-400">
                        المنتج الذي سيتم تصنيعه وإضافته إلى المخزون.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        رقم الإصدار *
                      </label>

                      <Input
                        placeholder="مثال: 1"
                        value={bomForm.version}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            version: event.target.value,
                          })
                        }
                      />

                      <p
                        className={`text-[11px] ${duplicateVersion
                          ? 'text-red-600'
                          : 'text-slate-400'
                          }`}
                      >
                        {duplicateVersion
                          ? 'هذا الإصدار موجود بالفعل لهذا المنتج.'
                          : 'رقم مستقل لكل نسخة من الوصفة.'}
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        حالة الإصدار
                      </label>

                      <select
                        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                        value={bomForm.status}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            status: event.target.value,
                          })
                        }
                      >
                        <option value="draft">مسودة</option>
                        <option value="active">فعال</option>
                        {bomForm.status === 'obsolete' && (
                          <option value="obsolete">قديم</option>
                        )}
                      </select>

                      <p className="text-[11px] text-slate-400">
                        يمكن مراجعة المسودة قبل تفعيلها.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100" />

                {/* Production Settings */}
                <div>
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600">
                      2
                    </span>
                    <h3 className="text-sm font-bold text-slate-800">
                      إعدادات الإنتاج
                    </h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        كمية الناتج *
                      </label>
                      <Input
                        type="number"
                        min="0.000001"
                        step="0.001"
                        value={bomForm.yield_quantity}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            yield_quantity: event.target.value,
                          })
                        }
                      />
                      <p className="text-[11px] text-slate-400">
                        كمية المنتج الناتجة من المكونات.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        يسري من
                      </label>
                      <Input
                        type="date"
                        value={bomForm.effective_from}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            effective_from: event.target.value,
                          })
                        }
                      />
                      <p className="text-[11px] text-slate-400">
                        تاريخ بداية استخدام الوصفة.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        يسري حتى
                      </label>
                      <Input
                        type="date"
                        value={bomForm.effective_to}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            effective_to: event.target.value,
                          })
                        }
                      />
                      <p className="text-[11px] text-slate-400">
                        اختياري، اتركه فارغًا للاستمرار.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-600">
                        ملاحظات
                      </label>
                      <Input
                        placeholder="ملاحظات الإصدار..."
                        value={bomForm.notes}
                        onChange={(event) =>
                          setBomForm({
                            ...bomForm,
                            notes: event.target.value,
                          })
                        }
                      />
                      <p className="text-[11px] text-slate-400">
                        تعليمات أو ملاحظات داخلية.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100" />

                {/* BOM Components */}
                <div>
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600">
                        3
                      </span>

                      <div>
                        <h3 className="text-sm font-bold text-slate-800">
                          مكونات الوصفة
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          أضف الخامات أو المنتجات نصف المصنعة المطلوبة.
                        </p>
                      </div>

                      <Badge variant="secondary">
                        {bomForm.items.length} مكون
                      </Badge>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowComponentDialog(true)}
                      >
                        <Plus size={15} className="ml-2" />
                        خامة جديدة
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setBomForm({
                            ...bomForm,
                            items: [...bomForm.items, newBomItem()],
                          })
                        }
                      >
                        <Plus size={15} className="ml-2" />
                        إضافة مكون
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {bomForm.items.map((item, index) => {
                      const componentId = Number(item.component_product_id);

                      const component = componentProducts.find(
                        (product) => product.id === componentId,
                      );

                      const childVersions = boms.filter(
                        (candidate) =>
                          candidate.product_id === componentId &&
                          (candidate.status === 'active' ||
                            String(candidate.id) === item.child_bom_version_id),
                      );

                      const units = allowedUnits(component);
                      const dimensions = component?.dimensions;

                      const colors = [
                        ...new Set(
                          (component?.units || [])
                            .flatMap((unit) => unit.colors || [])
                            .map(
                              (entry) =>
                                entry.color?.name_ar ||
                                entry.color?.name,
                            )
                            .filter(Boolean),
                        ),
                      ];

                      const outputUnit: ProductUnit | undefined =
                        outputProduct?.units?.find(
                          (unit) =>
                            unit.id === Number(item.output_product_unit_id),
                        );

                      const outputColors = outputUnit?.colors || [];

                      return (
                        <div
                          key={index}
                          className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                        >
                          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-xs font-bold text-slate-700 shadow-sm">
                                {index + 1}
                              </span>

                              <span className="text-sm font-semibold text-slate-800">
                                المكون {index + 1}
                              </span>

                              {component && (
                                <Badge variant="secondary">
                                  {component.product_type === 'material'
                                    ? 'خامة'
                                    : 'نصف مصنع'}
                                </Badge>
                              )}
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              aria-label="حذف المكون"
                              disabled={bomForm.items.length <= 1}
                              onClick={() =>
                                setBomForm({
                                  ...bomForm,
                                  items: bomForm.items.filter(
                                    (_, rowIndex) => rowIndex !== index,
                                  ),
                                })
                              }
                            >
                              <Trash2 size={16} />
                            </Button>
                          </div>

                          <div className="grid gap-3 p-4 md:grid-cols-2 xl:grid-cols-5">
                            <div className="space-y-1.5 xl:col-span-2">
                              <label className="text-xs font-semibold text-slate-600">
                                الخامة / نصف المصنع *
                              </label>

                              <select
                                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                                value={item.component_product_id}
                                onChange={(event) =>
                                  patchItem(index, {
                                    component_product_id: event.target.value,
                                    child_bom_version_id: '',
                                    unit: defaultUnitOf(
                                      componentProducts.find(
                                        (product) =>
                                          product.id === Number(
                                            event.target.value,
                                          ),
                                      ),
                                    ),
                                  })
                                }
                              >
                                <option value="">اختر المكون</option>

                                {componentProducts.map((product) => (
                                  <option
                                    key={product.id}
                                    value={product.id}
                                  >
                                    {productLabel(product)}
                                    {' · '}
                                    {product.product_type === 'material'
                                      ? 'خامة'
                                      : 'نصف مصنع'}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-600">
                                الكمية المطلوبة *
                              </label>

                              <Input
                                type="number"
                                min="0.000001"
                                step="0.001"
                                placeholder="0.00"
                                value={item.quantity}
                                onChange={(event) =>
                                  patchItem(index, {
                                    quantity: event.target.value,
                                  })
                                }
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-600">
                                الهالك %
                              </label>

                              <Input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                placeholder="0"
                                value={item.scrap_percent}
                                onChange={(event) =>
                                  patchItem(index, {
                                    scrap_percent: event.target.value,
                                  })
                                }
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-600">
                                وحدة القياس
                              </label>

                              <select
                                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 disabled:bg-slate-100"
                                value={
                                  item.unit || defaultUnitOf(component)
                                }
                                disabled={!units.length}
                                onChange={(event) =>
                                  patchItem(index, {
                                    unit: event.target.value,
                                  })
                                }
                              >
                                {units.map((unit) => (
                                  <option key={unit} value={unit}>
                                    {unitName(unit)}
                                  </option>
                                ))}

                                {!units.length && (
                                  <option value="">
                                    وحدة غير محددة
                                  </option>
                                )}
                              </select>
                            </div>

                            <div className="space-y-1.5 md:col-span-2 xl:col-span-3">
                              <label className="text-xs font-semibold text-slate-600">
                                وصفة فرعية
                              </label>

                              <select
                                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                                value={item.child_bom_version_id || 'none'}
                                onChange={(event) =>
                                  patchItem(index, {
                                    child_bom_version_id:
                                      event.target.value === 'none'
                                        ? ''
                                        : event.target.value,
                                  })
                                }
                              >
                                <option value="none">
                                  بدون وصفة فرعية
                                </option>

                                {childVersions.map((child) => (
                                  <option
                                    key={child.id}
                                    value={child.id}
                                  >
                                    {child.product?.name || 'نصف مصنع'}
                                    {' · '}
                                    {child.version}
                                    {' · '}
                                    {bomStatusNames[child.status] ||
                                      child.status}
                                  </option>
                                ))}
                              </select>
                              <p className="text-[11px] text-slate-400">
                                عند اختيارها تُصرف خامات الوصفة الفرعية بدلًا
                                من نصف المصنع نفسه.
                              </p>
                            </div>
                          </div>

                          {component && (
                            <div className="mx-4 mb-3 flex flex-wrap gap-x-5 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                              <span>
                                المقاسات:{' '}
                                <strong className="text-slate-700">
                                  {dimensions
                                    ? `${dimensions.width ?? '—'} × ${dimensions.height ?? '—'} × ${dimensions.depth ?? '—'} ${dimensions.unit || ''}`
                                    : 'غير مسجلة'}
                                </strong>
                              </span>

                              <span>
                                الألوان:{' '}
                                <strong className="text-slate-700">
                                  {colors.length
                                    ? colors.join('، ')
                                    : 'غير محددة'}
                                </strong>
                              </span>

                              <span>
                                وحدة المخزون:{' '}
                                <strong className="text-slate-700">
                                  {unitName(component.stock_unit)}
                                </strong>
                              </span>
                            </div>
                          )}

                          <div className="grid gap-3 border-t border-slate-100 bg-slate-50/50 p-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-600">
                                مقاس المنتج النهائي
                              </label>

                              <select
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400 disabled:bg-slate-100"
                                disabled={!outputProduct?.units?.length}
                                value={item.output_product_unit_id || 'all'}
                                onChange={(event) =>
                                  patchItem(index, {
                                    output_product_unit_id:
                                      event.target.value === 'all'
                                        ? ''
                                        : event.target.value,
                                    output_color_id: '',
                                  })
                                }
                              >
                                <option value="all">
                                  كل المقاسات والألوان
                                </option>

                                {(outputProduct?.units || []).map((unit) => (
                                  <option key={unit.id} value={unit.id}>
                                    {unit.unit?.name_ar ||
                                      unit.unit?.name ||
                                      unit.unit?.code ||
                                      `خيار #${unit.id}`}
                                  </option>
                                ))}
                              </select>

                              <p className="text-[11px] text-slate-400">
                                حدد مقاسًا إذا كان المكون مخصصًا لمقاس معين.
                              </p>
                            </div>

                            {outputUnit && outputColors.length > 0 && (
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-slate-600">
                                  لون المنتج النهائي
                                </label>

                                <select
                                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                                  value={item.output_color_id || 'all'}
                                  onChange={(event) =>
                                    patchItem(index, {
                                      output_color_id:
                                        event.target.value === 'all'
                                          ? ''
                                          : event.target.value,
                                    })
                                  }
                                >
                                  <option value="all">
                                    كل الألوان لهذا المقاس
                                  </option>

                                  {outputColors.map((entry) => (
                                    <option
                                      key={entry.color_id}
                                      value={entry.color_id}
                                    >
                                      {entry.color?.name_ar ||
                                        entry.color?.name ||
                                        `لون #${entry.color_id}`}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}

                            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 sm:col-span-2">
                              <input
                                type="checkbox"
                                className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                                checked={item.is_optional}
                                onChange={(event) =>
                                  patchItem(index, {
                                    is_optional: event.target.checked,
                                  })
                                }
                              />

                              <span className="font-semibold">
                                مكون اختياري
                              </span>

                              <span className="text-slate-400">
                                لا يدخل في احتياج خامات الأمر.
                              </span>
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Form Actions */}
                <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-slate-400">
                    تأكد من مراجعة المكونات والكميات قبل الحفظ.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetBom}
                    >
                      إلغاء
                    </Button>

                    <Button
                      disabled={!bomFormValid || saveBom.isPending}
                      onClick={() => saveBom.mutate()}
                    >
                      {saveBom.isPending ? (
                        <RefreshCw
                          size={15}
                          className="ml-2 animate-spin"
                        />
                      ) : (
                        <Save size={15} className="ml-2" />
                      )}

                      {editingBomId
                        ? 'حفظ التعديلات'
                        : 'إنشاء إصدار BOM'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* BOM List */}
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-white px-5 py-4">
                <SectionHeading
                  icon={ClipboardList}
                  title="إصدارات قوائم المواد"
                  description="استعراض وإدارة جميع وصفات الإنتاج وإصداراتها."
                  action={
                    <Badge variant="secondary">
                      {boms.length} إصدار
                    </Badge>
                  }
                />
              </CardHeader>

              <CardContent className="p-5">
                {bomsQuery.isLoading ? (
                  <LoadingState text="جارٍ تحميل إصدارات BOM..." />
                ) : bomsQuery.isError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    تعذر تحميل إصدارات BOM.
                    <Button
                      size="sm"
                      variant="outline"
                      className="mr-3 border-red-200"
                      onClick={() => void bomsQuery.refetch()}
                    >
                      إعادة المحاولة
                    </Button>
                  </div>
                ) : boms.length === 0 ? (
                  <EmptyState
                    title="لا توجد وصفات إنتاج"
                    description="ابدأ بإنشاء أول إصدار BOM لتحديد مكونات المنتج النهائي."
                    icon={Boxes}
                  />
                ) : (
                  <div className="grid gap-3 xl:grid-cols-2">
                    {boms.map((bom) => (
                      <div
                        key={bom.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-slate-900">
                                {bom.product?.name ||
                                  `منتج #${bom.product_id}`}
                              </h3>

                              <Badge
                                variant="outline"
                                className={bomStatusClass(bom.status)}
                              >
                                {bomStatusNames[bom.status] || bom.status}
                              </Badge>
                            </div>

                            <p className="mt-1 text-xs text-slate-500">
                              الإصدار {bom.version}
                              {' · '}
                              كمية الناتج {formatQty(bom.yield_quantity)}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {bom.status === 'draft' && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                aria-label="تعديل الإصدار"
                                disabled={bom.status === 'active'}
                                title={
                                  bom.status === 'active'
                                    ? 'الإصدارات الفعالة غير قابلة للتعديل — استخدم "إنشاء نسخة"'
                                    : 'تعديل الإصدار'
                                }
                                onClick={() => editDraft(bom)}
                              >
                                <Pencil size={15} />
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="icon"
                              title="إنشاء إصدار جديد"
                              aria-label="إنشاء إصدار جديد"
                              onClick={() => createRevision(bom)}
                            >
                              <Plus size={17} />
                            </Button>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                          <div className="rounded-lg bg-slate-50 p-3">
                            <p className="text-[11px] text-slate-500">
                              عدد المكونات
                            </p>
                            <p className="mt-1 text-lg font-bold text-slate-800">
                              {bom.items?.length || 0}
                            </p>
                          </div>

                          <div className="rounded-lg bg-slate-50 p-3">
                            <p className="text-[11px] text-slate-500">
                              يسري من
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">
                              {bom.effective_from?.slice(0, 10) || '—'}
                            </p>
                          </div>

                          <div className="rounded-lg bg-slate-50 p-3">
                            <p className="text-[11px] text-slate-500">
                              يسري حتى
                            </p>
                            <p className="mt-1 text-sm font-semibold text-slate-800">
                              {bom.effective_to?.slice(0, 10) || 'مستمر'}
                            </p>
                          </div>
                        </div>

                        {bom.items?.length > 0 && (
                          <div className="mt-3">
                            <p className="mb-2 text-[11px] font-semibold text-slate-500">
                              المكونات
                            </p>

                            <div className="flex flex-wrap gap-1.5">
                              {bom.items.slice(0, 5).map((item, index) => (
                                <Badge
                                  key={item.id ?? index}
                                  variant="secondary"
                                  className="max-w-full truncate font-normal"
                                >
                                  {item.component?.name ||
                                    `مكون #${item.component_product_id}`}
                                </Badge>
                              ))}

                              {bom.items.length > 5 && (
                                <Badge variant="outline">
                                  +{bom.items.length - 5}
                                </Badge>
                              )}
                            </div>
                          </div>
                        )}

                        {bom.notes && (
                          <p className="mt-3 rounded-lg bg-slate-50 p-2 text-xs text-slate-500">
                            {bom.notes}
                          </p>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                          {bom.status === 'draft' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={changeBomStatus.isPending}
                                onClick={() =>
                                  changeBomStatus.mutate({
                                    id: bom.id,
                                    action: 'activate',
                                  })
                                }
                              >
                                <Rocket size={14} className="ml-1.5" />
                                تفعيل
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                disabled={deleteBom.isPending}
                                onClick={() =>
                                  setArchiveTarget({
                                    kind: 'bom',
                                    id: bom.id,
                                    label: `${bom.product?.name ||
                                      `منتج #${bom.product_id}`
                                      } · الإصدار ${bom.version}`,
                                  })
                                }
                              >
                                <Trash2 size={14} className="ml-1.5" />
                                حذف
                              </Button>
                            </>
                          )}

                          {bom.status === 'active' && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={changeBomStatus.isPending}
                              onClick={() =>
                                changeBomStatus.mutate({
                                  id: bom.id,
                                  action: 'obsolete',
                                })
                              }
                            >
                              <Power size={14} className="ml-1.5" />
                              إيقاف الإصدار
                            </Button>
                          )}

                          <Button
                            size="sm"
                            variant="ghost"
                            className="mr-auto"
                            onClick={() => createRevision(bom)}
                          >
                            <Plus size={14} className="ml-1.5" />
                            إصدار جديد
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* Equipment                                                          */}
        {/* ------------------------------------------------------------------ */}

        {activeTab === 'equipment' && (
          <div className="space-y-5">
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-white px-5 py-4">
                <SectionHeading
                  icon={Wrench}
                  title={
                    editingEquipmentId
                      ? 'تعديل بيانات المعدة'
                      : 'إضافة معدة جديدة'
                  }
                  description="سجل معدات التصنيع وتكلفة التشغيل بالساعة وحالة كل معدة."
                  action={
                    editingEquipmentId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingEquipmentId(null);
                          setEquipmentForm(emptyEquipment);
                        }}
                      >
                        <X size={14} className="ml-2" />
                        إلغاء التعديل
                      </Button>
                    )
                  }
                />
              </CardHeader>

              <CardContent className="space-y-4 p-5">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">
                      كود المعدة *
                    </label>
                    <Input
                      placeholder="مثال: CNC-001"
                      value={equipmentForm.code}
                      disabled={Boolean(editingEquipmentId)}
                      onChange={(event) =>
                        setEquipmentForm({
                          ...equipmentForm,
                          code: event.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">
                      اسم المعدة *
                    </label>
                    <Input
                      placeholder="اسم المعدة"
                      value={equipmentForm.name}
                      onChange={(event) =>
                        setEquipmentForm({
                          ...equipmentForm,
                          name: event.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">
                      تكلفة الساعة
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0.00"
                      value={equipmentForm.hourly_rate}
                      onChange={(event) =>
                        setEquipmentForm({
                          ...equipmentForm,
                          hourly_rate: event.target.value,
                        })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">
                      حالة المعدة
                    </label>
                    <select
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                      value={equipmentForm.status}
                      onChange={(event) =>
                        setEquipmentForm({
                          ...equipmentForm,
                          status: event.target.value,
                        })
                      }
                    >
                      <option value="available">متاحة</option>
                      <option value="maintenance">صيانة</option>
                      <option value="inactive">متوقفة</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">
                    ملاحظات
                  </label>
                  <Input
                    placeholder="ملاحظات إضافية عن المعدة..."
                    value={equipmentForm.notes}
                    onChange={(event) =>
                      setEquipmentForm({
                        ...equipmentForm,
                        notes: event.target.value,
                      })
                    }
                  />
                </div>

                <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                  {editingEquipmentId && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setEditingEquipmentId(null);
                        setEquipmentForm(emptyEquipment);
                      }}
                    >
                      إلغاء
                    </Button>
                  )}

                  <Button
                    disabled={!equipmentFormValid || saveEquipment.isPending}
                    onClick={() => saveEquipment.mutate()}
                  >
                    {saveEquipment.isPending ? (
                      <RefreshCw
                        size={15}
                        className="ml-2 animate-spin"
                      />
                    ) : (
                      <Save size={15} className="ml-2" />
                    )}

                    {editingEquipmentId ? 'حفظ التعديلات' : 'إضافة المعدة'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Equipment List */}
            <Card className="overflow-hidden border-slate-200 shadow-sm">
              <CardHeader className="border-b border-slate-100 bg-white px-5 py-4">
                <SectionHeading
                  icon={Factory}
                  title="سجل معدات المصنع"
                  description="جميع المعدات المسجلة وحالتها وتكلفة تشغيلها."
                  action={
                    <Badge variant="secondary">
                      {equipment.length} معدة
                    </Badge>
                  }
                />
              </CardHeader>

              <CardContent className="p-5">
                {equipmentQuery.isLoading ? (
                  <LoadingState text="جارٍ تحميل المعدات..." />
                ) : equipmentQuery.isError ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    تعذر تحميل المعدات.
                    <Button
                      size="sm"
                      variant="outline"
                      className="mr-3 border-red-200"
                      onClick={() => void equipmentQuery.refetch()}
                    >
                      إعادة المحاولة
                    </Button>
                  </div>
                ) : equipment.length === 0 ? (
                  <EmptyState
                    title="لا توجد معدات مسجلة"
                    description="أضف معدات المصنع لتتمكن من ربطها بعمليات التصنيع."
                    icon={Wrench}
                  />
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {equipment.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                              <Wrench size={19} />
                            </div>

                            <div className="min-w-0">
                              <h3 className="truncate text-sm font-bold text-slate-900">
                                {item.name}
                              </h3>
                              <p className="mt-1 text-xs text-slate-500">
                                {item.code}
                              </p>
                            </div>
                          </div>

                          <Badge
                            variant="outline"
                            className={equipmentStatusClass(item.status)}
                          >
                            {equipmentStatusNames[item.status] ||
                              item.status}
                          </Badge>
                        </div>

                        <div className="mt-4 rounded-lg bg-slate-50 p-3">
                          <p className="text-[11px] text-slate-500">
                            تكلفة التشغيل بالساعة
                          </p>
                          <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                            {Number(item.hourly_rate || 0).toLocaleString()}
                          </p>
                        </div>

                        {item.notes && (
                          <p className="mt-3 text-xs leading-5 text-slate-500">
                            {item.notes}
                          </p>
                        )}

                        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                          <Button
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            onClick={() => {
                              setEditingEquipmentId(item.id);
                              setEquipmentForm({
                                code: item.code,
                                name: item.name,
                                status: item.status,
                                hourly_rate: String(
                                  item.hourly_rate || 0,
                                ),
                                notes: item.notes || '',
                              });

                              window.scrollTo({
                                top: 0,
                                behavior: 'smooth',
                              });
                            }}
                          >
                            <Pencil size={14} className="ml-2" />
                            تعديل
                          </Button>

                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            disabled={deleteEquipment.isPending}
                            onClick={() =>
                              setArchiveTarget({
                                kind: 'equipment',
                                id: item.id,
                                label: `${item.code} · ${item.name}`,
                              })
                            }
                          >
                            <Archive size={14} className="ml-2" />
                            أرشفة
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* ------------------------------------------------------------------ */}
        {/* Component Dialog                                                   */}
        {/* ------------------------------------------------------------------ */}

        <Dialog
          open={showComponentDialog}
          onOpenChange={(open) => {
            if (!open) {
              setShowComponentDialog(false);
              setComponentForm(emptyComponent);
            }
          }}
        >
          <DialogContent dir="rtl" className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Boxes size={18} />
                </span>
                إضافة خامة / نصف مصنع
              </DialogTitle>
            </DialogHeader>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">
                  الاسم *
                </label>
                <Input
                  value={componentForm.name}
                  onChange={(event) =>
                    setComponentForm({
                      ...componentForm,
                      name: event.target.value,
                    })
                  }
                  placeholder="مثال: حديد صلب 2مم"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">
                  SKU
                </label>
                <Input
                  value={componentForm.sku}
                  onChange={(event) =>
                    setComponentForm({
                      ...componentForm,
                      sku: event.target.value,
                    })
                  }
                  placeholder="STL-2MM"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">
                  النوع *
                </label>
                <select
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-slate-400"
                  value={componentForm.product_type}
                  onChange={(event) =>
                    setComponentForm({
                      ...componentForm,
                      product_type: event.target
                        .value as ComponentForm['product_type'],
                    })
                  }
                >
                  <option value="material">خامة</option>
                  <option value="semi_finished">نصف مصنع</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">
                    وحدة الأساس *
                  </label>
                  <Input
                    value={componentForm.base_unit}
                    onChange={(event) =>
                      setComponentForm({
                        ...componentForm,
                        base_unit: event.target.value,
                      })
                    }
                    placeholder="kg"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600">
                    وحدة المخزون *
                  </label>
                  <Input
                    value={componentForm.stock_unit}
                    onChange={(event) =>
                      setComponentForm({
                        ...componentForm,
                        stock_unit: event.target.value,
                      })
                    }
                    placeholder="kg"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600">
                  التكلفة
                </label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={componentForm.cost}
                  onChange={(event) =>
                    setComponentForm({
                      ...componentForm,
                      cost: event.target.value,
                    })
                  }
                />
              </div>

              <p className="rounded-lg bg-slate-50 p-3 text-[11px] leading-5 text-slate-500">
                هذه الخامة ستُضاف إلى قائمة المنتجات وتظهر مباشرة في قائمة
                المكونات. تأكد من اختيار وحدة الأساس ووحدة المخزون لأن الوصفة
                تعتمد عليهما في تحويل الكميات.
              </p>
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowComponentDialog(false);
                  setComponentForm(emptyComponent);
                }}
              >
                رجوع
              </Button>

              <Button
                disabled={!componentFormValid || saveComponent.isPending}
                onClick={() => saveComponent.mutate()}
              >
                {saveComponent.isPending ? (
                  <RefreshCw size={14} className="ml-2 animate-spin" />
                ) : (
                  <Save size={14} className="ml-2" />
                )}
                حفظ المكون
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ------------------------------------------------------------------ */}
        {/* Confirm Dialog                                                     */}
        {/* ------------------------------------------------------------------ */}

        <Dialog
          open={Boolean(archiveTarget)}
          onOpenChange={(open) => {
            if (!open) setArchiveTarget(null);
          }}
        >
          <DialogContent dir="rtl" className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600">
                  <Trash2 size={18} />
                </span>

                {archiveTarget?.kind === 'bom'
                  ? 'حذف مسودة BOM'
                  : 'أرشفة المعدة'}
              </DialogTitle>
            </DialogHeader>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-semibold text-slate-800">
                {archiveTarget?.label}
              </p>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                {archiveTarget?.kind === 'bom'
                  ? 'لن يُحذف إلا إصدار المسودة غير المستخدم في أي أمر تصنيع.'
                  : 'هل أنت متأكد من أرشفة هذه المعدة؟'}
              </p>
            </div>

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => setArchiveTarget(null)}
              >
                رجوع
              </Button>

              <Button
                variant="destructive"
                disabled={
                  deleteBom.isPending || deleteEquipment.isPending
                }
                onClick={() => {
                  if (!archiveTarget) return;

                  if (archiveTarget.kind === 'bom') {
                    deleteBom.mutate(archiveTarget.id);
                  } else {
                    deleteEquipment.mutate(archiveTarget.id);
                  }

                  setArchiveTarget(null);
                }}
              >
                {archiveTarget?.kind === 'bom'
                  ? 'تأكيد حذف المسودة'
                  : 'تأكيد الأرشفة'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}