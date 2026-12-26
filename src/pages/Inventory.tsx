import React, { useState, useMemo } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useApp } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import MainLayout from '@/components/layout/MainLayout';
import { ModuleHeader, ModuleTabs } from '@/components/layout/ModuleHeader';
import CategoryManager from '@/components/inventory/CategoryManager';
import ProductList, { Product, transformApiProduct } from '@/components/inventory/ProductList';
import ProductForm, { ProductFormData } from '@/components/inventory/ProductForm';
import ProductVariantsModal from '@/components/inventory/ProductVariantsModal';
import QuickProductEditDialog from '@/components/inventory/QuickProductEditDialog';
import { BarcodeScanner, BarcodeLabelPrinter } from '@/components/inventory/BarcodeSystem';
import BarcodePrintingCenter from '@/components/inventory/BarcodePrintingCenter';
import StockTransfer from '@/components/inventory/StockTransfer';
import LowStockAlerts from '@/components/inventory/LowStockAlerts';
import InventoryCount from '@/components/inventory/InventoryCount';
import UnitsVariantsManager from '@/components/inventory/UnitsVariantsManager';
import PromotionsManager from '@/components/inventory/PromotionsManager';
import AutomotiveServicesInventory from '@/components/inventory/AutomotiveServicesInventory';
import { InventoryTransferRequestsView } from '@/pages/InventoryTransferRequests';
import { WarehouseReportsView } from '@/pages/WarehouseReports';
import { ProductLedgerView } from '@/pages/ProductLedger';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Plus, Search, Package, ArrowRightLeft, Bell, ClipboardList, Palette, Filter, X, Tag, Gift, CarFront, FileSpreadsheet, SlidersHorizontal, Pencil, Trash2, Sprout } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from '@/hooks/use-toast';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { ProductVariant } from '@/hooks/useVariantData';
import * as XLSX from 'xlsx';
import { agriService, type AgriServiceItem } from '@/services/AgriService';

const ITEMS_PER_PAGE = 10;

/* =========================================================
   تحويل بيانات المنتج من API إلى بيانات الفورم
   ========================================================= */
export const transformApiProductToFormData = (apiProduct: any): ProductFormData => {
  let imageUrl = '';
  let imageId: number | undefined;

  if (apiProduct.image) {
    if (typeof apiProduct.image === 'object') {
      imageId = apiProduct.image.id;
      imageUrl =
        apiProduct.image.fullUrl ||
        apiProduct.image.previewUrl ||
        apiProduct.image.url ||
        '';
    } else if (typeof apiProduct.image === 'number') {
      imageId = apiProduct.image;
    }
  } else if (apiProduct.image_url || apiProduct.imageUrl) {
    imageUrl = apiProduct.image_url || apiProduct.imageUrl;
  }

  const status =
    apiProduct.active === true || apiProduct.status === 'active' ? 'active' : 'inactive';
  const categoryId =
    apiProduct.category?.id?.toString() || apiProduct.category_id?.toString() || '';

  const variants: ProductVariant[] = [];
  const selectedSizes: string[] = [];
  const selectedColors: string[] = [];

  if (apiProduct.units && Array.isArray(apiProduct.units)) {
    apiProduct.units.forEach((unit: any, index: number) => {
      if (unit.unit_id) selectedSizes.push(unit.unit_id.toString());

      if (unit.colors && Array.isArray(unit.colors) && unit.colors.length > 0) {
        unit.colors.forEach((color: any) => {
          if (color.color_id) selectedColors.push(color.color_id.toString());
          variants.push({
            id: `${unit.unit_id || index}-${color.color_id || index}`,
            colorId: color.color_id?.toString() || '',
            unitId: unit.unit_id?.toString() || '',
            sku:
              unit.sku ||
              `${apiProduct.sku}-${unit.unit_id || index}-${color.color_id || index}`,
            barcode: unit.barcode || '',
            customBarcode: false,
            stock: color.stock ?? 0,
            cost: unit.cost_price || apiProduct.cost || 0,
            price: unit.sell_price || apiProduct.price || 0,
            enabled: true,
          });
        });
      } else {
        variants.push({
          id: `${unit.unit_id || index}`,
          colorId: '',
          unitId: unit.unit_id?.toString() || '',
          sku: unit.sku || `${apiProduct.sku}-${unit.unit_id || index}`,
          barcode: unit.barcode || '',
          customBarcode: false,
          stock: unit.stock ?? 0,
          cost: unit.cost_price || apiProduct.cost || 0,
          price: unit.sell_price || apiProduct.price || 0,
          enabled: true,
        });
      }
    });
  }

  // ✅ الأهم: قراءة warehouse_stocks من الباك إند
  const rawStocks =
    apiProduct.warehouse_stocks &&
      typeof apiProduct.warehouse_stocks === 'object' &&
      !Array.isArray(apiProduct.warehouse_stocks)
      ? apiProduct.warehouse_stocks
      : {};

  const warehouseStocks: Record<string, number> = {};
  Object.entries(rawStocks).forEach(([id, stock]) => {
    warehouseStocks[String(id)] = Number(stock) || 0;
  });

  const apiWarehouseIds = Array.isArray(apiProduct.warehouse_ids)
    ? apiProduct.warehouse_ids
    : [];

  const warehouseIds: string[] = Array.from(
    new Set([
      ...apiWarehouseIds.map((id: any) => String(id)),
      ...Object.keys(warehouseStocks).map(String),
    ])
  ).filter((id) => /^\d+$/.test(id) && Number(id) > 0);

  // تأكد أن كل مخزن محدد له قيمة مخزون
  warehouseIds.forEach((id) => {
    if (warehouseStocks[id] === undefined) {
      warehouseStocks[id] = 0;
    }
  });
  const branchPrices: Record<string, number> = {};
  if (Array.isArray(apiProduct.branch_prices)) {
    apiProduct.branch_prices.forEach((branchPrice: { branch_id?: string | number; price?: string | number }) => {
      const branchId = Number(branchPrice.branch_id);
      if (Number.isSafeInteger(branchId) && branchId > 0) {
        branchPrices[String(branchId)] = Number(branchPrice.price) || 0;
      }
    });
  }
  return {
    id: apiProduct.id?.toString(),
    name: apiProduct.name || '',
    nameAr: apiProduct.name_ar || apiProduct.name || '',
    description: apiProduct.description || '',
    descriptionAr: apiProduct.description_ar || '',
    sku: apiProduct.sku || '',
    barcode: apiProduct.barcode || '',
    categoryId,
    main_unit_id: apiProduct.main_unit_id?.toString() || '',
    price: Number(apiProduct.base_price ?? apiProduct.price) || 0,
    cost: Number(apiProduct.cost) || 0,
    hasVariants: apiProduct.has_variants || false,
    variants,
    selectedSizes,
    selectedColors,
    stock: Number(apiProduct.stock) || 0,
    reorderPoint: Number(apiProduct.reorder_level) || 5,
    status,
    imageId,
    imageUrl,
    branchIds: Array.isArray(apiProduct.branch_ids)
      ? apiProduct.branch_ids.map((id: any) => id.toString())
      : [],
    branchPrices,
    warehouseIds,
    warehouseStocks,
    valuationMethod: apiProduct.valuation_method || 'fifo',
    product_type: apiProduct.product_type || 'good',
    package_size: Number(apiProduct.package_size) || 1,
    package_unit: apiProduct.package_unit || apiProduct.base_unit || apiProduct.stock_unit || 'piece',
    package_cost: Number(apiProduct.package_cost) || (Number(apiProduct.cost) || 0) * (Number(apiProduct.package_size) || 1),
    stock_unit: apiProduct.stock_unit || '',
    base_unit: apiProduct.base_unit || '',
    conversion_factor: Number(apiProduct.conversion_factor) || 1,
    tracking: apiProduct.tracking || 'none',
    dimensions: apiProduct.dimensions || { unit: 'cm' },
    priceTiers: Array.isArray(apiProduct.prices)
      ? apiProduct.prices.map((tier: any) => ({
        price_type: tier.price_type,
        min_quantity: Number(tier.min_quantity) || 1,
        price: Number(tier.price) || 0,
        unit_id: tier.unit_id ? String(tier.unit_id) : '',
        color_id: tier.color_id ? String(tier.color_id) : '',
      }))
      : [],
  };
};

