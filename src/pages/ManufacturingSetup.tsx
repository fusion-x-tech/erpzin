import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Factory, Plus, Save, Settings2, X, ClipboardList, Wrench, Boxes } from 'lucide-react';
import { toast } from 'sonner';
import MainLayout from '@/components/layout/MainLayout';
import { useApp } from '@/contexts/AppContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import api from '@/lib/api';

type ApiError = { response?: { data?: { message?: string; errors?: Record<string, string[]> } } };
type UnitOption = { id: number; name: string; name_ar?: string; code: string };
type ProductColor = { id: number; color_id: number; color?: { id: number; name?: string; name_ar?: string } };
type ProductUnit = { id: number; unit?: { code?: string; name?: string; name_ar?: string }; colors?: ProductColor[] };
type Product = { id: number; name: string; sku?: string; product_type?: string; base_unit?: string | null; stock_unit?: string | null; package_unit?: string | null; conversion_factor?: number; dimensions?: { width?: number; height?: number; depth?: number; unit?: string }; units?: ProductUnit[] };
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
  specifications?: { width?: string | number; length?: string | number; thickness?: string | number; unit?: string; material_grade?: string; finish?: string };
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
  branch_id?: number | null;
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
type EquipmentForm = { code: string; name: string; status: string; hourly_rate: string; notes: string };
type ReportSummary = { scrap_quantity?: number; stop_events?: number; stop_minutes?: number; inspection_count?: number; rejected_inspections?: number; rework_inspections?: number };
type ManufacturingReports = {
  summary?: ReportSummary;
  scrap?: Array<{ id: number; order?: { order_number?: string }; product?: { name?: string }; quantity?: number; operation?: { name?: string }; reason?: string | null }>;
  stops?: Array<{ id: number; order?: { order_number?: string }; created_at?: string; reason?: string | null; duration_minutes?: number; still_stopped?: boolean }>;
  quality?: Array<{ id: number; order?: { order_number?: string }; operation?: { name?: string }; result: string; quantity?: number; reason?: string | null }>;
};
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
const emptyEquipment: EquipmentForm = { code: '', name: '', status: 'available', hourly_rate: '0', notes: '' };
const statusNames: Record<string, string> = { draft: 'مسودة', active: 'فعالة', obsolete: 'قديمة' };

function messageFrom(error: ApiError, fallback: string): string {
  return Object.values(error.response?.data?.errors || {}).flat()[0] || error.response?.data?.message || fallback;
}

function unitFamily(unit?: string | null): string | null {
  const code = unit?.trim().toLowerCase();
  if (!code) return null;
  if (['mm', 'millimeter', 'cm', 'm', 'meter'].includes(code)) return 'length';
  if (['mg', 'g', 'kg'].includes(code)) return 'mass';
  if (['ml', 'cc', 'l', 'liter', 'litre', 'm3'].includes(code)) return 'volume';
  if (['piece', 'pieces', 'pc', 'pcs', 'ea', 'unit', 'units'].includes(code)) return 'count';
  if (['cm2', 'm2'].includes(code)) return 'area';
  return null;
}

