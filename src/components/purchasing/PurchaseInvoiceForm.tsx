/* eslint-disable @typescript-eslint/no-explicit-any */
// components/purchase/PurchaseInvoiceForm.tsx
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useRegionalSettings } from '@/contexts/RegionalSettingsContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/hooks/use-toast';
import { cn, generateId } from '@/lib/utils';
import { useReactToPrint } from 'react-to-print';
import { Loader2, Package, DollarSign, ArrowLeftRight, BadgeCheck, XCircle, Save, Copy, Printer, Edit2, Landmark, Trash2, Upload } from 'lucide-react';

// Import types
import { InvoiceItem, ApiPurchaseInvoice, Treasury, Product, PurchaseInvoicePayload } from '@/types/purchaseform';

// Import services
import { purchaseInvoiceService } from '@/services/purchaseInvoice.service';
import { productManager } from '@/services/productManager.service';
import { PurchaseInvoiceValidator, PurchaseFormData } from '@/validators/purchaseInvoice.validator';

// Import hooks
import {
  useSuppliers,
  useBranches,
  useWarehouses,
  useCurrencies,
  useTaxes,
  useTreasuries,
  useProducts
} from '@/hooks/usePurchaseFormData';

// Import components
import FormHeader from './FormHeader';
import FormFields from './FormFields';
import QuickProductSearch from '@/components/shared/QuickProductSearch';
import PurchaseVariantSelector from './PurchaseVariantSelector';
import PurchaseInvoiceTemplate from './PurchaseInvoiceTemplate';

interface PurchaseInvoiceFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  onSaveAndNew?: () => void;
  invoiceToEdit?: ApiPurchaseInvoice | null;
}

