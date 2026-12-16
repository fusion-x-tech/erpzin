import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
  Check,
  CheckCircle2,
  ClipboardList,
  Factory,
  Lightbulb,
  PackageCheck,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import MainLayout from '@/components/layout/MainLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import api from '@/lib/api';

import {
  type ApiError,
  type Bom,
  type Product,
  type ProductUnit,
  FINISHED_TYPES,
  clearStableIdempotencyKey,
  errorMessage,
  formatQty,
  getStableIdempotencyKey,
  isBomEffective,
  isFinalClientError,
  logicalActionFingerprint,
  nextStepHint,
  remainingToIssue,
  returnableQuantity,
  statusLabels,
  statusTone,
  stepIndex,
  unwrapList,
  workflowSteps,
} from './manufacturingShared';

/* -------------------------------------------------------------------------- */
/*                                    Types                                   */
/* -------------------------------------------------------------------------- */

type Warehouse = {
  id: number;
  name: string;
  branch_id?: number;
};

type Material = {
  id: number;
  product_id: number;
  required_quantity: number;
  reserved_quantity: number;
  issued_quantity: number;
  returned_quantity: number;
  scrapped_quantity: number;
  product?: Product;
};

type Inspection = {
  id: number;
  result: string;
  quantity: number;
  reason?: string;
  created_at: string;
};

type StatusChange = {
  id: number;
  from_status?: string | null;
  to_status: string;
  reason?: string | null;
  created_at: string;
};

type Operation = {
  id: number;
  name: string;
  sequence: number;
  status: string;
  planned_minutes: number;
  actual_minutes?: number | null;
};

type EquipmentOption = {
  id: number;
  code: string;
  name: string;
  status: string;
  branch_id?: number | null;
};

type OperationDraft = {
  name: string;
  equipment_id: string;
  planned_minutes: string;
};

type ManufacturingOrder = {
  id: number;
  order_number: string;
  status: string;
  planned_quantity: number;
  produced_quantity: number;
  reserved_quantity: number;
  actual_cost: number;
  product?: Product;
  product_unit?: ProductUnit;
  color?: {
    id: number;
    name?: string;
    name_ar?: string;
  };
  materials?: Material[];
  operations?: Operation[];
  quality_inspections?: Inspection[];
  status_history?: StatusChange[];
  costs?: Array<{
    id: number;
    cost_type: string;
    amount: number;
    notes?: string;
  }>;
};

type AvailabilityItem = {
  product_id: number;
  product_name: string;
  unit?: string | null;
  required: number;
  on_hand: number;
  available: number;
  shortage: number;
};

type RequirementPreview = {
  bom_item_id: number;
  product_id: number;
  required_quantity: number;
  unit_cost: number;
};

type ActionInput = {
  orderId: number;
  action: string;
  payload?: Record<string, unknown>;
};

type Confirmation = {
  kind: 'cancel' | 'pause' | 'scrap';
  orderId: number;
  materialId?: number;
};

const emptyProducts: Product[] = [];
const emptyBoms: Bom[] = [];
const emptyOrders: ManufacturingOrder[] = [];

const emptyForm = {
  product_id: '',
  bom_version_id: '',
  product_unit_id: '',
  color_id: '',
  warehouse_id: '',
  planned_quantity: '',
  planned_at: '',
  notes: '',
  operations: [] as OperationDraft[],
};

const costLabels: Record<string, string> = {
  material: 'خامات مصروفة',
  material_return: 'خامات مرتجعة',
  machine: 'تشغيل المعدات',
  labor: 'عمالة',
  service: 'خدمات',
  service_return: 'خدمات ملغاة',
  scrap: 'هالك (ضمن تكلفة الخامات)',
};

const operationLabels: Record<string, string> = {
  pending: 'بالانتظار',
  in_progress: 'قيد التشغيل',
  completed: 'مكتملة',
  skipped: 'متخطاة',
};

const adjustableStatuses = ['reserved', 'in_progress', 'paused', 'quality_hold'];

const resultLabels: Record<string, string> = {
  pass: 'مقبول',
  reject: 'مرفوض',
  rework: 'إعادة تشغيل',
};

const activeStatuses = [
  'planned',
  'reserved',
  'in_progress',
  'paused',
  'quality_hold',
];

const completedStatuses = ['completed', 'closed'];

/* -------------------------------------------------------------------------- */
/*                              Reusable Components                           */
/* -------------------------------------------------------------------------- */

function SectionTitle({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 border-b pb-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
        {icon}
      </span>
      <h3 className="font-bold text-slate-800">{children}</h3>
    </div>
  );
}

