/* eslint-disable @typescript-eslint/no-explicit-any */
// POS.tsx - النسخة الكاملة مع دعم vehicle_sizes الديناميكية

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Cookies from 'js-cookie';
import { useLanguage } from '@/contexts/LanguageContext';
import { useApp } from '@/contexts/AppContext';
import { useRegionalSettings } from '@/contexts/RegionalSettingsContext';
import { useCurrencyTax } from '@/hooks/useCurrencyTax';
import { cn } from '@/lib/utils';
import {
  Search, Barcode, Home, LogOut, Loader2, Crown, Clock, User,
  Truck, RotateCcw, DollarSign, Building2, Wifi, WifiOff, RefreshCw,
  ShoppingBag, AlertCircle, CheckCircle2, Wallet,
  UserCheck, Share2, Menu, MoreHorizontal
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { toast } from '@/hooks/use-toast';
import { useCategories, useProducts, useProductByBarcode, Product } from '@/hooks/usePOSData';
import { useNavigate } from 'react-router-dom';
import Sidebar from '@/components/layout/Sidebar';
import { SidebarProvider } from '@/contexts/SidebarContext';
import POSProductGrid from '@/components/pos/POSProductGrid';
import POSCart from '@/components/pos/POSCart';
import POSPaymentModal from '@/components/pos/POSPaymentModal';
import POSHeldOrders from '@/components/pos/POSHeldOrders';
import POSCategories from '@/components/pos/POSCategories';
import POSVariantSelector from '@/components/pos/POSVariantSelector';
import POSCustomerSelector from '@/components/pos/POSCustomerSelector';
import POSShiftManagement from '@/components/pos/POSShiftManagement';
import POSExpenseDialog from '@/components/pos/POSExpenseDialog';
import POSReturns from '@/components/pos/POSReturns';
import POSShortcutsBar from '@/components/pos/POSShortcutsBar';
import BranchTransferDialog from '@/components/pos/BranchTransferDialog';
import { useAuth } from '@/contexts/AuthContext';
import { usePOSKeyboardShortcuts, getPOSShortcuts } from '@/hooks/usePOSKeyboardShortcuts';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Link } from 'react-router-dom';
import {
  saveOrderOffline,
  getUnsyncedOrders,
  markOrderSynced,
  getOfflineStats
} from '@/lib/offlineDB';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { format } from 'date-fns';
import POSDeliverySelector from '@/components/pos/POSDeliverySelector';
import POSSalesRepSelector from '@/components/pos/POSSalesRepSelector';
import api from '@/lib/api';

// ==================== Interfaces ====================
interface DeliveryMan {
  id: number;
  name: string;
  nameAr?: string;
  phone: string;
  vehicle_type: string;
  vehicle_number?: string;
  created_at?: string;
}

interface CartItem {
  id: string;
  variantId?: string;
  name: string;
  nameAr: string;
  price: number;
  quantity: number;
  sku: string;
  sizeName?: string;
  colorName?: string;
  unitId?: number;
  colorId?: number;
  stock?: number;
  discount_percentage?: number;
  automotive_service_id?: number;
  itemType?: 'product' | 'service';
  priceType?: 'retail' | 'wholesale' | 'credit';
  vehicle_size?: string;
  meter_quantity?: number;
}

interface SalesRepresentative {
  id: number;
  name: string;
  phone: string;
  email: string;
  commission_rate: string;
  active: boolean;
  branch_id: number;
  branch_name: string;
  employee_id: number;
  employee_name: string;
}

interface HeldOrder {
  id: string;
  items: CartItem[];
  total: number;
  heldAt: Date;
  note?: string;
}

interface Customer {
  id: string;
  name: string;
  name_ar: string | null;
  phone: string | null;
  address: string | null;
  loyalty_points: number | null;
}

interface DeliveryPerson {
  id: string;
  name: string;
  nameAr: string;
  phone: string;
}

interface OfflineStats {
  products: number;
  customers: number;
  orders: number;
  categories: number;
  unsyncedOrders: number;
  lastUpdated: string;
}

// ==================== Automotive pricing helpers ====================
const toPositive = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// ✅ نوع الحجم الواحد
type VehicleSize = { name: string; meters: number; price: number };

/**
 * ✅ استخراج الأحجام من أي شكل ممكن (يدور في كل الأماكن)
 */
const getVehicleSizes = (source: any): VehicleSize[] => {
  if (!source) return [];

  const candidates = [
    source?.vehicle_sizes,
    source?.automotive_service?.vehicle_sizes,
    source?.product?.vehicle_sizes,
    source?.product?.automotive_service?.vehicle_sizes,
  ];

  for (const raw of candidates) {
    if (Array.isArray(raw) && raw.length > 0) {
      const cleaned = raw
        .filter((s: any) => s && typeof s.name === 'string' && s.name.trim() !== '')
        .map((s: any) => ({
          name: String(s.name).trim(),
          meters: Number(s.meters) || 0,
          price: Number(s.price) || 0,
        }));
      if (cleaned.length > 0) return cleaned;
    }
  }

  return [];
};

// ✅ السعر الثابت للحجم المختار
const getFixedServicePrice = (source: any, sizeName: string, productPrice?: unknown): number => {
  const sizes = getVehicleSizes(source);
  if (sizes.length > 0) {
    const match = sizes.find((s) => s.name === sizeName);
    if (match && toPositive(match.price) > 0) return toPositive(match.price);
  }
  const config = source?.automotive_service || source;
  const legacy = sizeName === 'large' ? config?.large_vehicle_price : config?.small_vehicle_price;
  return toPositive(legacy) || toPositive(config?.selling_price) || toPositive(productPrice);
};

// ✅ عدد الأمتار للحجم المختار
const getVehicleMeters = (source: any, sizeName: string): number => {
  const sizes = getVehicleSizes(source);
  if (sizes.length > 0) {
    const match = sizes.find((s) => s.name === sizeName);
    if (match && Number(match.meters) > 0) return Number(match.meters);
  }
  const config = source?.automotive_service || source;
  const legacy = sizeName === 'large' ? config?.large_vehicle_quantity : config?.small_vehicle_quantity;
  return Number(legacy) || 1;
};

// ✅ خدمة بدون سعر ثابت
const isManualPriceService = (source: any, productPrice?: unknown): boolean => {
  const config = source?.automotive_service || source;
  if (config?.has_fixed_price === false || config?.is_custom_priced === true) return true;

  const sizes = getVehicleSizes(source);
  if (sizes.length > 0) {
    const allZero = sizes.every((s) => !(toPositive(s.price) > 0));
    if (allZero) {
      return toPositive(config?.selling_price) <= 0 && toPositive(productPrice) <= 0;
    }
    return false;
  }

  return toPositive(config?.selling_price) <= 0 && toPositive(productPrice) <= 0;
};