const PurchaseInvoiceForm: React.FC<PurchaseInvoiceFormProps> = ({
  isOpen,
  onClose,
  onSave,
  onSaveAndNew,
  invoiceToEdit
}) => {
  const { language } = useLanguage();
  const { user } = useAuth();
  const { currency: defaultCurrencyCode } = useRegionalSettings();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [variantProduct, setVariantProduct] = useState<any>(null);
  const [showPaymentDetails, setShowPaymentDetails] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const invoicePrintRef = useRef<HTMLDivElement>(null);
  const [showPrint, setShowPrint] = useState(false);
  const [printData, setPrintData] = useState<any>(null);

  // States for API data fetching
  const [loadingInvoice, setLoadingInvoice] = useState(false);
  const [fullInvoiceData, setFullInvoiceData] = useState<any>(null);
  const [readingSupplierInvoice, setReadingSupplierInvoice] = useState(false);
  const [showNewProductReview, setShowNewProductReview] = useState(false);
  const [reviewAction, setReviewAction] = useState<'save' | 'save_and_new' | 'save_and_print'>('save');
  const idempotencyRef = useRef<{ key: string } | null>(null);
  const supplierInvoiceFileRef = useRef<HTMLInputElement>(null);

  const isEditMode = !!invoiceToEdit;

  const getTodayDate = useCallback(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }, []);

  const [formData, setFormData] = useState<PurchaseFormData>({
    supplier_id: '',
    branch_id: '',
    warehouse_id: '',
    invoice_date: getTodayDate(),
    due_date: '',
    payment_method: 'cash',
    tax_id: '',
    currency_id: '',
    notes: '',
    paid_amount: 0,
    treasury_id: ''
  });

  const [items, setItems] = useState<InvoiceItem[]>([]);

  const getIdempotencyKey = () => {
    if (!idempotencyRef.current) {
      const key = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
          const random = Math.random() * 16 | 0;
          return (char === 'x' ? random : (random & 0x3 | 0x8)).toString(16);
        });
      idempotencyRef.current = { key };
    }
    return idempotencyRef.current.key;
  };

  const handleReadSupplierInvoice = async (file?: File) => {
    if (!file) return;
    if (items.length > 0 && !window.confirm(language === 'ar'
      ? 'قراءة الفاتورة ستستبدل البنود الحالية. هل تريد المتابعة؟'
      : 'Reading this invoice will replace the current item lines. Continue?')) return;

    if (loadingProducts) {
      toast({
        title: language === 'ar' ? 'قائمة المنتجات قيد التحميل' : 'Products are still loading',
        description: language === 'ar' ? 'انتظر لحظات ثم اختر الفاتورة مرة أخرى.' : 'Wait a moment, then select the invoice again.',
        variant: 'destructive',
      });
      return;
    }

    setReadingSupplierInvoice(true);
    try {
      const extracted = await purchaseInvoiceService.readSupplierInvoice(file);
      const normalizeText = (value?: string | null) => (value || '')
        .normalize('NFKC')
        .toLocaleLowerCase()
        .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
        .replace(/[^\w\u0600-\u06FF]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ');
      const supplier = suppliers.find((candidate) => {
        const extractedName = normalizeText(extracted.supplier_name);
        const extractedTax = normalizeText(extracted.supplier_tax_number);
        return (extractedName && [candidate.name, candidate.name_ar].some(name => normalizeText(name) === extractedName))
          || (extractedTax && normalizeText(candidate.tax_number) === extractedTax);
      });

      let unmatchedCount = 0;
      const unmatchedNames: string[] = [];
      const importedItems: InvoiceItem[] = (Array.isArray(extracted.items) ? extracted.items : []).flatMap((line: any) => {
        const sku = normalizeText(line.sku);
        const name = normalizeText(line.product_name);
        const barcode = normalizeText(line.barcode);
        const unitLabel = normalizeText(line.unit);
        const barcodeMatch = barcode ? products.find(candidate =>
          normalizeText(candidate.barcode) === barcode
          || candidate.units?.some(unit => normalizeText(unit.barcode) === barcode)
        ) : undefined;
        const skuMatch = !barcodeMatch && sku ? products.find(candidate => normalizeText(candidate.sku) === sku) : undefined;
        const product = barcodeMatch || skuMatch || products.find(candidate => {
          if (![candidate.name, candidate.name_ar].some(productName => normalizeText(productName) === name)) return false;
          const candidateUnits = candidate.units ?? [];
          if (!unitLabel) return candidateUnits.length === 0;
          return candidateUnits.some(unit => normalizeText(unit.unit_name) === unitLabel);
        });
        const productUnits = product?.units ?? [];
        const matchedUnit = line.unit
          ? productUnits.find(unit => normalizeText(unit.unit_name) === normalizeText(line.unit))
          : productUnits.length === 1 ? productUnits[0] : undefined;
        const quantity = Number(line.quantity);
        const unitPrice = Number(line.unit_price);
        if (line.quantity == null || line.unit_price == null || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
          unmatchedCount += 1;
          if (line.product_name) unmatchedNames.push(String(line.product_name));
          return [];
        }

        if (!product || (product.units?.length && !matchedUnit) || (line.unit && !matchedUnit)) {
          unmatchedCount += 1;
          if (line.product_name) unmatchedNames.push(String(line.product_name));
          const taxPercent = line.tax_percent != null && Number.isFinite(Number(line.tax_percent))
            ? Number(line.tax_percent)
            : 0;
          const candidate: InvoiceItem = {
            id: generateId(), product_id: null, product_name: String(line.product_name || ''),
            product_sku: String(line.sku || ''), stock: 0, quantity, unit_cost: unitPrice,
            discount_percent: Number(line.discount_percent) || 0, discount_amount: 0,
            tax_percent: taxPercent, tax_amount: 0, total_cost: 0,
            barcode: line.barcode || '', unit_label: line.unit || '',
            suggested_name: line.suggested_name || '',
            source_product_name: String(line.product_name || ''),
            create_unit: false,
          };
          return [productManager.calculateItemTotals(candidate)];
        }

        const item = productManager.createItemFromProduct(product, language, matchedUnit?.unit_id, undefined, Number(product.stock) || 0);
        item.barcode = line.barcode || product.barcode || '';
        item.quantity = quantity;
        item.unit_cost = unitPrice;
        item.discount_percent = Number(line.discount_percent) || 0;
        const taxableBase = quantity * unitPrice * (1 - item.discount_percent / 100);
        item.tax_percent = line.tax_percent != null && Number.isFinite(Number(line.tax_percent))
          ? Number(line.tax_percent)
          : (Number(line.tax_amount) > 0 && taxableBase > 0 ? Number(line.tax_amount) / taxableBase * 100 : 0);
        return [productManager.calculateItemTotals(item)];
      });

      const matchingCurrency = currencies.find(currency => {
        const value = normalizeText(extracted.currency);
        return value && [currency.code, currency.name, currency.symbol].some(field => normalizeText(field) === value);
      });
      setFormData(previous => ({
        ...previous,
        supplier_id: supplier ? String(supplier.id) : previous.supplier_id,
        invoice_date: extracted.invoice_date || previous.invoice_date,
        due_date: extracted.due_date || previous.due_date,
        currency_id: matchingCurrency ? String(matchingCurrency.id) : previous.currency_id,
        notes: extracted.invoice_number
          ? [previous.notes, `${language === 'ar' ? 'رقم فاتورة المورد' : 'Supplier invoice no.'}: ${extracted.invoice_number}`].filter(Boolean).join('\n')
          : previous.notes,
      }));
      setItems(importedItems);

      const warnings = [
        !supplier && extracted.supplier_name ? (language === 'ar' ? `لم أجد المورد «${extracted.supplier_name}»؛ اختره يدويًا` : `Supplier “${extracted.supplier_name}” was not matched; select it manually`) : '',
        unmatchedCount ? (language === 'ar'
          ? `تعذر ربط ${unmatchedCount} بندًا بمنتجات النظام${unmatchedNames.length ? `: ${unmatchedNames.slice(0, 3).join('، ')}` : ''}`
          : `${unmatchedCount} line(s) did not match catalog products${unmatchedNames.length ? `: ${unmatchedNames.slice(0, 3).join(', ')}` : ''}`) : '',
      ].filter(Boolean);
      toast({
        title: language === 'ar' ? 'تمت قراءة الفاتورة' : 'Invoice read',
        description: [language === 'ar'
          ? `تم اكتشاف ${Array.isArray(extracted.items) ? extracted.items.length : 0} بند وإدخال ${importedItems.length} بند في الفاتورة. راجع كل البنود قبل الحفظ.`
          : `${Array.isArray(extracted.items) ? extracted.items.length : 0} line(s) detected; ${importedItems.length} added to the invoice. Review every line before saving.`, ...warnings].join(' — '),
        variant: warnings.length ? 'destructive' : undefined,
      });
    } catch (error: any) {
      toast({
        title: language === 'ar' ? 'تعذرت قراءة الفاتورة' : 'Could not read invoice',
        description: error.response?.data?.message || (language === 'ar' ? 'تأكد من نوع الملف ووضوحه ثم حاول مرة أخرى.' : 'Check the file type and clarity, then try again.'),
        variant: 'destructive',
      });
    } finally {
      setReadingSupplierInvoice(false);
      if (supplierInvoiceFileRef.current) supplierInvoiceFileRef.current.value = '';
    }
  };

  // ========== Fetch Data ==========
  const { data: suppliers = [], isLoading: loadingSuppliers } = useSuppliers(isOpen);
  const { data: branches = [], isLoading: loadingBranches } = useBranches(isOpen);
  const { data: warehouses = [], isLoading: loadingWarehouses } = useWarehouses(formData.branch_id, isOpen);
  const { data: currencies = [], isLoading: loadingCurrencies } = useCurrencies(isOpen);
  const defaultCurrency = useMemo(
    () => currencies.find(c => c.default === true)
      || currencies.find(c => c.code === defaultCurrencyCode),
    [currencies, defaultCurrencyCode]
  );
  const { data: taxes = [], isLoading: loadingTaxes } = useTaxes(isOpen);
  const { data: treasuries = [], isLoading: treasuryLoading } = useTreasuries(formData.branch_id, isOpen);
  const { data: products = [], isLoading: loadingProducts } = useProducts(isOpen);

  // ========== Fetch Full Invoice Data from API when editing ==========
  useEffect(() => {
    if (isEditMode && invoiceToEdit?.id) {
      const fetchInvoiceDetails = async () => {
        setLoadingInvoice(true);
        try {
          const response = await purchaseInvoiceService.getInvoiceById(invoiceToEdit.id);
          if (response?.data) {
            setFullInvoiceData(response.data);
          } else if (invoiceToEdit) {
            // fallback للبيانات الموجودة لو الAPI مجابش حاجة
            setFullInvoiceData(invoiceToEdit);
          }
        } catch (error) {
          console.error('Error fetching invoice details:', error);
          // use fallback data
          setFullInvoiceData(invoiceToEdit);
          toast({
            title: language === 'ar' ? 'خطأ' : 'Error',
            description: language === 'ar'
              ? 'فشل في تحميل بيانات الفاتورة'
              : 'Failed to load invoice data',
            variant: 'destructive',
          });
        } finally {
          setLoadingInvoice(false);
        }
      };

      fetchInvoiceDetails();
    } else {
      setFullInvoiceData(null);
    }
  }, [isEditMode, invoiceToEdit?.id, language]);

  // ========== Load invoice data from API response ==========
  const loadInvoiceDataFromApi = useCallback((invoiceData: any) => {
    if (!invoiceData) return;

    console.log('Loading invoice data from API:', invoiceData);

    // نتأكد من وجود الخيارات المطلوبة قبل تعيين القيم
    const supplierExists = suppliers.some(s => s.id === invoiceData.supplier_id);
    const branchExists = branches.some(b => b.id === invoiceData.branch_id);
    const warehouseExists = warehouses.some(w => w.id === invoiceData.warehouse_id);
    const currencyExists = currencies.some(c => c.id === invoiceData.currency_id);
    const treasuryExists = treasuries.some(t => t.id === invoiceData.treasury_id);

    setFormData({
      supplier_id: supplierExists ? invoiceData.supplier_id?.toString() || '' : '',
      branch_id: branchExists ? invoiceData.branch_id?.toString() || '' : '',
      warehouse_id: warehouseExists ? invoiceData.warehouse_id?.toString() || '' : '',
      invoice_date: invoiceData.invoice_date || getTodayDate(),
      due_date: invoiceData.due_date || '',
      payment_method: invoiceData.payment_method || 'cash',
      tax_id: invoiceData.tax_id?.toString() || '',
      currency_id: currencyExists ? invoiceData.currency_id?.toString() || '' : '',
      notes: invoiceData.note || '',
      paid_amount: invoiceData.paid_amount || 0,
      treasury_id: treasuryExists ? invoiceData.treasury_id?.toString() || '' : ''
    });

    // ✅ استخدام crypto.randomUUID() لتوليد Key فريد 100%
    const loadedItems: InvoiceItem[] = (invoiceData.items || []).map((item: any, index: number) => ({
      id: generateId(),
      product_id: item.product_id,
      // product_variant_id: item.product_variant_id,
      product_name: language === 'ar' ? (item.product_name_ar || item.product_name) : item.product_name,
      product_sku: item.product_sku,
      size_name: item.variant_details?.size,
      color_name: item.variant_details?.color,
      stock: item.stock || 0,
      quantity: item.quantity,
      unit_cost: item.price,
      discount_percent: item.discount || 0,
      discount_amount: 0,
      tax_percent: Number(item.quantity) * Number(item.price) * (1 - Number(item.discount || 0) / 100) > 0
        ? Number(item.tax || 0) / (Number(item.quantity) * Number(item.price) * (1 - Number(item.discount || 0) / 100)) * 100
        : 0,
      tax_amount: 0,
      total_cost: item.total,
      product_unit_id: item.product_unit_id,
      color_id: item.color_id
    }));

    const recalculatedItems = loadedItems.map(item => productManager.calculateItemTotals(item));
    setItems(recalculatedItems);

    if (invoiceData.paid_amount > 0) {
      setShowPaymentDetails(true);
    }
  }, [suppliers, branches, warehouses, currencies, treasuries, language, getTodayDate]);

  // ========== Load data when fullInvoiceData is available ==========
  useEffect(() => {
    if (fullInvoiceData && isEditMode && !loadingInvoice) {
      // Delay to ensure dropdowns are loaded
      const timer = setTimeout(() => {
        loadInvoiceDataFromApi(fullInvoiceData);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [fullInvoiceData, isEditMode, loadingInvoice, loadInvoiceDataFromApi]);

  // ========== Set default currency and tax for new invoice ==========
  useEffect(() => {
    if (defaultCurrency && !formData.currency_id && !isEditMode) {
      setFormData(prev => ({ ...prev, currency_id: defaultCurrency.id.toString() }));
    }
  }, [currencies, defaultCurrency, formData.currency_id, isEditMode]);

  useEffect(() => {
    if (taxes.length > 0 && !formData.tax_id && !isEditMode) {
      const defaultTax = taxes.find((t: any) => t.default === true) || taxes[0];
      setFormData(prev => ({ ...prev, tax_id: defaultTax?.id?.toString() || '' }));
    }
  }, [taxes, formData.tax_id, isEditMode]);

  // ========== Set warehouse and treasury after branch change in edit mode ==========
  useEffect(() => {
    if (isEditMode && fullInvoiceData && formData.branch_id) {
      const timer = setTimeout(() => {
        // Set warehouse_id after warehouses are loaded
        if (warehouses.length > 0 && !formData.warehouse_id && fullInvoiceData.warehouse_id) {
          const warehouseExists = warehouses.some(w => w.id === fullInvoiceData.warehouse_id);
          if (warehouseExists) {
            setFormData(prev => ({ ...prev, warehouse_id: fullInvoiceData.warehouse_id?.toString() || '' }));
          }
        }
        // Set treasury_id after treasuries are loaded
        if (treasuries.length > 0 && !formData.treasury_id && fullInvoiceData.treasury_id) {
          const treasuryExists = treasuries.some(t => t.id === fullInvoiceData.treasury_id);
          if (treasuryExists) {
            setFormData(prev => ({ ...prev, treasury_id: fullInvoiceData.treasury_id?.toString() || '' }));
          }
        }
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [formData.branch_id, warehouses.length, treasuries.length, isEditMode, fullInvoiceData]);

  // ========== Product Management ==========
  const handleProductClick = (product: Product) => {
    if (product.units && product.units.length > 0) {
      setVariantProduct(product);
    } else {
      addProduct(product);
    }
  };

  const normalize = (v: any) => (v === null || v === undefined ? 0 : Number(v));
  const makeKey = (productId: any, unitId: any, colorId: any) => {
    return `${Number(productId ?? 0)}|${Number(unitId ?? 0)}|${Number(colorId ?? 0)}`;
  };
  const addProduct = (product: Product, unitId?: number, colorId?: number, stockOverride?: number) => {

    const existingIndex = items.findIndex(item =>
      Number(item.product_id) === Number(product.id) &&
      Number(item.product_unit_id ?? 0) === Number(unitId ?? 0) &&
      Number(item.color_id ?? 0) === Number(colorId ?? 0)
    );

    if (existingIndex !== -1) {
      // نفس المنتج + نفس المقاس + نفس اللون → زود الكمية
      const updated = [...items];
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: updated[existingIndex].quantity + 1
      };
      setItems(updated.map(i => productManager.calculateItemTotals(i)));
    } else {
      // مقاس أو لون مختلف → سطر جديد
      const newItem = productManager.createItemFromProduct(
        product,
        language,
        unitId,
        colorId,
        stockOverride
      );
      setItems(prev => [
        ...prev,
        productManager.calculateItemTotals(newItem)
      ]);
    }
  };
  const addVariant = (variant: {
    product_id: string;
    variant_id: string;
    product_name: string;
    product_sku: string;
    unit_cost: number;
    size_name?: string;
    color_name?: string;
    product_unit_id?: number;
    color_id?: number;
    stock?: number,
  }) => {
    const product = products.find(p => p.id === Number(variant.product_id));
    if (product) {
      addProduct(product!, variant.product_unit_id, variant.color_id, variant.stock);
    }
    setVariantProduct(null);
  };

  const updateItem = (index: number, field: keyof InvoiceItem, value: number) => {
    let newItems = [...items];

    switch (field) {
      case 'quantity':
        newItems = productManager.updateItemQuantity(newItems, index, value);
        break;
      case 'unit_cost':
        newItems = productManager.updateItemPrice(newItems, index, value);
        break;
      case 'discount_percent':
        newItems = productManager.updateItemDiscount(newItems, index, value);
        break;
      case 'tax_percent':
        newItems = productManager.updateItemTax(newItems, index, value);
        break;
      default:
        (newItems[index] as any)[field] = value;
        newItems = productManager.recalculateItem(newItems, index);
    }

    setItems(newItems);
  };

  const removeItem = (index: number) => {
    setItems(productManager.removeItem(items, index));
    toast({
      title: language === 'ar' ? 'تم الحذف' : 'Removed',
      description: language === 'ar' ? 'تم حذف المنتج' : 'Product removed'
    });
  };

  // ========== Calculations ==========
  const totals = useMemo(() => productManager.calculateTotals(items), [items]);
  const remainingAmount = totals.total - (formData.paid_amount || 0);

  // ========== Validation ==========
  const validateForm = (): boolean => {
    const newErrors = PurchaseInvoiceValidator.validateForm(formData, items, language);

    // ✅ التحقق من أن تاريخ الفاتورة لا يتجاوز تاريخ الاستحقاق
    if (formData.invoice_date && formData.due_date) {
      const invoiceDate = new Date(formData.invoice_date);
      const dueDate = new Date(formData.due_date);
      
      // تجاهل الوقت والمقارنة باليوم فقط
      invoiceDate.setHours(0, 0, 0, 0);
      dueDate.setHours(0, 0, 0, 0);
      
      if (invoiceDate > dueDate) {
        newErrors.invoice_date = language === 'ar' 
          ? 'تاريخ الفاتورة لا يمكن أن يكون بعد تاريخ الاستحقاق' 
          : 'Invoice date cannot be after due date';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const isFormValid = PurchaseInvoiceValidator.isFormValid(formData, items);

  // ========== Submit Handlers ==========
  const handleSubmit = async (action: 'save' | 'save_and_new' | 'save_and_print', confirmNewProducts = false) => {
    if (!validateForm()) return;

    const hasNewProducts = items.some(item => !item.product_id);
    if (hasNewProducts && isEditMode) {
      toast({
        title: language === 'ar' ? 'راجع المنتجات الجديدة' : 'Review new products',
        description: language === 'ar'
          ? 'إنشاء منتج من بند غير مطابق متاح عند إنشاء فاتورة جديدة فقط. احفظ البنود كفاتورة جديدة.'
          : 'Creating a product from an unmatched line is available when creating a new invoice. Save these lines in a new invoice.',
        variant: 'destructive',
      });
      return;
    }
    if (hasNewProducts && !confirmNewProducts) {
      setReviewAction(action);
      setShowNewProductReview(true);
      return;
    }

    setLoading(true);

    const payload: PurchaseInvoicePayload = {
      supplier_id: Number(formData.supplier_id),
      branch_id: formData.branch_id ? Number(formData.branch_id) : null,
      warehouse_id: Number(formData.warehouse_id),
      currency_id: Number(formData.currency_id),
      tax_id: formData.tax_id ? Number(formData.tax_id) : null,
      payment_method: formData.payment_method,
      invoice_date: formData.invoice_date,
      due_date: formData.due_date || null,
      note: formData.notes || null,
      paid_amount: formData.paid_amount || 0,
      remaining_amount: remainingAmount,
      treasury_id: formData.treasury_id ? Number(formData.treasury_id) : null,
      items: productManager.preparePayloadItems(items, confirmNewProducts)
    };
    payload.idempotency_key = getIdempotencyKey();

    try {
      let response;
      if (isEditMode && invoiceToEdit) {
        response = await purchaseInvoiceService.updateInvoice(invoiceToEdit.id, payload);
      } else {
        response = await purchaseInvoiceService.createInvoice(payload);
      }

      toast({
        title: language === 'ar' ? (isEditMode ? 'تم التحديث' : 'تم الحفظ') : (isEditMode ? 'Updated' : 'Saved'),
        description: language === 'ar'
          ? `تم ${isEditMode ? 'تحديث' : 'إنشاء'} فاتورة الشراء بنجاح`
          : `Purchase invoice ${isEditMode ? 'updated' : 'created'} successfully`
      });

      // Refresh every product cache that can display the updated purchase cost.
      // The purchase form uses `products-for-purchase`, while Inventory uses
      // `inventory-products`; invalidating only `products` leaves both views stale.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['purchase-invoices'] }),
        queryClient.invalidateQueries({ queryKey: ['products'] }),
        queryClient.invalidateQueries({ queryKey: ['products-for-purchase'] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-products'] }),
        queryClient.invalidateQueries({ queryKey: ['suppliers'] }),
        queryClient.invalidateQueries({ queryKey: ['treasury'] }),
        queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      ]);

      // Handle print
      if (action === 'save_and_print') {
        const printInvoiceData = {
          id: response.data.id,
          invoice_number: response.data.invoice_number,
          date: new Date().toISOString(),
          supplier: suppliers.find(s => s.id === Number(formData.supplier_id)),
          cashierName: user?.name || 'المدير',
          items: items.map(item => ({
            name: item.product_name,
            quantity: item.quantity,
            price: item.unit_cost,
            discount_percent: item.discount_percent,
            tax_percent: item.tax_percent
          })),
          subtotal: totals.subtotal,
          tax: totals.totalTax,
          discount_total: totals.totalDiscount,
          total: totals.total,
          paid_amount: formData.paid_amount,
          remaining_amount: remainingAmount,
          payment_method: formData.payment_method,
          notes: formData.notes,
        };

        setPrintData(printInvoiceData);
        setShowPrint(true);
        setTimeout(() => handlePrint(), 100);
      }

      // Handle save and new
      if (action === 'save_and_new' && onSaveAndNew) {
        resetForm();
        idempotencyRef.current = null;
        onSaveAndNew();
      } else {
        idempotencyRef.current = null;
        onSave();
        onClose();
      }
    } catch (error: any) {
      console.error('Error saving invoice:', error);
      const responseError = error.response?.data;
      const validationErrors = responseError?.errors
        ? Object.values(responseError.errors).flat().join(' - ')
        : '';
      const errorDescription = validationErrors
        || responseError?.error
        || responseError?.message
        || error.message
        || (language === 'ar' ? 'تعذر حفظ الفاتورة' : 'Unable to save invoice');
      toast({
        title: language === 'ar' ? 'فشل حفظ الفاتورة' : 'Invoice save failed',
        description: errorDescription,
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = useReactToPrint({
    contentRef: invoicePrintRef,
    documentTitle: `فاتورة-مشتريات-${Date.now()}`,
    onAfterPrint: () => {
      setShowPrint(false);
      setPrintData(null);
    },
  });

  const resetForm = () => {
    const defaultTax = taxes.find((t: any) => t.default === true) || taxes[0];

    setFormData({
      supplier_id: '',
      branch_id: '',
      warehouse_id: '',
      invoice_date: getTodayDate(),
      due_date: '',
      payment_method: 'cash',
      tax_id: defaultTax?.id?.toString() || '',
      currency_id: defaultCurrency?.id?.toString() || '',
      notes: '',
      paid_amount: 0,
      treasury_id: ''
    });
    setItems([]);
    setShowPaymentDetails(false);
    setErrors({});
  };

  const formatCurrency = (amount: number) => {
    const currency = currencies.find((c: any) => c.id === Number(formData.currency_id));
    return `${amount.toLocaleString()} ${currency?.symbol || ''}`;
  };

  const disabled = loading;
  const isDataLoading = loadingInvoice || loadingSuppliers || loadingBranches || loadingCurrencies || loadingTaxes;

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-5xl max-h-[95vh] overflow-hidden flex flex-col p-0">
          <FormHeader isEditMode={isEditMode} invoiceToEdit={invoiceToEdit} />

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {isDataLoading && isEditMode ? (
              <div className="flex justify-center items-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="mr-2 text-muted-foreground">
                  {language === 'ar' ? 'جاري تحميل بيانات الفاتورة...' : 'Loading invoice data...'}
                </span>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed p-3">
                  <div>
                    <p className="text-sm font-medium">{language === 'ar' ? 'إدخال تلقائي من فاتورة المورد' : 'Auto-fill from supplier invoice'}</p>
                    <p className="text-xs text-muted-foreground">{language === 'ar' ? 'ارفع PDF أو صورة؛ راجع البيانات قبل حفظ الفاتورة.' : 'Upload a PDF or image, then review the extracted data before saving.'}</p>
                  </div>
                  <input
                    ref={supplierInvoiceFileRef}
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp,.pdf"
                    className="hidden"
                    onChange={event => void handleReadSupplierInvoice(event.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={disabled || readingSupplierInvoice || loadingProducts}
                    onClick={() => supplierInvoiceFileRef.current?.click()}
                  >
                    {readingSupplierInvoice ? <Loader2 size={14} className="ml-2 animate-spin" /> : <Upload size={14} className="ml-2" />}
                    {readingSupplierInvoice
                      ? (language === 'ar' ? 'جاري قراءة الفاتورة...' : 'Reading invoice...')
                      : (language === 'ar' ? 'قراءة فاتورة المورد' : 'Read supplier invoice')}
                  </Button>
                </div>
                <FormFields
                  formData={formData}
                  setFormData={setFormData}
                  errors={errors}
                  suppliers={suppliers}
                  branches={branches}
                  warehouses={warehouses}
                  currencies={currencies}
                  taxes={taxes}
                  isEditMode={isEditMode}
                  loadingStates={{
                    suppliers: loadingSuppliers,
                    branches: loadingBranches,
                    warehouses: loadingWarehouses,
                    currencies: loadingCurrencies,
                    taxes: loadingTaxes
                  }}
                  disabled={disabled || loadingInvoice}
                />

                {/* Products Section */}
                <Card>
                  <CardHeader className="py-2 px-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Package size={14} />
                      {language === 'ar' ? 'المنتجات' : 'Products'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-3 pt-0 space-y-3">
                    <QuickProductSearch
                      onSelectProduct={handleProductClick}
                      priceField="cost"
                      placeholder={language === 'ar' ? 'بحث بالاسم أو الباركود...' : 'Search by name or barcode...'}
                      autoFocus
                      showStock
                      products={products}
                      disabled={disabled || loadingInvoice}
                    />

                    {/* Items Table */}
                    <div className="border rounded-lg overflow-hidden overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/30">
                            <TableHead className="w-8 py-2 text-xs">#</TableHead>
                            <TableHead className="py-2 text-xs">{language === 'ar' ? 'المنتج' : 'Product'}</TableHead>
                            <TableHead className="w-16 py-2 text-xs text-center">{language === 'ar' ? 'المخزون' : 'Stock'}</TableHead>
                            <TableHead className="w-16 py-2 text-xs text-center">{language === 'ar' ? 'الكمية' : 'Qty'}</TableHead>
                            <TableHead className="w-20 py-2 text-xs text-center">{language === 'ar' ? 'السعر' : 'Price'}</TableHead>
                            <TableHead className="w-14 py-2 text-xs text-center">{language === 'ar' ? 'خصم%' : 'Disc%'}</TableHead>
                            <TableHead className="w-14 py-2 text-xs text-center">{language === 'ar' ? 'ضريبة%' : 'Tax%'}</TableHead>
                            <TableHead className="w-20 py-2 text-xs text-end">{language === 'ar' ? 'الإجمالي' : 'Total'}</TableHead>
                            <TableHead className="w-8 py-2"></TableHead>
                          </TableRow>
                        </TableHeader>
                  <TableBody>
  {items.length === 0 ? (
    <TableRow>
      <TableCell colSpan={9} className="text-center py-6 text-muted-foreground text-sm">
        {language === 'ar' ? 'لم يتم إضافة منتجات' : 'No products added'}
      </TableCell>
    </TableRow>
  ) : (
    items.map((item, idx) => (  // ✅ أضف idx هنا
      <TableRow key={item.id}>
        <TableCell className="py-1.5 text-xs text-center">{idx + 1}</TableCell>  {/* ✅ رقم السطر */}
        <TableCell className="py-1.5">
          <div>
            <p className="font-medium text-xs">{item.product_name}</p>
            <p className="text-[10px] text-muted-foreground">{item.product_sku}</p>
            {(item.size_name || item.color_name) && (
              <p className="text-[10px] text-muted-foreground">
                {item.size_name && `📏 ${item.size_name}`}
                {item.color_name && ` 🎨 ${item.color_name}`}
              </p>
            )}
          </div>
        </TableCell>
        <TableCell className="py-1.5 text-center">
          <div className={cn(
            "text-xs font-mono px-1 py-0.5 rounded",
            item.stock === 0 ? "bg-destructive text-destructive" :
              item.stock <= 10 ? "bg-amber-100 text-amber-900 border border-amber-300" :
                "bg-emerald-100 text-emerald-900 border border-emerald-300"
          )}>
            {item.stock}
          </div>
        </TableCell>
        <TableCell className="py-2 text-center">
          <Input
            className="w-20"
            type="number"
            min="1"
            max={99999}
            value={item.quantity}
            onChange={(e) => updateItem(idx, 'quantity', Number(e.target.value))}  // ✅ استخدم idx
            disabled={disabled || loadingInvoice}
          />
        </TableCell>
        <TableCell className="py-1.5 text-center">
          <Input
            type="number"
            min="0"
            step="0.01"
            value={item.unit_cost}
            onChange={(e) => updateItem(idx, 'unit_cost', Number(e.target.value))}  // ✅ استخدم idx
            className="w-18 h-7 text-xs text-center mx-auto"
            disabled={disabled || loadingInvoice}
          />
        </TableCell>
        <TableCell className="py-1.5 text-center">
          <Input
            type="number"
            min="0"
            max="100"
            value={item.discount_percent}
            onChange={(e) => updateItem(idx, 'discount_percent', Number(e.target.value))}  // ✅ استخدم idx
            className="w-12 h-7 text-xs text-center mx-auto"
            disabled={disabled || loadingInvoice}
          />
        </TableCell>
        <TableCell className="py-1.5 text-center">
          <Input
            type="number"
            min="0"
            max="100"
            value={item.tax_percent}
            onChange={(e) => updateItem(idx, 'tax_percent', Number(e.target.value))}  // ✅ استخدم idx
            className="w-12 h-7 text-xs text-center mx-auto"
            disabled={disabled || loadingInvoice}
          />
        </TableCell>
        <TableCell className="py-1.5 text-end font-semibold text-xs">
          {formatCurrency(item.total_cost)}
        </TableCell>
        <TableCell className="py-1.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-destructive hover:text-destructive"
            onClick={() => removeItem(idx)}  // ✅ استخدم idx
            disabled={disabled || loadingInvoice}
          >
            <Trash2 size={12} />
          </Button>
        </TableCell>
      </TableRow>
    ))
  )}
</TableBody>
                      </Table>
                    </div>
                    {errors.items && (
                      <p className="text-[10px] text-destructive text-center">{errors.items}</p>
                    )}
                  </CardContent>
                </Card>

                {/* Payment Section */}
                <Card className="border-primary/20 bg-primary/5">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowPaymentDetails(!showPaymentDetails)}
                        className="gap-2"
                        disabled={disabled || loadingInvoice}
                      >
                        <DollarSign size={16} />
                        {showPaymentDetails
                          ? (language === 'ar' ? 'إخفاء تفاصيل الدفع' : 'Hide Payment Details')
                          : (language === 'ar' ? 'إظهار تفاصيل الدفع' : 'Show Payment Details')
                        }
                      </Button>

                      <div className="flex items-center gap-4">
                        <div className="text-end">
                          <p className="text-xs text-muted-foreground">{language === 'ar' ? 'الإجمالي' : 'Total'}</p>
                          <p className="text-lg font-bold text-primary">{formatCurrency(totals.total)}</p>
                        </div>
                        <ArrowLeftRight size={20} className="text-muted-foreground" />
                        <div className="text-end">
                          <p className="text-xs text-muted-foreground">{language === 'ar' ? 'المتبقي للمورد' : 'Remaining'}</p>
                          <p className={`text-lg font-bold ${remainingAmount > 0 ? 'text-warning' : 'text-success'}`}>
                            {formatCurrency(remainingAmount)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* ✅ Treasury - دايماً ظاهر مش محتاج paid_amount */}
                    {(formData.payment_method === 'cash' || formData.payment_method === 'credit') && (
                      <div className="mb-3">
                        <Label className="flex items-center gap-1 mb-1.5 font-medium">
                          <Landmark size={16} className="text-primary" />
                          {language === 'ar' ? 'الخزينة' : 'Treasury'}
                        </Label>

                        {!formData.branch_id ? (
                          <div className="text-sm text-muted-foreground p-2.5 border rounded-md bg-muted/20 border-dashed">
                            {language === 'ar' ? '⏳ اختر الفرع أولاً' : '⏳ Select branch first'}
                          </div>
                        ) : treasuryLoading ? (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground p-2.5 border rounded-md bg-muted/20">
                            <Loader2 className="h-4 w-4 animate-spin" />
                            {language === 'ar' ? 'جاري تحميل الخزائن...' : 'Loading treasuries...'}
                          </div>
                        ) : treasuries.length === 0 ? (
                          <div className="text-sm text-muted-foreground p-2.5 border rounded-md bg-muted/20 border-dashed">
                            {language === 'ar' ? '❌ لا يوجد خزائن لهذا الفرع' : '❌ No treasuries for this branch'}
                          </div>
                        ) : (
                          <select
                            value={formData.treasury_id}
                            onChange={(e) => setFormData(prev => ({ ...prev, treasury_id: e.target.value }))}
                            className={cn(
                              "w-full px-3 py-2.5 border rounded-md bg-background text-foreground",
                              "focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary",
                              "transition-all duration-200",
                              errors.treasury_id
                                ? "border-destructive bg-destructive/5"
                                : "border-input hover:border-primary/50"
                            )}
                            disabled={disabled || loadingInvoice}
                          >
                            <option value="">
                              {language === 'ar' ? '-- اختر الخزينة (اختياري) --' : '-- Select treasury (optional) --'}
                            </option>
                            {treasuries.map((treasury: Treasury) => (
                              <option key={treasury.id} value={treasury.id.toString()}>
                                {language === 'ar' ? (treasury.name_ar || treasury.name) : treasury.name}
                                {treasury.is_main && ` (${language === 'ar' ? 'رئيسية' : 'Main'})`}
                              </option>
                            ))}
                          </select>
                        )}

                        {errors.treasury_id && (
                          <p className="text-xs text-destructive mt-1">{errors.treasury_id}</p>
                        )}
                      </div>
                    )}

                    {showPaymentDetails && (
                      <div className="space-y-4 mt-4 pt-4 border-t border-primary/20">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <Label>{language === 'ar' ? 'المبلغ المدفوع' : 'Paid Amount'}</Label>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={formData.paid_amount}
                              onChange={(e) => setFormData(prev => ({ ...prev, paid_amount: Number(e.target.value) }))}
                              placeholder="0"
                              className="text-lg font-bold"
                              disabled={disabled || loadingInvoice}
                            />
                          </div>
                        </div>

                        {remainingAmount > 0 && (
                          <div className="bg-warning/10 p-3 rounded-lg flex items-center gap-2">
                            <DollarSign size={18} className="text-warning" />
                            <p className="text-sm text-warning">
                              {language === 'ar'
                                ? `المتبقي للمورد: ${formatCurrency(remainingAmount)}`
                                : `Remaining for supplier: ${formatCurrency(remainingAmount)}`
                              }
                            </p>
                          </div>
                        )}

                        {remainingAmount === 0 && totals.total > 0 && (
                          <div className="bg-success/10 p-3 rounded-lg flex items-center gap-2">
                            <BadgeCheck size={18} className="text-success" />
                            <p className="text-sm text-success">
                              {language === 'ar' ? 'تم الدفع بالكامل' : 'Fully paid'}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Notes */}
                <div className="space-y-1">
                  <Label className="text-xs">{language === 'ar' ? 'ملاحظات' : 'Notes'}</Label>
                  <Textarea
                    value={formData.notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder={language === 'ar' ? 'ملاحظات...' : 'Notes...'}
                    rows={2}
                    className="text-sm"
                    disabled={disabled || loadingInvoice}
                  />
                </div>
              </>
            )}
          </div>

          <DialogFooter className="p-4 pt-3 border-t bg-muted/30 flex justify-between items-center">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">{language === 'ar' ? 'الإجمالي:' : 'Total:'} {formatCurrency(totals.total)}</span>
              {remainingAmount > 0 && (
                <span className="text-sm font-medium text-warning">
                  {language === 'ar' ? 'المتبقي:' : 'Remaining:'} {formatCurrency(remainingAmount)}
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={onClose} size="sm" disabled={disabled || loadingInvoice}>
                <XCircle size={14} className="me-1.5" />
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </Button>

              <Button
                onClick={() => handleSubmit('save')}
                disabled={disabled || !isFormValid || loadingInvoice}
                size="sm"
                className="min-w-24"
              >
                {disabled ? (
                  <Loader2 size={14} className="me-1.5 animate-spin" />
                ) : (
                  <>
                    {isEditMode ? <Edit2 size={14} className="me-1.5" /> : <Save size={14} className="me-1.5" />}
                    {isEditMode ? (language === 'ar' ? 'تحديث' : 'Update') : (language === 'ar' ? 'حفظ فقط' : 'Save Only')}
                  </>
                )}
              </Button>

              {!isEditMode && onSaveAndNew && (
                <Button
                  onClick={() => handleSubmit('save_and_new')}
                  disabled={disabled || !isFormValid || loadingInvoice}
                  size="sm"
                  variant="secondary"
                >
                  <Copy size={14} className="me-1.5" />
                  {language === 'ar' ? 'حفظ وإضافة' : 'Save & New'}
                </Button>
              )}

              <Button
                onClick={() => handleSubmit('save_and_print')}
                disabled={disabled || !isFormValid || loadingInvoice}
                size="sm"
                variant="default"
                className="bg-green-600 hover:bg-green-700"
              >
                <Printer size={14} className="me-1.5" />
                {language === 'ar' ? 'حفظ وطباعة' : 'Save & Print'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {showPrint && printData && (
        <div style={{ display: 'none' }}>
          <PurchaseInvoiceTemplate ref={invoicePrintRef} invoiceData={printData} />
        </div>
      )}

      {variantProduct && (
        <PurchaseVariantSelector
          isOpen={!!variantProduct}
          onClose={() => setVariantProduct(null)}
          product={variantProduct}
          onSelectVariant={addVariant}
        />
      )}

      <Dialog open={showNewProductReview} onOpenChange={setShowNewProductReview}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{language === 'ar' ? 'مراجعة المنتجات غير المسجلة' : 'Review unregistered products'}</DialogTitle>
            <DialogDescription>
              {language === 'ar'
                ? `عدد البنود الجديدة: ${items.filter(item => !item.product_id).length}. لن يتم إنشاء أي منتج قبل تأكيدك.`
                : `${items.filter(item => !item.product_id).length} new line(s). No product is created until you confirm.`}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {items.map((item, index) => !item.product_id ? (
              <div key={item.id} className="rounded-md border p-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      {language === 'ar' ? 'الاسم من الفاتورة' : 'Invoice name'}: {item.source_product_name || item.product_name || (language === 'ar' ? 'بدون اسم' : 'Unnamed')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[item.barcode && `Barcode: ${item.barcode}`, item.product_sku && `SKU: ${item.product_sku}`, item.unit_label && `${language === 'ar' ? 'الوحدة' : 'Unit'}: ${item.unit_label}`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-amber-700">
                    {language === 'ar' ? 'منتج جديد/غير مطابق' : 'New / unmatched'}
                  </span>
                </div>
                <Label htmlFor={`new-product-name-${item.id}`}>{language === 'ar' ? 'الاسم النهائي' : 'Final product name'}</Label>
                <Input
                  id={`new-product-name-${item.id}`}
                  value={item.product_name}
                  onChange={event => setItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, product_name: event.target.value } : row))}
                  maxLength={255}
                />
                {item.suggested_name && item.suggested_name !== item.product_name && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted-foreground">{language === 'ar' ? `اقتراح AI: ${item.suggested_name}` : `AI suggestion: ${item.suggested_name}`}</span>
                    <Button type="button" size="sm" variant="outline" onClick={() => setItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, product_name: item.suggested_name || row.product_name } : row))}>
                      {language === 'ar' ? 'استخدام الاقتراح' : 'Use suggestion'}
                    </Button>
                  </div>
                )}
                {!!item.unit_label && (
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input type="checkbox" checked={!!item.create_unit} onChange={event => setItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, create_unit: event.target.checked } : row))} />
                    {language === 'ar' ? 'لو المنتج موجود، أضف له الوحدة المكتوبة أعلاه إذا لم تكن مسجلة' : 'If the product already exists, add the invoice unit if it is not configured'}
                  </label>
                )}
              </div>
            ) : null)}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setShowNewProductReview(false)}>
              {language === 'ar' ? 'رجوع للمراجعة' : 'Back to edit'}
            </Button>
            <Button
              type="button"
              disabled={items.some(item => !item.product_id && !item.product_name.trim()) || loading}
              onClick={() => {
                setShowNewProductReview(false);
                void handleSubmit(reviewAction, true);
              }}
            >
              {loading ? <Loader2 size={14} className="me-2 animate-spin" /> : <Save size={14} className="me-2" />}
              {language === 'ar' ? 'إنشاء المنتجات وحفظ الفاتورة' : 'Create products & save invoice'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default PurchaseInvoiceForm;