export default function ManufacturingSetup() {
  const queryClient = useQueryClient();
  const { currentBranch } = useApp();
  const [bomForm, setBomForm] = useState<BomForm>(emptyBom);
  const [equipmentForm, setEquipmentForm] = useState<EquipmentForm>(emptyEquipment);
  const [editingBomId, setEditingBomId] = useState<number | null>(null);
  const [editingEquipmentId, setEditingEquipmentId] = useState<number | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ kind: 'bom' | 'equipment'; id: number; label: string } | null>(null);

  const productsQuery = useQuery<Product[]>({
    queryKey: ['manufacturing-setup-products'],
    queryFn: async () => (await api.get('/manufacturing/v2/products', { params: { per_page: 250 } })).data.data,
  });
  const unitsQuery = useQuery<UnitOption[]>({
    queryKey: ['manufacturing-unit-options'],
    queryFn: async () => {
      const response = await api.post('/unit/index', { filters: {}, orderBy: 'id', orderByDirection: 'asc', perPage: 500, paginate: false });
      return response.data.data || [];
    },
  });
  const bomsQuery = useQuery<Bom[]>({
    queryKey: ['manufacturing-v2-boms'],
    queryFn: async () => (await api.get('/manufacturing/v2/boms', { params: { per_page: 200 } })).data.data,
  });
  const reportsQuery = useQuery<ManufacturingReports>({
    queryKey: ['manufacturing-v2-reports'],
    queryFn: async () => (await api.get('/manufacturing/v2/reports')).data.data,
  });
  const equipmentQuery = useQuery<Equipment[]>({
    queryKey: ['manufacturing-v2-equipment'],
    queryFn: async () => (await api.get('/manufacturing/v2/equipment', { params: { per_page: 500 } })).data.data,
  });
  const products = productsQuery.data ?? emptyProducts;
  const boms = bomsQuery.data ?? emptyBoms;
  const equipment = equipmentQuery.data ?? emptyEquipmentList;
  const outputProduct = products.find((product) => product.id === Number(bomForm.product_id));
  const finishedProductOptions = useMemo(() => products.filter((product) => ['good', 'finished', 'semi_finished'].includes(product.product_type || '')).map((product) => (
    <option key={product.id} value={product.id}>{product.name}{product.sku ? ` · ${product.sku}` : ''}</option>
  )), [products]);
  const componentProducts = useMemo(() => products.filter((product) => ['material', 'semi_finished'].includes(product.product_type || '')), [products]);
  const componentOptions = useMemo(() => componentProducts.map((product) => (
    <option key={product.id} value={product.id}>{product.name}{product.sku ? ` · ${product.sku}` : ''} · {product.product_type === 'material' ? 'خامة' : 'نصف مصنع'}</option>
  )), [componentProducts]);
  const unitName = (code?: string | null) => {
    if (!code) return 'وحدة غير محددة في المنتج';
    const known = unitsQuery.data?.find((unit) => unit.code === code);
    return known?.name_ar || known?.name || code;
  };

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['manufacturing-v2-boms'] });
    void queryClient.invalidateQueries({ queryKey: ['manufacturing-v2-equipment'] });
    void queryClient.invalidateQueries({ queryKey: ['manufacturing-v2-overview'] });
    void queryClient.invalidateQueries({ queryKey: ['manufacturing-v2-products'] });
  };

  const saveBom = useMutation({
    mutationFn: () => {
      const items = bomForm.items.map((item) => ({
        component_product_id: Number(item.component_product_id),
        quantity: Number(item.quantity),
        scrap_percent: Number(item.scrap_percent || 0),
        unit: item.unit || componentProducts.find((product) => product.id === Number(item.component_product_id))?.base_unit || componentProducts.find((product) => product.id === Number(item.component_product_id))?.stock_unit || null,
        child_bom_version_id: item.child_bom_version_id ? Number(item.child_bom_version_id) : null,
        output_product_unit_id: item.output_product_unit_id ? Number(item.output_product_unit_id) : null,
        output_color_id: item.output_color_id ? Number(item.output_color_id) : null,
        is_optional: item.is_optional,
      }));
      const common = {
        version: bomForm.version,
        status: bomForm.status,
        yield_quantity: Number(bomForm.yield_quantity),
        effective_from: bomForm.effective_from || null,
        effective_to: bomForm.effective_to || null,
        notes: bomForm.notes || null,
        items,
      };
      return editingBomId
        ? api.put(`/manufacturing/v2/boms/${editingBomId}`, common)
        : api.post('/manufacturing/v2/boms', {
          ...common,
          product_id: Number(bomForm.product_id),
          branch_id: currentBranch?.id ? Number(currentBranch.id) : null,
        });
    },
    onSuccess: () => {
      toast.success(editingBomId ? 'تم تحديث إصدار BOM' : 'تم إنشاء إصدار BOM');
      setBomForm(emptyBom);
      setEditingBomId(null);
      refresh();
    },
    onError: (error: ApiError) => toast.error(messageFrom(error, 'تعذر حفظ إصدار BOM')),
  });

  const deleteBom = useMutation({
    mutationFn: (id: number) => api.delete(`/manufacturing/v2/boms/${id}`),
    onSuccess: () => {
      toast.success('تم حذف إصدار BOM غير المستخدم');
      refresh();
    },
    onError: (error: ApiError) => toast.error(messageFrom(error, 'لا يمكن حذف هذا الإصدار')),
  });

  const saveEquipment = useMutation({
    mutationFn: () => {
      const payload = {
        ...equipmentForm,
        hourly_rate: Number(equipmentForm.hourly_rate),
        branch_id: currentBranch?.id ? Number(currentBranch.id) : null,
      };
      return editingEquipmentId
        ? api.put(`/manufacturing/v2/equipment/${editingEquipmentId}`, payload)
        : api.post('/manufacturing/v2/equipment', payload);
    },
    onSuccess: () => {
      toast.success(editingEquipmentId ? 'تم تحديث المعدة' : 'تم إضافة المعدة');
      setEquipmentForm(emptyEquipment);
      setEditingEquipmentId(null);
      refresh();
    },
    onError: (error: ApiError) => toast.error(messageFrom(error, 'تعذر حفظ المعدة')),
  });

  const deleteEquipment = useMutation({
    mutationFn: (id: number) => api.delete(`/manufacturing/v2/equipment/${id}`),
    onSuccess: () => {
      toast.success('تم أرشفة المعدة');
      refresh();
    },
    onError: (error: ApiError) => toast.error(messageFrom(error, 'تعذر أرشفة المعدة')),
  });

  const resetBom = () => {
    setBomForm(emptyBom);
    setEditingBomId(null);
  };
  const editDraft = (bom: Bom) => {
    setEditingBomId(bom.id);
    setBomForm({
      product_id: String(bom.product_id),
      version: bom.version,
      status: bom.status,
      yield_quantity: String(bom.yield_quantity || 1),
      effective_from: bom.effective_from || '',
      effective_to: bom.effective_to || '',
      notes: bom.notes || '',
      items: bom.items.length ? bom.items.map((item) => ({
        ...item,
        component_product_id: String(item.component_product_id),
        quantity: String(item.quantity),
        scrap_percent: String(item.scrap_percent || 0),
        unit: item.unit || '',
        child_bom_version_id: item.child_bom_version_id ? String(item.child_bom_version_id) : '',
        output_product_unit_id: item.output_product_unit_id ? String(item.output_product_unit_id) : '',
        output_color_id: item.output_color_id ? String(item.output_color_id) : '',
        is_optional: Boolean(item.is_optional),
        specifications: item.specifications || { unit: 'mm' },
      })) : [newBomItem()],
    });
  };
  const createRevision = (bom: Bom) => {
    const numericVersions = boms
      .filter((version) => version.product_id === bom.product_id)
      .map((version) => Number(version.version))
      .filter(Number.isFinite);
    const nextVersion = String(Math.max(0, ...numericVersions) + 1);
    setEditingBomId(null);
    setBomForm({
      product_id: String(bom.product_id),
      version: nextVersion,
      status: 'draft',
      yield_quantity: String(bom.yield_quantity || 1),
      effective_from: '',
      effective_to: '',
      notes: bom.notes || '',
      items: bom.items.map((item) => ({
        ...item,
        id: undefined,
        component_product_id: String(item.component_product_id),
        quantity: String(item.quantity),
        scrap_percent: String(item.scrap_percent || 0),
        unit: item.unit || '',
        child_bom_version_id: item.child_bom_version_id ? String(item.child_bom_version_id) : '',
        is_optional: Boolean(item.is_optional),
        specifications: item.specifications || { unit: 'mm' },
      })),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const bomFormValid = Boolean(
    bomForm.product_id
    && bomForm.version.trim()
    && Number(bomForm.yield_quantity) > 0
    && bomForm.items.length > 0
    && (!bomForm.effective_from || !bomForm.effective_to || bomForm.effective_to >= bomForm.effective_from)
    && bomForm.items.every((item) => item.component_product_id && Number.isFinite(Number(item.quantity)) && Number(item.quantity) > 0 && Number.isFinite(Number(item.scrap_percent || 0)) && Number(item.scrap_percent || 0) >= 0 && Number(item.scrap_percent || 0) <= 100),
  );
  const equipmentFormValid = Boolean(equipmentForm.code.trim() && equipmentForm.name.trim() && Number.isFinite(Number(equipmentForm.hourly_rate)) && Number(equipmentForm.hourly_rate) >= 0);

  return (
    <MainLayout activeItem="manufacturing">
      <div className="mx-auto max-w-[1600px] space-y-6 p-3 sm:p-5 lg:p-6" dir="rtl">
        <section className="rounded-2xl border border-violet-900/10 bg-gradient-to-l from-slate-950 via-[#172554] to-violet-800 p-5 text-white shadow-lg shadow-violet-950/10 sm:p-7">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-white/10 p-3"><Settings2 size={26} /></span>
            <div>
              <h1 className="text-2xl font-extrabold">إعدادات التصنيع</h1>
              <p className="text-violet-100">المخزون/المنتجات هو مصدر الخامات والوحدات والمقاسات والألوان؛ هنا تُحدد الكميات والهالك والمراحل فقط.</p>
            </div>
          </div>
        </section>

        <Card className="overflow-hidden border-slate-200/80 shadow-sm">
          <CardHeader className="border-b bg-gradient-to-l from-amber-50/70 to-background"><CardTitle className="flex items-center justify-between gap-3"><span className="flex items-center gap-2"><ClipboardList size={19} className="text-amber-700" />تقارير التصنيع: الهالك والتوقف والجودة</span><Button variant="outline" size="sm" onClick={() => void reportsQuery.refetch()}>تحديث التقارير</Button></CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {reportsQuery.isLoading ? <p>جارٍ تحميل التقارير...</p> : reportsQuery.isError ? <p className="text-destructive">تعذر تحميل تقارير التصنيع.</p> : <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {[["كمية الهالك", reportsQuery.data?.summary?.scrap_quantity ?? 0], ["أوامر التوقف", reportsQuery.data?.summary?.stop_events ?? 0], ["دقائق التوقف", reportsQuery.data?.summary?.stop_minutes ?? 0], ["الفحوص", reportsQuery.data?.summary?.inspection_count ?? 0], ["مرفوض", reportsQuery.data?.summary?.rejected_inspections ?? 0], ["إعادة تشغيل", reportsQuery.data?.summary?.rework_inspections ?? 0]].map(([label, value]) => <div key={String(label)} className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold">{value}</p></div>)}
              </div>
              <div className="grid gap-4 lg:grid-cols-3">
                <div className="space-y-2"><h3 className="font-semibold">أحدث الهالك</h3>{reportsQuery.data?.scrap?.slice(0, 8).map((row) => <div key={row.id} className="rounded border p-2 text-sm"><b>{row.order?.order_number}</b> · {row.product?.name} · {row.quantity}<p className="text-xs text-muted-foreground">{row.operation?.name || 'بدون مرحلة'} · {row.reason || 'بدون سبب'}</p></div>)}{!reportsQuery.data?.scrap?.length && <p className="text-xs text-muted-foreground">لا توجد سجلات هالك بعد.</p>}</div>
                <div className="space-y-2"><h3 className="font-semibold">أحدث التوقفات</h3>{reportsQuery.data?.stops?.slice(0, 8).map((row) => <div key={row.id} className="rounded border p-2 text-sm"><b>{row.order?.order_number}</b> · {row.created_at}<p className="text-xs text-muted-foreground">{row.reason || 'بدون سبب مسجل'} · {row.duration_minutes} دقيقة{row.still_stopped ? ' (ما زال متوقفًا)' : ''}</p></div>)}{!reportsQuery.data?.stops?.length && <p className="text-xs text-muted-foreground">لا توجد توقفات مسجلة.</p>}</div>
                <div className="space-y-2"><h3 className="font-semibold">أحدث فحوص الجودة</h3>{reportsQuery.data?.quality?.slice(0, 8).map((row) => <div key={row.id} className="rounded border p-2 text-sm"><b>{row.order?.order_number}</b> · {row.operation?.name || 'فحص نهائي'} · {({ pass: 'مقبول', reject: 'مرفوض', rework: 'إعادة تشغيل' } as Record<string, string>)[row.result] || row.result} · {row.quantity}<p className="text-xs text-muted-foreground">{row.reason || '—'}</p></div>)}{!reportsQuery.data?.quality?.length && <p className="text-xs text-muted-foreground">لا توجد فحوص مسجلة.</p>}</div>
              </div>
            </>}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-slate-200/80 shadow-sm">
          <CardHeader className="border-b bg-gradient-to-l from-violet-50/70 to-background">
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2"><Boxes size={19} className="text-violet-700" />قائمة المواد وإصدارات BOM</span>
              {editingBomId && <Button variant="ghost" size="sm" onClick={resetBom}><X size={15} /> إلغاء التعديل</Button>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={bomForm.product_id} disabled={Boolean(editingBomId)} onChange={(event) => setBomForm({ ...bomForm, product_id: event.target.value, items: bomForm.items.map((item) => ({ ...item, output_product_unit_id: '', output_color_id: '' })) })}>
                <option value="">المنتج النهائي *</option>{finishedProductOptions}
                </select>
                <p className="mt-1 text-xs text-muted-foreground">المنتج الذي ستنتجه هذه الوصفة ويتحقق على المخزون.</p>
              </div>
              <div>
                <Input placeholder="رقم الإصدار * (مثال: 1)" value={bomForm.version} onChange={(event) => setBomForm({ ...bomForm, version: event.target.value })} />
                <p className="mt-1 text-xs text-muted-foreground">رقم مستقل لكل نسخة من الوصفة؛ الإصدار الجديد لا يستبدل القديم.</p>
              </div>
              <div>
                <select className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={bomForm.status} onChange={(event) => setBomForm({ ...bomForm, status: event.target.value })}>
                  <option value="draft">مسودة</option><option value="active">فعال</option><option value="obsolete">قديم</option>
                </select>
                <p className="mt-1 text-xs text-muted-foreground">مسودة للمراجعة، فعال للاستخدام، وقديم للإغلاق دون الحذف.</p>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-4">
              <div><Input type="number" min="0.000001" step="0.001" placeholder="كمية الناتج لكل إصدار" value={bomForm.yield_quantity} onChange={(event) => setBomForm({ ...bomForm, yield_quantity: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">عدد وحدات المنتج النهائي الناتجة عند استهلاك كميات المكونات الموضحة.</p></div>
              <div><Input type="date" value={bomForm.effective_from} onChange={(event) => setBomForm({ ...bomForm, effective_from: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">تاريخ بدء اعتماد هذه الوصفة في أوامر التصنيع.</p></div>
              <div><Input type="date" value={bomForm.effective_to} onChange={(event) => setBomForm({ ...bomForm, effective_to: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">تاريخ إيقاف الاعتماد اختياري؛ اتركه فارغًا إذا كانت الوصفة مستمرة.</p></div>
              <div><Input placeholder="ملاحظات الإصدار" value={bomForm.notes} onChange={(event) => setBomForm({ ...bomForm, notes: event.target.value })} /><p className="mt-1 text-xs text-muted-foreground">تعليمات عامة أو سبب إنشاء هذا الإصدار؛ لا تؤثر في الحسابات.</p></div>
            </div>

            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <p className="font-semibold">المكونات والهالك والوحدات</p>
                <Button type="button" size="sm" variant="outline" onClick={() => setBomForm({ ...bomForm, items: [...bomForm.items, newBomItem()] })}><Plus size={14} /> إضافة مكون</Button>
              </div>
              {bomForm.items.map((item, index) => {
                const componentId = Number(item.component_product_id);
                const childVersions = boms.filter((candidate) => candidate.product_id === componentId && candidate.status !== 'obsolete');
                const component = componentProducts.find((product) => product.id === componentId);
                const componentUnits = [...new Set([component?.base_unit, component?.stock_unit, component?.package_unit].filter((unit): unit is string => Boolean(unit)
                  && (unit === component?.base_unit || unit === component?.stock_unit
                    || Boolean(unitFamily(unit) && unitFamily(unit) === unitFamily(component?.stock_unit || component?.base_unit))
                    || Boolean(component?.conversion_factor && unit === component?.base_unit))))];
                const outputUnit = outputProduct?.units?.find((unit) => unit.id === Number(item.output_product_unit_id));
                const outputColors = outputUnit?.colors || [];
                return (
                  <div key={index} className="grid gap-2 rounded-md bg-muted/30 p-2 md:grid-cols-[1.4fr_0.7fr_0.6fr_0.6fr_1.2fr_auto]">
                    <div>
                      <select className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={item.component_product_id} onChange={(event) => setBomForm({
                        ...bomForm,
                        items: bomForm.items.map((row, rowIndex) => rowIndex === index
                          ? { ...row, component_product_id: event.target.value, child_bom_version_id: '', unit: componentProducts.find((product) => product.id === Number(event.target.value))?.base_unit || componentProducts.find((product) => product.id === Number(event.target.value))?.stock_unit || '' }
                          : row),
                      })}>
                        <option value="">خامة / نصف مصنع من المنتجات *</option>{componentOptions}
                      </select>
                      <p className="mt-1 text-[11px] text-muted-foreground">المادة الخام أو المنتج النصف مصنع الذي يُستهلك في صناعة المنتج النهائي.</p>
                    </div>
                    <div><Input type="number" min="0.000001" step="0.001" placeholder="الكمية *" value={item.quantity} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row) })} /><p className="mt-1 text-[11px] text-muted-foreground">الكمية المطلوبة للوحدة المحددة لإنتاج الناتج بالمواصفات المختارة.</p></div>
                    <div><Input type="number" min="0" max="100" step="0.01" placeholder="هالك %" value={item.scrap_percent} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, scrap_percent: event.target.value } : row) })} /><p className="mt-1 text-[11px] text-muted-foreground">نسبة زيادة الكمية المتوقعة كفاقد أو قص أو هالك أثناء التصنيع.</p></div>
                    <div><select className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={item.unit || component?.base_unit || component?.stock_unit || ''} disabled={!componentUnits.length} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, unit: event.target.value } : row) })}>
                      {componentUnits.map((unit) => <option key={unit} value={unit}>{unitName(unit)}</option>)}
                      {!componentUnits.length && <option value="">وحدة غير محددة</option>}
                    </select><p className="mt-1 text-[11px] text-muted-foreground">الوحدة المستخدمة في حساب واستهلاك هذا المكون.</p></div>
                    {(() => {
                      const dimensions = component?.dimensions;
                      const colors = [...new Set((component?.units || []).flatMap((unit) => unit.colors || []).map((entry) => entry.color?.name_ar || entry.color?.name).filter(Boolean))];
                      return <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-md bg-muted/40 p-2 text-xs text-muted-foreground md:col-span-6">
                        <span>المقاسات من بطاقة المنتج: {dimensions ? `${dimensions.width ?? '—'} × ${dimensions.height ?? '—'} × ${dimensions.depth ?? '—'} ${dimensions.unit || ''}` : 'غير مسجلة'}</span>
                        <span>الألوان من بطاقة المنتج: {colors.length ? colors.join('، ') : 'غير محددة'}</span>
                        <span>وحدة المخزون: {unitName(component?.stock_unit)}</span>
                        <div className="grid w-full gap-2 sm:grid-cols-2">
                          <div>
                            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground" value={item.output_product_unit_id || 'all'} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, output_product_unit_id: event.target.value === 'all' ? '' : event.target.value, output_color_id: '' } : row) })}>
                              <option value="all">ينطبق على كل المقاسات والألوان</option>
                              {(outputProduct?.units || []).map((unit) => <option key={unit.id} value={unit.id}>{unit.unit?.name_ar || unit.unit?.name || unit.unit?.code || `خيار #${unit.id}`}</option>)}
                            </select>
                            <p className="mt-1 text-[11px] text-muted-foreground">حدد مقاسًا فقط إذا كان المكون لا ينطبق على كل مقاسات المنتج النهائي.</p>
                          </div>
                          {outputUnit && outputColors.length > 0 && <div>
                            <select className="h-9 w-full rounded-md border bg-background px-2 text-sm text-foreground" value={item.output_color_id || 'all'} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, output_color_id: event.target.value === 'all' ? '' : event.target.value } : row) })}>
                              <option value="all">كل الألوان لهذا المقاس</option>
                              {outputColors.map((entry) => <option key={entry.color_id} value={entry.color_id}>{entry.color?.name_ar || entry.color?.name || `لون #${entry.color_id}`}</option>)}
                            </select>
                            <p className="mt-1 text-[11px] text-muted-foreground">حدد لونًا محددًا إذا كان هذا المكون لا ينطبق على كل ألوان المقاس.</p>
                          </div>}
                        </div>
                      </div>;
                    })()}
                    <div>
                      <select className="h-10 w-full rounded-md border bg-background px-2 text-sm" value={item.child_bom_version_id || 'none'} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, child_bom_version_id: event.target.value === 'none' ? '' : event.target.value } : row) })}>
                        <option value="none">بدون BOM فرعي</option>{childVersions.map((child) => <option key={child.id} value={child.id}>{child.product?.name || 'نصف مصنع'} · {child.version}</option>)}
                      </select>
                      <p className="mt-1 text-[11px] text-muted-foreground">اربط إصدار BOM خاصًا إذا كان هذا المكون نصف مصنع له وصفة تصنيعية مستقلة.</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" disabled={bomForm.items.length <= 1} onClick={() => setBomForm({ ...bomForm, items: bomForm.items.filter((_, rowIndex) => rowIndex !== index) })}><X size={15} /></Button>
                    <label className="flex items-center gap-2 text-xs md:col-span-6">
                      <input type="checkbox" checked={item.is_optional} onChange={(event) => setBomForm({ ...bomForm, items: bomForm.items.map((row, rowIndex) => rowIndex === index ? { ...row, is_optional: event.target.checked } : row) })} />
                      مكون اختياري
                      <span className="text-muted-foreground">— يمكن تنفيذ الأمر بدون هذا المكون؛ لن يتم تحميله كمتطلب إلزامي.</span>
                    </label>
                  </div>
                );
              })}
            </div>
            <Button disabled={!bomFormValid || saveBom.isPending} onClick={() => saveBom.mutate()}><Save size={16} /> {editingBomId ? 'حفظ الإصدار' : 'إنشاء إصدار BOM'}</Button>

            <div className="space-y-2 border-t pt-4">
              {bomsQuery.isLoading ? <p>جارٍ تحميل الإصدارات...</p> : bomsQuery.isError ? <p className="text-destructive">تعذر تحميل إصدارات BOM.</p> : boms.length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">لا توجد إصدارات BOM بعد. أضف إصدارًا بعد استكمال بيانات المنتج والمكونات.</p> : boms.map((bom) => (
                <div key={bom.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background p-3 transition-colors hover:bg-muted/20">
                  <div>
                    <p className="font-semibold">{bom.product?.name || `منتج #${bom.product_id}`} · الإصدار {bom.version}</p>
                    <p className="text-xs text-muted-foreground">الناتج {bom.yield_quantity} · المكونات {bom.items?.length || 0}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={bom.status === 'active' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : bom.status === 'draft' ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-slate-50 text-slate-600'}>{statusNames[bom.status] || bom.status}</Badge>
                    {bom.status === 'draft' && <Button variant="ghost" size="icon" onClick={() => editDraft(bom)} title="تعديل المسودة" aria-label="تعديل المسودة"><Settings2 size={15} /></Button>}
                    <Button variant="outline" size="sm" onClick={() => createRevision(bom)}><Plus size={14} /> إصدار جديد</Button>
                    {bom.status === 'draft' && <Button variant="ghost" size="icon" disabled={deleteBom.isPending} onClick={() => setArchiveTarget({ kind: 'bom', id: bom.id, label: `${bom.product?.name || `منتج #${bom.product_id}`} · الإصدار ${bom.version}` })} title="حذف المسودة"><Archive size={15} /></Button>}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-slate-200/80 shadow-sm">
          <CardHeader className="border-b bg-gradient-to-l from-sky-50/70 to-background"><CardTitle className="flex items-center justify-between"><span className="flex items-center gap-2"><Wrench size={19} className="text-sky-700" /> معدات التصنيع</span>{editingEquipmentId && <Button variant="ghost" size="sm" onClick={() => { setEditingEquipmentId(null); setEquipmentForm(emptyEquipment); }}><X size={15} /> إلغاء</Button>}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              <Input placeholder="الكود *" value={equipmentForm.code} disabled={Boolean(editingEquipmentId)} onChange={(event) => setEquipmentForm({ ...equipmentForm, code: event.target.value })} />
              <Input placeholder="اسم المعدة *" value={equipmentForm.name} onChange={(event) => setEquipmentForm({ ...equipmentForm, name: event.target.value })} />
              <Input type="number" min="0" step="0.01" placeholder="تكلفة الساعة" value={equipmentForm.hourly_rate} onChange={(event) => setEquipmentForm({ ...equipmentForm, hourly_rate: event.target.value })} />
              <select className="h-10 rounded-md border bg-background px-3 text-sm" value={equipmentForm.status} onChange={(event) => setEquipmentForm({ ...equipmentForm, status: event.target.value })}>
                <option value="available">متاحة</option><option value="maintenance">صيانة</option><option value="inactive">متوقفة</option>
              </select>
              <Button disabled={!equipmentFormValid || saveEquipment.isPending} onClick={() => saveEquipment.mutate()}><Save size={15} /> {editingEquipmentId ? 'حفظ' : 'إضافة معدة'}</Button>
            </div>
            <Input placeholder="ملاحظات" value={equipmentForm.notes} onChange={(event) => setEquipmentForm({ ...equipmentForm, notes: event.target.value })} />
            {equipmentQuery.isLoading ? <p>جارٍ تحميل المعدات...</p> : equipmentQuery.isError ? <p className="text-destructive">تعذر تحميل المعدات.</p> : equipment.length === 0 ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">لا توجد معدات مسجلة حاليًا.</p> : equipment.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background p-3 transition-colors hover:bg-muted/20">
                <div><p className="font-semibold">{item.code} · {item.name}</p><p className="text-xs text-muted-foreground">تكلفة الساعة {Number(item.hourly_rate || 0).toLocaleString()} · الحالة {{ available: 'متاحة', maintenance: 'صيانة', inactive: 'متوقفة' }[item.status] || item.status}</p></div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => {
                    setEditingEquipmentId(item.id);
                    setEquipmentForm({ code: item.code, name: item.name, status: item.status, hourly_rate: String(item.hourly_rate || 0), notes: item.notes || '' });
                  }}>تعديل</Button>
                  <Button size="sm" variant="ghost" disabled={deleteEquipment.isPending} onClick={() => setArchiveTarget({ kind: 'equipment', id: item.id, label: `${item.code} · ${item.name}` })}>أرشفة</Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Dialog open={Boolean(archiveTarget)} onOpenChange={(open) => { if (!open) setArchiveTarget(null); }}>
          <DialogContent dir="rtl" className="max-w-md">
            <DialogHeader><DialogTitle>{archiveTarget?.kind === 'bom' ? 'حذف مسودة BOM' : 'أرشفة المعدة'}</DialogTitle></DialogHeader>
            <p className="text-sm text-muted-foreground">{archiveTarget?.label} — {archiveTarget?.kind === 'bom' ? 'لن يُحذف إلا الإصدار المسودة وفق تحقق النظام.' : 'تأكيد أرشفة هذه المعدة؟'}</p>
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setArchiveTarget(null)}>رجوع</Button>
              <Button variant="destructive" disabled={deleteBom.isPending || deleteEquipment.isPending} onClick={() => {
                if (!archiveTarget) return;
                if (archiveTarget.kind === 'bom') deleteBom.mutate(archiveTarget.id);
                else deleteEquipment.mutate(archiveTarget.id);
                setArchiveTarget(null);
              }}>{archiveTarget?.kind === 'bom' ? 'حذف المسودة' : 'تأكيد الأرشفة'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