/* =========================================================
   Interceptors (Logging)
   ========================================================= */
api.interceptors.request.use(
  (config) => {
    console.log('📤 API Request:', {
      url: config.url,
      method: config.method,
      data: config.data,
      params: config.params,
    });
    return config;
  },
  (error) => {
    console.error('📤 Request Error:', error);
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    console.log('📥 API Response:', {
      url: response.config.url,
      status: response.status,
      data: response.data,
    });
    return response;
  },
  (error) => {
    console.error('📥 Response Error:', {
      url: error.config?.url,
      status: error.response?.status,
      data: error.response?.data,
      message: error.message,
    });
    return Promise.reject(error);
  }
);

/* =========================================================
   Inventory Component
   ========================================================= */
const Inventory: React.FC = () => {
  const { language } = useLanguage();
  const { currentBranch, currentWarehouse } = useApp();
  const { permissions, user } = useAuth();
  const isManufacturingBusiness = user?.business_type === 'manufacturing';
  const isAgriBusiness = user?.business_type === 'agri_investment';
  const hasAllBranchAccess = permissions.includes('all_branch') || permissions.includes('*');
  const [activeTab, setActiveTab] = useState(user?.business_type === 'agri_investment' ? 'crops' : 'products');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showProductForm, setShowProductForm] = useState(false);
  const [showQuickProductEdit, setShowQuickProductEdit] = useState(false);
  const [editProduct, setEditProduct] = useState<ProductFormData | null>(null);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);
  const [showBarcodePrinter, setShowBarcodePrinter] = useState(false);
  const [selectedProductForPrint, setSelectedProductForPrint] = useState<any>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [showVariantsModal, setShowVariantsModal] = useState(false);
  const [selectedProductForVariants, setSelectedProductForVariants] = useState<any>(null);
  const [secondaryServiceName, setSecondaryServiceName] = useState('');
  const [editingSecondaryService, setEditingSecondaryService] = useState<AgriServiceItem | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<string>('all');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('created_desc');
  const [isCategoryCollapsed, setIsCategoryCollapsed] = useState(false);

  const queryClient = useQueryClient();
  const { data: agriServices = [], isLoading: agriServicesLoading, isError: agriServicesError, refetch: refetchAgriServices } = useQuery({
    queryKey: ['agri-services'],
    queryFn: () => agriService.getServices(),
    enabled: isAgriBusiness,
  });

  const saveAgriServiceMutation = useMutation({
    mutationFn: () => editingSecondaryService
      ? agriService.updateService(editingSecondaryService.id, { name: secondaryServiceName.trim(), name_ar: secondaryServiceName.trim() })
      : agriService.createService({ name: secondaryServiceName.trim(), name_ar: secondaryServiceName.trim() }),
    onSuccess: async () => {
      setSecondaryServiceName('');
      setEditingSecondaryService(null);
      await queryClient.invalidateQueries({ queryKey: ['agri-services'] });
      toast({ title: language === 'ar' ? 'تم حفظ الخدمة' : 'Service saved' });
    },
    onError: () => toast({
      title: language === 'ar' ? 'تعذر حفظ الخدمة' : 'Could not save service',
      variant: 'destructive',
    }),
  });

  const deleteAgriServiceMutation = useMutation({
    mutationFn: (id: number) => agriService.deleteService(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['agri-services'] });
      toast({ title: language === 'ar' ? 'تم حذف الخدمة' : 'Service deleted' });
    },
    onError: () => toast({
      title: language === 'ar' ? 'تعذر حذف الخدمة' : 'Could not delete service',
      variant: 'destructive',
    }),
  });

  React.useEffect(() => {
    setActiveTab(isAgriBusiness ? 'crops' : 'products');
    if (isAgriBusiness) {
      setStockFilter('all');
      setWarehouseFilter('all');
      setSortBy('created_desc');
    }
  }, [isAgriBusiness]);

  // المستودع النشط
  const activeWarehouseId = useMemo<number | null>(() => {
    if (isAgriBusiness) return null;
    if (warehouseFilter !== 'all') return Number(warehouseFilter);
    // if (currentWarehouse?.id) return Number(currentWarehouse.id);
    return null;
  }, [isAgriBusiness, warehouseFilter, currentWarehouse?.id]);

  /* ========== جلب المنتجات ========== */
  const {
    data: dbProducts = [],
    refetch,
    isLoading: productsLoading,
  } = useQuery({
    queryKey: [
      'inventory-products',
      hasAllBranchAccess,
      selectedCategory,
      categoryFilter,
      statusFilter,
      warehouseFilter,
      currentBranch?.id,
      currentWarehouse?.id,
      searchQuery,
    ],
    queryFn: async () => {
      try {
        const payload: any = {
          orderBy: 'id',
          orderByDirection: 'asc',
          perPage: 100,
          paginate: false,
          delete: false,
          filters: {},
        };

        if (selectedCategory && selectedCategory !== 'all') {
          payload.filters.category_id = parseInt(selectedCategory);
        } else if (categoryFilter && categoryFilter !== 'all') {
          payload.filters.category_id = parseInt(categoryFilter);
        }

        if (statusFilter !== 'all') {
          payload.filters.active = statusFilter === 'active';
        }

        if (currentBranch?.id && !hasAllBranchAccess) payload.filters.branch_id = parseInt(String(currentBranch.id));

        if (activeWarehouseId) {
          payload.filters.stock_warehouse_id = activeWarehouseId;
        }

        if (searchQuery.trim()) {
          payload.filters.name = searchQuery.trim();
        }

        const response = await api.post('/product/index', payload);
        return response.data.data || [];
      } catch (error) {
        console.error('❌ Error fetching products:', error);
        toast({
          title: language === 'ar' ? 'خطأ في جلب المنتجات' : 'Error fetching products',
          variant: 'destructive',
        });
        return [];
      }
    },
  });

  /* ========== جلب التصنيفات ========== */
  const { data: categories = [], isLoading: categoriesLoading } = useQuery({
    queryKey: ['categories-filter'],
    queryFn: async () => {
      try {
        const response = await api.post('/category/index', {
          filters: {},
          orderBy: 'id',
          orderByDirection: 'asc',
          perPage: 100,
          paginate: false,
        });
        return response.data.data || [];
      } catch (error) {
        toast({
          title: language === 'ar' ? 'خطأ في جلب التصنيفات' : 'Error fetching categories',
          variant: 'destructive',
        });
        return [];
      }
    },
  });

  /* ========== جلب الفروع ========== */
  const { data: branches = [], isLoading: loadingBranches } = useQuery({
    queryKey: ['branches'],
    queryFn: async () => {
      try {
        const response = await api.post('/branch/index', {
          filters: {},
          orderBy: 'id',
          orderByDirection: 'asc',
          perPage: 100,
          paginate: false,
        });
        return response.data.data || [];
      } catch {
        return [];
      }
    },
  });

  /* ========== جلب المستودعات ========== */
  const { data: warehouses = [], isLoading: loadingWarehouses } = useQuery({
    queryKey: ['warehouses'],
    queryFn: async () => {
      try {
        const response = await api.post('/warehouse/index', {
          filters: {},
          orderBy: 'id',
          orderByDirection: 'asc',
          perPage: 100,
          paginate: false,
        });
        return response.data.data || [];
      } catch {
        return [];
      }
    },
  });

  const dbCategories = categories;

  const products: Product[] = useMemo(() => {
    return dbProducts.map((product: any) => {
      const transformed: any = transformApiProduct(product);

      // نحتفظ بكميات كل المخازن
      transformed.warehouseStocks = product.warehouse_stocks || {};

      if (activeWarehouseId) {
        const ws = product.warehouse_stocks || {};
        transformed.stock =
          product.display_stock !== undefined && product.display_stock !== null
            ? Number(product.display_stock) || 0
            : Number(ws[activeWarehouseId] ?? 0);
      }

      return transformed as Product;
    });
  }, [dbProducts, activeWarehouseId]);

  /* ========== فلترة المنتجات ========== */
  const filteredProducts = useMemo(() => {
    let filtered = products.filter((product) => {
      const raw = dbProducts.find((item: any) => String(item.id) === String(product.id));
      const productType = raw?.product_type || 'good';
      if (activeTab === 'materials') {
        if (productType !== 'material') return false;
      } else if (activeTab === 'products' || activeTab === 'crops') {
        if (productType === 'material') return false;
      }
      const query = searchQuery.trim().toLocaleLowerCase();
      const matchesSearch =
        query === '' ||
        product.name.toLocaleLowerCase().includes(query) ||
        (product.nameAr || '').toLocaleLowerCase().includes(query) ||
        product.sku.toLocaleLowerCase().includes(query) ||
        (product.barcode && product.barcode.toLocaleLowerCase().includes(query));

      let matchesStock = true;
      if (!isAgriBusiness) {
        if (stockFilter === 'in_stock') matchesStock = product.stock > 10;
        else if (stockFilter === 'low_stock')
          matchesStock = product.stock > 0 && product.stock <= 10;
        else if (stockFilter === 'out_of_stock') matchesStock = product.stock === 0;
        else if (stockFilter === 'minimum_stock')
          matchesStock = product.stock <= (product.minStock ?? 5);
      }

      return matchesSearch && matchesStock;
    });

    filtered = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return (language === 'ar' ? a.nameAr : a.name).localeCompare(
            language === 'ar' ? b.nameAr : b.name
          );
        case 'name_desc':
          return (language === 'ar' ? b.nameAr : b.name).localeCompare(
            language === 'ar' ? a.nameAr : a.name
          );
        case 'barcode_asc':
          return (a.barcode || '').localeCompare(b.barcode || '');
        case 'barcode_desc':
          return (b.barcode || '').localeCompare(a.barcode || '');
        case 'stock_asc':
          return a.stock - b.stock;
        case 'stock_desc':
          return b.stock - a.stock;
        case 'price_asc':
          return a.price - b.price;
        case 'price_desc':
          return b.price - a.price;
        case 'sku_asc':
          return a.sku.localeCompare(b.sku);
        case 'sku_desc':
          return b.sku.localeCompare(a.sku);
        case 'created_desc':
        default:
          return 0;
      }
    });

    return filtered;
  }, [products, dbProducts, activeTab, searchQuery, stockFilter, sortBy, language, isAgriBusiness]);

  /* ========== Pagination ========== */
  const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter, stockFilter, categoryFilter, warehouseFilter, sortBy, selectedCategory]);

  const handlePageChange = (page: number) => setCurrentPage(page);

  const clearFilters = () => {
    setStatusFilter('all');
    setStockFilter('all');
    setCategoryFilter('all');
    setWarehouseFilter('all');
    setSelectedCategory(null);
    setSearchQuery('');
    setSortBy('created_desc');
  };

  /* ========== تصدير الحد الأدنى Excel ========== */
  const exportMinimumStockToExcel = () => {
    const minimumStockProducts = filteredProducts.filter(
      (product) => product.stock <= (product.minStock ?? 5)
    );
    if (minimumStockProducts.length === 0) {
      toast({
        title: language === 'ar' ? 'لا توجد منتجات للتصدير' : 'No products to export',
        description:
          language === 'ar'
            ? 'لا توجد منتجات وصلت إلى الحد الأدنى للمخزون.'
            : 'No products have reached their minimum stock level.',
        variant: 'destructive',
      });
      return;
    }

    const rows = minimumStockProducts.map((product) =>
      language === 'ar'
        ? {
          'اسم المنتج': product.nameAr || product.name,
          'كود المنتج': product.sku,
          الباركود: product.barcode || '',
          التصنيف: product.categoryAr || product.category,
          'الكمية الحالية': product.stock,
          'الحد الأدنى للمخزون': product.minStock ?? 5,
        }
        : {
          'Product name': product.name,
          SKU: product.sku,
          Barcode: product.barcode || '',
          Category: product.category,
          'Current stock': product.stock,
          'Minimum stock': product.minStock ?? 5,
        }
    );
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      language === 'ar' ? 'الحد الأدنى' : 'Minimum Stock'
    );
    XLSX.writeFile(
      workbook,
      `minimum-stock-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    toast({
      title: language === 'ar' ? 'تم تصدير ملف Excel' : 'Excel export complete',
      description:
        language === 'ar'
          ? `تم تصدير ${minimumStockProducts.length} منتج.`
          : `Exported ${minimumStockProducts.length} products.`,
    });
  };

  /* ========== تصدير كل المنتجات Excel ========== */
  const exportAllProductsToExcel = () => {
    if (filteredProducts.length === 0) {
      toast({
        title: language === 'ar' ? 'لا توجد منتجات للتصدير' : 'No products to export',
        variant: 'destructive',
      });
      return;
    }

    // أسماء الفروع التابع لها المنتج (من بيانات الـ API الأصلية)
    const getBranchNames = (productId: string | number): string => {
      const raw: any = dbProducts.find((p: any) => String(p.id) === String(productId));
      if (!raw) return '';

      const ids = new Set<string>();
      if (Array.isArray(raw.branch_ids)) raw.branch_ids.forEach((id: any) => ids.add(String(id)));
      if (Array.isArray(raw.branches)) {
        raw.branches.forEach((b: any) => ids.add(String(typeof b === 'object' ? b.id : b)));
      }
      const singleBranchId = raw.branch?.id ?? raw.branch_id;
      if (singleBranchId) ids.add(String(typeof singleBranchId === 'object' ? singleBranchId.id : singleBranchId));
      if (Array.isArray(raw.branch_prices)) {
        raw.branch_prices.forEach((bp: any) => bp?.branch_id && ids.add(String(bp.branch_id)));
      }

      return Array.from(ids)
        .map((id) => {
          const branch: any = branches.find((b: any) => String(b.id) === id);
          if (!branch) return `#${id}`;
          return language === 'ar' ? branch.name_ar || branch.name : branch.name;
        })
        .join(' - ');
    };

    // عمود لكل مخزن (اسم المخزن) وقيمته كمية المنتج في المخزن ده
    const warehouseColumns = (() => {
      const used = new Set<string>();
      return warehouses.map((w: any) => {
        const name = (language === 'ar' ? w.name_ar || w.name : w.name) || `#${w.id}`;
        let label = language === 'ar' ? `كمية - ${name}` : `Stock - ${name}`;
        if (used.has(label)) label = `${label} (#${w.id})`;
        used.add(label);
        return { id: String(w.id), label };
      });
    })();

    const getWarehouseStocks = (productId: string | number): Record<string, number> => {
      const raw: any = dbProducts.find((p: any) => String(p.id) === String(productId));
      const ws =
        raw?.warehouse_stocks &&
          typeof raw.warehouse_stocks === 'object' &&
          !Array.isArray(raw.warehouse_stocks)
          ? raw.warehouse_stocks
          : {};
      const result: Record<string, number> = {};
      warehouseColumns.forEach((col) => {
        result[col.label] = Number(ws[col.id]) || 0;
      });
      return result;
    };

    const rows = filteredProducts.map((product: any) =>
      language === 'ar'
        ? {
          'اسم المنتج': product.nameAr || product.name,
          'كود المنتج': product.sku,
          الباركود: product.barcode || '',
          التصنيف: product.categoryAr || product.category || '',
          الفرع: getBranchNames(product.id),
          'سعر التكلفة': product.cost ?? 0,
          'سعر البيع': product.price ?? 0,
          'الكمية الحالية': product.stock ?? 0,
          ...getWarehouseStocks(product.id),
          'الحد الأدنى للمخزون': product.minStock ?? 5,
          الحالة: product.status === 'active' ? 'نشط' : 'غير نشط',
        }
        : {
          'Product name': product.name,
          SKU: product.sku,
          Barcode: product.barcode || '',
          Category: product.category || '',
          Branch: getBranchNames(product.id),
          Cost: product.cost ?? 0,
          Price: product.price ?? 0,
          'Current stock': product.stock ?? 0,
          ...getWarehouseStocks(product.id),
          'Minimum stock': product.minStock ?? 5,
          Status: product.status === 'active' ? 'Active' : 'Inactive',
        }
    );

    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      language === 'ar' ? 'المنتجات' : 'Products'
    );
    XLSX.writeFile(
      workbook,
      `products-${new Date().toISOString().slice(0, 10)}.xlsx`
    );

    toast({
      title: language === 'ar' ? 'تم تصدير ملف Excel' : 'Excel export complete',
      description:
        language === 'ar'
          ? `تم تصدير ${filteredProducts.length} منتج.`
          : `Exported ${filteredProducts.length} products.`,
    });
  };

  const hasActiveFilters =
    statusFilter !== 'all' ||
    (!isAgriBusiness && stockFilter !== 'all') ||
    categoryFilter !== 'all' ||
    (!isAgriBusiness && warehouseFilter !== 'all') ||
    selectedCategory !== null ||
    searchQuery !== '' ||
    sortBy !== 'created_desc';

  /* ========== إضافة منتج ========== */
  const handleAddProduct = () => {
    setEditProduct(null);
    setShowProductForm(true);
  };

  const handleAddMaterial = () => {
    if (!isManufacturingBusiness) return;
    setEditProduct({
      id: undefined,
      name: '',
      nameAr: '',
      description: '',
      descriptionAr: '',
      sku: '',
      barcode: '',
      categoryId: '',
      main_unit_id: '',
      price: 0,
      cost: 0,
      hasVariants: false,
      variants: [],
      selectedSizes: [],
      selectedColors: [],
      stock: 0,
      reorderPoint: 0,
      status: 'active',
      branchIds: [],
      branchPrices: {},
      warehouseIds: [],
      warehouseStocks: {},
      valuationMethod: 'fifo',
      product_type: 'material',
      package_size: 1,
      package_unit: 'piece',
      package_cost: 0,
      stock_unit: 'piece',
      base_unit: 'piece',
      conversion_factor: 1,
      tracking: 'none',
      dimensions: { unit: 'cm' },
      priceTiers: [],
    });
    setShowProductForm(true);
  };

  /* ========== تعديل منتج ========== */
  const handleEditProduct = async (product: Product) => {
    try {
      const response = await api.get(`/product/${product.id}`);
      const dbProduct = response.data.data;

      if (!dbProduct) {
        toast({
          title: language === 'ar' ? 'خطأ' : 'Error',
          description: language === 'ar' ? 'المنتج غير موجود' : 'Product not found',
          variant: 'destructive',
        });
        return;
      }

      const formData = transformApiProductToFormData(dbProduct);
      formData.main_unit_id = dbProduct.main_unit_id?.toString() || '';

      console.log('✅ [EDIT] warehouse_stocks raw:', dbProduct.warehouse_stocks);
      console.log('✅ [EDIT] warehouseIds:', formData.warehouseIds);
      console.log('✅ [EDIT] warehouseStocks:', formData.warehouseStocks);
      console.log('✅ [EDIT] stock total:', formData.stock);

      setEditProduct(formData);
      setShowProductForm(true);
    } catch (error) {
      console.error('❌ Error fetching product details:', error);
      toast({
        title: language === 'ar' ? 'خطأ' : 'Error',
        description:
          language === 'ar'
            ? 'تعذر جلب بيانات المنتج'
            : 'Failed to fetch product details',
        variant: 'destructive',
      });
    }
  };

  /* ========== حذف منتج ========== */
  const handleDeleteProduct = async (productId: string) => {
    try {
      await api.delete(`/product/delete`, { data: { items: [productId] } });
      toast({
        title: language === 'ar' ? 'تم الحذف بنجاح' : 'Deleted successfully',
      });
      refetch();
    } catch {
      toast({
        title: language === 'ar' ? 'خطأ في الحذف' : 'Delete Error',
        variant: 'destructive',
      });
    }
  };

  /* ========== نسخ منتج ========== */
  const handleDuplicateProduct = (product: Product) => {
    const sourceProduct = dbProducts.find((item: any) => String(item.id) === product.id);
    setEditProduct({
      ...transformApiProductToFormData(sourceProduct || product),
      id: undefined,
      name: `${product.name} (Copy)`,
      nameAr: `${product.nameAr} (نسخة)`,
      sku: `${product.sku}-COPY`,
    });
    setShowProductForm(true);
    toast({
      title: language === 'ar' ? 'تم تجهيز النسخة' : 'Ready to duplicate',
      description:
        language === 'ar' ? 'قم بتعديل البيانات ثم احفظ' : 'Edit data then save',
    });
  };

  const handleViewProduct = (product: Product) => handleEditProduct(product);

  /* ========== طباعة باركود ========== */
  const handlePrintBarcode = (product: Product) => {
    setSelectedProductForPrint({
      id: product.id,
      name: product.name,
      name_ar: product.nameAr,
      sku: product.sku,
      barcode: product.barcode,
      price: product.price,
      stock: product.stock,
    });
    setShowBarcodePrinter(true);
  };

  /* ========== عرض المتغيرات ========== */
  const handleViewVariants = (product: Product) => {
    const dbProduct = dbProducts.find((p: any) => p.id.toString() === product.id);
    setSelectedProductForVariants({
      id: product.id,
      name: product.name,
      nameAr: product.nameAr,
      price: product.price,
      cost: product.cost,
      sku: product.sku,
      stock: product.stock,
      image: product.image,
      imageUrl: product.imageUrl,
      image_url: product.image_url,
      minStock: product.minStock,
      units: dbProduct?.units || [],
    });
    setShowVariantsModal(true);
  };

  /* =========================================================
     ✅ handleSaveProduct — النسخة النهائية المصححة
     ========================================================= */
  const handleSaveProduct = async (formData: ProductFormData) => {
    try {
      const selectedWarehouseIds = [
        ...new Set(
          (formData.warehouseIds ?? [])
            .map((id) => Number(id))
            .filter((id) => Number.isSafeInteger(id) && id > 0)
        ),
      ];

      const warehouseStocksPayload: Record<string, number> = {};

      for (const warehouseId of selectedWarehouseIds) {
        const key = String(warehouseId);
        const rawStock = formData.warehouseStocks?.[key];
        const quantity = Number(rawStock ?? 0);

        if (!Number.isFinite(quantity) || quantity < 0) {
          throw new Error(`Invalid stock for warehouse ${warehouseId}`);
        }

        warehouseStocksPayload[key] = quantity;
      }
      const totalStock = Object.values(warehouseStocksPayload).reduce(
        (sum, quantity) => sum + quantity,
        0
      );

      const rawWarehouseBranchId = typeof currentWarehouse?.branch_id === 'object'
        ? currentWarehouse.branch_id?.id
        : currentWarehouse?.branch_id;
      const candidateBranchId = currentBranch?.id ?? currentWarehouse?.branch?.id ?? rawWarehouseBranchId;
      const numericBranchId = Number(candidateBranchId);
      const productBranchId = Number.isSafeInteger(numericBranchId) && numericBranchId > 0
        ? numericBranchId
        : null;


      const productData: any = {
        name: formData.name,
        description: formData.description || '',
        category_id: formData.categoryId ? parseInt(formData.categoryId) : null,
        branch_id: productBranchId,
        sku: isAgriBusiness ? (formData.sku || `CROP-${Date.now()}`) : formData.sku,
        barcode: isAgriBusiness ? null : formData.barcode || null,
        main_unit_id: isAgriBusiness ? null : formData.main_unit_id ? parseInt(formData.main_unit_id) : null,
        reorder_level: isAgriBusiness ? 0 : formData.product_type === 'material'
          ? Number(formData.reorderPoint) || 0
          : Number(formData.reorderPoint) || 5,
        cost: isAgriBusiness ? 0 : formData.cost || 0,
        price: isAgriBusiness ? 0 : formData.price || 0,
        product_type: isAgriBusiness ? 'good' : formData.product_type,
        package_size: formData.product_type === 'material' ? formData.package_size : null,
        package_unit: formData.product_type === 'material' ? formData.package_unit || null : null,
        package_cost: formData.product_type === 'material' ? formData.package_cost : null,
        stock_unit: formData.stock_unit || null,
        base_unit: formData.base_unit || null,
        conversion_factor: Number(formData.conversion_factor) || 1,
        tracking: formData.tracking,
        dimensions: formData.dimensions,
        prices: isAgriBusiness ? [] : formData.priceTiers.map((tier) => ({
          price_type: tier.price_type,
          min_quantity: Number(tier.min_quantity) || 1,
          price: Number(tier.price) || 0,
          unit_id: tier.unit_id ? Number(tier.unit_id) : null,
        })),
        branch_prices: Object.entries(formData.branchPrices || {})
          .filter(([branchId]) => Number.isSafeInteger(Number(branchId)) && Number(branchId) > 0)
          .map(([branchId, price]) => ({ branch_id: Number(branchId), price: Number(price) || 0 })),
        stock: isAgriBusiness ? 0 : totalStock,
        active: formData.status === 'active',
        has_variants: isAgriBusiness ? false : formData.product_type === 'material' ? false : formData.hasVariants || false,
        branch_ids: formData.branchIds?.length
          ? formData.branchIds.map((id) => parseInt(id))
          : [],
        warehouse_ids: isAgriBusiness ? '[]' : JSON.stringify(selectedWarehouseIds),
        warehouse_stocks: isAgriBusiness ? '{}' : JSON.stringify(warehouseStocksPayload),
        valuation_method: formData.valuationMethod || 'fifo',

        units: [],
      };

      if (formData.nameAr?.trim()) productData.name_ar = formData.nameAr;
      if (formData.descriptionAr?.trim())
        productData.description_ar = formData.descriptionAr;

      if (formData.imageId && formData.imageId > 0) {
        productData.image = formData.imageId;
      } else if (formData.imageUrl?.trim()) {
        productData.image_url = formData.imageUrl;
      }
      if (formData.id) {
        const originalIds = (editProduct?.warehouseIds ?? []).map(Number);
        productData.removed_warehouse_ids = JSON.stringify(
          originalIds.filter((id) => !selectedWarehouseIds.includes(id))
        );
      }
      // ✅ معالجة الـ variants
      if (formData.hasVariants && formData.variants?.length > 0) {
        const enabledVariants = formData.variants.filter((v) => v.enabled);
        if (enabledVariants.length > 0) {
          const unitsMap = new Map();

          enabledVariants.forEach((variant) => {
            const unitId =
              variant.unitId && variant.unitId !== ''
                ? parseInt(variant.unitId)
                : null;
            if (!unitId) return;

            if (!unitsMap.has(unitId)) {
              unitsMap.set(unitId, {
                unit_id: unitId,
                cost_price: variant.cost || formData.cost || 0,
                sell_price: variant.price || formData.price || 0,
                barcode: variant.barcode || `${formData.sku}-${unitId}`,
                colors: [],
              });
            }

            if (variant.colorId && variant.colorId !== '') {
              const colorId = parseInt(variant.colorId);
              const existingColors = unitsMap.get(unitId).colors;
              if (!existingColors.some((c: any) => c.color_id === colorId)) {
                unitsMap.get(unitId).colors.push({
                  color_id: colorId,
                  stock: variant.stock || 0,
                });
              }
            }
          });

          productData.units = Array.from(unitsMap.values());
        }
      }

      let productId = formData.id;
      if (productId) {
        console.log('WAREHOUSE DEBUG', {
          selectedWarehouseIds,
          warehouseStocksPayload,
          warehouseIdsTypes: selectedWarehouseIds.map((id) => typeof id),
          stockKeys: Object.keys(warehouseStocksPayload),
          stock: totalStock,
        });
        const res = await api.put(`/product/${productId}`, productData);
        console.log('PUT result:', res.status, res.data);

        // السيرفر ممكن يرجّع 200 والخطأ جوه الـ body
        if (res.data?.result === 'Error' || res.data?.status === false) {
          throw { response: { data: { message: res.data.message || 'Update failed' } } };
        }

        // اقرأ المنتج تاني وقارن اللي اتحفظ باللي اتبعت
        const check = await api.get(`/product/${productId}`);
        const saved = check.data?.data?.warehouse_stocks || {};
        const mismatch = Object.entries(warehouseStocksPayload).filter(
          ([id, qty]) => Number(saved[id] ?? 0) !== Number(qty)
        );
        console.log('VERIFY saved:', saved, 'sent:', warehouseStocksPayload, 'mismatch:', mismatch);
        if (mismatch.length) {
          throw {
            response: {
              data: {
                message: `السيرفر لم يحفظ الكميات: ${JSON.stringify(mismatch)}`,
              },
            },
          };
        }
      } else {
        const response = await api.post('/product', productData);
        productId = response.data.id;
      }

      queryClient.invalidateQueries({ queryKey: ['inventory-products'] });
      await refetch();

      setShowProductForm(false);
      setEditProduct(null);

      toast({
        title: language === 'ar' ? 'تم الحفظ بنجاح' : 'Saved successfully',
        description:
          isAgriBusiness
            ? language === 'ar'
              ? `تم حفظ المحصول "${formData.name}"`
              : `Crop "${formData.name}" saved`
            : language === 'ar'
              ? `تم حفظ المنتج "${formData.name}" — إجمالي المخزون: ${totalStock}`
              : `Product "${formData.name}" saved — total stock: ${totalStock}`,
      });
    } catch (error: any) {
      let errorMessage = 'Unknown error';
      if (error.response?.data?.message) errorMessage = error.response.data.message;
      else if (error.response?.data?.errors)
        errorMessage = Object.values(error.response.data.errors).flat().join(', ');
      else if (error.message) errorMessage = error.message;

      toast({
        title: language === 'ar' ? 'خطأ في الحفظ' : 'Save Error',
        description: errorMessage,
        variant: 'destructive',
      });
      throw error;
    }
  };

  const handleBarcodeProductFound = (product: any) => {
    const found = products.find((p) => p.id === product.id);
    if (found) handleEditProduct(found);
  };

  const barcodeProducts = dbProducts.map((p: any) => ({
    id: p.id,
    name: p.name,
    name_ar: p.name_ar,
    sku: p.sku,
    barcode: p.barcode,
    price: Number(p.price),
    stock: p.stock,
  }));

  const isLoading = productsLoading || categoriesLoading;

  return (
    <MainLayout activeItem="inventory">
      <div className="h-full flex flex-col gap-4">
        <ModuleHeader
          eyebrow={isAgriBusiness
            ? language === 'ar' ? 'إدارة المحاصيل' : 'Crop management'
            : language === 'ar' ? 'دورة المخزون' : 'Inventory cycle'}
          title={isAgriBusiness
            ? language === 'ar' ? 'المحاصيل' : 'Crops'
            : language === 'ar' ? 'المخزون والمنتجات' : 'Inventory & products'}
          description={
            isAgriBusiness
              ? language === 'ar'
                ? 'كتالوج المحاصيل المستخدمة في عقود الاستثمار الزراعي.'
                : 'Crop catalog used in agricultural investment contracts.'
              : language === 'ar'
                ? 'المنتجات والتصنيفات والتحويلات والجرد في مساحة تشغيل واحدة.'
                : 'Products, categories, transfers and counts in one operating workspace.'
          }
          icon={<Package className="h-5 w-5" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {!isAgriBusiness && activeTab === 'products' && (
                <Button type="button" variant="outline" className="rounded-lg" onClick={() => setShowQuickProductEdit(true)}>
                  <SlidersHorizontal size={16} className="me-2" />
                  {language === 'ar' ? 'تحديث سريع' : 'Quick update'}
                </Button>
              )}
              {(!isAgriBusiness || activeTab === 'crops') && <Button onClick={activeTab === 'materials' && isManufacturingBusiness ? handleAddMaterial : handleAddProduct} className="rounded-lg">
                <Plus size={16} className="me-2" />
                {isAgriBusiness
                  ? language === 'ar' ? 'إضافة محصول' : 'Add crop'
                  : language === 'ar'
                    ? activeTab === 'materials' ? 'إضافة خامة' : 'إضافة منتج'
                    : activeTab === 'materials' ? 'Add material' : 'Add product'}
              </Button>}
            </div>
          }
        />

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
          <ModuleTabs
            value={activeTab}
            onChange={setActiveTab}
            tabs={[
              { value: isAgriBusiness ? 'crops' : 'products', label: isAgriBusiness ? language === 'ar' ? 'المحاصيل' : 'Crops' : language === 'ar' ? 'المنتجات' : 'Products', icon: <Package size={14} /> },
              ...(isAgriBusiness ? [{ value: 'secondary-services', label: language === 'ar' ? 'الخدمات الثانوية' : 'Secondary services', icon: <Sprout size={14} /> }] : []),
              ...(!isAgriBusiness && isManufacturingBusiness ? [{ value: 'materials', label: language === 'ar' ? 'الخامات' : 'Materials', icon: <Palette size={14} /> }] : []),
              ...(!isAgriBusiness ? [
                { value: 'transfers', label: language === 'ar' ? 'التحويلات' : 'Transfers', icon: <ArrowRightLeft size={14} /> },
                { value: 'count', label: language === 'ar' ? 'الجرد' : 'Stock count', icon: <ClipboardList size={14} /> },
                { value: 'alerts', label: language === 'ar' ? 'التنبيهات' : 'Alerts', icon: <Bell size={14} /> },
                { value: 'variants', label: language === 'ar' ? 'الوحدات والمتغيرات' : 'Variants', icon: <Palette size={14} /> },
                { value: 'barcode', label: language === 'ar' ? 'الباركود' : 'Barcode', icon: <Tag size={14} /> },
                { value: 'promotions', label: language === 'ar' ? 'العروض' : 'Promotions', icon: <Gift size={14} /> },
                { value: 'automotive-services', label: language === 'ar' ? 'خدمات السيارات' : 'Auto services', icon: <CarFront size={14} /> },
                { value: 'transferRequests', label: language === 'ar' ? 'طلبات النقل' : 'Transfer requests', icon: <ArrowRightLeft size={14} /> },
                { value: 'warehouseReports', label: language === 'ar' ? 'تقارير المخازن' : 'Warehouse reports', icon: <FileSpreadsheet size={14} /> },
                { value: 'productLedger', label: language === 'ar' ? 'كشف حركات المنتج' : 'Product ledger', icon: <Search size={14} /> },
              ] : []),
            ]}
          />

          {!isAgriBusiness && isManufacturingBusiness && <TabsContent value="materials" className="flex-1 flex flex-col mt-2">
            <Card className="flex-1 overflow-hidden border-border">
              <CardContent className="h-full p-0">
                {isLoading ? (
                  <div className="flex h-64 items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : (
                  <ProductList
                    products={paginatedProducts}
                    isAgriBusiness={isAgriBusiness}
                    onEdit={handleEditProduct}
                    onDelete={handleDeleteProduct}
                    onDuplicate={handleDuplicateProduct}
                    onView={handleViewProduct}
                    onPrintBarcode={handlePrintBarcode}
                    onViewVariants={handleViewVariants}
                    currentPage={currentPage}
                    totalPages={totalPages}
                    onPageChange={handlePageChange}
                    totalProducts={filteredProducts.length}
                    itemsPerPage={ITEMS_PER_PAGE}
                  />
                )}
                {!isLoading && filteredProducts.length === 0 && (
                  <div className="p-10 text-center text-sm text-muted-foreground">
                    {language === 'ar'
                      ? 'لا توجد خامات مسجلة بعد. اضغط «إضافة خامة» للبدء.'
                      : 'No materials registered yet. Click "Add material" to start.'}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>}

          <TabsContent value={isAgriBusiness ? 'crops' : 'products'} className="flex-1 flex flex-col mt-2">
            <Card className="mb-4">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Filter size={18} className="text-muted-foreground" />
                  <span className="font-medium text-foreground">
                    {isAgriBusiness
                      ? language === 'ar' ? 'البحث والتصفية' : 'Search and filters'
                      : language === 'ar' ? 'تصفية المنتجات' : 'Filter Products'}
                  </span>
                  {hasActiveFilters && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearFilters}
                      className="ms-auto text-destructive hover:text-destructive"
                    >
                      <X size={14} className="me-1" />
                      {language === 'ar' ? 'مسح الفلاتر' : 'Clear Filters'}
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="col-span-2">
                    <div className="relative">
                      <Search
                        className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                        size={16}
                      />
                      <Input
                        placeholder={
                          isAgriBusiness
                            ? language === 'ar' ? 'بحث باسم المحصول...' : 'Search crops by name...'
                            : language === 'ar'
                              ? 'بحث بالباركود أو الاسم أو SKU...'
                              : 'Search by barcode, name, or SKU...'
                        }
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="ps-9 h-9"
                      />
                    </div>
                  </div>

                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder={language === 'ar' ? 'التصنيف' : 'Category'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {language === 'ar' ? 'جميع التصنيفات' : 'All Categories'}
                      </SelectItem>
                      {categories.map((cat: any) => (
                        <SelectItem key={cat.id} value={cat.id.toString()}>
                          {language === 'ar' ? cat.name_ar || cat.name : cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder={language === 'ar' ? 'الحالة' : 'Status'} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {language === 'ar' ? 'جميع الحالات' : 'All Status'}
                      </SelectItem>
                      <SelectItem value="active">
                        {language === 'ar' ? 'نشط' : 'Active'}
                      </SelectItem>
                      <SelectItem value="inactive">
                        {language === 'ar' ? 'غير نشط' : 'Inactive'}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {!isAgriBusiness && <div className="mt-3 flex flex-col gap-3 md:flex-row">
                  <Select value={stockFilter} onValueChange={setStockFilter}>
                    <SelectTrigger className="h-9 w-full md:w-64">
                      <SelectValue
                        placeholder={language === 'ar' ? 'حالة المخزون' : 'Stock level'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {language === 'ar' ? 'كل مستويات المخزون' : 'All stock levels'}
                      </SelectItem>
                      <SelectItem value="in_stock">
                        {language === 'ar' ? 'متوفر' : 'In stock'}
                      </SelectItem>
                      <SelectItem value="low_stock">
                        {language === 'ar' ? 'مخزون منخفض (10 أو أقل)' : 'Low stock (10 or less)'}
                      </SelectItem>
                      <SelectItem value="out_of_stock">
                        {language === 'ar' ? 'نفد المخزون' : 'Out of stock'}
                      </SelectItem>
                      <SelectItem value="minimum_stock">
                        {language === 'ar' ? 'الحد الأدنى للمخزون' : 'Minimum stock'}
                      </SelectItem>
                    </SelectContent>
                  </Select>

                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 gap-2"
                    onClick={exportMinimumStockToExcel}
                    disabled={stockFilter !== 'minimum_stock' || filteredProducts.length === 0}
                  >
                    <FileSpreadsheet size={16} />
                    {language === 'ar'
                      ? 'تنزيل نتائج الحد الأدنى Excel'
                      : 'Export minimum stock to Excel'}
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 gap-2"
                    onClick={exportAllProductsToExcel}
                    disabled={filteredProducts.length === 0}
                  >
                    <FileSpreadsheet size={16} />
                    {language === 'ar'
                      ? 'تصدير كل المنتجات Excel'
                      : 'Export all products to Excel'}
                  </Button>
                </div>}

                {/* Warehouse Filter */}
                {!isAgriBusiness && <div className="mt-3">
                  <Select value={warehouseFilter} onValueChange={setWarehouseFilter}>
                    <SelectTrigger className="h-9 w-full md:w-64">
                      <SelectValue
                        placeholder={language === 'ar' ? 'المستودع' : 'Warehouse'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">
                        {language === 'ar'
                          ? currentWarehouse?.id
                            ? 'المستودع الحالي'
                            : 'جميع المخازن'
                          : currentWarehouse?.id
                            ? 'Current warehouse'
                            : 'All Warehouses'}
                      </SelectItem>
                      {warehouses.map((warehouse: any) => (
                        <SelectItem key={warehouse.id} value={warehouse.id.toString()}>
                          {language === 'ar'
                            ? warehouse.name_ar || warehouse.name
                            : warehouse.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {activeWarehouseId && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {language === 'ar'
                        ? `عرض المخزون من: ${warehouses.find((w: any) => Number(w.id) === activeWarehouseId)
                          ?.name || `#${activeWarehouseId}`
                        }`
                        : `Showing stock from: ${warehouses.find((w: any) => Number(w.id) === activeWarehouseId)
                          ?.name || `#${activeWarehouseId}`
                        }`}
                    </p>
                  )}
                </div>}
              </CardContent>
            </Card>

            <div className="flex-1 flex gap-4 min-h-0">
              <div
                className={cn(
                  'flex-shrink-0 hidden lg:block transition-all duration-300',
                  isCategoryCollapsed ? 'w-12' : 'w-66'
                )}
              >
                <CategoryManager
                  selectedCategory={selectedCategory}
                  onSelectCategory={setSelectedCategory}
                  isCollapsed={isCategoryCollapsed}
                  onCollapseChange={setIsCategoryCollapsed}
                />
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                <div className="flex-1 bg-card rounded-xl border border-border overflow-hidden">
                  {isLoading ? (
                    <div className="flex items-center justify-center h-64">
                      <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : (
                    <ProductList
                      products={paginatedProducts}
                      isAgriBusiness={isAgriBusiness}
                      onEdit={handleEditProduct}
                      onDelete={handleDeleteProduct}
                      onDuplicate={handleDuplicateProduct}
                      onView={handleViewProduct}
                      onPrintBarcode={handlePrintBarcode}
                      onViewVariants={handleViewVariants}
                      currentPage={currentPage}
                      totalPages={totalPages}
                      onPageChange={handlePageChange}
                      totalProducts={filteredProducts.length}
                      itemsPerPage={ITEMS_PER_PAGE}
                    />
                  )}
                </div>
              </div>
            </div>
          </TabsContent>

          {isAgriBusiness && <TabsContent value="secondary-services" className="flex-1 mt-2">
            <Card className="border-border">
              <CardContent className="space-y-5 p-4 md:p-6">
                <div>
                  <h2 className="text-lg font-semibold">{language === 'ar' ? 'الخدمات الثانوية' : 'Secondary services'}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {language === 'ar' ? 'إدارة الخدمات التي يمكن إضافتها إلى عقود الاستثمار الزراعي.' : 'Manage services that can be added to agricultural investment contracts.'}
                  </p>
                </div>

                <form
                  className="flex flex-col gap-2 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (secondaryServiceName.trim()) saveAgriServiceMutation.mutate();
                  }}
                >
                  <Input
                    value={secondaryServiceName}
                    onChange={(event) => setSecondaryServiceName(event.target.value)}
                    placeholder={language === 'ar' ? 'اسم الخدمة الثانوية' : 'Secondary service name'}
                    aria-label={language === 'ar' ? 'اسم الخدمة الثانوية' : 'Secondary service name'}
                    className="sm:max-w-md"
                  />
                  <Button type="submit" disabled={!secondaryServiceName.trim() || saveAgriServiceMutation.isPending} className="gap-2">
                    <Plus size={16} />
                    {editingSecondaryService
                      ? language === 'ar' ? 'حفظ التعديل' : 'Save changes'
                      : language === 'ar' ? 'إضافة خدمة' : 'Add service'}
                  </Button>
                  {editingSecondaryService && <Button
                    type="button"
                    variant="outline"
                    onClick={() => { setEditingSecondaryService(null); setSecondaryServiceName(''); }}
                  >
                    {language === 'ar' ? 'إلغاء' : 'Cancel'}
                  </Button>}
                </form>

                {agriServicesLoading ? (
                  <div className="flex h-32 items-center justify-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : agriServicesError ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center">
                    <p className="text-sm text-destructive">{language === 'ar' ? 'تعذر تحميل الخدمات الثانوية.' : 'Could not load secondary services.'}</p>
                    <Button type="button" variant="outline" size="sm" onClick={() => refetchAgriServices()}>
                      {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
                    </Button>
                  </div>
                ) : agriServices.length ? (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {agriServices.map((service) => <div key={service.id} className="flex items-center justify-between gap-3 rounded-xl border bg-card p-4">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{language === 'ar' ? service.name_ar || service.name : service.name}</p>
                        <Badge variant={service.active ? 'default' : 'secondary'} className="mt-2">
                          {service.active ? language === 'ar' ? 'نشطة' : 'Active' : language === 'ar' ? 'متوقفة' : 'Inactive'}
                        </Badge>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          title={language === 'ar' ? 'تعديل الخدمة' : 'Edit service'}
                          onClick={() => {
                            setEditingSecondaryService(service);
                            setSecondaryServiceName(language === 'ar' ? service.name_ar || service.name : service.name);
                          }}
                        >
                          <Pencil size={16} />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          title={language === 'ar' ? 'حذف الخدمة' : 'Delete service'}
                          disabled={deleteAgriServiceMutation.isPending}
                          onClick={() => {
                            const confirmed = window.confirm(language === 'ar' ? `هل تريد حذف خدمة "${service.name_ar || service.name}"؟` : `Delete service "${service.name}"?`);
                            if (confirmed) deleteAgriServiceMutation.mutate(service.id);
                          }}
                        >
                          <Trash2 size={16} />
                        </Button>
                      </div>
                    </div>)}
                  </div>
                ) : (
                  <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
                    {language === 'ar' ? 'لا توجد خدمات ثانوية بعد. أضف أول خدمة من الأعلى.' : 'No secondary services yet. Add the first service above.'}
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>}

          {!isAgriBusiness && <>
          <TabsContent value="transfers" className="flex-1 mt-2">
            <Card className="shadow-md border-border">
              <CardContent className="p-4">
                <StockTransfer />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="alerts" className="flex-1 mt-2">
            <Card className="shadow-md border-border">
              <CardContent className="p-4">
                <LowStockAlerts />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="count" className="flex-1 mt-2">
            <Card className="shadow-md border-border">
              <CardContent className="p-4">
                <InventoryCount />
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="automotive-services" className="flex-1 mt-2">
            <AutomotiveServicesInventory />
          </TabsContent>

          <TabsContent value="variants" className="flex-1 mt-2">
            <UnitsVariantsManager />
          </TabsContent>

          <TabsContent value="barcode" className="flex-1 mt-2">
            <BarcodePrintingCenter />
          </TabsContent>

          <TabsContent value="promotions" className="flex-1 mt-2">
            <PromotionsManager />
          </TabsContent>

          <TabsContent value="transferRequests" className="flex-1 mt-2">
            <InventoryTransferRequestsView />
          </TabsContent>

          <TabsContent value="warehouseReports" className="flex-1 mt-2">
            <WarehouseReportsView />
          </TabsContent>

          <TabsContent value="productLedger" className="flex-1 mt-2">
            <ProductLedgerView />
          </TabsContent>
          </>}
        </Tabs>
      </div>

      <ProductForm
        isOpen={showProductForm}
        onClose={() => {
          setShowProductForm(false);
          setEditProduct(null);
        }}
        onSave={handleSaveProduct}
        editProduct={editProduct}
        branches={branches}
        warehouses={warehouses}
        categories={dbCategories}
        isLoadingBranches={loadingBranches}
        isLoadingWarehouses={loadingWarehouses}
        isLoadingCategories={categoriesLoading}
      />

      <QuickProductEditDialog
        open={showQuickProductEdit}
        onOpenChange={setShowQuickProductEdit}
        language={language}
        onSaved={() => {
          void refetch();
          void queryClient.invalidateQueries({ queryKey: ['inventory-products'] });
        }}
      />

      <BarcodeScanner
        isOpen={showBarcodeScanner}
        onClose={() => setShowBarcodeScanner(false)}
        onProductFound={handleBarcodeProductFound}
        products={barcodeProducts}
      />

      <BarcodeLabelPrinter
        isOpen={showBarcodePrinter}
        onClose={() => {
          setShowBarcodePrinter(false);
          setSelectedProductForPrint(null);
        }}
        products={barcodeProducts}
        selectedProduct={selectedProductForPrint}
      />

      <ProductVariantsModal
        isOpen={showVariantsModal}
        onClose={() => {
          setShowVariantsModal(false);
          setSelectedProductForVariants(null);
        }}
        product={selectedProductForVariants}
        onEditProduct={() => {
          setShowVariantsModal(false);
          if (selectedProductForVariants) {
            const found = products.find(
              (p) => p.id === selectedProductForVariants.id
            );
            if (found) handleEditProduct(found);
          }
        }}
      />
    </MainLayout>
  );
};

export default Inventory;