// ==================== Main Component ====================
const POS: React.FC = () => {
  const { language } = useLanguage();
  const { userBranch, currentBranch, branches, loadingBranches, setCurrentBranch } = useApp();
  const { formatCurrency } = useRegionalSettings();
  const { taxRates } = useCurrencyTax();
  const navigate = useNavigate();

  // ==================== States ====================
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [servicesOnly, setServicesOnly] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [showPayment, setShowPayment] = useState(false);
  const [showHeldOrders, setShowHeldOrders] = useState(false);
  const [showVariantSelector, setShowVariantSelector] = useState(false);
  const [showCustomerSelector, setShowCustomerSelector] = useState(false);
  const [showSalesRepSelector, setShowSalesRepSelector] = useState(false);
  const [showDeliverySelector, setShowDeliverySelector] = useState(false);
  const [selectedProductForVariant, setSelectedProductForVariant] = useState<Product | null>(null);
  const [pendingCartOptions, setPendingCartOptions] = useState<
    { quantity: number; priceType: 'retail' | 'wholesale' | 'credit'; price: number } | null
  >(null);
  const [selectedAutomotiveProduct, setSelectedAutomotiveProduct] = useState<Product | null>(null);
  const [automotiveVehicleSize, setAutomotiveVehicleSize] = useState<string>('');
  const [automotiveMeterQuantity, setAutomotiveMeterQuantity] = useState('1');
  const [automotiveServicePrice, setAutomotiveServicePrice] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [selectedDelivery, setSelectedDelivery] = useState<DeliveryPerson | null>(null);
  const [selectedSalesRep, setSelectedSalesRep] = useState<SalesRepresentative | null>(null);
  const [currentShift, setCurrentShift] = useState<any>(null);
  // ✅ تحميل الوردية الحالية عند فتح POS
  useEffect(() => {
    const loadCurrentShift = async () => {
      try {
        const response = await api.get('/shifts/current');
        if (response.data?.status && response.data?.data) {
          setCurrentShift(response.data.data);
        } else {
          setCurrentShift(null);
        }
      } catch (error: any) {
        if (error?.response?.status !== 404) {
          console.error('❌ Error loading current shift:', error);
        }
        setCurrentShift(null);
      }
    };
    loadCurrentShift();
  }, []);
  const [showReturns, setShowReturns] = useState(false);
  const [showBranchTransfers, setShowBranchTransfers] = useState(false);
  const [showInvoiceTransfers, setShowInvoiceTransfers] = useState(false);
  const [transferInvoices, setTransferInvoices] = useState<any[]>([]);
  const [transferRequests, setTransferRequests] = useState<any[]>([]);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferEmail, setTransferEmail] = useState('');
  const [transferPassword, setTransferPassword] = useState('');
  const [transferEmployee, setTransferEmployee] = useState<any>(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferEmployees, setTransferEmployees] = useState<any[]>([]);
  const [showShiftPanel, setShowShiftPanel] = useState(false);
  const [showExpenseDialog, setShowExpenseDialog] = useState(false);
  const [selectedCartItemIndex, setSelectedCartItemIndex] = useState<number>(-1);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [offlineStats, setOfflineStats] = useState<OfflineStats | null>(null);
  const [showOfflineStats, setShowOfflineStats] = useState(false);

  // ✅ Map: { [serviceId]: vehicle_sizes }
  const [automotiveServicesMap, setAutomotiveServicesMap] = useState<Record<number, VehicleSize[]>>({});

  useEffect(() => {
    if (userBranch || currentBranch || loadingBranches || branches.length === 0) return;
    const defaultBranch = branches.find(branch => branch.is_main || branch.main_branch) || branches[0];
    if (defaultBranch) setCurrentBranch(defaultBranch);
  }, [userBranch, currentBranch, branches, loadingBranches, setCurrentBranch]);

  const [invoiceNumber, setInvoiceNumber] = useState<string>('');
  const [invoiceDiscountPercentage, setInvoiceDiscountPercentage] = useState(0);
  const [invoiceDiscountAmount, setInvoiceDiscountAmount] = useState(0);
  const [extraCharge, setExtraCharge] = useState(0);

  const [isBarcodeScanning, setIsBarcodeScanning] = useState(false);
  const lastScannedBarcode = useRef<string>('');
  const scanTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const { signOut, user, enabledModules, permissions } = useAuth();
  const canManagePosDiscounts = Boolean(user?.super_admin)
    || ['admin', 'administrator', 'tenant_admin', 'company_admin'].includes(String(user?.role || '').toLowerCase())
    || permissions.includes('*')
    || permissions.includes('sales.pos_discount.apply');

  const handleMobileNavigate = (item: string) => {
    const routes: Record<string, string> = {
      dashboard: '/dashboard', pos: '/pos', inventory: '/inventory', sales: '/sales',
      purchasing: '/purchasing', finance: '/finance', hr: '/hr', crm: '/crm',
      whatsapp: '/whatsapp', 'google-integrations': '/google-integrations', calendar: '/calendar',
      tasks: '/tasks', reports: '/reports', 'employee-financial-reports': '/employee-financial-reports',
      'unified-financial-reports': '/unified-financial-reports', 'warehouse-reports': '/warehouse-reports',
      automotive: '/automotive', settings: '/settings', 'access-control': '/access-control',
      'my-access': '/my-access', 'super-admin': '/super-admin', posreturn: '/POSRetrun',
      manufacturing: '/manufacturing', manufacturingSetup: '/manufacturing/setup',
      productLedger: '/product-ledger', representative: '/representative', projects: '/projects', workflow: '/workflow',
    };
    navigate(routes[item] || '/dashboard');
    setMobileNavOpen(false);
  };

  useEffect(() => {
    if (!canManagePosDiscounts) {
      setInvoiceDiscountPercentage(0);
      setInvoiceDiscountAmount(0);
      setCartItems(items => items.map(item => ({ ...item, discount_percentage: 0 })));
    }
  }, [canManagePosDiscounts]);

  const [branchDetails, setBranchDetails] = useState<{
    phone?: string | null;
    address?: string | null;
    address_ar?: string | null;
  } | null>(null);

  useEffect(() => {
    const fetchBranchDetails = async () => {
      const branch = userBranch || currentBranch;
      if (!branch?.id) return;
      try {
        const response = await api.get(`/branch/${branch.id}`);
        if (response.data?.data) {
          setBranchDetails({
            phone: response.data.data.phone,
            address: response.data.data.address,
            address_ar: response.data.data.address_ar
          });
        }
      } catch (error) {
        console.error('Error fetching branch details:', error);
      }
    };
    fetchBranchDetails();
  }, [userBranch, currentBranch]);

  const branchData = useMemo(() => {
    const branch = userBranch || currentBranch;
    if (!branch) return null;
    return {
      id: branch.id,
      name: branch.name,
      nameAr: branch.name_ar || branch.name,
      phone: branchDetails?.phone || null,
      address: branchDetails?.address || null,
      addressAr: branchDetails?.address_ar || branchDetails?.address || null
    };
  }, [userBranch, currentBranch, branchDetails]);

  // ==================== Tax Logic ====================
  const getActiveTax = () => {
    if (!taxRates || taxRates.length === 0) return null;
    const activeTaxes = taxRates.filter(tax => tax.active === true);
    if (activeTaxes.length === 0) return null;
    return activeTaxes.find(tax => tax.default === true) || activeTaxes[0];
  };

  const activeTax = getActiveTax();
  const taxRate = Number(activeTax?.rate ?? 0);

  // ==================== Offline Mode Management ====================
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      toast({
        title: language === 'ar' ? 'تم الاتصال بالإنترنت' : 'Back online',
        description: language === 'ar' ? 'سيتم مزامنة البيانات تلقائياً' : 'Data will sync automatically',
      });
      checkUnsyncedOrders();
      loadOfflineStats();
      syncOfflineOrders();
    };

    const handleOffline = () => {
      setIsOffline(true);
      toast({
        title: language === 'ar' ? 'أنت الآن في وضع عدم الاتصال' : 'You are offline',
        description: language === 'ar'
          ? 'سيتم حفظ الفواتير محلياً ومزامنتها لاحقاً'
          : 'Invoices will be saved locally and synced later',
        variant: 'destructive',
      });
      loadOfflineStats();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    checkUnsyncedOrders();
    loadOfflineStats();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [language]);

  const loadOfflineStats = async () => {
    try {
      const stats = await getOfflineStats();
      setOfflineStats(stats);
    } catch (error) {
      console.error('Error loading offline stats:', error);
    }
  };

  const checkUnsyncedOrders = async () => {
    try {
      const orders = await getUnsyncedOrders();
      setUnsyncedCount(orders.length);
    } catch (error) {
      console.error('Error checking unsynced orders:', error);
      setUnsyncedCount(0);
    }
  };

  const syncOfflineOrders = async () => {
    if (!navigator.onLine) {
      toast({
        title: language === 'ar' ? 'لا يوجد اتصال بالإنترنت' : 'No internet connection',
        variant: 'destructive',
      });
      return;
    }

    setSyncing(true);
    try {
      const unsyncedOrders = await getUnsyncedOrders();

      if (unsyncedOrders.length === 0) {
        toast({
          title: language === 'ar' ? 'لا توجد طلبات للمزامنة' : 'No orders to sync',
        });
        return;
      }

      let successCount = 0;
      let failCount = 0;

      for (const order of unsyncedOrders) {
        try {
          const response = await fetch('/api/invoice/store', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
              'Authorization': `Bearer ${Cookies.get('token') || ''}`,
            },
            body: JSON.stringify({
              customer_id: parseInt(order.customer_id || '1'),
              items: order.items.map((item: any) => {
                const isService = item.itemType === 'service' || Boolean(item.automotive_service_id);
                return {
                  automotive_service_id: isService ? item.automotive_service_id : null,
                  product_id: isService
                    ? null
                    : parseInt(String(item.id).replace(/\D/g, ''), 10),
                  item_type: isService ? 'service' : 'product',
                  product_name: item.nameAr || item.name,
                  quantity: Number(item.quantity),
                  price: Number(item.price),
                  discount_percentage: Number(item.discount_percentage || 0),
                  meter_quantity: item.meter_quantity ?? null,
                  vehicle_size: item.vehicle_size ?? null,
                };
              }),
              discount_percentage: order.discount_percentage || 0,
              extra_charge: order.extra_charge || 0,
              is_complimentary: order.is_complimentary || false,
              sales_representative_id: order.sales_representative_id || null,
              technician_id: order.technician_id || null,
              payments: order.payments || [],
              subtotal: order.subtotal,
              tax: order.tax,
              total: order.total,
            }),
          });

          if (response.ok) {
            await markOrderSynced(order.id);
            successCount++;
          } else {
            failCount++;
          }
        } catch (error) {
          failCount++;
        }
      }

      await checkUnsyncedOrders();
      await loadOfflineStats();

      toast({
        title: language === 'ar' ? 'تمت المزامنة' : 'Sync completed',
        description: language === 'ar'
          ? `تمت مزامنة ${successCount} طلب، فشل ${failCount}`
          : `${successCount} orders synced, ${failCount} failed`,
        variant: failCount > 0 ? 'destructive' : 'default',
      });
    } catch (error) {
      toast({
        title: language === 'ar' ? 'حدث خطأ في المزامنة' : 'Sync failed',
        variant: 'destructive',
      });
    } finally {
      setSyncing(false);
    }
  };

  // ==================== Data Fetching ====================
  const { data: categories, isLoading: categoriesLoading, isOffline: categoriesOffline } = useCategories();
  const productCategoryFilter = selectedCategory === 'automotive' ? 'all' : selectedCategory;
  const { data: products, isLoading: productsLoading, isOffline: productsOffline } = useProducts(productCategoryFilter);

  const { data: barcodeProduct } = useProductByBarcode(searchQuery);

  // ==================== Fetch Automotive Services Map (مرة واحدة) ====================
  useEffect(() => {
    const fetchAutomotiveServices = async () => {
      try {
        console.log('🔄 Fetching automotive services...');
        // ✅ الـ endpoint الصحيح اللي شغال في صفحة /automotive
        const response = await api.get('/automotive/services', {
          params: { active: true, per_page: 500 }
        });

        const services = response.data?.data?.data ?? response.data?.data ?? [];
        console.log('✅ Got automotive services:', services.length);

        // ✅ نبني Map: { [serviceId]: vehicle_sizes }
        const map: Record<number, VehicleSize[]> = {};
        for (const svc of services) {
          const sizes = Array.isArray(svc.vehicle_sizes) ? svc.vehicle_sizes : [];
          if (svc.id) {
            map[svc.id] = sizes
              .filter((s: any) => s && typeof s.name === 'string' && s.name.trim() !== '')
              .map((s: any) => ({
                name: String(s.name).trim(),
                meters: Number(s.meters) || 0,
                price: Number(s.price) || 0,
              }));
          }
        }

        console.log('✅ Built vehicle_sizes map:', map);
        setAutomotiveServicesMap(map);
      } catch (err) {
        console.error('❌ Failed to fetch automotive services:', err);
      }
    };

    fetchAutomotiveServices();
  }, []);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);

    if (value.length >= 3) {
      setIsBarcodeScanning(true);
      if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
      scanTimeoutRef.current = setTimeout(() => {
        setIsBarcodeScanning(false);
      }, 1000);
    } else {
      setIsBarcodeScanning(false);
    }
  };

  useEffect(() => {
    if (barcodeProduct && barcodeProduct.id) {
      addToCart(barcodeProduct as Product);
      setSearchQuery('');
      toast({
        title: language === 'ar' ? 'تمت الإضافة' : 'Added to cart',
        description: language === 'ar'
          ? (barcodeProduct.name_ar || barcodeProduct.name)
          : barcodeProduct.name,
      });
    }
  }, [barcodeProduct]);

  // ==================== Data Transformation ====================
  const transformedCategories = useMemo(() => [
    { id: 'all', name: 'All', nameAr: 'الكل', icon: '🏷️' },
    { id: 'automotive', name: 'Automotive Services', nameAr: 'خدمات السيارات', icon: '🚗' },
    ...(categories?.map(cat => ({
      id: cat.id,
      name: cat.name,
      nameAr: cat.name_ar || cat.name,
      icon: getIconEmoji(cat.icon)
    })) || [])
  ], [categories]);

  const transformedProducts = useMemo(() => {
    if (!products) return [];

    const mapped = products.map((prod: Product) => {
      const serviceId = prod.automotive_service?.id;
      const sizesFromMap = serviceId ? automotiveServicesMap[serviceId] : undefined;

      return {
        id: prod.id.toString(),
        name: prod.name,
        nameAr: prod.name_ar || prod.name,
        price: prod.price,
        sku: prod.sku,
        barcode: prod.barcode || '',
        stock: prod.stock || 0,
        category_id: prod.category_id,
        image_url: prod.image_url,
        imageUrl: prod.imageUrl,
        image: prod.image,
        hasVariants: prod.has_variants,
        units: prod.units || [],
        prices: (prod as any).prices || [],
        automotive_service: prod.automotive_service
          ? {
            ...prod.automotive_service,
            // ✅ نمرّر vehicle_sizes من الـ Map لو مش موجودة
            vehicle_sizes: (prod.automotive_service as any).vehicle_sizes
              || sizesFromMap
              || [],
          }
          : null,
        vehicle_sizes: (prod as any).vehicle_sizes
          || (prod.automotive_service as any)?.vehicle_sizes
          || sizesFromMap
          || null,
      };
    });
    return selectedCategory === 'automotive' ? mapped.filter((product) => Boolean(product.automotive_service)) : mapped;
  }, [products, selectedCategory, automotiveServicesMap]);

  useEffect(() => {
    setSearchQuery('');
    setIsBarcodeScanning(false);
  }, [selectedCategory]);

  // ==================== Cart Operations ====================
  const addToCart = (
    product: Product,
    options?: { quantity: number; priceType: 'retail' | 'wholesale' | 'credit'; price: number }
  ) => {
    if (product.automotive_service) {
      // ✅ نجيب الأحجام من الـ Map (لو مش موجودة في الـ product)
      let sizes = getVehicleSizes(product);

      if (sizes.length === 0 && product.automotive_service.id) {
        const fromMap = automotiveServicesMap[product.automotive_service.id];
        if (fromMap && fromMap.length > 0) {
          sizes = fromMap;
          product.automotive_service = {
            ...product.automotive_service,
            vehicle_sizes: fromMap,
          } as any;
        }
      }

      const firstSize = sizes.length > 0 ? sizes[0].name : 'small';

      setSelectedAutomotiveProduct(product);
      setAutomotiveVehicleSize(firstSize);
      setAutomotiveMeterQuantity('1');
      setAutomotiveServicePrice(
        isManualPriceService(product, product.price)
          ? ''
          : String(getFixedServicePrice(product, firstSize, product.price))
      );
      return;
    }

    if (product.units && product.units.length > 0) {
      setPendingCartOptions(options || null);
      setSelectedProductForVariant(product);
      setShowVariantSelector(true);
      return;
    }

    setCartItems(prev => {
      const requestedQuantity = Math.max(1, Number(options?.quantity || 1));
      const selectedPrice = Number(options?.price ?? product.price);
      const existing = prev.find(item => item.id === product.id && !item.variantId);
      if (existing) {
        const nextQuantity = existing.quantity + requestedQuantity;
        if (existing.stock !== undefined && nextQuantity > existing.stock) {
          toast({
            title: language === 'ar' ? 'الكمية المطلوبة غير متوفرة' : 'Quantity not available',
            description: language === 'ar'
              ? `الحد الأقصى ${existing.stock} قطعة فقط`
              : `Maximum ${existing.stock} items only`,
            variant: 'destructive',
          });
          return prev;
        }
        return prev.map(item =>
          item.id === product.id && !item.variantId
            ? {
                ...item,
                quantity: nextQuantity,
                price: selectedPrice,
                priceType: options?.priceType || 'retail',
              }
            : item
        );
      }
      return [...prev, {
        id: product.id,
        name: product.name,
        nameAr: product.name_ar || product.name,
        price: selectedPrice,
        quantity: requestedQuantity,
        sku: product.sku,
        stock: product.stock,
        discount_percentage: 0,
        itemType: 'product',
        priceType: options?.priceType || 'retail',
      }];
    });
  };

  const confirmAutomotiveProduct = () => {
    if (!selectedAutomotiveProduct?.automotive_service) return;

    const config = selectedAutomotiveProduct.automotive_service;
    const size = automotiveVehicleSize;
    const metersPerCar = getVehicleMeters(selectedAutomotiveProduct, size);

    let price: number;
    if (isManualPriceService(selectedAutomotiveProduct, selectedAutomotiveProduct.price)) {
      price = Number(automotiveServicePrice);
      if (!Number.isFinite(price) || price <= 0) {
        toast({
          title: 'أدخل سعر الخدمة',
          description: 'هذه الخدمة بلا سعر ثابت، أدخل السعر يدوياً.',
          variant: 'destructive',
        });
        return;
      }
    } else {
      price = getFixedServicePrice(selectedAutomotiveProduct, size, selectedAutomotiveProduct.price);
    }

    const cars = Math.max(1, Number(automotiveMeterQuantity) || 1);

    setCartItems(prev => [...prev, {
      id: `service-${config.id}`,
      name: selectedAutomotiveProduct.name,
      nameAr: selectedAutomotiveProduct.name_ar || selectedAutomotiveProduct.name,
      price,
      quantity: cars,
      sku: selectedAutomotiveProduct.sku || `AUTO-${config.code}`,
      stock: (config as any).item_type === 'product'
        ? Math.floor(Number(config.stock_quantity ?? 0) / metersPerCar)
        : 999999,
      sizeName: `${size} · ${metersPerCar} متر`,
      automotive_service_id: config.id,
      itemType: 'service',
      vehicle_size: size,
      meter_quantity: metersPerCar,
      discount_percentage: 0,
    }]);

    setSelectedAutomotiveProduct(null);
    setAutomotiveServicePrice('');
  };

  const addVariantToCart = (variant: {
    productId: string;
    unitId: number;
    colorId: number;
    size: string;
    color: string;
    price: number;
    sku: string;
    stock: number;
  }) => {
    if (!selectedProductForVariant) return;

    const variantId = `${selectedProductForVariant.id}-${variant.unitId}-${variant.colorId}`;
    const requestedQuantity = Math.max(1, Number(pendingCartOptions?.quantity || 1));
    const priceType = pendingCartOptions?.priceType || 'retail';
    const tiers = ((selectedProductForVariant as any).prices || [])
      .filter((tier: any) => tier.price_type === priceType)
      .filter((tier: any) => !tier.unit_id || Number(tier.unit_id) === Number(variant.unitId))
      .filter((tier: any) => Number(tier.min_quantity) <= requestedQuantity)
      .sort((a: any, b: any) => Number(b.min_quantity) - Number(a.min_quantity));
    const selectedPrice = tiers.length > 0 ? Number(tiers[0].price) : variant.price;

    setCartItems(prev => {
      const existing = prev.find(item => item.variantId === variantId);
      if (existing) {
        const nextQuantity = existing.quantity + requestedQuantity;
        if (existing.stock !== undefined && nextQuantity > existing.stock) {
          toast({
            title: language === 'ar' ? 'الكمية المطلوبة غير متوفرة' : 'Quantity not available',
            variant: 'destructive',
          });
          return prev;
        }
        return prev.map(item =>
          item.variantId === variantId
            ? { ...item, quantity: nextQuantity, price: selectedPrice, priceType }
            : item
        );
      }
      return [...prev, {
        id: selectedProductForVariant.id,
        variantId: variantId,
        name: selectedProductForVariant.name,
        nameAr: selectedProductForVariant.name_ar || selectedProductForVariant.name,
        price: selectedPrice,
        quantity: requestedQuantity,
        sku: variant.sku,
        sizeName: variant.size,
        colorName: variant.color,
        unitId: variant.unitId,
        colorId: variant.colorId,
        stock: variant.stock,
        discount_percentage: 0,
        itemType: 'product',
        priceType,
      }];
    });

    setShowVariantSelector(false);
    setSelectedProductForVariant(null);
    setPendingCartOptions(null);
  };

  const updateQuantity = (itemKey: string, quantity: number, variantId?: string) => {
    if (quantity < 1) {
      removeItem(itemKey, variantId);
    } else {
      setCartItems(prev =>
        prev.map(item => {
          const match = variantId
            ? item.variantId === variantId
            : item.id === itemKey && !item.variantId;
          if (match) {
            if (item.stock !== undefined && quantity > item.stock) {
              toast({
                title: language === 'ar' ? 'الكمية المطلوبة غير متوفرة' : 'Quantity not available',
                description: language === 'ar'
                  ? `الحد الأقصى ${item.stock} قطعة فقط`
                  : `Maximum ${item.stock} items only`,
                variant: 'destructive',
              });
              return item;
            }
            const sourceProduct = transformedProducts.find((product: any) => product.id === item.id);
            const priceType = item.priceType || 'retail';
            const tiers = ((sourceProduct as any)?.prices || [])
              .filter((tier: any) => tier.price_type === priceType)
              .filter((tier: any) => !tier.unit_id || !item.unitId || Number(tier.unit_id) === Number(item.unitId))
              .filter((tier: any) => Number(tier.min_quantity) <= quantity)
              .sort((a: any, b: any) => Number(b.min_quantity) - Number(a.min_quantity));
            const nextPrice = tiers.length > 0
              ? Number(tiers[0].price)
              : (sourceProduct?.price ?? item.price);
            return { ...item, quantity, price: nextPrice };
          }
          return item;
        })
      );
    }
  };

  const removeItem = (itemKey: string, variantId?: string) => {
    setCartItems(prev => prev.filter(item => {
      if (variantId) {
        return item.variantId !== variantId;
      }
      return !(item.id === itemKey && !item.variantId);
    }));
  };

  const clearCart = () => setCartItems([]);

  const holdOrder = () => {
    if (cartItems.length === 0) return;

    const subtotal = calculateSubtotalAfterItemDiscounts();
    const tax = (subtotal * taxRate) / 100;
    const total = subtotal + tax;

    const newHeldOrder: HeldOrder = {
      id: `HOLD-${Date.now()}`,
      items: [...cartItems],
      total,
      heldAt: new Date()
    };

    setHeldOrders(prev => [...prev, newHeldOrder]);
    setCartItems([]);

    toast({
      title: language === 'ar' ? 'تم تعليق الطلب' : 'Order held',
      description: language === 'ar' ? `رقم الطلب: ${newHeldOrder.id.slice(-4)}` : `Order #${newHeldOrder.id.slice(-4)}`
    });
  };

  const restoreOrder = (order: HeldOrder) => {
    setCartItems(order.items);
    setHeldOrders(prev => prev.filter(o => o.id !== order.id));
  };

  const deleteHeldOrder = (orderId: string) => {
    setHeldOrders(prev => prev.filter(o => o.id !== orderId));
  };

  const handleItemDiscountChange = (itemId: string, percentage: number, variantId?: string) => {
    setCartItems(prev => prev.map(item => {
      const match = variantId
        ? item.variantId === variantId
        : item.id === itemId && !item.variantId;
      if (match) {
        return { ...item, discount_percentage: percentage };
      }
      return item;
    }));
  };

  const handleInvoiceDiscountChange = (percentage: number, amount: number) => {
    setInvoiceDiscountPercentage(percentage);
    setInvoiceDiscountAmount(amount);
  };

  // ==================== Calculations ====================
  const calculateSubtotalAfterItemDiscounts = () => {
    return cartItems.reduce((sum, item) => {
      const itemTotal = item.price * item.quantity;
      const discountRate = (item.discount_percentage || 0) / 100;
      return sum + (itemTotal * (1 - discountRate));
    }, 0);
  };

  const calculateSubtotal = () => cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  const calculateItemDiscountsTotal = () => {
    return cartItems.reduce((sum, item) => {
      const itemTotal = item.price * item.quantity;
      const discountRate = (item.discount_percentage || 0) / 100;
      return sum + (itemTotal * discountRate);
    }, 0);
  };

  const calculateSubtotalAfterAllDiscounts = () => {
    const afterItemDiscounts = calculateSubtotalAfterItemDiscounts();
    const invoiceDiscount = (afterItemDiscounts * invoiceDiscountPercentage) / 100;
    return afterItemDiscounts - invoiceDiscount;
  };

  const calculateTax = () => (calculateSubtotalAfterAllDiscounts() * taxRate) / 100;
  const calculateTotal = () => calculateSubtotalAfterAllDiscounts() + calculateTax() + extraCharge;

  // ==================== Payment Handlers ====================
  const handlePaymentComplete = async (
    payments: { method: string; amount: number }[],
    invoiceNum?: string,
    isComplimentary = false
  ) => {
    const finalInvoiceNumber = invoiceNum || invoiceNumber ||
      `INV-${format(new Date(), 'yyyyMMdd')}-${Math.floor(Math.random() * 10000)}`;

    if (invoiceNum) setInvoiceNumber(invoiceNum);

    const cleanItems = cartItems.map(item => {
      const isService = item.itemType === 'service' || Boolean(item.automotive_service_id);

      let serviceId = item.automotive_service_id;
      if (!serviceId && typeof item.id === 'string' && item.id.startsWith('service-')) {
        serviceId = parseInt(item.id.replace('service-', ''), 10);
      }

      // ✅ الحجم يتحفظ في product_name (زي "خدمة سيارات - صغير (12 متر)")
      // لأن الباك إند بيرفض أي قيمة لـ vehicle_size غير small/large
      const baseName = item.nameAr || item.name;
      const vehicleSizeName = item.vehicle_size && !['small', 'large'].includes(item.vehicle_size)
        ? item.vehicle_size
        : '';
      const meterInfo = item.meter_quantity ? `${item.meter_quantity} متر` : '';

      // نبني الاسم الكامل: "الاسم - الحجم (عدد الأمتار)"
      const fullProductName = isService && (vehicleSizeName || meterInfo)
        ? `${baseName}${vehicleSizeName ? ' - ' + vehicleSizeName : ''}${meterInfo ? ' (' + meterInfo + ')' : ''}`
        : baseName;

      const payload: any = {
        automotive_service_id: isService ? serviceId : null,
        product_id: isService
          ? null
          : (typeof item.id === 'string'
            ? parseInt(item.id.replace(/\D/g, ''), 10)
            : item.id),
        item_type: isService ? 'service' : 'product',
        product_name: fullProductName,   // ← ✅ الاسم الكامل مع الحجم والأمتار
        quantity: Number(item.quantity),
        price: Number(item.price),
        discount_percentage: Number(item.discount_percentage || 0),
        meter_quantity: item.meter_quantity ?? null,
        product_unit_id: item.unitId ?? null,
        color_id: item.colorId ?? null,
      };

      // ✅ نبعت vehicle_size بس لو كانت small/large (القيم المسموحة في الباك إند)
      if (isService && item.vehicle_size && ['small', 'large'].includes(item.vehicle_size)) {
        payload.vehicle_size = item.vehicle_size;
      }
      // لو مش small/large → مش بنبعتها خالص (الحجم موجود في product_name)

      return payload;
    });
    const orderData = {
      items: cleanItems,
      invoice_number: finalInvoiceNumber,
      subtotal: calculateSubtotal(),
      item_discounts_total: calculateItemDiscountsTotal(),
      invoice_discount_percentage: isComplimentary ? 100 : invoiceDiscountPercentage,
      invoice_discount_amount: isComplimentary ? calculateSubtotal() : invoiceDiscountAmount,
      subtotal_after_discounts: isComplimentary ? 0 : calculateSubtotalAfterAllDiscounts(),
      tax: isComplimentary ? 0 : calculateTax(),
      extra_charge: isComplimentary ? 0 : extraCharge,
      total: isComplimentary ? 0 : calculateTotal(),
      customer_id: selectedCustomer?.id ? parseInt(selectedCustomer.id, 10) : undefined,
      delivery_id: selectedDelivery?.id,
      sales_rep_id: selectedSalesRep?.id,
      shift_id: currentShift?.id,
      payments,
    };

    if (!navigator.onLine || isOffline) {
      try {
        if (invoiceNum) {
          await checkUnsyncedOrders();
          await loadOfflineStats();
          toast({
            title: language === 'ar' ? 'تم حفظ الطلب محلياً' : 'Order saved locally',
            description: language === 'ar' ? `رقم الفاتورة: ${invoiceNum}` : `Invoice #: ${invoiceNum}`,
          });
        } else {
          const orderId = await saveOrderOffline({
            ...orderData,
            subtotal: calculateSubtotal(),
            tax: calculateTax(),
            total: calculateTotal(),
            customer_id: selectedCustomer?.id,
            delivery_id: selectedDelivery?.id,
            payment_method: payments[0]?.method,
            payments
          });
          if (orderId) {
            await checkUnsyncedOrders();
            await loadOfflineStats();
            toast({
              title: language === 'ar' ? 'تم حفظ الطلب محلياً' : 'Order saved locally',
              description: language === 'ar' ? `رقم الطلب: ${orderId.slice(-8)}` : `Order #: ${orderId.slice(-8)}`,
            });
          }
        }
      } catch (error) {
        toast({
          title: language === 'ar' ? 'حدث خطأ في حفظ الطلب' : 'Error saving order',
          variant: 'destructive',
        });
      }
    } else {
      toast({
        title: language === 'ar' ? 'تمت العملية بنجاح' : 'Payment successful',
        description: language === 'ar'
          ? `المبلغ: ${formatCurrency(isComplimentary ? 0 : calculateTotal())}`
          : `Amount: ${formatCurrency(isComplimentary ? 0 : calculateTotal())}`
      });
    }
    // ✅ بعد كل فاتورة، حدّث الوردية من السيرفر عشان الكاش يتحدث
    if (navigator.onLine && !isOffline && currentShift?.id) {
      try {
        const shiftResponse = await api.get('/shifts/current');
        if (shiftResponse.data?.status && shiftResponse.data?.data) {
          setCurrentShift(shiftResponse.data.data);
          console.log('✅ Shift refreshed after invoice:', shiftResponse.data.data);
        }
      } catch (err) {
        console.error('Failed to refresh shift after invoice:', err);
      }
    }
    setShowPayment(false);
    setCartItems([]);
    setSelectedCustomer(null);
    setSelectedDelivery(null);
    setInvoiceDiscountPercentage(0);
    setInvoiceDiscountAmount(0);
    setExtraCharge(0);
  };

  const handleSelectDelivery = (delivery: DeliveryMan | null) => {
    if (delivery) {
      setSelectedDelivery({
        id: String(delivery.id),
        name: delivery.name,
        nameAr: delivery.nameAr || delivery.name,
        phone: delivery.phone || ''
      });
    } else {
      setSelectedDelivery(null);
    }
  };

  const handleLogout = async () => {
    await signOut();
  };

  const handleFocusSearch = useCallback(() => {
    searchInputRef.current?.focus();
  }, []);

  const handleCloseAllModals = useCallback(() => {
    if (showPayment) setShowPayment(false);
    else if (showHeldOrders) setShowHeldOrders(false);
    else if (showCustomerSelector) setShowCustomerSelector(false);
    else if (showDeliverySelector) setShowDeliverySelector(false);
    else if (showReturns) setShowReturns(false);
    else if (showShiftPanel) setShowShiftPanel(false);
    else if (showVariantSelector) setShowVariantSelector(false);
  }, [showPayment, showHeldOrders, showCustomerSelector, showDeliverySelector, showReturns, showShiftPanel, showExpenseDialog, showVariantSelector]);

  const handleIncreaseQuantity = useCallback(() => {
    if (cartItems.length > 0) {
      const index = selectedCartItemIndex >= 0 ? selectedCartItemIndex : cartItems.length - 1;
      const item = cartItems[index];
      if (item) {
        updateQuantity(item.id, item.quantity + 1, item.variantId);
      }
    }
  }, [cartItems, selectedCartItemIndex]);

  const handleDecreaseQuantity = useCallback(() => {
    if (cartItems.length > 0) {
      const index = selectedCartItemIndex >= 0 ? selectedCartItemIndex : cartItems.length - 1;
      const item = cartItems[index];
      if (item) {
        updateQuantity(item.id, item.quantity - 1, item.variantId);
      }
    }
  }, [cartItems, selectedCartItemIndex]);

  const openInvoiceTransfers = async () => {
    setShowInvoiceTransfers(true);
    setTransferLoading(false);
    setTransferInvoices([]);
    setTransferEmployee(null);
    setTransferEmail('');
    setTransferPassword('');
    setTransferTargetId('');
    try {
      const requestsResponse = await api.get('/invoice-transfer-requests', { params: { per_page: 100 } });
      setTransferRequests(requestsResponse.data?.data?.data || []);
    } catch (error) {
      console.error('Invoice transfer requests loading failed', error);
    }
  };

  const loginSalesRepForTransfer = async () => {
    if (!transferEmail || !transferPassword) return;
    setTransferLoading(true);
    try {
      const response = await api.post('/invoices/sales-rep-access', { email: transferEmail, password: transferPassword });
      setTransferEmployee(response.data?.data?.employee || null);
      setTransferInvoices(response.data?.data?.invoices || []);
      const employeesResponse = await api.post('/employee/index', { filters: {}, orderBy: 'name', orderByDirection: 'asc', perPage: 500, paginate: false });
      const employees = employeesResponse.data?.data;
      setTransferEmployees(Array.isArray(employees) ? employees : (employees?.data || []));
      setTransferPassword('');
    } catch (error: any) {
      toast({ title: error?.response?.data?.message || (language === 'ar' ? 'بيانات المندوب غير صحيحة' : 'Invalid sales representative credentials'), variant: 'destructive' });
    } finally {
      setTransferLoading(false);
    }
  };

  const handleInvoiceTransferDecision = async (requestId: number, action: 'approve' | 'reject') => {
    try {
      await api.post(`/invoice-transfer-requests/${requestId}/${action}`);
      toast({ title: action === 'approve' ? (language === 'ar' ? 'تم اعتماد تحويل الفاتورة' : 'Invoice transfer approved') : (language === 'ar' ? 'تم رفض طلب التحويل' : 'Transfer request rejected') });
      const requestsResponse = await api.get('/invoice-transfer-requests', { params: { per_page: 100 } });
      setTransferRequests(requestsResponse.data?.data?.data || []);
    } catch (error: any) {
      toast({ title: error?.response?.data?.message || (language === 'ar' ? 'لا يمكن تنفيذ الطلب إلا بواسطة الأدمن' : 'Only an admin can perform this action'), variant: 'destructive' });
    }
  };

  const requestInvoiceTransferFromPos = async (invoice: any) => {
    const employeeId = Number(transferTargetId);
    if (!transferEmployee || !employeeId || employeeId < 1) {
      toast({ title: language === 'ar' ? 'اختر الموظف المستلم أولاً' : 'Choose the receiving employee first', variant: 'destructive' });
      return;
    }
    try {
      await api.post('/invoice-transfer-requests', { invoice_type: 'pos', invoice_id: invoice.id, from_employee_id: transferEmployee.id, to_employee_id: employeeId });
      toast({ title: language === 'ar' ? 'تم إرسال الطلب للمدير' : 'Request sent to admin' });
      const requestsResponse = await api.get('/invoice-transfer-requests', { params: { per_page: 100 } });
      setTransferRequests(requestsResponse.data?.data?.data || []);
    } catch (error: any) {
      toast({ title: error?.response?.data?.message || (language === 'ar' ? 'تعذر إرسال الطلب' : 'Could not send request'), variant: 'destructive' });
    }
  };

  // ==================== Keyboard Shortcuts ====================
  const isAnyModalOpen = showPayment || showHeldOrders || showCustomerSelector || showDeliverySelector || showReturns || showShiftPanel || showExpenseDialog || showVariantSelector;

  const posShortcuts = getPOSShortcuts({
    onPay: () => cartItems.length > 0 && setShowPayment(true),
    onHold: holdOrder,
    onClearCart: clearCart,
    onFocusSearch: handleFocusSearch,
    onShowHeldOrders: () => setShowHeldOrders(true),
    onShowCustomer: () => setShowCustomerSelector(true),
    onShowDelivery: () => setShowDeliverySelector(true),
    onShowReturns: () => setShowReturns(true),
    onShowShift: () => setShowShiftPanel(true),
    onGoHome: () => navigate('/dashboard'),
    onEscape: handleCloseAllModals,
    onIncreaseQuantity: handleIncreaseQuantity,
    onDecreaseQuantity: handleDecreaseQuantity,
  });

  usePOSKeyboardShortcuts(posShortcuts, !isAnyModalOpen);

  const isLoading = categoriesLoading || productsLoading;

  // ==================== Automotive pricing (derived) ====================
  const automotiveConfig: any = selectedAutomotiveProduct?.automotive_service || null;
  const automotiveProductPrice = Number(selectedAutomotiveProduct?.price) || 0;

  // ✅ قائمة الأحجام
  const automotiveSizes = useMemo<VehicleSize[]>(() => {
    if (!selectedAutomotiveProduct) return [];

    // جرّب من الـ product كامل الأول
    const fromProduct = getVehicleSizes(selectedAutomotiveProduct);
    if (fromProduct.length > 0) return fromProduct;

    // جرّب من الـ Map
    if (selectedAutomotiveProduct.automotive_service?.id) {
      const fromMap = automotiveServicesMap[selectedAutomotiveProduct.automotive_service.id];
      if (fromMap && fromMap.length > 0) return fromMap;
    }

    // جرّب من الـ config
    if (automotiveConfig) {
      const fromConfig = getVehicleSizes(automotiveConfig);
      if (fromConfig.length > 0) return fromConfig;

      const fallback: VehicleSize[] = [];
      const smallQty = Number(automotiveConfig.small_vehicle_quantity) || 0;
      const largeQty = Number(automotiveConfig.large_vehicle_quantity) || 0;
      const smallPrice = Number(automotiveConfig.small_vehicle_price) || 0;
      const largePrice = Number(automotiveConfig.large_vehicle_price) || 0;

      if (smallQty > 0 || smallPrice > 0) {
        fallback.push({
          name: 'صغير',
          meters: smallQty || 1,
          price: smallPrice || getFixedServicePrice(automotiveConfig, 'small', automotiveProductPrice),
        });
      }
      if (largeQty > 0 || largePrice > 0) {
        fallback.push({
          name: 'كبير',
          meters: largeQty || 1,
          price: largePrice || getFixedServicePrice(automotiveConfig, 'large', automotiveProductPrice),
        });
      }
      return fallback;
    }

    return [];
  }, [selectedAutomotiveProduct, automotiveConfig, automotiveProductPrice, automotiveServicesMap]);

  const automotiveIsManual = selectedAutomotiveProduct
    ? isManualPriceService(selectedAutomotiveProduct, automotiveProductPrice)
    : false;

  const automotiveSizeLabel = (sizeName: string) => {
    const size = automotiveSizes.find((s) => s.name === sizeName);
    if (!size) return sizeName;

    const parts: string[] = [size.name];
    if (size.meters > 0) parts.push(`${size.meters} متر`);
    if (!automotiveIsManual && size.price > 0) {
      parts.push(size.price.toLocaleString('en-US'));
    }
    return parts.join(' — ');
  };

  const currentSizePrice = selectedAutomotiveProduct && !automotiveIsManual
    ? getFixedServicePrice(selectedAutomotiveProduct, automotiveVehicleSize, automotiveProductPrice)
    : 0;

  const currentSizeMeters = selectedAutomotiveProduct
    ? getVehicleMeters(selectedAutomotiveProduct, automotiveVehicleSize)
    : 0;

  // ==================== Render ====================
  return (
    <SidebarProvider>
    <TooltipProvider delayDuration={300}>
      <div className="pos-screen flex min-h-dvh flex-col overflow-x-hidden bg-slate-50 lg:h-dvh lg:min-h-0 lg:overflow-hidden">
        {mobileNavOpen && <button type="button" aria-label={language === 'ar' ? 'إغلاق القائمة' : 'Close navigation'} className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] md:hidden" onClick={() => setMobileNavOpen(false)} />}
        {mobileNavOpen && <div className="md:hidden"><Sidebar activeItem="pos" onNavigate={handleMobileNavigate} mobileOpen onClose={() => setMobileNavOpen(false)} /></div>}
        {/* POS Header */}
        <header className="flex flex-col gap-2 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 px-3 py-2 lg:px-5 flex-shrink-0 shadow-sm">
          <div className="flex w-full items-center justify-between gap-1.5 min-w-0 flex-nowrap">
            <div className="flex min-w-0 items-center gap-2">
              <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-white hover:bg-white/10 md:hidden" onClick={() => setMobileNavOpen(true)} aria-label={language === 'ar' ? 'فتح القائمة' : 'Open navigation'}>
                <Menu className="h-5 w-5" />
              </Button>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-cyan-200 ring-1 ring-white/10">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <h1 className="truncate text-lg font-bold text-white sm:text-xl">
                {language === 'ar' ? 'نقطة البيع' : 'Point of Sale'}
              </h1>
            </div>

            <div className={cn(
              "flex shrink-0 items-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-semibold ring-1 ring-inset sm:gap-1.5 sm:px-3 sm:text-xs",
              isOffline ? "bg-rose-400/10 text-rose-200 ring-rose-200/15" : "bg-emerald-400/10 text-emerald-200 ring-emerald-200/15"
            )}>
              {isOffline ? <WifiOff size={14} /> : <Wifi size={14} />}
              <span>{isOffline ? (language === 'ar' ? 'بدون نت' : 'Offline') : (language === 'ar' ? 'متصل' : 'Online')}</span>
            </div>

            {(userBranch || currentBranch) && (
              <div className="hidden max-w-28 items-center gap-1.5 truncate rounded-full bg-white/10 px-2 py-1.5 text-xs font-medium text-white/80 ring-1 ring-inset ring-white/10 md:flex md:px-3">
                <Building2 size={14} />
                <span>
                  {userBranch
                    ? (language === 'ar' && userBranch.name_ar ? userBranch.name_ar : userBranch.name)
                    : currentBranch
                      ? (language === 'ar' && currentBranch.name_ar ? currentBranch.name_ar : currentBranch.name)
                      : null
                  }
                </span>
              </div>
            )}

            <div className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-white/10 px-2 py-1 md:flex md:gap-2 md:px-3 md:py-1.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-300/15 text-cyan-100">
                <User size={18} />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-white/90">{user?.name}</span>
              </div>
            </div>

            {currentShift && (
              <span className="hidden rounded-full border border-violet-200/15 bg-violet-300/10 px-2.5 py-1 text-xs font-medium text-violet-100 md:inline-flex">
                {language === 'ar' ? 'الوردية نشطة' : 'Shift Active'}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 md:hidden">
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-white/75">
              <Building2 size={14} className="shrink-0" />
              <span className="truncate">{userBranch ? (language === 'ar' && userBranch.name_ar ? userBranch.name_ar : userBranch.name) : currentBranch ? (language === 'ar' && currentBranch.name_ar ? currentBranch.name_ar : currentBranch.name) : (language === 'ar' ? 'اختر الفرع' : 'Select branch')}</span>
            </div>
            <div className="flex max-w-[45%] shrink-0 items-center gap-1.5 text-xs text-white/85">
              <User size={14} className="shrink-0" /><span className="truncate">{user?.name}</span>
              {currentShift && <span className="rounded-full bg-violet-300/10 px-2 py-1 text-[10px] text-violet-100">{language === 'ar' ? 'وردية نشطة' : 'Shift active'}</span>}
            </div>
          </div>

          <Button type="button" variant="ghost" size="sm" className="h-9 w-full justify-center gap-2 bg-white/5 text-white hover:bg-white/10 md:hidden" onClick={() => setMobileActionsOpen(open => !open)} aria-expanded={mobileActionsOpen}>
            <MoreHorizontal size={18} />{language === 'ar' ? 'إجراءات نقطة البيع' : 'POS actions'}
          </Button>

          <div className={cn("pos-header-actions w-full items-center justify-between gap-2 flex-wrap rounded-2xl border border-white/10 bg-white/[0.04] p-1.5", mobileActionsOpen ? 'flex' : 'hidden', 'md:flex')}>
            <div className="flex items-center gap-1 flex-wrap">
              {unsyncedCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={syncOfflineOrders}
                  disabled={syncing || isOffline}
                  className="text-blue-400 hover:text-blue-300 hover:bg-blue-500/20 relative gap-1.5 px-2"
                >
                  <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
                  <span className="text-xs font-medium">{language === 'ar' ? 'مزامنة' : 'Sync'}</span>
                  <span className="absolute -top-1 -end-1 w-4 h-4 bg-blue-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">
                    {unsyncedCount}
                  </span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={openInvoiceTransfers}
                className="text-fuchsia-400 hover:text-fuchsia-300 hover:bg-fuchsia-500/20 relative gap-1.5 px-2"
              >
                <Share2 size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'طلبات تحويل' : 'Transfer requests'}</span>
                {transferRequests.filter((request) => request.status === 'pending').length > 0 && <span className="absolute -top-1 -end-1 w-4 h-4 bg-fuchsia-500 text-white text-[10px] rounded-full flex items-center justify-center font-bold">{transferRequests.filter((request) => request.status === 'pending').length}</span>}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowHeldOrders(true)}
                className="text-amber-400 hover:text-amber-300 hover:bg-amber-500/20 relative gap-1.5 px-2"
              >
                <Clock size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'المعلقة' : 'Held'}</span>
                {heldOrders.length > 0 && (
                  <span className="absolute -top-1 -end-1 w-4 h-4 bg-warning text-warning-foreground text-[10px] rounded-full flex items-center justify-center font-bold">
                    {heldOrders.length}
                  </span>
                )}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowCustomerSelector(true)}
                className={cn(
                  "gap-1.5 px-2",
                  selectedCustomer
                    ? "text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/20"
                    : "text-cyan-400/70 hover:text-cyan-300 hover:bg-cyan-500/20"
                )}
              >
                <User size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'العميل' : 'Customer'}</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowDeliverySelector(true)}
                className={cn(
                  "gap-1.5 px-2",
                  selectedDelivery
                    ? "text-orange-400 hover:text-orange-300 hover:bg-orange-500/20"
                    : "text-orange-400/70 hover:text-orange-300 hover:bg-orange-500/20"
                )}
              >
                <Truck size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'التوصيل' : 'Delivery'}</span>
                {selectedDelivery && (
                  <span className="absolute -top-1 -end-1 w-2 h-2 bg-orange-500 rounded-full" />
                )}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowSalesRepSelector(true)}
                className={cn(
                  "gap-1.5 px-2",
                  selectedSalesRep
                    ? "text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/20"
                    : "text-emerald-400/70 hover:text-emerald-300 hover:bg-emerald-500/20"
                )}
              >
                <UserCheck size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'مندوب المبيعات' : 'Sales Rep'}</span>
                {selectedSalesRep && (
                  <span className="absolute -top-1 -end-1 w-2 h-2 bg-emerald-500 rounded-full" />
                )}
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowReturns(true)}
                className="text-rose-400 hover:text-rose-300 hover:bg-rose-500/20 gap-1.5 px-2"
              >
                <RotateCcw size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'مرتجع' : 'Returns'}</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowExpenseDialog(true)}
                disabled={!currentShift}
                className="text-amber-400 hover:text-amber-300 hover:bg-amber-500/20 gap-1.5 px-2"
              >
                <Wallet size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'مصروف' : 'Expense'}</span>
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowShiftPanel(true)}
                className={cn(
                  "gap-1.5 px-2",
                  currentShift
                    ? "text-violet-400 hover:text-violet-300 hover:bg-violet-500/20"
                    : "text-violet-400/70 hover:text-violet-300 hover:bg-violet-500/20"
                )}
              >
                <DollarSign size={16} />
                <span className="text-xs font-medium">{language === 'ar' ? 'الوردية' : 'Shift'}</span>
              </Button>
            </div>

            {selectedCustomer && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-white/10 rounded-lg">
                <span className="text-white/90 text-sm">
                  {language === 'ar' ? selectedCustomer.name_ar || selectedCustomer.name : selectedCustomer.name}
                </span>
                <div className="flex items-center gap-1">
                  <Crown size={14} className="text-warning" />
                  <span className="text-warning font-semibold text-xs">
                    {selectedCustomer.loyalty_points || 0}
                  </span>
                </div>
              </div>
            )}

            {selectedDelivery && (
              <div className="flex items-center gap-1 px-3 py-1.5 bg-white/10 rounded-lg">
                <span className="text-white/90 text-sm">
                  {language === 'ar' ? selectedDelivery.nameAr : selectedDelivery.name}
                </span>
              </div>
            )}

            {selectedSalesRep && (
              <div className="flex items-center gap-1 px-3 py-1.5 bg-white/10 rounded-lg">
                <span className="text-white/90 text-sm">{selectedSalesRep.name}</span>
                {selectedSalesRep.commission_rate && (
                  <span className="text-xs bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded">
                    {selectedSalesRep.commission_rate}%
                  </span>
                )}
              </div>
            )}

            {isOffline && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowOfflineStats(!showOfflineStats)}
                    className="text-amber-400 hover:text-amber-300 hover:bg-amber-500/20"
                  >
                    <AlertCircle size={18} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  <span>{language === 'ar' ? 'إحصائيات محلية' : 'Offline Stats'}</span>
                </TooltipContent>
              </Tooltip>
            )}

            <div className="flex items-center gap-1 border-s border-white/10 ps-2">
              <Button variant="ghost" size="sm" onClick={() => navigate('/automotive')}>
                {language === 'ar' ? 'خدمات السيارات' : 'Automotive'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => navigate('/POSRetrun')}>
                {language === 'ar' ? 'مرتجعات POS' : 'POS Returns'}
              </Button>
            </div>

            <Tooltip>
              <TooltipTrigger asChild>
                <Link to="/dashboard">
                  <Button variant="ghost" size="sm" className="text-white/80 hover:text-white hover:bg-white/10">
                    <Home size={20} />
                  </Button>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="bg-card border border-border">
                <span>{language === 'ar' ? 'الرئيسية' : 'Home'} (F12)</span>
              </TooltipContent>
            </Tooltip>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className="text-white/80 hover:text-white hover:bg-white/10"
                >
                  <LogOut size={20} />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="bg-card border border-border">
                <span>{language === 'ar' ? 'خروج' : 'Logout'}</span>
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        {/* Main Content */}
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-background/90 px-3 py-1.5 shadow-sm backdrop-blur lg:hidden">
          <span className="text-xs font-medium text-muted-foreground">{language === 'ar' ? 'المنتجات' : 'Products'}</span>
          <Button type="button" size="sm" className="h-9 gap-2 rounded-lg px-3" onClick={() => setMobileCartOpen(true)} aria-label={language === 'ar' ? `فتح السلة (${cartItems.length})` : `Open cart (${cartItems.length})`}>
            <ShoppingBag size={16} />
            {language === 'ar' ? 'السلة' : 'Cart'}
            <span className="min-w-5 rounded-full bg-white/20 px-1.5 text-xs font-bold">{cartItems.reduce((sum, item) => sum + item.quantity, 0)}</span>
          </Button>
        </div>

        <div className="flex flex-col lg:min-h-0 lg:flex-1 lg:overflow-hidden">
        <div className={cn(
          "flex flex-col gap-2 p-2 sm:p-3 lg:min-h-0 lg:flex-1 lg:overflow-hidden lg:gap-3 lg:p-4",
          language === 'ar' ? "lg:flex-row-reverse" : "lg:flex-row"
        )}>
          <div className="flex flex-col rounded-xl border border-slate-200/80 bg-white/70 p-2 shadow-sm sm:rounded-2xl sm:p-3 lg:min-h-0 lg:flex-1 lg:overflow-hidden">
            <div className="mb-2 flex-shrink-0 space-y-2 rounded-xl border border-slate-200/80 bg-white p-2 shadow-sm sm:mb-3 sm:space-y-3 sm:rounded-2xl sm:p-3">
              <div className="relative flex flex-wrap gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={18} />
                  <Input
                    ref={searchInputRef}
                    type="text"
                    placeholder={language === 'ar' ? 'بحث بالاسم، الباركود، أو SKU...' : 'Search by name, barcode, or SKU...'}
                    value={searchQuery}
                    onChange={handleSearchChange}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchQuery.length >= 3) {
                        setIsBarcodeScanning(true);
                      }
                    }}
                    className="h-10 rounded-lg bg-slate-50 ps-10 pe-10 text-base placeholder:text-muted-foreground/80 focus-visible:bg-white sm:h-11 sm:rounded-xl"
                  />
                  <Barcode className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={20} />
                </div>

                {searchQuery.length >= 3 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setIsBarcodeScanning(true)}
                    className="h-10 px-3"
                  >
                    <Barcode size={18} className="me-1" />
                    {language === 'ar' ? 'إضافة' : 'Add'}
                  </Button>
                )}
                {enabledModules.includes('inventory') && (
                <Button type="button" variant="outline" size="sm" className="h-10 flex-none gap-1 rounded-lg px-2 text-xs sm:h-11" onClick={() => setShowBranchTransfers(true)} aria-label={language === 'ar' ? 'منتجات الفروع' : 'Branch products'}>
                    <Building2 size={15} />
                    {language === 'ar' ? 'فروع' : 'Branches'}
                  </Button>
                )}
              </div>

              {isBarcodeScanning && (
                <div className="flex items-center gap-1 text-xs text-green-500">
                  <Loader2 size={12} className="animate-spin" />
                  <span>{language === 'ar' ? 'جاري معالجة الباركود...' : 'Processing barcode...'}</span>
                </div>
              )}

              {categoriesOffline && (
                <div className="flex items-center gap-1 text-xs text-amber-500">
                  <WifiOff size={12} />
                  <span>{language === 'ar' ? 'الفئات من الذاكرة المحلية' : 'Categories from offline storage'}</span>
                </div>
              )}

              <div className="flex min-w-0 items-center gap-1.5">
                <div className="min-w-0 flex-1 overflow-hidden">
                  <POSCategories
                    categories={transformedCategories}
                    selectedCategory={selectedCategory}
                    onSelectCategory={setSelectedCategory}
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={servicesOnly ? 'default' : 'outline'}
                  onClick={() => setServicesOnly(value => !value)}
                  className="h-9 flex-shrink-0 rounded-lg px-2 text-xs sm:h-10 sm:rounded-xl sm:px-3 sm:text-sm"
                >
                  {servicesOnly ? (language === 'ar' ? 'كل الأصناف' : 'All items') : (language === 'ar' ? 'الخدمات فقط' : 'Services only')}
                </Button>
              </div>
            </div>

            {showOfflineStats && offlineStats && (
              <Card className="mb-4 border-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-medium text-sm flex items-center gap-1">
                      <AlertCircle size={14} className="text-amber-600" />
                      {language === 'ar' ? 'إحصائيات محلية' : 'Offline Stats'}
                    </h4>
                    <Badge variant="outline" className="text-xs">
                      {format(new Date(offlineStats.lastUpdated), 'HH:mm')}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{language === 'ar' ? 'منتجات' : 'Products'}:</span>
                      <span className="font-medium">{offlineStats.products}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{language === 'ar' ? 'عملاء' : 'Customers'}:</span>
                      <span className="font-medium">{offlineStats.customers}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{language === 'ar' ? 'فئات' : 'Categories'}:</span>
                      <span className="font-medium">{offlineStats.categories}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{language === 'ar' ? 'غير متزامنة' : 'Unsynced'}:</span>
                      <span className="font-medium text-amber-600">{offlineStats.unsyncedOrders}</span>
                    </div>
                  </div>
                  {unsyncedCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={syncOfflineOrders}
                      disabled={syncing}
                      className="w-full mt-2 h-7 text-xs"
                    >
                      {syncing ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <RefreshCw className="h-3 w-3 mr-1" />
                      )}
                      {language === 'ar' ? 'مزامنة' : 'Sync Now'}
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}

            <div className="px-0 pb-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:px-1">
              {isLoading ? (
                <div className="flex items-center justify-center h-full">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : (
                <>
                  {productsOffline && (
                    <div className="mb-2 flex items-center gap-1 text-xs text-amber-500">
                      <WifiOff size={12} />
                      <span>{language === 'ar' ? 'المنتجات من الذاكرة المحلية' : 'Products from offline storage'}</span>
                    </div>
                  )}
                  <POSProductGrid
                    products={transformedProducts}
                    onAddToCart={addToCart}
                    searchQuery={searchQuery}
                    selectedCategory={selectedCategory}
                    servicesOnly={servicesOnly}
                  />
                </>
              )}
            </div>
          </div>

          <div className="hidden min-h-0 w-full flex-1 lg:block lg:h-full lg:max-h-none lg:flex-none lg:w-[clamp(320px,31vw,400px)]">
            <POSCart
              items={cartItems}
              onUpdateQuantity={updateQuantity}
              onRemoveItem={removeItem}
              onClearCart={clearCart}
              onHoldOrder={holdOrder}
              onPay={() => setShowPayment(true)}
              heldOrdersCount={heldOrders.length}
              invoiceDiscountPercentage={invoiceDiscountPercentage}
              invoiceDiscountAmount={invoiceDiscountAmount}
              onInvoiceDiscountChange={handleInvoiceDiscountChange}
              onItemDiscountChange={handleItemDiscountChange}
              canManageDiscounts={canManagePosDiscounts}
              extraCharge={extraCharge}
              onExtraChargeChange={setExtraCharge}
            />
          </div>
        </div>
        </div>

        <Sheet open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
          <SheetContent side={language === 'ar' ? 'right' : 'left'} dir={language === 'ar' ? 'rtl' : 'ltr'} className="flex h-[100dvh] w-[min(94vw,430px)] max-w-none flex-col gap-0 overflow-hidden p-3">
            <SheetHeader className="sr-only">
              <SheetTitle>{language === 'ar' ? 'سلة المشتريات' : 'Shopping cart'}</SheetTitle>
            </SheetHeader>
            <div className="min-h-0 flex-1">
              <POSCart
                items={cartItems}
                onUpdateQuantity={updateQuantity}
                onRemoveItem={removeItem}
                onClearCart={clearCart}
                onHoldOrder={holdOrder}
                onPay={() => {
                  setMobileCartOpen(false);
                  setShowPayment(true);
                }}
                heldOrdersCount={heldOrders.length}
                invoiceDiscountPercentage={invoiceDiscountPercentage}
                invoiceDiscountAmount={invoiceDiscountAmount}
                onInvoiceDiscountChange={handleInvoiceDiscountChange}
                onItemDiscountChange={handleItemDiscountChange}
                canManageDiscounts={canManagePosDiscounts}
                extraCharge={extraCharge}
                onExtraChargeChange={setExtraCharge}
              />
            </div>
          </SheetContent>
        </Sheet>

        <div className="hidden md:block">
        <POSShortcutsBar
          onPay={() => cartItems.length > 0 && setShowPayment(true)}
          onHold={holdOrder}
          onClearCart={clearCart}
          onShowHeldOrders={() => setShowHeldOrders(true)}
          onShowCustomer={() => setShowCustomerSelector(true)}
          onShowDelivery={() => setShowDeliverySelector(true)}
          onShowReturns={() => setShowReturns(true)}
          onShowShift={() => setShowShiftPanel(true)}
          onFocusSearch={handleFocusSearch}
          onGoHome={() => navigate('/dashboard')}
          cartItemsCount={cartItems.length}
          heldOrdersCount={heldOrders.length}
          hasShift={!!currentShift}
        />
        </div>

        {/* ==================== Invoice Transfers Dialog ==================== */}
        <Dialog open={showInvoiceTransfers} onOpenChange={setShowInvoiceTransfers}>
          <DialogContent className="max-w-2xl">
            <DialogHeader><DialogTitle>{language === 'ar' ? 'طلبات تحويل فواتير المندوبين' : 'Sales representative transfer requests'}</DialogTitle></DialogHeader>
            <div className="rounded-lg border p-3">
              <p className="mb-2 font-semibold">{language === 'ar' ? 'طلبات التحويل المعلقة' : 'Pending transfer requests'}</p>
              {transferRequests.filter((request: any) => request.status === 'pending').length === 0 ? <p className="text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد طلبات معلقة' : 'No pending requests'}</p> : transferRequests.filter((request: any) => request.status === 'pending').map((request: any) => <div key={`admin-${request.id}`} className="border-t py-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{request.invoice_details?.invoice_number || `#${request.invoice_id}`} · {request.from_employee?.name || '-'} → {request.to_employee?.name || '-'}</span><span className="flex gap-2"><Button size="sm" onClick={() => handleInvoiceTransferDecision(request.id, 'approve')}>{language === 'ar' ? 'موافقة' : 'Approve'}</Button><Button size="sm" variant="outline" onClick={() => handleInvoiceTransferDecision(request.id, 'reject')}>{language === 'ar' ? 'رفض' : 'Reject'}</Button></span></div>{request.invoice_details && <div className="mt-2 rounded bg-muted/40 p-2 text-xs"><div className="grid gap-1 sm:grid-cols-4"><span>{language === 'ar' ? 'العميل' : 'Customer'}: {request.invoice_details.customer?.name || '-'}</span><span>{language === 'ar' ? 'الإجمالي' : 'Total'}: {request.invoice_details.total}</span><span>{language === 'ar' ? 'التكلفة' : 'Cost'}: {request.invoice_details.cost}</span><span className="font-semibold text-emerald-600">{language === 'ar' ? 'الربح' : 'Profit'}: {request.invoice_details.profit}</span></div><div className="mt-2">{language === 'ar' ? 'الأصناف' : 'Items'}: {(request.invoice_details.items || []).map((item: any, index: number) => <span key={index} className="me-3">{item.product_name || '-'} × {item.quantity} ({item.price})</span>)}</div></div>}</div>)}
            </div>
            {transferLoading ? <div className="py-8 text-center"><Loader2 className="mx-auto animate-spin" /></div> : !transferEmployee ? <div className="space-y-3"><p className="text-sm text-muted-foreground">{language === 'ar' ? 'أدخل إيميل وباسورد مندوب المبيعات لعرض فواتيره اليوم فقط.' : 'Enter the sales representative email and password to show only today invoices.'}</p><Input type="email" value={transferEmail} onChange={(event) => setTransferEmail(event.target.value)} placeholder={language === 'ar' ? 'إيميل المندوب' : 'Representative email'} /><Input type="password" value={transferPassword} onChange={(event) => setTransferPassword(event.target.value)} placeholder={language === 'ar' ? 'الباسورد' : 'Password'} /><Button onClick={loginSalesRepForTransfer} disabled={!transferEmail || !transferPassword}>{language === 'ar' ? 'دخول وعرض فواتير اليوم' : 'Login and show today invoices'}</Button></div> : <div className="space-y-3 max-h-[60vh] overflow-auto"><div className="rounded-lg border p-3"><p className="font-semibold">{transferEmployee.name} · {language === 'ar' ? 'فواتير اليوم' : "Today's invoices"}</p><select className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm" value={transferTargetId} onChange={(event) => setTransferTargetId(event.target.value)}><option value="">{language === 'ar' ? 'اختر الموظف المستلم' : 'Choose receiving employee'}</option>{transferEmployees.filter((employee) => employee.id !== transferEmployee.id).map((employee) => <option key={employee.id} value={employee.id}>{employee.name || employee.email}</option>)}</select>{transferInvoices.length === 0 ? <p className="py-5 text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد فواتير لهذا المندوب اليوم' : 'No invoices for this representative today'}</p> : transferInvoices.map((invoice: any) => <div key={invoice.id} className="flex items-center justify-between gap-2 border-t py-2 text-sm"><span className="font-mono">{invoice.invoice_number || `#${invoice.id}`}</span><Button size="sm" variant="outline" disabled={!transferTargetId} onClick={() => requestInvoiceTransferFromPos(invoice)}>{language === 'ar' ? 'طلب تحويل' : 'Request transfer'}</Button></div>)}</div><div className="rounded-lg border p-3"><p className="mb-2 font-semibold">{language === 'ar' ? 'طلبات اليوم' : "Today's requests"}</p>{transferRequests.length === 0 ? <p className="text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد طلبات' : 'No requests'}</p> : transferRequests.map((request: any) => <div key={request.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm"><span><span className="font-mono">#{request.invoice_id}</span> · {request.from_employee?.name || '-'} → {request.to_employee?.name || '-'} · {request.status}</span>{request.status === 'pending' && <span className="flex gap-2"><Button size="sm" onClick={() => handleInvoiceTransferDecision(request.id, 'approve')}>{language === 'ar' ? 'موافقة' : 'Approve'}</Button><Button size="sm" variant="outline" onClick={() => handleInvoiceTransferDecision(request.id, 'reject')}>{language === 'ar' ? 'رفض' : 'Reject'}</Button></span>}</div>)}</div></div>}
          </DialogContent>
        </Dialog>

        {/* ==================== Automotive Service Dialog ==================== */}
        <Dialog open={!!selectedAutomotiveProduct} onOpenChange={(open) => !open && setSelectedAutomotiveProduct(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span>🚗</span>
                <span>تفاصيل خدمة السيارات</span>
              </DialogTitle>
            </DialogHeader>

            {selectedAutomotiveProduct && automotiveConfig && (
              <div className="space-y-5" dir="rtl">

                {/* اسم الخدمة */}
                <div className="rounded-xl border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">الخدمة</p>
                  <p className="mt-0.5 font-semibold">
                    {selectedAutomotiveProduct.name_ar || selectedAutomotiveProduct.name}
                  </p>
                </div>

                {/* السعر الحالي — بارز فوق (لو سعر ثابت) */}
                {!automotiveIsManual && currentSizePrice > 0 && (
                  <div className="rounded-xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 to-emerald-500/5 p-4 text-center">
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      💰 السعر الحالي
                    </p>
                    <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {currentSizePrice.toLocaleString('en-US')}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {automotiveVehicleSize} · {currentSizeMeters} متر
                    </p>
                  </div>
                )}

                {/* حجم السيارة — Select فيه كل الأحجام */}
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    حجم السيارة
                  </label>
                  <select
                    className="h-11 w-full rounded-md border bg-background px-3 text-sm font-medium"
                    value={automotiveVehicleSize}
                    onChange={(e) => {
                      const newSize = e.target.value;
                      setAutomotiveVehicleSize(newSize);
                      if (!automotiveIsManual) {
                        setAutomotiveServicePrice(
                          String(getFixedServicePrice(selectedAutomotiveProduct, newSize, automotiveProductPrice))
                        );
                      }
                    }}
                  >
                    {automotiveSizes.length === 0 ? (
                      <option value="">لا توجد أحجام متاحة</option>
                    ) : (
                      automotiveSizes.map((size) => (
                        <option key={size.name} value={size.name}>
                          {automotiveSizeLabel(size.name)}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                {/* عرض الأحجام كبطاقات */}
                {automotiveSizes.length > 1 && (
                  <div className="rounded-xl border bg-muted/20 p-3">
                    <p className="mb-2 text-xs font-semibold text-muted-foreground">
                      📋 كل الأحجام المتاحة
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {automotiveSizes.map((size) => {
                        const isActive = size.name === automotiveVehicleSize;
                        return (
                          <button
                            key={size.name}
                            type="button"
                            onClick={() => {
                              setAutomotiveVehicleSize(size.name);
                              if (!automotiveIsManual) {
                                setAutomotiveServicePrice(
                                  String(getFixedServicePrice(selectedAutomotiveProduct, size.name, automotiveProductPrice))
                                );
                              }
                            }}
                            className={cn(
                              'rounded-lg border p-2 text-right text-xs transition-all',
                              isActive
                                ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/30'
                                : 'border-border hover:border-emerald-500/50 hover:bg-muted/50'
                            )}
                          >
                            <p className="font-semibold">{size.name}</p>
                            <p className="mt-0.5 text-muted-foreground">
                              {size.meters} م · {size.price.toLocaleString('en-US')}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* سعر يدوي */}
                {automotiveIsManual && (
                  <div>
                    <label className="mb-2 block text-sm font-medium">
                      سعر الخدمة الذي يحدده الكاشير *
                    </label>
                    <Input
                      autoFocus
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={automotiveServicePrice}
                      onChange={(e) => setAutomotiveServicePrice(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') confirmAutomotiveProduct(); }}
                      placeholder="اكتب السعر"
                      className="h-11 text-lg font-semibold"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      هذه الخدمة بلا سعر ثابت، وسيُحفظ السعر مع الفاتورة والوردية والتقارير.
                    </p>
                  </div>
                )}

                {/* عدد السيارات */}
                <div>
                  <label className="mb-2 block text-sm font-medium">عدد السيارات</label>
                  <Input
                    type="number"
                    min="1"
                    value={automotiveMeterQuantity}
                    onChange={(e) => setAutomotiveMeterQuantity(e.target.value)}
                    className="h-11"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">
                    يتم خصم الأمتار تلقائياً من مخزون المنتج وتظهر تفاصيل الحجم في الفاتورة.
                  </p>
                </div>

                {/* الإجمالي المتوقع */}
                {!automotiveIsManual && currentSizePrice > 0 && Number(automotiveMeterQuantity) > 0 && (
                  <div className="rounded-xl bg-primary/10 p-3 text-center">
                    <p className="text-xs text-muted-foreground">الإجمالي المتوقع</p>
                    <p className="mt-0.5 text-xl font-bold tabular-nums text-primary">
                      {(currentSizePrice * (Number(automotiveMeterQuantity) || 1)).toLocaleString('en-US')}
                    </p>
                  </div>
                )}

                <Button onClick={confirmAutomotiveProduct} className="w-full h-11 text-base">
                  إضافة للفاتورة
                </Button>
              </div>
            )}
          </DialogContent>
        </Dialog>

        {/* ==================== Modals ==================== */}
        <POSPaymentModal
          isOpen={showPayment}
          onClose={() => setShowPayment(false)}
          total={calculateTotal()}
          subtotal={calculateSubtotalAfterAllDiscounts()}
          tax={calculateTax()}
          extraCharge={extraCharge}
          cartItems={cartItems}
          canManageDiscounts={canManagePosDiscounts}
          onRequestCustomer={() => setShowCustomerSelector(true)}
          onComplete={(payments, invoiceNum, complimentary) => {
            handlePaymentComplete(payments, invoiceNum, complimentary);
          }}
          customer={selectedCustomer ? {
            id: selectedCustomer.id,
            name: selectedCustomer.name,
            name_ar: selectedCustomer.name_ar || undefined,
            loyalty_points: selectedCustomer.loyalty_points
          } : null}
          deliveryPerson={selectedDelivery ? {
            id: selectedDelivery.id,
            name: selectedDelivery.name
          } : null}
          salesRepresentative={selectedSalesRep ? {
            id: selectedSalesRep.id,
            name: selectedSalesRep.name,
            commission_rate: selectedSalesRep.commission_rate
          } : null}
          shiftId={currentShift?.id || null}
          branchId={branchData?.id || null}
          branchName={branchData?.name}
          branchNameAr={branchData?.nameAr}
          branchPhone={branchData?.phone}
          branchAddress={branchData?.address}
          branchAddressAr={branchData?.addressAr}
          companyInfo={{
            name: user?.name || 'متجرك',
            nameAr: user?.name_ar || user?.name,
            logo: user?.logoUrl || user?.logo_url || user?.company_logo || user?.logo_icon_url || user?.logo_icon || (typeof user?.logo === 'object' && user.logo ? (user.logo as any).fullUrl || (user.logo as any).url : undefined),
            address: user?.address,
            addressAr: user?.address,
            phone: user?.phone,
            email: user?.email,
            tax_id: user?.tax_id,
            commercial_register: user?.commercial_register,
            website: user?.website,
            currency: user?.currency || 'YER'
          }}
          invoiceDiscountPercentage={invoiceDiscountPercentage}
          invoiceDiscountAmount={invoiceDiscountAmount}
          itemDiscountsTotal={calculateItemDiscountsTotal()}
        />

        <POSHeldOrders
          isOpen={showHeldOrders}
          onClose={() => setShowHeldOrders(false)}
          orders={heldOrders}
          onRestoreOrder={restoreOrder}
          onDeleteOrder={deleteHeldOrder}
        />

        {selectedProductForVariant && (
          <POSVariantSelector
            isOpen={showVariantSelector}
            onClose={() => {
              setShowVariantSelector(false);
              setSelectedProductForVariant(null);
              setPendingCartOptions(null);
            }}
            product={selectedProductForVariant}
            onSelectVariant={addVariantToCart}
          />
        )}

        <POSCustomerSelector
          isOpen={showCustomerSelector}
          onClose={() => setShowCustomerSelector(false)}
          onSelectCustomer={setSelectedCustomer}
          selectedCustomer={selectedCustomer}
          branchId={userBranch?.id || currentBranch?.id}
        />

        {showSalesRepSelector && (
          <POSSalesRepSelector
            isOpen={showSalesRepSelector}
            onClose={() => setShowSalesRepSelector(false)}
            onSelectRep={setSelectedSalesRep}
            selectedRep={selectedSalesRep}
            branchId={userBranch?.id || currentBranch?.id}
          />
        )}

        <POSDeliverySelector
          isOpen={showDeliverySelector}
          onClose={() => setShowDeliverySelector(false)}
          onSelectDelivery={handleSelectDelivery}
          selectedDelivery={selectedDelivery ? {
            id: Number(selectedDelivery.id),
            name: selectedDelivery.name,
            nameAr: selectedDelivery.nameAr,
            phone: selectedDelivery.phone,
            vehicle_type: ''
          } : null}
        />

        <Dialog
          open={showShiftPanel}
          onOpenChange={async (open) => {
            setShowShiftPanel(open);
            // ✅ لما تفتح البانل، حمّل الوردية من السيرفر
            if (open) {
              try {
                const response = await api.get('/shifts/current');
                if (response.data?.status && response.data?.data) {
                  setCurrentShift(response.data.data);
                } else {
                  setCurrentShift(null);
                }
              } catch (error: any) {
                if (error?.response?.status !== 404) {
                  console.error('Error refreshing shift:', error);
                }
                setCurrentShift(null);
              }
            }
          }}
        >
          <DialogContent className="sm:max-w-md">
            <POSShiftManagement
              currentShift={currentShift}
              onShiftChange={setCurrentShift}
              onRefresh={async () => {
                try {
                  const response = await api.get('/shifts/current');
                  if (response.data?.status && response.data?.data) {
                    setCurrentShift(response.data.data);
                  } else {
                    setCurrentShift(null);
                  }
                } catch {
                  setCurrentShift(null);
                }
              }}
            />
          </DialogContent>
        </Dialog>

        <POSExpenseDialog
          open={showExpenseDialog}
          onOpenChange={setShowExpenseDialog}
          shiftId={currentShift?.id || null}
          onSaved={async () => {
            try {
              const response = await api.get('/shifts/current');
              if (response.data?.status && response.data?.data) setCurrentShift(response.data.data);
            } catch {
              setCurrentShift(null);
            }
          }}
        />

        <POSReturns
          isOpen={showReturns}
          onClose={() => setShowReturns(false)}
          currentShiftId={currentShift?.id}
          onReturnComplete={(amount) => {
            toast({
              title: language === 'ar' ? 'تم الإرجاع' : 'Return completed',
              description: `${amount.toLocaleString()} ${language === 'ar' ? 'ر.ي' : 'YER'}`
            });
          }}
        />

        {enabledModules.includes('inventory') && (
          <BranchTransferDialog
            open={showBranchTransfers}
            onOpenChange={setShowBranchTransfers}
            currentBranchId={userBranch?.id || currentBranch?.id}
            language={language}
          />
        )}
      </div>
    </TooltipProvider>
    </SidebarProvider>
  );
};

// ==================== Helper Functions ====================
function getIconEmoji(iconName: string | null): string {
  const iconMap: Record<string, string> = {
    'Smartphone': '📱',
    'Shirt': '👔',
    'Coffee': '☕',
    'Home': '🏠',
    'Dumbbell': '🏋️',
    'Package': '📦',
  };
  return iconMap[iconName || ''] || '📦';
}

export default POS;