function Metric({
  label,
  value,
  description,
}: {
  label: string;
  value: React.ReactNode;
  description?: string;
}) {
  return (
    <div className="rounded-xl border bg-white p-4 shadow-sm">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-slate-900">{value}</p>
      {description && (
        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}

function StepBar({ status }: { status: string }) {
  const current = stepIndex(status);

  if (current < 0) {
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
        هذا الأمر ملغي.
      </div>
    );
  }

  return (
    <ol className="flex flex-wrap items-center gap-3">
      {workflowSteps.map((step, index) => {
        const done = index < current;
        const active = index === current;

        return (
          <li key={step.key} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold ${done
                ? 'border-emerald-500 bg-emerald-500 text-white'
                : active
                  ? 'border-violet-600 bg-violet-600 text-white'
                  : 'border-slate-300 bg-white text-slate-400'
                }`}
            >
              {done ? <Check size={14} /> : index + 1}
            </span>

            <span
              className={`text-xs ${active
                ? 'font-bold text-violet-800'
                : done
                  ? 'text-emerald-700'
                  : 'text-muted-foreground'
                }`}
            >
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/* -------------------------------------------------------------------------- */
/*                                  Main Page                                 */
/* -------------------------------------------------------------------------- */
export default function Manufacturing() {
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [form, setForm] = useState(emptyForm);

  const [materialQuantity, setMaterialQuantity] = useState<
    Record<number, string>
  >({});

  const [receiptQuantity, setReceiptQuantity] = useState('');

  const [qualityForm, setQualityForm] = useState({
    result: 'pass',
    quantity: '',
    reason: '',
  });

  const [confirmation, setConfirmation] =
    useState<Confirmation | null>(null);

  const [confirmationReason, setConfirmationReason] = useState('');

  const [operationMinutes, setOperationMinutes] = useState<
    Record<number, string>
  >({});

  /* ---------------------------------------------------------------------- */
  /*                                  Queries                               */
  /* ---------------------------------------------------------------------- */

  const overviewQuery = useQuery({
    queryKey: ['manufacturing-v2-overview'],
    queryFn: async () => {
      const response = await api.get('/manufacturing/v2/overview');
      return response.data.data;
    },
  });

  const ordersQuery = useQuery<ManufacturingOrder[]>({
    queryKey: ['manufacturing-v2-orders'],
    queryFn: async () => {
      const response = await api.get('/manufacturing/v2/orders');
      return unwrapList<ManufacturingOrder>(response.data);
    },
  });

  const orderQuery = useQuery<ManufacturingOrder>({
    queryKey: ['manufacturing-v2-order', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const response = await api.get(
        `/manufacturing/v2/orders/${selectedId}`,
      );
      return response.data;
    },
  });

  const availabilityQuery = useQuery<{
    available: boolean;
    items: AvailabilityItem[];
  }>({
    queryKey: ['manufacturing-v2-availability', selectedId],
    enabled: Boolean(selectedId),
    queryFn: async () => {
      const response = await api.get(
        `/manufacturing/v2/orders/${selectedId}/availability`,
      );
      return response.data;
    },
  });
  const productsQuery = useQuery<Product[]>({
    queryKey: ['manufacturing-v2-products'],
    enabled: showCreate,
    staleTime: 60_000,
    queryFn: async () => {
      const response = await api.get('/manufacturing/v2/products', {
        params: {
          per_page: 500,
          types: 'good,finished,semi_finished,material',
        },
      });

      return unwrapList<Product>(response.data);
    },
  });

  const equipmentQuery = useQuery<EquipmentOption[]>({
    queryKey: ['manufacturing-v2-equipment'],
    enabled: showCreate,
    queryFn: async () => {
      const response = await api.get('/manufacturing/v2/equipment', {
        params: { per_page: 500 },
      });

      return unwrapList<EquipmentOption>(response.data);
    },
  });

  const bomsQuery = useQuery<Bom[]>({
    queryKey: ['manufacturing-v2-boms', form.product_id],
    enabled: showCreate && Boolean(form.product_id),
    queryFn: async () => {
      const response = await api.get('/manufacturing/v2/boms', {
        params: {
          per_page: 100,
          status: 'active',
          product_id: Number(form.product_id),
        },
      });

      return unwrapList<Bom>(response.data);
    },
  });

  const warehousesQuery = useQuery<Warehouse[]>({
    queryKey: ['manufacturing-v2-warehouses'],
    queryFn: async () => {
      const response = await api.post('/warehouse/index', {
        paginate: false,
        perPage: 500,
      });

      return response.data.data || [];
    },
  });

  const requirementPreviewQuery = useQuery<RequirementPreview[]>({
    queryKey: [
      'manufacturing-order-preview',
      form.product_id,
      form.bom_version_id,
      form.planned_quantity,
      form.product_unit_id,
      form.color_id,
    ],
    enabled:
      showCreate &&
      Boolean(
        form.product_id &&
        form.bom_version_id &&
        Number(form.planned_quantity) > 0,
      ),
    queryFn: async () => {
      const response = await api.post('/manufacturing/v2/orders/preview', {
        product_id: Number(form.product_id),
        bom_version_id: Number(form.bom_version_id),
        planned_quantity: Number(form.planned_quantity),
        product_unit_id: form.product_unit_id
          ? Number(form.product_unit_id)
          : null,
        color_id: form.color_id ? Number(form.color_id) : null,
      });

      return response.data.data;
    },
  });

  /* ---------------------------------------------------------------------- */
  /*                              Derived Data                              */
  /* ---------------------------------------------------------------------- */

  const orders = ordersQuery.data ?? emptyOrders;
  const products = productsQuery.data ?? emptyProducts;
  const warehouses = warehousesQuery.data ?? [];

  const finishedProducts = useMemo(() => {
    return products.filter((product) => {
      const productType = String(
        product.product_type || '',
      ).toLowerCase().trim();

      return FINISHED_TYPES.includes(productType);
    });
  }, [products]);
  const selectedProduct = products.find(
    (product) => product.id === Number(form.product_id),
  );

  const selectedProductUnit = selectedProduct?.units?.find(
    (unit) => unit.id === Number(form.product_unit_id),
  );

  const variantReady =
    !selectedProduct?.units?.length ||
    Boolean(
      form.product_unit_id &&
      (!selectedProductUnit?.colors?.length || form.color_id),
    );

  const selectedWarehouse = warehouses.find(
    (warehouse) => warehouse.id === Number(form.warehouse_id),
  );

  const sameBranch = (branchId?: number | null) =>
    !branchId || !selectedWarehouse || branchId === selectedWarehouse.branch_id;

  const activeBoms = (bomsQuery.data ?? emptyBoms).filter(
    (bom) =>
      isBomEffective(bom, form.planned_at || undefined) &&
      sameBranch(bom.branch_id),
  );

  const availableEquipment = (equipmentQuery.data ?? []).filter(
    (item) => item.status === 'available' && sameBranch(item.branch_id),
  );

  const patchOperation = (index: number, patch: Partial<OperationDraft>) =>
    setForm((current) => ({
      ...current,
      operations: current.operations.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    }));

  const filteredOrders = useMemo(() => {
    const search = orderSearch.trim().toLocaleLowerCase();

    return orders.filter((item) => {
      const statusMatches =
        statusFilter === 'all' ||
        (statusFilter === 'active' && activeStatuses.includes(item.status)) ||
        (statusFilter === 'completed' &&
          completedStatuses.includes(item.status)) ||
        item.status === statusFilter;

      const searchable = [
        item.order_number,
        item.product?.name,
        item.product?.sku,
        item.color?.name,
        item.color?.name_ar,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase();

      return statusMatches && (!search || searchable.includes(search));
    });
  }, [orders, orderSearch, statusFilter]);

  const order = orderQuery.data;

  const inspections = [...(order?.quality_inspections ?? [])].sort(
    (a, b) => a.id - b.id,
  );
  const latestInspection = inspections.at(-1);

  const passedQuantity = inspections
    .filter((item) => item.result === 'pass')
    .reduce((sum, item) => sum + Number(item.quantity || 0), 0);

  const planned = Number(order?.planned_quantity || 0);
  const produced = Number(order?.produced_quantity || 0);

  const round = (value: number) => Number(Math.max(0, value).toFixed(6));

  const remainingProduction = round(planned - produced);
  const acceptedQuantity = round(passedQuantity - produced);

  const inspectable =
    qualityForm.result === 'pass'
      ? round(planned - passedQuantity)
      : remainingProduction;

  const inspectionQuantity = Number(qualityForm.quantity || inspectable);

  const operations = [...(order?.operations ?? [])].sort(
    (a, b) => a.sequence - b.sequence,
  );

  const pendingOperations = operations.some(
    (item) => !['completed', 'skipped'].includes(item.status),
  );

  const overview = overviewQuery.data?.kpis;

  /* ---------------------------------------------------------------------- */
  /*                                Refresh                                 */
  /* ---------------------------------------------------------------------- */

  const refresh = (orderId?: number) => {
    void queryClient.invalidateQueries({
      queryKey: ['manufacturing-v2-orders'],
    });

    void queryClient.invalidateQueries({
      queryKey: ['manufacturing-v2-overview'],
    });

    void queryClient.invalidateQueries({
      queryKey: ['manufacturing-v2-reports'],
    });

    void queryClient.invalidateQueries({
      queryKey: ['manufacturing-v2-products'],
    });

    if (orderId) {
      void queryClient.invalidateQueries({
        queryKey: ['manufacturing-v2-order', orderId],
      });

      void queryClient.invalidateQueries({
        queryKey: ['manufacturing-v2-availability', orderId],
      });
    }
  };

  /* ---------------------------------------------------------------------- */
  /*                              Create Order                              */
  /* ---------------------------------------------------------------------- */

  const createMutation = useMutation({
    mutationFn: async (input: {
      idempotencyKey: string;
      fingerprint: string;
    }) => {
      const response = await api.post(
        '/manufacturing/v2/orders',
        {
          product_id: Number(form.product_id),
          bom_version_id: Number(form.bom_version_id),
          warehouse_id: Number(form.warehouse_id),
          planned_quantity: Number(form.planned_quantity),
          product_unit_id: form.product_unit_id
            ? Number(form.product_unit_id)
            : null,
          color_id: form.color_id ? Number(form.color_id) : null,
          planned_at: form.planned_at || null,
          notes: form.notes || null,
          operations: form.operations
            .filter((item) => item.name.trim())
            .map((item, index) => ({
              name: item.name.trim(),
              sequence: index + 1,
              equipment_id: item.equipment_id ? Number(item.equipment_id) : null,
              planned_minutes: Number(item.planned_minutes || 0),
            })),
        },
        {
          headers: {
            'Idempotency-Key': input.idempotencyKey,
          },
        },
      );

      return response;
    },

    onSuccess: (_response, variables) => {
      clearStableIdempotencyKey(variables.fingerprint);

      toast.success('تم إنشاء أمر الإنتاج بنجاح');

      setForm(emptyForm);
      setShowCreate(false);

      refresh();
    },

    onError: (error: ApiError, variables) => {
      if (isFinalClientError(error)) {
        clearStableIdempotencyKey(variables.fingerprint);
      }

      toast.error(
        errorMessage(error, 'تعذر إنشاء أمر الإنتاج'),
      );
    },
  });

  const submitCreate = () => {
    const fingerprint = logicalActionFingerprint({
      orderId: 0,
      action: 'create_order',
      payload: form,
    });

    createMutation.mutate({
      fingerprint,
      idempotencyKey: getStableIdempotencyKey(
        fingerprint,
        'create_order',
        0,
      ),
    });
  };

  const createOrderDisabled =
    createMutation.isPending ||
    !form.product_id ||
    !form.bom_version_id ||
    !form.warehouse_id ||
    !variantReady ||
    !Number.isFinite(Number(form.planned_quantity)) ||
    Number(form.planned_quantity) <= 0;

  /* ---------------------------------------------------------------------- */
  /*                              Order Actions                             */
  /* ---------------------------------------------------------------------- */

  const actionMutation = useMutation({
    mutationFn: async (
      input: ActionInput & {
        idempotencyKey: string;
        fingerprint: string;
      },
    ) => {
      return api.post(
        `/manufacturing/v2/orders/${input.orderId}/${input.action}`,
        {
          ...input.payload,
          idempotency_key: input.idempotencyKey,
        },
      );
    },

    onSuccess: (_response, variables) => {
      clearStableIdempotencyKey(variables.fingerprint);

      toast.success('تم تنفيذ العملية بنجاح');

      if (variables.action === 'receive') {
        setReceiptQuantity('');
      }

      if (variables.action === 'quality') {
        setQualityForm({
          result: 'pass',
          quantity: '',
          reason: '',
        });
      }

      if (
        variables.action === 'return' ||
        variables.action === 'scrap'
      ) {
        setMaterialQuantity({});
      }

      refresh(variables.orderId);
    },

    onError: (error: ApiError, variables) => {
      if (isFinalClientError(error)) {
        clearStableIdempotencyKey(variables.fingerprint);
      }

      toast.error(
        errorMessage(error, 'تعذر تنفيذ العملية'),
      );
    },
  });

  const runAction = (input: ActionInput) => {
    const fingerprint = logicalActionFingerprint(input);

    actionMutation.mutate({
      ...input,
      fingerprint,
      idempotencyKey: getStableIdempotencyKey(
        fingerprint,
        input.action,
        input.orderId,
      ),
    });
  };

  const isBusy = actionMutation.isPending;

  /* ---------------------------------------------------------------------- */
  /*                           Material Operations                          */
  /* ---------------------------------------------------------------------- */

  const submitMaterialAction = (
    action: 'return' | 'scrap',
    material: Material,
  ) => {
    if (!selectedId) return;

    const quantity = Number(materialQuantity[material.id] || 0);
    const maximum = returnableQuantity(material);

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > maximum
    ) {
      toast.error(
        maximum > 0
          ? `أدخل كمية صحيحة بين 0 و ${maximum}`
          : 'لا توجد كمية متاحة لهذه العملية',
      );
      return;
    }

    if (action === 'scrap') {
      setConfirmation({
        kind: 'scrap',
        orderId: selectedId,
        materialId: material.id,
      });

      setConfirmationReason('');
      return;
    }

    runAction({
      orderId: selectedId,
      action: 'return',
      payload: {
        items: [
          {
            material_id: material.id,
            quantity,
          },
        ],
      },
    });
  };

  /* ---------------------------------------------------------------------- */
  /*                                  Render                                */
  /* ---------------------------------------------------------------------- */

  return (
    <MainLayout activeItem="manufacturing">
      <div
        className="mx-auto max-w-[1500px] space-y-6 p-3 sm:p-5 lg:p-6"
        dir="rtl"
      >
        {/* Header */}

        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-slate-950 via-blue-950 to-violet-800 p-5 text-white shadow-lg sm:p-7">
          <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-white/5 blur-3xl" />

          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                <Factory size={30} />
              </div>

              <div>
                <h1 className="text-2xl font-extrabold">
                  التصنيع والإنتاج
                </h1>

                <p className="mt-1 text-sm text-violet-100">
                  إدارة أوامر الإنتاج والخامات والمخزون والمنتج النهائي.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link to="/manufacturing/setup">
                <Button
                  variant="outline"
                  className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                >
                  <Settings2 size={16} />
                  إعدادات التصنيع
                </Button>
              </Link>

              <Button
                onClick={() => {
                  setShowCreate(true);
                  void productsQuery.refetch();
                }} className="bg-white font-bold text-violet-800 hover:bg-violet-50"
              >
                <Plus size={17} />
                أمر إنتاج جديد
              </Button>
            </div>
          </div>

          <div className="relative mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {[
              ['أوامر نشطة', overview?.active_orders ?? 0],
              ['الكميات المخططة', overview?.planned_qty ?? 0],
              ['المكتمل اليوم', overview?.completed_today ?? 0],
              ['عجز الخامات', overview?.material_shortage ?? 0],
              ['معدل الهالك', `${overview?.scrap_rate ?? 0}%`],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-white/10 bg-white/[0.09] p-3 backdrop-blur-sm"
              >
                <p className="text-xs text-violet-100">{label}</p>

                <p className="mt-2 text-2xl font-extrabold">
                  {overviewQuery.isLoading || overviewQuery.isError
                    ? '—'
                    : value}
                </p>

                <p className="mt-1 text-[10px] text-violet-200">
                  {overviewQuery.isError
                    ? 'تعذر تحميل البيانات'
                    : 'بيانات النظام'}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Create Form */}

        {showCreate && (
          <Card className="overflow-hidden border-violet-200 shadow-sm">
            <CardHeader className="border-b bg-violet-50/50">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Plus className="text-violet-700" size={20} />
                  إنشاء أمر إنتاج يدوي
                </CardTitle>

                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setShowCreate(false)}
                  aria-label="إغلاق"
                >
                  <X size={18} />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 p-4 md:p-6">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <div className="space-y-2">
                  <label className="text-sm font-semibold">
                    المنتج النهائي
                  </label>

                  <Select
                    value={form.product_id}
                    onValueChange={(value) => {
                      setForm((current) => ({
                        ...current,
                        product_id: value,
                        bom_version_id: '',
                        product_unit_id: '',
                        color_id: '',
                      }));
                    }}
                    disabled={productsQuery.isLoading || productsQuery.isError}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          productsQuery.isLoading
                            ? 'جارٍ تحميل المنتجات...'
                            : 'اختر المنتج النهائي'
                        }
                      />
                    </SelectTrigger>

                    <SelectContent>
                      {finishedProducts.map((product) => (
                        <SelectItem
                          key={product.id}
                          value={String(product.id)}
                        >
                          {product.name}
                          {product.sku ? ` · ${product.sku}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {productsQuery.isLoading && (
                    <p className="text-xs text-muted-foreground">
                      جارٍ تحميل المنتجات من النظام...
                    </p>
                  )}

                  {productsQuery.isError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      <p className="font-bold">
                        تعذر تحميل المنتجات.
                      </p>

                      <p className="mt-1">
                        {errorMessage(
                          productsQuery.error,
                          'حدث خطأ أثناء الاتصال بخدمة المنتجات.',
                        )}
                      </p>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-2"
                        onClick={() => void productsQuery.refetch()}
                      >
                        <RefreshCw size={14} className="ml-1" />
                        إعادة المحاولة
                      </Button>
                    </div>
                  )}

                  {!productsQuery.isLoading &&
                    !productsQuery.isError &&
                    finishedProducts.length === 0 && (
                      <p className="text-xs text-amber-700">
                        لا توجد منتجات من الأنواع المسموح بتصنيعها.
                        تأكد أن نوع المنتج good أو finished أو semi_finished.
                      </p>
                    )}
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold">
                    إصدار قائمة الخامات BOM
                  </label>

                  <Select
                    value={form.bom_version_id || 'none'}
                    onValueChange={(value) =>
                      setForm({
                        ...form,
                        bom_version_id:
                          value === 'none' ? '' : value,
                      })
                    }
                    disabled={!form.product_id}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          bomsQuery.isLoading
                            ? 'جارٍ تحميل الإصدارات...'
                            : 'اختر إصدار BOM'
                        }
                      />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="none">
                        اختر إصدار BOM
                      </SelectItem>

                      {activeBoms.map((bom) => (
                        <SelectItem
                          key={bom.id}
                          value={String(bom.id)}
                        >
                          الإصدار {bom.version}
                          {bom.yield_quantity
                            ? ` · ناتج ${formatQty(bom.yield_quantity)}`
                            : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold">
                    مخزن الإنتاج
                  </label>

                  <Select
                    value={form.warehouse_id}
                    onValueChange={(value) =>
                      setForm({
                        ...form,
                        warehouse_id: value,
                        bom_version_id: '',
                        operations: form.operations.map((item) => ({
                          ...item,
                          equipment_id: '',
                        })),
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="اختر المخزن" />
                    </SelectTrigger>

                    <SelectContent>
                      {warehouses.map((warehouse) => (
                        <SelectItem
                          key={warehouse.id}
                          value={String(warehouse.id)}
                        >
                          {warehouse.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold">
                    الكمية المخططة
                  </label>

                  <Input
                    type="number"
                    min="0.000001"
                    step="0.001"
                    placeholder="أدخل الكمية"
                    value={form.planned_quantity}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        planned_quantity: event.target.value,
                      })
                    }
                  />
                </div>
              </div>

              {selectedProduct?.units?.length ? (
                <div className="grid gap-4 rounded-xl border bg-slate-50/70 p-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-sm font-semibold">
                      مقاس / وحدة المنتج
                    </label>

                    <Select
                      value={form.product_unit_id || 'none'}
                      onValueChange={(value) =>
                        setForm({
                          ...form,
                          product_unit_id:
                            value === 'none' ? '' : value,
                          color_id: '',
                        })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="اختر المقاس" />
                      </SelectTrigger>

                      <SelectContent>
                        <SelectItem value="none">
                          اختر المقاس
                        </SelectItem>

                        {selectedProduct.units.map((unit) => (
                          <SelectItem
                            key={unit.id}
                            value={String(unit.id)}
                          >
                            {unit.unit?.name_ar ||
                              unit.unit?.name ||
                              unit.unit?.code ||
                              `خيار #${unit.id}`}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {selectedProductUnit?.colors?.length ? (
                    <div className="space-y-2">
                      <label className="text-sm font-semibold">
                        اللون
                      </label>

                      <Select
                        value={form.color_id || 'none'}
                        onValueChange={(value) =>
                          setForm({
                            ...form,
                            color_id:
                              value === 'none' ? '' : value,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="اختر اللون" />
                        </SelectTrigger>

                        <SelectContent>
                          <SelectItem value="none">
                            اختر اللون
                          </SelectItem>

                          {selectedProductUnit.colors.map((entry) => (
                            <SelectItem
                              key={entry.color_id}
                              value={String(entry.color_id)}
                            >
                              {entry.color?.name_ar ||
                                entry.color?.name ||
                                `لون #${entry.color_id}`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {form.product_id &&
                !bomsQuery.isLoading &&
                activeBoms.length === 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    لا يوجد BOM فعال لهذا المنتج.
                    <Link
                      to="/manufacturing/setup"
                      className="mr-2 font-bold underline"
                    >
                      إعداد قوائم الخامات
                    </Link>
                  </div>
                )}

              {!variantReady && (
                <p className="text-sm text-destructive">
                  يجب اختيار المقاس واللون المطلوبين قبل إنشاء الأمر.
                </p>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-sm font-semibold">
                    تاريخ التخطيط
                  </label>

                  <Input
                    type="date"
                    value={form.planned_at}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        planned_at: event.target.value,
                        bom_version_id: '',
                      })
                    }
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-semibold">
                    ملاحظات
                  </label>

                  <Input
                    placeholder="ملاحظات أمر الإنتاج (اختياري)"
                    value={form.notes}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        notes: event.target.value,
                      })
                    }
                  />
                </div>
              </div>

              {/* Operations */}

              <div className="space-y-3 rounded-xl border bg-white p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">
                    مراحل التشغيل (اختياري)
                  </p>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setForm((current) => ({
                        ...current,
                        operations: [
                          ...current.operations,
                          { name: '', equipment_id: '', planned_minutes: '' },
                        ],
                      }))
                    }
                  >
                    <Plus size={14} />
                    إضافة مرحلة
                  </Button>
                </div>

                {form.operations.map((operation, index) => (
                  <div
                    key={index}
                    className="grid gap-2 md:grid-cols-[1fr_1fr_160px_auto]"
                  >
                    <Input
                      placeholder={`اسم المرحلة ${index + 1}`}
                      value={operation.name}
                      onChange={(event) =>
                        patchOperation(index, { name: event.target.value })
                      }
                    />

                    <select
                      className="h-10 rounded-lg border bg-white px-3 text-sm"
                      value={operation.equipment_id}
                      onChange={(event) =>
                        patchOperation(index, {
                          equipment_id: event.target.value,
                        })
                      }
                    >
                      <option value="">بدون معدة</option>
                      {availableEquipment.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.code} · {item.name}
                        </option>
                      ))}
                    </select>

                    <Input
                      type="number"
                      min="0"
                      placeholder="الدقائق المخططة"
                      value={operation.planned_minutes}
                      onChange={(event) =>
                        patchOperation(index, {
                          planned_minutes: event.target.value,
                        })
                      }
                    />

                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="حذف المرحلة"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          operations: current.operations.filter(
                            (_, i) => i !== index,
                          ),
                        }))
                      }
                    >
                      <X size={15} />
                    </Button>
                  </div>
                ))}
              </div>

              {/* Requirements Preview */}

              {form.bom_version_id &&
                Number(form.planned_quantity) > 0 && (
                  <div className="space-y-3 rounded-xl border bg-white p-4">
                    <SectionTitle icon={<Boxes size={18} />}>
                      احتياج الخامات
                    </SectionTitle>

                    <p className="text-xs text-muted-foreground">
                      هذه الكميات تقديرية حسب BOM والكمية المخططة.
                      الحجز لا يخصم المخزون.
                    </p>

                    {requirementPreviewQuery.isLoading ? (
                      <p className="text-sm text-muted-foreground">
                        جارٍ حساب الاحتياج...
                      </p>
                    ) : requirementPreviewQuery.isError ? (
                      <p className="text-sm text-destructive">
                        تعذر حساب احتياج الخامات. راجع وحدات القياس
                        ومكونات BOM.
                      </p>
                    ) : requirementPreviewQuery.data?.length ? (
                      <div className="space-y-2">
                        {requirementPreviewQuery.data.map((item) => {
                          const material = products.find(
                            (product) =>
                              product.id === item.product_id,
                          );

                          return (
                            <div
                              key={`${item.bom_item_id}-${item.product_id}`}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-slate-50 p-3 text-sm"
                            >
                              <span className="font-medium">
                                {material?.name ||
                                  `مادة #${item.product_id}`}
                              </span>

                              <span className="font-bold text-violet-800">
                                {Number(
                                  item.required_quantity,
                                ).toLocaleString()}
                                {' '}
                                {material?.stock_unit || ''}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-amber-700">
                        لا توجد خامات لهذا الخيار من المنتج.
                      </p>
                    )}
                  </div>
                )}

              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                <Button
                  variant="outline"
                  onClick={() => setShowCreate(false)}
                >
                  إلغاء
                </Button>

                <Button
                  onClick={submitCreate}
                  disabled={createOrderDisabled}
                  className="min-w-40 bg-violet-700 hover:bg-violet-800"
                >
                  {createMutation.isPending
                    ? 'جارٍ إنشاء الأمر...'
                    : 'إنشاء أمر الإنتاج'}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Orders List */}

        <Card className="overflow-hidden border-slate-200 shadow-sm">
          <CardHeader className="border-b bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2">
                <span className="rounded-xl bg-violet-100 p-2 text-violet-700">
                  <ClipboardList size={20} />
                </span>
                أوامر الإنتاج
              </CardTitle>

              <Button
                variant="outline"
                size="sm"
                onClick={() => void ordersQuery.refetch()}
                disabled={ordersQuery.isFetching}
              >
                <RefreshCw
                  size={15}
                  className={
                    ordersQuery.isFetching ? 'animate-spin' : ''
                  }
                />
                تحديث
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4 p-4 md:p-5">
            <div className="grid gap-3 md:grid-cols-[1fr_220px_auto]">
              <div className="relative">
                <Search
                  size={17}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />

                <Input
                  className="pr-10"
                  placeholder="ابحث برقم الأمر أو اسم المنتج أو SKU"
                  value={orderSearch}
                  onChange={(event) =>
                    setOrderSearch(event.target.value)
                  }
                />
              </div>

              <Select
                value={statusFilter}
                onValueChange={setStatusFilter}
              >
                <SelectTrigger>
                  <SlidersHorizontal
                    size={15}
                    className="ml-2 text-muted-foreground"
                  />
                  <SelectValue placeholder="كل الحالات" />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="all">كل الحالات</SelectItem>
                  <SelectItem value="active">الأوامر النشطة</SelectItem>
                  <SelectItem value="draft">مسودة</SelectItem>
                  <SelectItem value="planned">مخطط</SelectItem>
                  <SelectItem value="reserved">تم حجز الخامات</SelectItem>
                  <SelectItem value="in_progress">قيد الإنتاج</SelectItem>
                  <SelectItem value="paused">متوقف</SelectItem>
                  <SelectItem value="quality_hold">موقوف للجودة</SelectItem>
                  <SelectItem value="completed">مكتمل</SelectItem>
                  <SelectItem value="closed">مغلق</SelectItem>
                  <SelectItem value="cancelled">ملغي</SelectItem>
                </SelectContent>
              </Select>

              <p className="self-center text-xs text-muted-foreground">
                {filteredOrders.length} من {orders.length} أمر
              </p>
            </div>

            {ordersQuery.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-24 animate-pulse rounded-xl border bg-slate-50"
                  />
                ))}
              </div>
            ) : ordersQuery.isError ? (
              <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center">
                <p className="font-bold text-destructive">
                  تعذر تحميل أوامر الإنتاج.
                </p>

                <Button
                  className="mt-3"
                  variant="outline"
                  onClick={() => void ordersQuery.refetch()}
                >
                  إعادة المحاولة
                </Button>
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed p-10 text-center">
                <Factory
                  size={35}
                  className="mx-auto mb-3 text-violet-500"
                />

                <p className="font-bold">
                  لا توجد أوامر إنتاج مطابقة
                </p>

                <p className="mt-1 text-sm text-muted-foreground">
                  أنشئ أمر إنتاج جديد أو غيّر الفلاتر.
                </p>

                <Button
                  className="mt-4"
                  onClick={() => {
                    setOrderSearch('');
                    setStatusFilter('all');
                    setShowCreate(true);
                  }}
                >
                  <Plus size={16} />
                  إنشاء أمر إنتاج
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((item) => {
                  const planned = Number(item.planned_quantity || 0);
                  const produced = Number(item.produced_quantity || 0);

                  const progress =
                    planned > 0
                      ? Math.min(
                        100,
                        Math.max(0, (produced / planned) * 100),
                      )
                      : 0;

                  return (
                    <article
                      key={item.id}
                      className={`rounded-xl border p-4 transition-all hover:border-violet-300 hover:shadow-sm ${selectedId === item.id
                        ? 'border-violet-300 bg-violet-50/40'
                        : 'bg-white'
                        }`}
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-extrabold text-slate-900">
                              {item.order_number}
                            </h3>

                            <Badge
                              variant="outline"
                              className={statusTone(item.status)}
                            >
                              {statusLabels[item.status] || item.status}
                            </Badge>
                          </div>

                          <p className="mt-2 font-medium text-slate-700">
                            {item.product?.name || 'منتج'}
                          </p>

                          {item.product?.sku && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              SKU: {item.product.sku}
                            </p>
                          )}

                          {(item.product_unit || item.color) && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {item.product_unit?.unit?.name_ar ||
                                item.product_unit?.unit?.name ||
                                ''}
                              {item.color
                                ? ` · ${item.color.name_ar || item.color.name || ''}`
                                : ''}
                            </p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-4 text-sm lg:min-w-64">
                          <div>
                            <p className="text-xs text-muted-foreground">
                              المخطط
                            </p>
                            <p className="mt-1 font-bold">
                              {planned.toLocaleString()}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-muted-foreground">
                              المستلم
                            </p>
                            <p className="mt-1 font-bold text-emerald-700">
                              {produced.toLocaleString()}
                            </p>
                          </div>

                          <div className="col-span-2">
                            <div className="mb-1 flex justify-between text-xs">
                              <span className="text-muted-foreground">
                                تقدم الإنتاج
                              </span>
                              <span className="font-bold">
                                {Math.round(progress)}%
                              </span>
                            </div>

                            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-violet-600 transition-all"
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 border-t pt-3 lg:flex-col lg:items-end lg:border-0 lg:pt-0">
                          <div>
                            <p className="text-xs text-muted-foreground">
                              التكلفة الفعلية
                            </p>
                            <p className="mt-1 font-bold">
                              {Number(item.actual_cost || 0).toFixed(2)}
                            </p>
                          </div>

                          <Button
                            size="sm"
                            variant={
                              selectedId === item.id
                                ? 'default'
                                : 'outline'
                            }
                            onClick={() => {
                              setSelectedId(
                                selectedId === item.id ? null : item.id,
                              );
                              setMaterialQuantity({});
                              setReceiptQuantity('');
                              setOperationMinutes({});
                              setQualityForm({
                                result: 'pass',
                                quantity: '',
                                reason: '',
                              });
                            }}
                          >
                            {selectedId === item.id
                              ? 'إخفاء التفاصيل'
                              : 'التفاصيل والإجراءات'}
                          </Button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Details */}

        {selectedId && (
          <Card className="overflow-hidden border-violet-200 shadow-sm">
            <CardHeader className="border-b bg-violet-50/40">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <CardTitle className="flex items-center gap-2">
                  <PackageCheck
                    size={20}
                    className="text-violet-700"
                  />
                  تفاصيل أمر الإنتاج
                  {order?.order_number || ''}
                </CardTitle>

                <div className="flex items-center gap-2">
                  {order && (
                    <Badge
                      variant="outline"
                      className={statusTone(order.status)}
                    >
                      {statusLabels[order.status] || order.status}
                    </Badge>
                  )}

                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      void orderQuery.refetch();
                      void availabilityQuery.refetch();
                    }}
                    disabled={orderQuery.isFetching}
                    aria-label="تحديث التفاصيل"
                  >
                    <RefreshCw
                      size={16}
                      className={
                        orderQuery.isFetching ? 'animate-spin' : ''
                      }
                    />
                  </Button>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-5 p-4 md:p-6">
              {orderQuery.isLoading ? (
                <div className="space-y-3">
                  <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
                  <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
                </div>
              ) : orderQuery.isError || !order ? (
                <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-center">
                  <p className="font-bold text-destructive">
                    تعذر تحميل تفاصيل الأمر.
                  </p>

                  <Button
                    className="mt-3"
                    variant="outline"
                    onClick={() => void orderQuery.refetch()}
                  >
                    إعادة المحاولة
                  </Button>
                </div>
              ) : (
                <>
                  {/* Status */}

                  <div className="space-y-3 rounded-xl border bg-white p-4">
                    <StepBar status={order.status} />

                    {nextStepHint(order.status) && (
                      <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                        <Lightbulb
                          size={17}
                          className="mt-0.5 shrink-0"
                        />
                        {nextStepHint(order.status)}
                      </div>
                    )}
                  </div>

                  {/* Metrics */}

                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Metric
                      label="الكمية المخططة"
                      value={Number(
                        order.planned_quantity,
                      ).toLocaleString()}
                      description={order.product?.stock_unit || ''}
                    />

                    <Metric
                      label="الكمية المستلمة"
                      value={Number(
                        order.produced_quantity,
                      ).toLocaleString()}
                    />

                    <Metric
                      label="المتبقي للإنتاج"
                      value={remainingProduction.toLocaleString()}
                    />

                    <Metric
                      label="التكلفة الفعلية"
                      value={Number(
                        order.actual_cost || 0,
                      ).toFixed(2)}
                    />
                  </div>

                  {/* Materials Availability */}

                  <section className="space-y-4 rounded-xl border bg-white p-4 md:p-5">
                    <SectionTitle icon={<WarehouseIcon size={19} />}>
                      توافر وحجز الخامات
                    </SectionTitle>

                    <p className="text-xs text-muted-foreground">
                      الحجز يخصص الخامات لأمر الإنتاج ولا يخصمها من
                      المخزون. الخصم الفعلي يحدث عند الصرف.
                    </p>

                    {availabilityQuery.isLoading ? (
                      <p className="text-sm text-muted-foreground">
                        جارٍ حساب التوافر...
                      </p>
                    ) : availabilityQuery.isError ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm text-destructive">
                        <span>تعذر تحميل توافر الخامات.</span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void availabilityQuery.refetch()
                          }
                        >
                          إعادة المحاولة
                        </Button>
                      </div>
                    ) : availabilityQuery.data?.items?.length ? (
                      <div className="space-y-2">
                        {availabilityQuery.data.items.map((item) => (
                          <div
                            key={item.product_id}
                            className="grid grid-cols-2 gap-3 rounded-lg border bg-slate-50/70 p-3 text-sm md:grid-cols-5"
                          >
                            <span className="font-semibold">
                              {item.product_name}
                            </span>

                            <span>
                              المطلوب حجزه: {formatQty(item.required)} {item.unit || ''}
                            </span>

                            <span>
                              بالمخزن: {formatQty(item.on_hand)}
                            </span>

                            <span>
                              المتاح: {formatQty(item.available)}
                            </span>

                            <span
                              className={
                                item.shortage > 0
                                  ? 'font-bold text-destructive'
                                  : 'font-bold text-emerald-700'
                              }
                            >
                              العجز: {formatQty(item.shortage)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                        لا توجد خامات مخزنية مرتبطة بالأمر.
                      </p>
                    )}

                    {/* Reserve / Start / Issue */}

                    <div className="flex flex-wrap gap-2 border-t pt-4">
                      {['draft', 'planned'].includes(order.status) && (
                        <Button
                          variant="outline"
                          disabled={
                            isBusy ||
                            !order.materials?.length ||
                            availabilityQuery.data?.available === false
                          }
                          onClick={() =>
                            runAction({
                              orderId: order.id,
                              action: 'reserve',
                            })
                          }
                        >
                          <Boxes size={16} />
                          حجز الخامات
                        </Button>
                      )}

                      {order.status === 'reserved' && (
                        <Button
                          disabled={isBusy}
                          onClick={() =>
                            runAction({
                              orderId: order.id,
                              action: 'start',
                            })
                          }
                        >
                          <Factory size={16} />
                          بدء الإنتاج
                        </Button>
                      )}

                      {['reserved', 'in_progress'].includes(
                        order.status,
                      ) && (
                          <Button
                            disabled={
                              isBusy || !order.materials?.length
                            }
                            onClick={() => {
                              const items = (order.materials || [])
                                .map((material) => ({
                                  material_id: material.id,
                                  quantity: remainingToIssue(material),
                                }))
                                .filter((item) => item.quantity > 0);

                              if (!items.length) {
                                toast.error(
                                  'لا توجد كميات متبقية للصرف',
                                );
                                return;
                              }

                              runAction({
                                orderId: order.id,
                                action: 'issue',
                                payload: { items },
                              });
                            }}
                          >
                            <CheckCircle2 size={16} />
                            صرف الخامات المتبقية
                          </Button>
                        )}
                    </div>

                    {/* Material Details */}

                    {order.materials?.length ? (
                      <div className="space-y-3">
                        {order.materials.map((material) => {
                          const service =
                            material.product?.product_type === 'service';

                          const maximum =
                            returnableQuantity(material);

                          const typed = Number(
                            materialQuantity[material.id] || 0,
                          );

                          const invalid =
                            service ||
                            isBusy ||
                            !adjustableStatuses.includes(order.status) ||
                            typed <= 0 ||
                            typed > maximum;

                          return (
                            <div
                              key={material.id}
                              className="rounded-xl border p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                  <p className="font-bold">
                                    {material.product?.name ||
                                      `مادة #${material.product_id}`}
                                  </p>

                                  {service && (
                                    <span className="text-xs text-muted-foreground">
                                      خدمة وليست خامة مخزنية
                                    </span>
                                  )}
                                </div>

                                <Badge variant="outline">
                                  {service ? 'خدمة' : 'خامة'}
                                </Badge>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                                <div className="rounded-lg bg-slate-50 p-2">
                                  <p className="text-muted-foreground">
                                    المطلوب
                                  </p>
                                  <p className="mt-1 font-bold">
                                    {formatQty(material.required_quantity)}
                                  </p>
                                </div>

                                <div className="rounded-lg bg-slate-50 p-2">
                                  <p className="text-muted-foreground">
                                    المحجوز
                                  </p>
                                  <p className="mt-1 font-bold">
                                    {formatQty(material.reserved_quantity)}
                                  </p>
                                </div>

                                <div className="rounded-lg bg-slate-50 p-2">
                                  <p className="text-muted-foreground">
                                    المصروف
                                  </p>
                                  <p className="mt-1 font-bold">
                                    {formatQty(material.issued_quantity)}
                                  </p>
                                </div>

                                <div className="rounded-lg bg-slate-50 p-2">
                                  <p className="text-muted-foreground">
                                    المرتجع
                                  </p>
                                  <p className="mt-1 font-bold">
                                    {formatQty(material.returned_quantity)}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                                <Input
                                  type="number"
                                  min="0.000001"
                                  max={maximum}
                                  step="0.001"
                                  placeholder={`كمية (المتاح ${maximum})`}
                                  value={
                                    materialQuantity[material.id] || ''
                                  }
                                  disabled={
                                    service ||
                                    isBusy ||
                                    !adjustableStatuses.includes(order.status)
                                  }
                                  onChange={(event) =>
                                    setMaterialQuantity({
                                      ...materialQuantity,
                                      [material.id]: event.target.value,
                                    })
                                  }
                                />

                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={invalid}
                                  onClick={() =>
                                    submitMaterialAction(
                                      'return',
                                      material,
                                    )
                                  }
                                >
                                  تسجيل مرتجع
                                </Button>

                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={invalid}
                                  onClick={() =>
                                    submitMaterialAction(
                                      'scrap',
                                      material,
                                    )
                                  }
                                >
                                  تسجيل هالك
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </section>

                  {/* Operations */}

                  {operations.length ? (
                    <section className="space-y-3 rounded-xl border bg-white p-4 md:p-5">
                      <SectionTitle icon={<Factory size={19} />}>
                        مراحل التشغيل
                      </SectionTitle>

                      {operations.map((operation, index) => {
                        const canRun = ['reserved', 'in_progress'].includes(
                          order.status,
                        );
                        const previousDone = operations
                          .slice(0, index)
                          .every((row) =>
                            ['completed', 'skipped'].includes(row.status),
                          );
                        const minutes =
                          operationMinutes[operation.id] ??
                          String(Number(operation.planned_minutes || 0) || '');

                        return (
                          <div
                            key={operation.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                          >
                            <span className="font-semibold">
                              {operation.sequence}. {operation.name}
                            </span>

                            <Badge variant="outline">
                              {operationLabels[operation.status] ||
                                operation.status}
                            </Badge>

                            {operation.status === 'pending' && (
                              <Button
                                size="sm"
                                disabled={isBusy || !canRun || !previousDone}
                                onClick={() =>
                                  runAction({
                                    orderId: order.id,
                                    action: `operations/${operation.id}`,
                                    payload: { action: 'start' },
                                  })
                                }
                              >
                                بدء المرحلة
                              </Button>
                            )}

                            {operation.status === 'in_progress' && (
                              <div className="flex items-center gap-2">
                                <Input
                                  type="number"
                                  min="0.01"
                                  className="w-36"
                                  placeholder="الدقائق الفعلية"
                                  value={minutes}
                                  onChange={(event) =>
                                    setOperationMinutes({
                                      ...operationMinutes,
                                      [operation.id]: event.target.value,
                                    })
                                  }
                                />
                                <Button
                                  size="sm"
                                  disabled={
                                    isBusy || !canRun || !(Number(minutes) > 0)
                                  }
                                  onClick={() =>
                                    runAction({
                                      orderId: order.id,
                                      action: `operations/${operation.id}`,
                                      payload: {
                                        action: 'complete',
                                        actual_minutes: Number(minutes),
                                      },
                                    })
                                  }
                                >
                                  إنهاء المرحلة
                                </Button>
                              </div>
                            )}

                            {operation.status === 'completed' && (
                              <span className="text-xs text-muted-foreground">
                                {formatQty(operation.actual_minutes)} دقيقة
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </section>
                  ) : null}

                  {/* Quality and Receipt */}

                  <section className="space-y-4 rounded-xl border bg-white p-4 md:p-5">
                    <SectionTitle icon={<PackageCheck size={19} />}>
                      فحص الجودة واستلام المنتج
                    </SectionTitle>

                    <p className="text-xs text-muted-foreground">
                      تسجيل فحص الجودة مطلوب حالياً قبل استلام المنتج
                      النهائي حسب قواعد الـ Backend الحالية.
                    </p>

                    {latestInspection && (
                      <div
                        className={`rounded-lg border p-3 text-sm ${latestInspection.result === 'pass'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                      >
                        آخر فحص:
                        {' '}
                        <strong>
                          {resultLabels[latestInspection.result] ||
                            latestInspection.result}
                        </strong>
                        {' · '}
                        الكمية: {formatQty(latestInspection.quantity)}
                        {latestInspection.reason
                          ? ` · ${latestInspection.reason}`
                          : ''}
                      </div>
                    )}

                    {['in_progress', 'quality_hold'].includes(
                      order.status,
                    ) && (
                        <div className="space-y-3">
                          <div className="grid gap-3 md:grid-cols-3">
                            <div className="space-y-2">
                              <label className="text-sm font-semibold">
                                نتيجة الفحص
                              </label>

                              <Select
                                value={qualityForm.result}
                                onValueChange={(value) =>
                                  setQualityForm({
                                    ...qualityForm,
                                    result: value,
                                  })
                                }
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>

                                <SelectContent>
                                  <SelectItem value="pass">
                                    مقبول
                                  </SelectItem>
                                  <SelectItem value="reject">
                                    مرفوض
                                  </SelectItem>
                                  <SelectItem value="rework">
                                    إعادة تشغيل
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </div>

                            <div className="space-y-2">
                              <label className="text-sm font-semibold">
                                الكمية المفحوصة
                              </label>

                              <Input
                                type="number"
                                min="0.000001"
                                max={inspectable}
                                step="0.001"
                                placeholder={`المتبقي للفحص ${inspectable}`}
                                value={qualityForm.quantity}
                                onChange={(event) =>
                                  setQualityForm({
                                    ...qualityForm,
                                    quantity: event.target.value,
                                  })
                                }
                              />
                            </div>

                            <div className="space-y-2">
                              <label className="text-sm font-semibold">
                                سبب الفحص / الرفض
                              </label>

                              <Input
                                placeholder="ملاحظات الفحص"
                                value={qualityForm.reason}
                                onChange={(event) =>
                                  setQualityForm({
                                    ...qualityForm,
                                    reason: event.target.value,
                                  })
                                }
                              />
                            </div>
                          </div>

                          {pendingOperations && (
                            <p className="text-xs text-amber-800">
                              أنهِ كل مراحل التشغيل قبل تسجيل الفحص.
                            </p>
                          )}

                          <Button
                            disabled={
                              isBusy ||
                              pendingOperations ||
                              !Number.isFinite(inspectionQuantity) ||
                              inspectionQuantity <= 0 ||
                              inspectionQuantity > inspectable ||
                              (qualityForm.result !== 'pass' &&
                                qualityForm.reason.trim().length < 3)
                            }
                            onClick={() =>
                              runAction({
                                orderId: order.id,
                                action: 'quality',
                                payload: {
                                  result: qualityForm.result,
                                  quantity: inspectionQuantity,
                                  reason: qualityForm.reason || null,
                                  manufacturing_operation_id: null,
                                },
                              })
                            }
                          >
                            تسجيل نتيجة الفحص
                          </Button>
                        </div>
                      )}

                    {order.status === 'in_progress' && (
                      <div className="rounded-xl border bg-slate-50 p-4">
                        <div className="grid gap-3 md:grid-cols-[1fr_auto]">
                          <div className="space-y-2">
                            <label className="text-sm font-semibold">
                              كمية المنتج النهائي المستلمة
                            </label>

                            <Input
                              type="number"
                              min="0.000001"
                              max={acceptedQuantity}
                              step="0.001"
                              placeholder={`المقبول وغير المستلم ${acceptedQuantity}`}
                              value={receiptQuantity}
                              onChange={(event) =>
                                setReceiptQuantity(event.target.value)
                              }
                            />
                          </div>

                          <div className="flex items-end">
                            <Button
                              className="w-full bg-emerald-700 hover:bg-emerald-800 md:w-auto"
                              disabled={
                                isBusy ||
                                !receiptQuantity ||
                                !Number.isFinite(
                                  Number(receiptQuantity),
                                ) ||
                                Number(receiptQuantity) <= 0 ||
                                Number(receiptQuantity) > acceptedQuantity ||
                                latestInspection?.result !== 'pass' ||
                                pendingOperations
                              }
                              onClick={() =>
                                runAction({
                                  orderId: order.id,
                                  action: 'receive',
                                  payload: {
                                    quantity: Number(receiptQuantity),
                                  },
                                })
                              }
                            >
                              <PackageCheck size={17} />
                              استلام المنتج النهائي
                            </Button>
                          </div>
                        </div>

                        {latestInspection?.result !== 'pass' && (
                          <p className="mt-3 text-xs text-amber-800">
                            يجب تسجيل فحص بنتيجة مقبول قبل الاستلام.
                          </p>
                        )}

                        {latestInspection?.result === 'pass' &&
                          Number(receiptQuantity || 0) > acceptedQuantity && (
                            <p className="mt-3 text-xs text-amber-800">
                              كمية الاستلام أكبر من الكمية المقبولة وغير
                              المستلمة.
                            </p>
                          )}
                      </div>
                    )}
                  </section>

                  {/* Cost Details */}

                  {order.costs?.length ? (
                    <section className="space-y-3 rounded-xl border bg-white p-4 md:p-5">
                      <SectionTitle icon={<Boxes size={19} />}>
                        تفاصيل التكلفة
                      </SectionTitle>

                      <div className="space-y-2">
                        {order.costs.map((cost) => (
                          <div
                            key={cost.id}
                            className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                          >
                            <span>
                              {costLabels[cost.cost_type] || cost.cost_type}
                            </span>

                            <span className="font-bold">
                              {Number(cost.amount).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-between rounded-lg bg-violet-50 p-3">
                        <span className="font-bold">
                          إجمالي التكلفة الفعلية
                        </span>

                        <span className="font-extrabold text-violet-800">
                          {Number(order.actual_cost || 0).toFixed(2)}
                        </span>
                      </div>
                    </section>
                  ) : null}

                  {/* Status History */}

                  <section className="space-y-3 rounded-xl border bg-white p-4 md:p-5">
                    <SectionTitle icon={<ClipboardList size={19} />}>
                      سجل الحالات
                    </SectionTitle>

                    {order.status_history?.length ? (
                      <ol className="space-y-2 border-r-2 border-slate-200 pr-4">
                        {order.status_history.map((event) => (
                          <li
                            key={event.id}
                            className="rounded-lg border p-3 text-sm"
                          >
                            <p className="font-bold">
                              {event.from_status
                                ? `${statusLabels[event.from_status] ||
                                event.from_status
                                } ← `
                                : ''}
                              {statusLabels[event.to_status] ||
                                event.to_status}
                            </p>

                            <p className="mt-1 text-xs text-muted-foreground">
                              {new Date(
                                event.created_at,
                              ).toLocaleString()}
                            </p>

                            {event.reason && (
                              <p className="mt-2 text-muted-foreground">
                                {event.reason}
                              </p>
                            )}
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        لا يوجد سجل حالات حتى الآن.
                      </p>
                    )}
                  </section>

                  {/* Order Controls */}

                  <div className="flex flex-wrap gap-2 border-t pt-4">
                    {['reserved', 'in_progress'].includes(
                      order.status,
                    ) && (
                        <Button
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => {
                            setConfirmation({
                              kind: 'pause',
                              orderId: order.id,
                            });
                            setConfirmationReason('');
                          }}
                        >
                          إيقاف الأمر
                        </Button>
                      )}

                    {order.status === 'paused' && (
                      <Button
                        disabled={isBusy}
                        onClick={() =>
                          runAction({
                            orderId: order.id,
                            action: 'resume',
                          })
                        }
                      >
                        <CheckCircle2 size={16} />
                        استئناف الإنتاج
                      </Button>
                    )}

                    {order.status === 'completed' && (
                      <Button
                        disabled={isBusy}
                        onClick={() =>
                          runAction({
                            orderId: order.id,
                            action: 'close',
                          })
                        }
                      >
                        <CheckCircle2 size={16} />
                        إغلاق وتسوية الأمر
                      </Button>
                    )}

                    {[
                      'draft',
                      'planned',
                      'reserved',
                      'in_progress',
                      'quality_hold',
                      'paused',
                    ].includes(order.status) && produced === 0 && (
                        <Button
                          variant="destructive"
                          disabled={isBusy}
                          onClick={() => {
                            setConfirmation({
                              kind: 'cancel',
                              orderId: order.id,
                            });
                            setConfirmationReason('');
                          }}
                        >
                          إلغاء أمر الإنتاج
                        </Button>
                      )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}

        {/* Confirmation Dialog */}

        <Dialog
          open={Boolean(confirmation)}
          onOpenChange={(open) => {
            if (!open) {
              setConfirmation(null);
              setConfirmationReason('');
            }
          }}
        >
          <DialogContent dir="rtl" className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {confirmation?.kind === 'pause'
                  ? 'إيقاف أمر الإنتاج'
                  : confirmation?.kind === 'scrap'
                    ? 'تسجيل كمية هالك'
                    : 'تأكيد إلغاء الأمر'}
              </DialogTitle>
            </DialogHeader>

            {confirmation?.kind === 'cancel' ? (
              <p className="text-sm text-muted-foreground">
                سيتم إلغاء أمر الإنتاج وعكس الخامات المفتوحة وفق
                قواعد النظام. هل تريد المتابعة؟
              </p>
            ) : (
              <div className="space-y-2">
                <label className="text-sm font-semibold">
                  {confirmation?.kind === 'scrap'
                    ? 'سبب الهالك'
                    : 'سبب الإيقاف'}
                </label>

                <Input
                  autoFocus
                  maxLength={500}
                  placeholder="اكتب سبباً واضحاً"
                  value={confirmationReason}
                  onChange={(event) =>
                    setConfirmationReason(event.target.value)
                  }
                />

                {confirmation?.kind === 'scrap' &&
                  confirmation.materialId && (
                    <p className="text-xs text-muted-foreground">
                      الكمية:
                      {' '}
                      {materialQuantity[confirmation.materialId] || '—'}
                    </p>
                  )}
              </div>
            )}

            <DialogFooter className="gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setConfirmation(null);
                  setConfirmationReason('');
                }}
              >
                رجوع
              </Button>

              <Button
                variant={
                  confirmation?.kind === 'cancel'
                    ? 'destructive'
                    : 'default'
                }
                disabled={
                  isBusy ||
                  (confirmation?.kind !== 'cancel' &&
                    confirmationReason.trim().length < 3)
                }
                onClick={() => {
                  if (!confirmation) return;

                  if (confirmation.kind === 'pause') {
                    runAction({
                      orderId: confirmation.orderId,
                      action: 'pause',
                      payload: {
                        reason: confirmationReason.trim(),
                      },
                    });
                  }

                  if (confirmation.kind === 'cancel') {
                    runAction({
                      orderId: confirmation.orderId,
                      action: 'cancel',
                    });
                  }

                  if (
                    confirmation.kind === 'scrap' &&
                    confirmation.materialId
                  ) {
                    const material = order?.materials?.find(
                      (item) =>
                        item.id === confirmation.materialId,
                    );

                    const quantity = Number(
                      materialQuantity[confirmation.materialId],
                    );

                    if (material && quantity > 0) {
                      runAction({
                        orderId: confirmation.orderId,
                        action: 'scrap',
                        payload: {
                          items: [
                            {
                              material_id: material.id,
                              quantity,
                            },
                          ],
                          reason: confirmationReason.trim(),
                          operation_id: null,
                        },
                      });
                    }
                  }

                  setConfirmation(null);
                  setConfirmationReason('');
                }}
              >
                تأكيد
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}