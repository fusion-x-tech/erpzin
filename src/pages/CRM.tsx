import { useState, useEffect, useRef } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useReactToPrint } from 'react-to-print';
import MainLayout from '@/components/layout/MainLayout';
import { ModuleHeader, ModuleTabs } from '@/components/layout/ModuleHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent } from '@/components/ui/tabs';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import AdvancedFilter, { FilterField, FilterValues } from '@/components/ui/advanced-filter';
import {
  Plus,
  Users,
  Star,
  ShoppingBag,
  Award,
  TrendingUp,
  Crown,
  Gift,
  Settings,
  Percent,
  Search,
  RefreshCw,
  Filter,
  X,
  CheckCircle,
  XCircle,
  Edit,
  Trash2,
  FileText,
  Wallet,
  Eye,
  Printer
} from 'lucide-react';
import api from '@/lib/api';
import CrmPipeline from '@/components/CRM/CrmPipeline';
import EmailComposer from '@/components/CRM/EmailComposer';
import { Switch } from '@/components/ui/switch';
import { agriService, FREQUENCY_LABELS, type AgriContract } from '@/services/AgriService';


interface LoyaltySettings {
  id?: number;
  points: number;
  point_value: number;
  silver: number;
  gold: number;
  platinum: number;
}

interface Customer {
  id: string;
  name: string;
  name_ar: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  point: number;
  last_paid_amount: number | null;
  total_purchases?: number;
  loyalty_points?: number;
  created_at?: string;
  updated_at?: string;
    active?: boolean
}

interface CustomerStatementTransaction {
  id: number;
  source: string;
  number: string | null;
  date: string | null;
  total: number;
  paid: number;
  due: number;
  status: string;
  branch?: { id?: number; name?: string; name_ar?: string };
  products?: Array<{ id?: number; name?: string; quantity?: number; total?: number }>;
  payments?: Array<{ id?: number; method: string; amount: number; treasury_id?: number | null; bank_id?: number | null; date?: string | null; employee?: { id?: number; name?: string } | null }>;
}

const CRM = () => {
  const { language, direction } = useLanguage();
  const { user } = useAuth();
  const isAgri = user?.business_type === 'agri_investment';
  const queryClient = useQueryClient();

  // ========== State ==========
  const [activeTab, setActiveTab] = useState('customers');
  const [showAddCustomer, setShowAddCustomer] = useState(false);
  const [showLoyaltySettings, setShowLoyaltySettings] = useState(false);
  const [showRedeemPoints, setShowRedeemPoints] = useState<string | null>(null);
  const [redeemAmount, setRedeemAmount] = useState('');
  const [customerFilters, setCustomerFilters] = useState<FilterValues>({});
  const [searchQuery, setSearchQuery] = useState('');
const [showEditCustomer, setShowEditCustomer] = useState<Customer | null>(null);
const [showDeleteDialog, setShowDeleteDialog] = useState<Customer | null>(null);
const [isDeleting, setIsDeleting] = useState(false);
const [statementCustomerId, setStatementCustomerId] = useState<string | null>(null);
const [selectedAgriContract, setSelectedAgriContract] = useState<AgriContract | null>(null);
const agriContractPrintRef = useRef<HTMLDivElement>(null);
const printAgriContract = useReactToPrint({ contentRef: agriContractPrintRef });
const [collectionTransaction, setCollectionTransaction] = useState<CustomerStatementTransaction | null>(null);
const [collectionAmount, setCollectionAmount] = useState('');
const [collectionTreasuryId, setCollectionTreasuryId] = useState('');
const [collecting, setCollecting] = useState(false);
const [editCustomer, setEditCustomer] = useState({
  name: '',
  name_ar: '',
  phone: '',
  email: '',
  address: ''
});
  // New customer form state
  const [newCustomer, setNewCustomer] = useState({
    name: '',
    name_ar: '',
    phone: '',
    email: '',
    address: ''
  });

  // Loyalty settings state
  const [loyaltySettings, setLoyaltySettings] = useState<LoyaltySettings>({
    points: 1000,
    point_value: 1,
    silver: 200,
    gold: 500,
    platinum: 1000
  });

  // Store original settings for cancel/reset
  const [originalSettings, setOriginalSettings] = useState<LoyaltySettings>({
    points: 1000,
    point_value: 1,
    silver: 200,
    gold: 500,
    platinum: 1000
  });

  // ========== Translations ==========
   const translations = {
    en: {
      title: 'Customers & Loyalty',
      newCustomer: 'New Customer',
      search: 'Search customers...',
      name: 'Name',
      nameAr: 'Name (Arabic)',
      phone: 'Phone',
        delete: 'Delete',
  deleteCustomer: 'Delete Customer',
  deleteConfirmation: 'Are you sure you want to delete this customer?',
  deleteWarning: 'This action cannot be undone.',
  active: 'Active',
  inactive: 'Inactive',
  activate: 'Activate',
  deactivate: 'Deactivate',
  status: 'Status',
  confirmDelete: 'Confirm Delete',
  customerDeleted: 'Customer deleted successfully',
  customerStatusChanged: 'Customer status changed successfully',
      email: 'Email',
      loyaltyPoints: 'Loyalty Points',
      totalPurchases: 'Total Purchases',
      actions: 'Actions',
      totalCustomers: 'Total Customers',
      activeCustomers: 'Active Customers',
      totalPoints: 'Total Points',
      avgPurchase: 'Avg Purchase',
      address: 'Address',
      notes: 'Notes',
      customers: 'Customers',
      loyaltyProgram: 'Loyalty Program',
      redeemPoints: 'Redeem Points',
      addPoints: 'Add Points',
      pointsHistory: 'Points History',
      tier: 'Tier',
      bronze: 'Bronze',
      silver: 'Silver',
      gold: 'Gold',
      platinum: 'Platinum',
      loyaltySettings: 'Loyalty Settings',
      pointsPerCurrency: 'Points per 1000 YER',
      pointsValuePercent: 'Point Value (%)',
      thresholds: 'Tier Thresholds',
      save: 'Save',
      cancel: 'Cancel',
      add: 'Add',
      pointsToRedeem: 'Points to Redeem',
      availablePoints: 'Available Points',
      earnedPoints: 'Earned Points',
      redeemedPoints: 'Redeemed Points',
      currentTier: 'Current Tier'
    },
    ar: {
      title: 'العملاء والولاء',
      newCustomer: 'عميل جديد',
      search: 'بحث عن العملاء...',
      name: 'الاسم',
      nameAr: 'الاسم بالعربي',
      phone: 'الهاتف',
      email: 'البريد الإلكتروني',
      loyaltyPoints: 'نقاط الولاء',
      totalPurchases: 'إجمالي المشتريات',
      actions: 'الإجراءات',
      totalCustomers: 'إجمالي العملاء',
      activeCustomers: 'العملاء النشطين',
      totalPoints: 'إجمالي النقاط',
      avgPurchase: 'متوسط الشراء',
      address: 'العنوان',
      notes: 'ملاحظات',
      customers: 'العملاء',
      loyaltyProgram: 'برنامج الولاء',
      redeemPoints: 'استبدال النقاط',
      addPoints: 'إضافة نقاط',
      pointsHistory: 'سجل النقاط',
      tier: 'المستوى',
      bronze: 'برونزي',
      silver: 'فضي',
      gold: 'ذهبي',
      platinum: 'بلاتيني',
       delete: 'حذف',
  deleteCustomer: 'حذف العميل',
  deleteConfirmation: 'هل أنت متأكد من حذف هذا العميل؟',
  deleteWarning: 'هذا الإجراء لا يمكن التراجع عنه.',
  active: 'نشط',
  inactive: 'غير نشط',
  activate: 'تفعيل',
  deactivate: 'تعطيل',
  status: 'الحالة',
  confirmDelete: 'تأكيد الحذف',
  customerDeleted: 'تم حذف العميل بنجاح',
  customerStatusChanged: 'تم تغيير حالة العميل بنجاح',
      loyaltySettings: 'إعدادات الولاء',
      pointsPerCurrency: 'نقاط لكل 1000 ريال',
      pointsValuePercent: 'قيمة النقطة (%)',
      thresholds: 'حدود المستويات',
      save: 'حفظ',
      cancel: 'إلغاء',
      add: 'إضافة',
      pointsToRedeem: 'نقاط للاستبدال',
      availablePoints: 'النقاط المتاحة',
      earnedPoints: 'النقاط المكتسبة',
      redeemedPoints: 'النقاط المستبدلة',
      currentTier: 'المستوى الحالي'
    }
  };

   const t = translations[language];
  // ========== Queries ==========

  // ✅ 1. جلب إعدادات الولاء - POST /loyalty-points/index
  const { data: loyaltyData, isLoading: loyaltyLoading, refetch: refetchLoyalty } = useQuery({
    queryKey: ['loyalty-settings'],
    queryFn: async () => {
      try {
        const response = await api.post('/loyalty-points/index', {
          filters: {},
          orderBy: 'id',
          orderByDirection: 'desc',
          perPage: 1,
          paginate: false
        });

        if (response.data.result === 'Success') {
          const data = response.data.data;
          if (data && data.length > 0) {
            return data[0];
          }
        }
        return null;
      } catch (error) {
        console.error('Error fetching loyalty settings:', error);
        toast.error(language === 'ar' ? 'خطأ في جلب إعدادات الولاء' : 'Error fetching loyalty settings');
        return null;
      }
    }
  });

  // ✅ 2. تحديث loyalty settings عند جلب البيانات
  useEffect(() => {
    if (loyaltyData) {
      const newSettings = {
        id: loyaltyData.id,
        points: Number(loyaltyData.points) || 1000,
        point_value: Number(loyaltyData.point_value) || 1,
        silver: Number(loyaltyData.silver) || 200,
        gold: Number(loyaltyData.gold) || 500,
        platinum: Number(loyaltyData.platinum) || 1000
      };
      setLoyaltySettings(newSettings);
      setOriginalSettings(newSettings);
    }
  }, [loyaltyData]);

  // ✅ 3. جلب العملاء - POST /customer/index مع الفلاتر
  const { data: customers = [], isLoading: customersLoading, refetch: refetchCustomers } = useQuery({
    queryKey: ['customers', customerFilters, searchQuery],
    queryFn: async () => {
      try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const payload: any = {
          orderBy: 'id',
          orderByDirection: 'desc',
          perPage: 100,
          paginate: false
        };

        // إضافة الفلاتر
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const filters: any = {};

        if (searchQuery) {
          filters.name = searchQuery;
        }

        if (customerFilters.address) {
          filters.address = customerFilters.address;
        }

        if (customerFilters.points_min) {
          filters.point = Number(customerFilters.points_min);
        }
        if (customerFilters.points_max) {
          filters.point = Number(customerFilters.points_max);
        }

        if (customerFilters.purchases_min) {
          filters.last_paid_amount = Number(customerFilters.purchases_min);
        }
        if (customerFilters.purchases_max) {
          filters.last_paid_amount = Number(customerFilters.purchases_max);
        }

        if (Object.keys(filters).length > 0) {
          payload.filters = filters;
        }

        console.log('📦 Fetching customers with payload:', payload);

        const response = await api.post('/customer/index', payload);

        if (response.data.result === 'Success') {
          return response.data.data || [];
        }
        return [];
      } catch (error) {
        console.error('Error fetching customers:', error);
        toast.error(language === 'ar' ? 'خطأ في جلب العملاء' : 'Error fetching customers');
        return [];
      }
    }
  });

  const { data: customerStatement, isLoading: statementLoading } = useQuery({
    queryKey: ['customer-statement', statementCustomerId],
    enabled: !!statementCustomerId,
    queryFn: async () => (await api.post(`/customer/${statementCustomerId}/statement`, {})).data.data,
  });

  const { data: treasuries = [] } = useQuery({
    queryKey: ['customer-collection-treasuries'],
    queryFn: async () => {
      const response = await api.post('/treasury/index', {
        filters: {}, orderBy: 'name', orderByDirection: 'asc', perPage: 100, paginate: false
      });
      return response.data?.data || [];
    }
  });

  const { data: agriContractsResult, isLoading: agriContractsLoading, refetch: refetchAgriContracts } = useQuery({
    queryKey: ['agri-crm-contracts'],
    queryFn: () => agriService.getContracts({ per_page: 500 }),
    enabled: isAgri,
  });
  const agriContracts: AgriContract[] = agriContractsResult?.data ?? [];

  const submitCollection = async () => {
    if (!collectionTransaction || Number(collectionAmount) <= 0 || !collectionTreasuryId) return;
    setCollecting(true);
    try {
      await api.post(`/sales-invoices/${collectionTransaction.id}/pay`, {
        amount: Number(collectionAmount),
        payment_method: 'cash',
        treasury_id: Number(collectionTreasuryId)
      });
      toast.success(language === 'ar' ? 'تم التحصيل وإضافة المبلغ للخزينة' : 'Payment collected into treasury');
      setCollectionTransaction(null);
      setCollectionAmount('');
      setCollectionTreasuryId('');
      await queryClient.invalidateQueries({ queryKey: ['customer-statement', statementCustomerId] });
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || (language === 'ar' ? 'فشل التحصيل' : 'Collection failed'));
    } finally {
      setCollecting(false);
    }
  };

  const submitAgriCollection = async (contract: AgriContract, installmentId: number) => {
    const installment = contract.installments.find((item) => item.id === installmentId);
    if (!installment || Number(installment.remaining) <= 0) return;
    const amountText = window.prompt(
      language === 'ar' ? `مبلغ التحصيل المتبقي ${Number(installment.remaining).toLocaleString()} YER` : `Collection amount; remaining ${Number(installment.remaining).toLocaleString()} YER`,
      String(installment.remaining)
    );
    if (amountText === null) return;
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount <= 0 || amount > Number(installment.remaining)) {
      toast.error(language === 'ar' ? 'مبلغ التحصيل غير صحيح' : 'Invalid collection amount');
      return;
    }
    try {
      await agriService.payInstallment(contract.id, installmentId, amount);
      toast.success(language === 'ar' ? 'تم تسجيل التحصيل' : 'Collection recorded');
      await refetchAgriContracts();
      await queryClient.invalidateQueries({ queryKey: ['agri-crm-contracts'] });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || (language === 'ar' ? 'تعذر تسجيل التحصيل' : 'Failed to record collection'));
    }
  };

  // ========== Mutations ==========

  // ✅ 4. إنشاء إعدادات ولاء جديدة - POST /loyalty-points
  const createLoyaltyMutation = useMutation({
    mutationFn: async (settings: LoyaltySettings) => {
      const payload = {
        points: settings.points,
        point_value: settings.point_value,
        silver: settings.silver,
        gold: settings.gold,
        platinum: settings.platinum
      };

      console.log('📤 Creating loyalty settings:', payload);

      const response = await api.post('/loyalty-points', payload);
      return response.data;
    },
    onSuccess: () => {
      toast.success(
        language === 'ar'
          ? 'تم إنشاء إعدادات الولاء بنجاح'
          : 'Loyalty settings created successfully'
      );
      queryClient.invalidateQueries({ queryKey: ['loyalty-settings'] });
      setShowLoyaltySettings(false);
    },
    onError: (error: any) => {
      console.error('❌ Error creating loyalty settings:', error);
      toast.error(
        language === 'ar'
          ? 'حدث خطأ أثناء إنشاء الإعدادات'
          : 'Error creating loyalty settings'
      );
    }
  });

  // ✅ 5. تحديث إعدادات الولاء - PATCH /loyalty-points/{id}
  const updateLoyaltyMutation = useMutation({
    mutationFn: async ({ id, settings }: { id: number; settings: LoyaltySettings }) => {
      const payload = {
        points: settings.points,
        point_value: settings.point_value,
        silver: settings.silver,
        gold: settings.gold,
        platinum: settings.platinum
      };

      console.log('📤 Updating loyalty settings:', id, payload);

      const response = await api.patch(`/loyalty-points/${id}`, payload);
      return response.data;
    },
    onSuccess: () => {
      toast.success(
        language === 'ar'
          ? 'تم تحديث إعدادات الولاء بنجاح'
          : 'Loyalty settings updated successfully'
      );
      queryClient.invalidateQueries({ queryKey: ['loyalty-settings'] });
      setShowLoyaltySettings(false);
    },
    onError: (error: any) => {
      console.error('❌ Error updating loyalty settings:', error);
      toast.error(
        language === 'ar'
          ? 'حدث خطأ أثناء تحديث الإعدادات'
          : 'Error updating loyalty settings'
      );
    }
  });

  // ✅ 6. إضافة عميل جديد - POST /customer
  const addCustomerMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        name: newCustomer.name,
        name_ar: newCustomer.name_ar || null,
        phone: newCustomer.phone || null,
        email: newCustomer.email || null,
        address: newCustomer.address || null
      };

      console.log('📤 Creating customer:', payload);

      const response = await api.post('/customer', payload);
      return response.data;
    },
    onSuccess: () => {
      toast.success(
        language === 'ar'
          ? 'تم إضافة العميل بنجاح'
          : 'Customer added successfully'
      );
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setShowAddCustomer(false);
      setNewCustomer({ name: '', name_ar: '', phone: '', email: '', address: '' });
    },
    onError: (error: any) => {
      console.error('❌ Error creating customer:', error);
      toast.error(
        language === 'ar'
          ? 'حدث خطأ في إضافة العميل'
          : 'Error adding customer'
      );
    }
  });

const updateCustomerMutation = useMutation({
  mutationFn: async ({ id, data }: { id: string; data: any }) => {
    const payload = {
      name: data.name,
      name_ar: data.name_ar || null,
      phone: data.phone || null,
      email: data.email || null,
      address: data.address || null
    };
    if (!isAgri && data.portal_email && data.portal_password) {
      await api.post('/automotive/customer-accounts', { customer_id: Number(id), email: data.portal_email, password: data.portal_password });
    }

    console.log('📤 Updating customer:', id, payload);

    const response = await api.patch(`/customer/${id}`, payload);
    return response.data;
  },
  onSuccess: () => {
    toast.success(
      language === 'ar'
        ? 'تم تحديث العميل بنجاح'
        : 'Customer updated successfully'
    );
    queryClient.invalidateQueries({ queryKey: ['customers'] });
    setShowEditCustomer(null);
    setEditCustomer({ name: '', name_ar: '', phone: '', email: '', address: '', portal_email: '', portal_password: '' });
  },
  onError: (error: any) => {
    console.error('❌ Error updating customer:', error);
    toast.error(
      language === 'ar'
        ? 'حدث خطأ في تحديث العميل'
        : 'Error updating customer'
    );
  }
});
const handleEditCustomer = (customer: Customer) => {
  setEditCustomer({
    name: customer.name,
    name_ar: customer.name_ar || '',
    phone: customer.phone || '',
    email: customer.email || '',
    address: customer.address || '',
    portal_email: '',
    portal_password: ''
  });
  setShowEditCustomer(customer);
};

  const redeemPointsMutation = useMutation({
    mutationFn: async ({ customerId, points }: { customerId: string; points: number }) => {
      const payload = {
        points: points
      };

      console.log('📤 Redeeming points:', customerId, payload);

      const response = await api.patch(`/customer/${customerId}/redeem-points`, payload);
      return response.data;
    },
    onSuccess: () => {
      toast.success(t.redeemSuccess);
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      setShowRedeemPoints(null);
      setRedeemAmount('');
    },
    onError: (error: any) => {
      console.error('❌ Error redeeming points:', error);
      toast.error(
        language === 'ar'
          ? error.response?.data?.message || t.redeemError
          : error.response?.data?.message || t.redeemError
      );
    }
  });

  // ========== Helper Functions ==========
// ✅ 9. تغيير حالة العميل (Active/Inactive) - POST /customers/{id}/active
const toggleCustomerStatusMutation = useMutation({
  mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
    const payload = {
      active: isActive
    };
    console.log('📤 Toggling customer status:', id, payload);
    const response = await api.put(`/customer/${id}/active`, payload);
    return response.data;
  },
  onSuccess: () => {
    toast.success(
      language === 'ar'
        ? 'تم تغيير حالة العميل بنجاح'
        : 'Customer status changed successfully'
    );
    queryClient.invalidateQueries({ queryKey: ['customers'] });
  },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onError: (error: any) => {
    console.error('Error toggling customer status:', error);
    toast.error(
      language === 'ar'
        ? 'حدث خطأ في تغيير حالة العميل'
        : 'Error changing customer status'
    );
  }
});

// ✅ 10. حذف عميل - POST /category/delete
const deleteCustomerMutation = useMutation({
  mutationFn: async (customerId: string) => {
  
    const response = await api.delete('/customer/delete', {
        data: { items: [customerId] }    });
    return response.data;
  },
  onSuccess: () => {
    toast.success(
      language === 'ar'
        ? 'تم حذف العميل بنجاح'
        : 'Customer deleted successfully'
    );
    queryClient.invalidateQueries({ queryKey: ['customers'] });
    setShowDeleteDialog(null);
  },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onError: (error: any) => {
    console.error('Error deleting customer:', error);
    toast.error(
      language === 'ar'
        ? 'حدث خطأ في حذف العميل'
        : 'Error deleting customer'
    );
  }
});



// بعد الـ helper functions الموجودة، أضف:
const handleDeleteCustomer = (customer: Customer) => {
  setShowDeleteDialog(customer);
  handleConfirmDelete()
};

const handleConfirmDelete = () => {
  if (showDeleteDialog) {
    deleteCustomerMutation.mutate(showDeleteDialog.id);
  }
};

const handleToggleStatus = (customer: Customer) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const currentStatus = (customer as any).active !== false; // true if active
  toggleCustomerStatusMutation.mutate({
    id: customer.id,
    isActive: !currentStatus
  });
};
  const getLoyaltyTier = (points: number) => {
    if (points >= loyaltySettings.platinum) return {
      label: language === 'ar' ? 'بلاتيني' : 'Platinum',
      color: 'bg-gradient-to-r from-purple-500 to-pink-500',
      icon: <Crown size={14} />
    };
    if (points >= loyaltySettings.gold) return {
      label: language === 'ar' ? 'ذهبي' : 'Gold',
      color: 'bg-gradient-to-r from-yellow-400 to-amber-500',
      icon: <Star size={14} />
    };
    if (points >= loyaltySettings.silver) return {
      label: language === 'ar' ? 'فضي' : 'Silver',
      color: 'bg-gradient-to-r from-gray-300 to-gray-400',
      icon: <Award size={14} />
    };
    return {
      label: language === 'ar' ? 'برونزي' : 'Bronze',
      color: 'bg-gradient-to-r from-orange-300 to-orange-400',
      icon: <Gift size={14} />
    };
  };

  const handleSaveLoyaltySettings = () => {
    if (loyaltySettings.id) {
      updateLoyaltyMutation.mutate({
        id: loyaltySettings.id,
        settings: loyaltySettings
      });
    } else {
      createLoyaltyMutation.mutate(loyaltySettings);
    }
  };

  const handleResetFilters = () => {
    setCustomerFilters({});
    setSearchQuery('');
  };

  // ========== Filter Fields ==========
  const customerFilterFields: FilterField[] = [
 
    {
      key: 'address',
      label: 'Address',
      labelAr: 'العنوان',
      type: 'text',
      placeholder: 'Filter by address...',
      placeholderAr: 'البحث بالعنوان...'
    },
    {
      key: 'tier',
      label: 'Loyalty Tier',
      labelAr: 'مستوى الولاء',
      type: 'select',
      options: [
        { value: 'bronze', label: 'Bronze', labelAr: 'برونزي' },
        { value: 'silver', label: 'Silver', labelAr: 'فضي' },
        { value: 'gold', label: 'Gold', labelAr: 'ذهبي' },
        { value: 'platinum', label: 'Platinum', labelAr: 'بلاتيني' }
      ]
    },
    {
      key: 'points',
      label: 'Points',
      labelAr: 'النقاط',
      type: 'numberRange'
    },
    {
      key: 'purchases',
      label: 'Total Purchases',
      labelAr: 'إجمالي المشتريات',
      type: 'numberRange'
    }
  ];

  // ========== Filtered Customers (مع فلتر Tier يدوي) ==========
  const filteredCustomers = customers.filter((c: Customer) => {
    if (customerFilters.tier && customerFilters.tier !== 'all') {
      const tier = getLoyaltyTier(c.point || 0);
      const tierMap: Record<string, string> = {
        'Bronze': 'bronze',
        'Silver': 'silver',
        'Gold': 'gold',
        'Platinum': 'platinum',
        'برونزي': 'bronze',
        'فضي': 'silver',
        'ذهبي': 'gold',
        'بلاتيني': 'platinum'
      };
      if (tierMap[tier.label] !== customerFilters.tier) return false;
    }
    return true;
  });

  // ========== Stats ==========
  const totalPoints = customers.reduce((sum: number, c: Customer) => sum + (c.point || 0), 0);
  const totalPurchases = customers.reduce((sum: number, c: Customer) => sum + Number(c.total_purchases || 0), 0);
  const activeCustomers = customers.filter((c: Customer) => Number(c.total_purchases || 0) > 0).length;

  const agriContractValue = agriContracts.reduce((sum, contract) => sum + Number(contract.grand_total || 0), 0);
  const agriCollected = agriContracts.reduce((sum, contract) => sum + Number(contract.net_paid_amount ?? contract.paid_amount ?? 0), 0);
  const agriRemaining = agriContracts.reduce((sum, contract) => sum + Number(contract.remaining_amount || 0), 0);
  const agriActiveContracts = agriContracts.filter((contract) => contract.status === 'active').length;

  const stats = isAgri
    ? [
        { label: language === 'ar' ? 'إجمالي المستثمرين' : 'Total investors', value: customers.length, icon: <Users className="text-primary" size={24} />, color: 'bg-primary/10' },
        { label: language === 'ar' ? 'العقود النشطة' : 'Active contracts', value: agriActiveContracts, icon: <FileText className="text-accent" size={24} />, color: 'bg-accent/10' },
        { label: language === 'ar' ? 'قيمة العقود' : 'Contract value', value: `${agriContractValue.toLocaleString()} YER`, icon: <TrendingUp className="text-info" size={24} />, color: 'bg-info/10' },
        { label: language === 'ar' ? 'المتحصل والمتبقي' : 'Collected / Remaining', value: `${agriCollected.toLocaleString()} / ${agriRemaining.toLocaleString()} YER`, icon: <Wallet className="text-warning" size={24} />, color: 'bg-warning/10' },
      ]
    : [
        { label: t.totalCustomers, value: customers.length, icon: <Users className="text-primary" size={24} />, color: 'bg-primary/10' },
        { label: t.activeCustomers, value: activeCustomers, icon: <TrendingUp className="text-accent" size={24} />, color: 'bg-accent/10' },
        { label: t.totalPoints, value: totalPoints.toLocaleString(), icon: <Crown className="text-warning" size={24} />, color: 'bg-warning/10' },
        { label: t.totalPurchases, value: `${totalPurchases.toLocaleString()} YER`, icon: <ShoppingBag className="text-info" size={24} />, color: 'bg-info/10' },
      ];

  const isLoading = customersLoading || loyaltyLoading;

  // ========== Render ==========
  return (
    <MainLayout activeItem="crm">
      <div className="space-y-6" dir={direction}>
        <ModuleHeader
          eyebrow={isAgri ? language === 'ar' ? 'عملاء الاستثمار الزراعي' : 'Agricultural investors' : language === 'ar' ? 'دورة العملاء' : 'Customer cycle'}
          title={isAgri ? language === 'ar' ? 'المستثمرون والعقود' : 'Investors & Contracts' : t.title}
          description={isAgri ? language === 'ar' ? 'بيانات المستثمرين وكشوف العقود والتحصيلات وطريقة السداد.' : 'Investor data, contract statements, collections and payment frequency.' : language === 'ar' ? 'العملاء والصفقات والولاء والبريد في مركز واحد.' : 'Customers, deals, loyalty and email in one focused center.'}
          icon={<Crown className="h-5 w-5" />}
          actions={<>
            {!isAgri && <Button variant="outline" onClick={() => setShowLoyaltySettings(true)} className="gap-2 rounded-lg"><Settings size={18} />{loyaltySettings.id ? t.editSettings : t.createSettings}</Button>}
            <Button onClick={() => setShowAddCustomer(true)} className="gap-2 rounded-lg"><Plus size={18} />{isAgri ? language === 'ar' ? 'مستثمر جديد' : 'New investor' : t.newCustomer}</Button>
          </>}
        />

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map((stat, index) => (
            <Card key={index} className="card-elevated">
              <CardContent className="p-4">
                <div className="flex items-center gap-3">
                  <div className={`p-3 rounded-lg ${stat.color}`}>
                    {stat.icon}
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">{stat.label}</p>
                    <p className="text-xl font-bold text-foreground">{stat.value}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <ModuleTabs value={activeTab} onChange={setActiveTab} tabs={[
            { value: 'customers', label: isAgri ? language === 'ar' ? 'المستثمرون والعقود' : 'Investors & Contracts' : t.customers, icon: <Users size={16} /> },
            ...(!isAgri ? [
              { value: 'email', label: language === 'ar' ? 'إرسال بريد' : 'Send email', icon: <FileText size={16} /> },
              { value: 'pipeline', label: language === 'ar' ? 'الصفقات والمراحل' : 'Pipeline & deals', icon: <TrendingUp size={16} /> },
              { value: 'loyalty', label: t.loyaltyProgram, icon: <Crown size={16} /> },
            ] : []),
          ]} />
          <TabsContent value="pipeline" className="mt-4">
            <CrmPipeline />
          </TabsContent>

          {/* ========== Customers Tab ========== */}
          <TabsContent value="customers" className="mt-4">
            <Card className="card-elevated">
              <CardHeader className="pb-3">
                <div className="flex flex-col md:flex-row gap-4">
                  <div className="flex-1">
                    {!isAgri && <AdvancedFilter
                      fields={customerFilterFields}
                      values={customerFilters}
                      onChange={setCustomerFilters}
                      onReset={handleResetFilters}
                      language={language}
                    />}
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative w-64">
                      <Search className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                      <Input
                        placeholder={t.search}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="ps-9"
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => refetchCustomers()}
                      title={t.reset}
                    >
                      <RefreshCw size={16} />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t.name}</TableHead>
                        <TableHead>{t.phone}</TableHead>
                        <TableHead>{t.address}</TableHead>
                        <TableHead>{t.email}</TableHead>
                        {!isAgri && <TableHead>{t.loyaltyPoints}</TableHead>}
                        {!isAgri && <TableHead>{t.totalPurchases}</TableHead>}
                        {isAgri && <TableHead>{language === 'ar' ? 'العقود' : 'Contracts'}</TableHead>}
                        {isAgri && <TableHead>{language === 'ar' ? 'قيمة العقود' : 'Contract value'}</TableHead>}
                        {isAgri && <TableHead>{language === 'ar' ? 'المتحصل / المتبقي' : 'Collected / Remaining'}</TableHead>}
                        <TableHead className="text-end">{t.actions}</TableHead>
                      </TableRow>
                    </TableHeader>
                  <TableBody>
  {isLoading ? (
    <TableRow>
      <TableCell colSpan={7} className="text-center py-8">
        <div className="flex flex-col items-center gap-2">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </TableCell>
    </TableRow>
  ) : filteredCustomers.length === 0 ? (
    <TableRow>
      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
        <Users className="mx-auto h-12 w-12 mb-4 opacity-20" />
        <p>No customers found</p>
      </TableCell>
    </TableRow>
  ) : (
    filteredCustomers.map((customer: Customer) => {
      const tier = getLoyaltyTier(customer.point || 0);
      const customerContracts = isAgri
        ? agriContracts.filter((contract) => String(contract.customer_id) === String(customer.id))
        : [];
      const customerContractValue = customerContracts.reduce((sum, contract) => sum + Number(contract.grand_total || 0), 0);
      const customerCollected = customerContracts.reduce((sum, contract) => sum + Number(contract.net_paid_amount ?? contract.paid_amount ?? 0), 0);
      const customerRemaining = customerContracts.reduce((sum, contract) => sum + Number(contract.remaining_amount || 0), 0);
      return (
        <TableRow key={customer.id}>
          <TableCell>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <span className="text-primary font-semibold">
                  {(language === 'ar' ? customer.name_ar || customer.name : customer.name).charAt(0)}
                </span>
              </div>
              <div>
                <p className="font-medium">
                  {language === 'ar' ? customer.name_ar || customer.name : customer.name}
                </p>
              </div>
            </div>
          </TableCell>
          <TableCell dir="ltr">{customer.phone || '-'}</TableCell>
          <TableCell dir="ltr">{customer.address || '-'}</TableCell>
          <TableCell>{customer.email || '-'}</TableCell>
          {!isAgri && <TableCell>
            <div className="flex items-center gap-2">
              <Star size={16} className="text-warning fill-warning" />
              <span className="font-semibold">{customer.point || 0}</span>
              <Badge className={`${tier.color} text-white text-xs flex items-center gap-1`}>
                {tier.icon}
                {tier.label}
              </Badge>
            </div>
          </TableCell>}
          {!isAgri && <TableCell>
            {Number(customer.total_purchases || 0).toLocaleString()} YER
          </TableCell>}
          {isAgri && <TableCell><Badge variant="outline">{customerContracts.length}</Badge></TableCell>}
          {isAgri && <TableCell className="font-semibold">{customerContractValue.toLocaleString()} YER</TableCell>}
          {isAgri && <TableCell><span className="text-green-600">{customerCollected.toLocaleString()}</span><span className="text-muted-foreground"> / </span><span className="text-amber-600">{customerRemaining.toLocaleString()}</span></TableCell>}
          <TableCell className="text-end">
            <div className="flex flex-wrap items-center justify-end gap-2">
              {/* Switch Active/Inactive */}
              {!isAgri && <div className="flex items-center gap-2">
                <Switch
                  checked={customer.active === true}
                  onCheckedChange={() => handleToggleStatus(customer)}
                  disabled={toggleCustomerStatusMutation.isPending}
                  className="data-[state=checked]:bg-green-500 data-[state=unchecked]:bg-red-500"
                />
                <span className={`text-xs font-medium ${customer.active === true ? 'text-green-600' : 'text-red-600'}`}>
                  {customer.active === true ? 'active' : ' inactive'}
                </span>
              </div>}

              {/* Edit Button */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleEditCustomer(customer)}
                className="gap-1"
              >
                <Edit size={14} />
                {language === 'ar' ? 'تعديل' : 'Edit'}
              </Button>

              {isAgri && customerContracts.length > 0 && <Button
                variant="outline"
                size="sm"
                onClick={() => customerContracts.length === 1 ? setSelectedAgriContract(customerContracts[0]) : setStatementCustomerId(customer.id)}
                className="gap-1"
              >
                <Eye size={14} />
                {language === 'ar' ? customerContracts.length === 1 ? 'عرض العقد' : 'عرض العقود' : customerContracts.length === 1 ? 'View contract' : 'View contracts'}
              </Button>}

              <Button variant="outline" size="sm" onClick={() => setStatementCustomerId(customer.id)} className="gap-1">
                <FileText size={14} />
                {language === 'ar' ? 'الكشف والتحصيل' : 'Statement & Collect'}
              </Button>

              {/* Redeem Points Button */}
              {!isAgri && <Button
                variant="outline"
                size="sm"
                onClick={() => setShowRedeemPoints(customer.id)}
                disabled={!customer.point || customer.point < 1}
                className="gap-1"
              >
                <Gift size={14} />
                {t.redeemPoints}
              </Button>}

              {/* Delete Button */}
              <Button
                variant="destructive"
                size="sm"
                onClick={() => handleDeleteCustomer(customer)}
                className="gap-1"
              >
                <Trash2 size={14} />
                {language === 'ar' ? 'حذف' : 'Delete'}
              </Button>
            </div>
          </TableCell>
        </TableRow>
      );
    })
  )}
</TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ========== Loyalty Program Tab ========== */}
          <TabsContent value="email" className="mt-4">
            <EmailComposer />
          </TabsContent>

          <TabsContent value="pipeline" className="mt-4">
            <CrmPipeline />
          </TabsContent>

          <TabsContent value="loyalty" className="mt-4">
            <div className="grid md:grid-cols-2 gap-6">
              {/* Loyalty Tiers */}
              <Card className="card-elevated">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Crown className="text-warning" />
                    {language === 'ar' ? 'مستويات الولاء' : 'Loyalty Tiers'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {[
                    {
                      name: t.bronze,
                      threshold: 0,
                      color: 'from-orange-300 to-orange-400',
                      icon: <Gift size={16} />
                    },
                    {
                      name: t.silver,
                      threshold: loyaltySettings.silver,
                      color: 'from-gray-300 to-gray-400',
                      icon: <Award size={16} />
                    },
                    {
                      name: t.gold,
                      threshold: loyaltySettings.gold,
                      color: 'from-yellow-400 to-amber-500',
                      icon: <Star size={16} />
                    },
                    {
                      name: t.platinum,
                      threshold: loyaltySettings.platinum,
                      color: 'from-purple-500 to-pink-500',
                      icon: <Crown size={16} />
                    }
                  ].map((tier, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-full bg-gradient-to-r ${tier.color} flex items-center justify-center text-white`}>
                          {tier.icon}
                        </div>
                        <span className="font-medium">{tier.name}</span>
                      </div>
                      <span className="text-muted-foreground">
                        {tier.threshold}+ {language === 'ar' ? 'نقطة' : 'points'}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Points Rules */}
              <Card className="card-elevated">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Percent className="text-primary" />
                    {language === 'ar' ? 'قواعد النقاط' : 'Points Rules'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="p-4 rounded-lg bg-primary/10 border border-primary/20">
                    <p className="text-lg font-semibold text-primary">
                      {language === 'ar'
                        ? `نقطة واحدة لكل ${loyaltySettings.points} ريال`
                        : `1 point per ${loyaltySettings.points} YER`
                      }
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {language === 'ar' ? 'عند كل عملية شراء' : 'On every purchase'}
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-success/10 border border-success/20">
                    <p className="text-lg font-semibold text-success">
                      {language === 'ar'
                        ? `${loyaltySettings.point_value}% خصم لكل نقطة`
                        : `${loyaltySettings.point_value}% discount per point`
                      }
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {language === 'ar' ? 'عند الاستبدال' : 'When redeeming'}
                    </p>
                  </div>
                  <div className="p-4 rounded-lg bg-warning/10 border border-warning/20">
                    <div className="flex items-center gap-2 text-warning">
                      <Star className="fill-warning" size={20} />
                      <span className="font-semibold">
                        {language === 'ar' ? 'مزايا المستوى الذهبي' : 'Gold Tier Benefits'}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1">
                      {language === 'ar' ? 'خصم إضافي 5% على جميع المشتريات' : 'Extra 5% discount on all purchases'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* ========== Add Customer Dialog ========== */}
        <Dialog open={showAddCustomer} onOpenChange={setShowAddCustomer}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t.newCustomer}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>{t.name} *</Label>
                <Input
                  placeholder={t.name}
                  value={newCustomer.name}
                  onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                />
              </div>
            
              <div className="space-y-2">
                <Label>{t.phone}</Label>
                <Input
                  placeholder={t.phone}
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                  dir="ltr"
                />
              </div>
              <div className="space-y-2">
                <Label>{t.email}</Label>
                <Input
                  placeholder={t.email}
                  type="email"
                  value={newCustomer.email}
                  onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                  dir="ltr"
                />
              </div>
              <div className="space-y-2">
                <Label>{t.address}</Label>
                <Input
                  placeholder={t.address}
                  value={newCustomer.address}
                  onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                />
              </div>
              <Button
                className="w-full bg-primary hover:bg-primary/90"
                onClick={() => addCustomerMutation.mutate()}
                disabled={!newCustomer.name || addCustomerMutation.isPending}
              >
                {addCustomerMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin me-2" />
                    {language === 'ar' ? 'جاري الإضافة...' : 'Adding...'}
                  </>
                ) : (
                  t.add
                )}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* ========== Loyalty Settings Dialog ========== */}
        <Dialog open={showLoyaltySettings} onOpenChange={setShowLoyaltySettings}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Settings size={20} />
                {loyaltySettings.id ? t.editSettings : t.createSettings}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>{t.pointsPerCurrency}</Label>
                <Input
                  type="number"
                  min="1"
                  value={loyaltySettings.points}
                  onChange={(e) => setLoyaltySettings({ ...loyaltySettings, points: Number(e.target.value) })}
                />
                <p className="text-xs text-muted-foreground">
                  {language === 'ar'
                    ? 'عدد الريالات لكل نقطة واحدة'
                    : 'Amount in YER per 1 point'}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t.pointsValuePercent}</Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={loyaltySettings.point_value}
                  onChange={(e) => setLoyaltySettings({ ...loyaltySettings, point_value: Number(e.target.value) })}
                />
                <p className="text-xs text-muted-foreground">
                  {language === 'ar'
                    ? 'نسبة الخصم لكل نقطة'
                    : 'Discount percentage per point'}
                </p>
              </div>
              <div className="space-y-2">
                <Label>{t.thresholds}</Label>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-xs text-muted-foreground">{t.silver}</Label>
                    <Input
                      type="number"
                      min="0"
                      value={loyaltySettings.silver}
                      onChange={(e) => setLoyaltySettings({ ...loyaltySettings, silver: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">{t.gold}</Label>
                    <Input
                      type="number"
                      min="0"
                      value={loyaltySettings.gold}
                      onChange={(e) => setLoyaltySettings({ ...loyaltySettings, gold: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">{t.platinum}</Label>
                    <Input
                      type="number"
                      min="0"
                      value={loyaltySettings.platinum}
                      onChange={(e) => setLoyaltySettings({ ...loyaltySettings, platinum: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setLoyaltySettings(originalSettings);
                    setShowLoyaltySettings(false);
                  }}
                  className="flex-1"
                >
                  {t.cancel}
                </Button>
                <Button
                  className="flex-1 bg-primary hover:bg-primary/90"
                  onClick={handleSaveLoyaltySettings}
                  disabled={updateLoyaltyMutation.isPending || createLoyaltyMutation.isPending}
                >
                  {updateLoyaltyMutation.isPending || createLoyaltyMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin me-2" />
                      {language === 'ar' ? 'جاري الحفظ...' : 'Saving...'}
                    </>
                  ) : (
                    t.save
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* ========== Redeem Points Dialog ========== */}
        <Dialog open={!!showRedeemPoints} onOpenChange={() => setShowRedeemPoints(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Gift size={20} className="text-primary" />
                {t.redeemPoints}
              </DialogTitle>
            </DialogHeader>
            {showRedeemPoints && (() => {
              const customer = customers.find((c: Customer) => c.id === showRedeemPoints);
              if (!customer) return null;
              const tier = getLoyaltyTier(customer.point || 0);
              return (
                <div className="space-y-4 py-4">
                  <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
                    <span>{t.availablePoints}</span>
                    <div className="flex items-center gap-2">
                      <Star size={16} className="text-warning fill-warning" />
                      <span className="text-xl font-bold">{customer.point || 0}</span>
                      <Badge className={`${tier.color} text-white`}>
                        {tier.label}
                      </Badge>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>{t.pointsToRedeem}</Label>
                    <Input
                      type="number"
                      placeholder="0"
                      value={redeemAmount}
                      onChange={(e) => setRedeemAmount(e.target.value)}
                      max={customer.point || 0}
                      min="1"
                    />
                    {redeemAmount && Number(redeemAmount) > 0 && (
                      <p className="text-sm text-success">
                        {language === 'ar'
                          ? `قيمة الخصم: ${(Number(redeemAmount) * loyaltySettings.point_value).toFixed(1)}%`
                          : `Discount value: ${(Number(redeemAmount) * loyaltySettings.point_value).toFixed(1)}%`
                        }
                      </p>
                    )}
                  </div>
                  <Button
                    className="w-full bg-primary hover:bg-primary/90"
                    onClick={() => redeemPointsMutation.mutate({
                      customerId: showRedeemPoints,
                      points: Number(redeemAmount)
                    })}
                    disabled={
                      !redeemAmount ||
                      Number(redeemAmount) < 1 ||
                      Number(redeemAmount) > (customer.point || 0) ||
                      redeemPointsMutation.isPending
                    }
                  >
                    {redeemPointsMutation.isPending ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin me-2" />
                        {language === 'ar' ? 'جاري الاستبدال...' : 'Redeeming...'}
                      </>
                    ) : (
                      t.redeemPoints
                    )}
                  </Button>
                </div>
              );
            })()}
          </DialogContent>
        </Dialog>

{/* ========== Agricultural contract details ========== */}
<Dialog open={!!selectedAgriContract} onOpenChange={(open) => !open && setSelectedAgriContract(null)}>
  <DialogContent className="w-[calc(100vw-2rem)] max-w-5xl max-h-[90vh] overflow-y-auto" dir={direction}>
    <DialogHeader>
      <DialogTitle className="flex flex-wrap items-center gap-2">
        {language === 'ar' ? 'تفاصيل العقد' : 'Contract details'}
        <span dir="ltr" className="text-muted-foreground">{selectedAgriContract?.contract_number}</span>
      </DialogTitle>
      <DialogDescription>{selectedAgriContract?.customer?.name || '—'}</DialogDescription>
    </DialogHeader>
    {selectedAgriContract && (() => {
      const contract = selectedAgriContract;
      const amount = (value: number) => Number(value || 0).toLocaleString();
      const frequency = FREQUENCY_LABELS[contract.payment_frequency];
      return <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant={contract.status === 'active' ? 'default' : 'secondary'}>{contract.status === 'active' ? language === 'ar' ? 'نشط' : 'Active' : language === 'ar' ? 'ملغي' : 'Cancelled'}</Badge>
          <Button variant="outline" className="gap-2" onClick={() => printAgriContract()}>
            <Printer size={16} />{language === 'ar' ? 'طباعة العقد' : 'Print contract'}
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [language === 'ar' ? 'المستثمر' : 'Investor', contract.customer?.name || '—'],
            [language === 'ar' ? 'المندوب' : 'Representative', contract.sales_representative?.name || '—'],
            [language === 'ar' ? 'الميزانية' : 'Budget', `${amount(contract.budget)} YER`],
            [language === 'ar' ? 'طريقة السداد' : 'Payment frequency', frequency ? language === 'ar' ? frequency.ar : frequency.en : contract.payment_frequency],
            [language === 'ar' ? 'قيمة المحاصيل' : 'Crop value', `${amount(contract.crops_total)} YER`],
            [language === 'ar' ? 'الخدمات الثانوية' : 'Additional services', `${amount(contract.services_total)} YER`],
            [language === 'ar' ? 'إجمالي العقد' : 'Contract total', `${amount(contract.grand_total)} YER`],
            [language === 'ar' ? 'الدفعة الأولى' : 'Initial payment', `${amount(contract.initial_payment_amount)} YER`],
            [language === 'ar' ? 'المبالغ المستردة' : 'Refunded', `${amount(contract.refunded_amount)} YER`],
            [language === 'ar' ? 'الخزنة' : 'Treasury', contract.treasury_name || '—'],
            [language === 'ar' ? 'المدفوع / المتبقي' : 'Collected / Remaining', `${amount(contract.net_paid_amount ?? contract.paid_amount)} / ${amount(contract.remaining_amount)} YER`],
          ].map(([label, value]) => <div key={label} className="rounded-xl border bg-muted/20 p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 font-semibold">{value}</p>
          </div>)}
        </div>

        <section className="space-y-3">
          <h3 className="font-semibold">{language === 'ar' ? 'الأرض والمحاصيل' : 'Land & crops'}</h3>
          {contract.plots.map((plot) => <div key={plot.id} className="overflow-hidden rounded-xl border">
            <div className="bg-muted/50 p-3 text-sm font-medium">
              {plot.location_name || '—'} · {language === 'ar' ? 'قطعة' : 'Plot'} {plot.plot_number} · {amount(plot.feddan)} {language === 'ar' ? 'فدان' : 'feddans'}
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow>
                  <TableHead>{language === 'ar' ? 'المحصول' : 'Crop'}</TableHead>
                  <TableHead>{language === 'ar' ? 'المساحة' : 'Area'}</TableHead>
                  <TableHead>{language === 'ar' ? 'القيمة' : 'Value'}</TableHead>
                </TableRow></TableHeader>
                <TableBody>{plot.crops.map((crop) => <TableRow key={crop.id}>
                  <TableCell>{crop.product_name || '—'}</TableCell>
                  <TableCell>{amount(crop.feddan)} {language === 'ar' ? 'فدان' : 'feddans'}</TableCell>
                  <TableCell>{amount(crop.total_price)} YER</TableCell>
                </TableRow>)}</TableBody>
              </Table>
            </div>
          </div>)}
          {!contract.plots.length && <p className="text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد قطع أرض مرتبطة بهذا العقد.' : 'No land plots are linked to this contract.'}</p>}
        </section>

        {contract.services.length > 0 && <section className="space-y-3">
          <h3 className="font-semibold">{language === 'ar' ? 'الخدمات الثانوية' : 'Additional services'}</h3>
          <div className="overflow-x-auto rounded-xl border">
            <Table><TableHeader><TableRow>
              <TableHead>{language === 'ar' ? 'الخدمة' : 'Service'}</TableHead>
              <TableHead>{language === 'ar' ? 'السعر' : 'Price'}</TableHead>
            </TableRow></TableHeader><TableBody>{contract.services.map((service) => <TableRow key={service.id}>
              <TableCell>{service.service_name || '—'}</TableCell><TableCell>{amount(service.price)} YER</TableCell>
            </TableRow>)}</TableBody></Table>
          </div>
        </section>}

        <section className="space-y-3">
          <h3 className="font-semibold">{language === 'ar' ? 'جدول الأقساط' : 'Installment schedule'}</h3>
          <div className="overflow-x-auto rounded-xl border">
            <Table><TableHeader><TableRow>
              <TableHead>#</TableHead>
              <TableHead>{language === 'ar' ? 'تاريخ الاستحقاق' : 'Due date'}</TableHead>
              <TableHead>{language === 'ar' ? 'القيمة' : 'Amount'}</TableHead>
              <TableHead>{language === 'ar' ? 'المدفوع' : 'Paid'}</TableHead>
              <TableHead>{language === 'ar' ? 'المتبقي' : 'Remaining'}</TableHead>
            </TableRow></TableHeader><TableBody>{contract.installments.map((installment) => <TableRow key={installment.id}>
              <TableCell>{installment.sequence}</TableCell>
              <TableCell>{installment.due_date || '—'}</TableCell>
              <TableCell>{amount(installment.amount)} YER</TableCell>
              <TableCell className="text-emerald-700">{amount(installment.paid_amount)} YER</TableCell>
              <TableCell className="text-amber-700">{amount(installment.remaining)} YER</TableCell>
            </TableRow>)}</TableBody></Table>
          </div>
          {!contract.installments.length && <p className="text-sm text-muted-foreground">{language === 'ar' ? 'لا يوجد جدول أقساط لهذا العقد.' : 'No installments are scheduled for this contract.'}</p>}
        </section>

        <div className="hidden">
          <div ref={agriContractPrintRef} className="bg-white p-8 text-black" style={{ direction: language === 'ar' ? 'rtl' : 'ltr', fontFamily: 'Arial, sans-serif' }}>
            <header className="mb-6 border-b-4 border-emerald-700 pb-4 text-center">
              <h1 className="text-3xl font-bold text-emerald-800">{language === 'ar' ? 'عقد استثمار زراعي' : 'AGRICULTURAL INVESTMENT CONTRACT'}</h1>
              <p className="mt-2 font-mono" dir="ltr">{contract.contract_number}</p>
              <p className="mt-1 text-sm">{language === 'ar' ? 'تاريخ بداية العقد' : 'Contract start date'}: {contract.start_date || '—'}</p>
            </header>
            <div className="mb-6 grid grid-cols-2 gap-3 text-sm">
              <p>{language === 'ar' ? 'المستثمر' : 'Investor'}: <b>{contract.customer?.name || '—'}</b></p>
              <p>{language === 'ar' ? 'المندوب' : 'Representative'}: <b>{contract.sales_representative?.name || '—'}</b></p>
              <p>{language === 'ar' ? 'الفرع' : 'Branch'}: <b>{contract.branch || '—'}</b></p>
              <p>{language === 'ar' ? 'دورية السداد' : 'Payment frequency'}: <b>{frequency ? language === 'ar' ? frequency.ar : frequency.en : contract.payment_frequency}</b></p>
            </div>
            {contract.plots.map((plot) => <section key={plot.id} className="mb-5">
              <h2 className="rounded bg-gray-100 p-2 font-bold">{plot.location_name || '—'} · {language === 'ar' ? 'قطعة' : 'Plot'} {plot.plot_number} · {amount(plot.feddan)} {language === 'ar' ? 'فدان' : 'feddans'}</h2>
              <table className="mt-2 w-full border text-sm"><thead><tr className="bg-gray-50">
                <th className="border p-2 text-start">{language === 'ar' ? 'المحصول' : 'Crop'}</th><th className="border p-2 text-start">{language === 'ar' ? 'المساحة' : 'Area'}</th><th className="border p-2 text-start">{language === 'ar' ? 'القيمة' : 'Value'}</th>
              </tr></thead><tbody>{plot.crops.map((crop) => <tr key={crop.id}><td className="border p-2">{crop.product_name || '—'}</td><td className="border p-2">{amount(crop.feddan)}</td><td className="border p-2">{amount(crop.total_price)} YER</td></tr>)}</tbody></table>
            </section>)}
            {contract.services.length > 0 && <section className="mb-5">
              <h2 className="rounded bg-gray-100 p-2 font-bold">{language === 'ar' ? 'الخدمات الثانوية' : 'Additional services'}</h2>
              <table className="mt-2 w-full border text-sm"><thead><tr className="bg-gray-50"><th className="border p-2 text-start">{language === 'ar' ? 'الخدمة' : 'Service'}</th><th className="border p-2 text-start">{language === 'ar' ? 'السعر' : 'Price'}</th></tr></thead>
                <tbody>{contract.services.map((service) => <tr key={service.id}><td className="border p-2">{service.service_name || '—'}</td><td className="border p-2">{amount(service.price)} YER</td></tr>)}</tbody>
              </table>
            </section>}
            <section className="mb-5">
              <h2 className="rounded bg-gray-100 p-2 font-bold">{language === 'ar' ? 'ملخص المبالغ' : 'Financial summary'}</h2>
              <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                <p>{language === 'ar' ? 'الميزانية' : 'Budget'}: <b>{amount(contract.budget)} YER</b></p>
                <p>{language === 'ar' ? 'قيمة المحاصيل' : 'Crop value'}: <b>{amount(contract.crops_total)} YER</b></p>
                <p>{language === 'ar' ? 'الخدمات الثانوية' : 'Additional services'}: <b>{amount(contract.services_total)} YER</b></p>
                <p>{language === 'ar' ? 'إجمالي العقد' : 'Contract total'}: <b>{amount(contract.grand_total)} YER</b></p>
                <p>{language === 'ar' ? 'الدفعة الأولى' : 'Initial payment'}: <b>{amount(contract.initial_payment_amount)} YER</b></p>
                <p>{language === 'ar' ? 'المبالغ المستردة' : 'Refunded'}: <b>{amount(contract.refunded_amount)} YER</b></p>
                <p>{language === 'ar' ? 'المدفوع' : 'Collected'}: <b>{amount(contract.net_paid_amount ?? contract.paid_amount)} YER</b></p>
                <p>{language === 'ar' ? 'المتبقي' : 'Remaining'}: <b>{amount(contract.remaining_amount)} YER</b></p>
              </div>
            </section>
            {contract.installments.length > 0 && <section>
              <h2 className="rounded bg-gray-100 p-2 font-bold">{language === 'ar' ? 'جدول الأقساط' : 'Installment schedule'}</h2>
              <table className="mt-2 w-full border text-sm"><thead><tr className="bg-gray-50">
                <th className="border p-2 text-start">#</th><th className="border p-2 text-start">{language === 'ar' ? 'الاستحقاق' : 'Due date'}</th><th className="border p-2 text-start">{language === 'ar' ? 'القيمة' : 'Amount'}</th><th className="border p-2 text-start">{language === 'ar' ? 'المدفوع' : 'Paid'}</th><th className="border p-2 text-start">{language === 'ar' ? 'المتبقي' : 'Remaining'}</th>
              </tr></thead><tbody>{contract.installments.map((installment) => <tr key={installment.id}><td className="border p-2">{installment.sequence}</td><td className="border p-2">{installment.due_date || '—'}</td><td className="border p-2">{amount(installment.amount)} YER</td><td className="border p-2">{amount(installment.paid_amount)} YER</td><td className="border p-2">{amount(installment.remaining)} YER</td></tr>)}</tbody></table>
            </section>}
          </div>
        </div>
      </div>;
    })()}
  </DialogContent>
</Dialog>

{/* ========== Customer 360 Dialog ========== */}
<Dialog open={!!statementCustomerId} onOpenChange={() => setStatementCustomerId(null)}>
  <DialogContent className="w-[calc(100vw-2rem)] max-w-5xl max-h-[90vh] overflow-y-auto" dir={direction}>
    <DialogHeader><DialogTitle>{language === 'ar' ? 'كشف حساب العميل 360°' : 'Customer 360 Statement'}</DialogTitle></DialogHeader>
    {isAgri ? (() => {
      const investorContracts = agriContracts.filter((contract) => String(contract.customer_id) === String(statementCustomerId));
      const investor = customers.find((customer: Customer) => String(customer.id) === String(statementCustomerId));
      return <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'المستثمر' : 'Investor'}</p><p className="mt-1 font-bold">{investor?.name || '—'}</p></div>
          <div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'العقود' : 'Contracts'}</p><p className="mt-1 font-bold">{investorContracts.length}</p></div>
          <div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'قيمة العقود' : 'Contract value'}</p><p className="mt-1 font-bold">{investorContracts.reduce((sum, contract) => sum + Number(contract.grand_total || 0), 0).toLocaleString()} YER</p></div>
          <div className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'المتحصل / المتبقي' : 'Collected / Remaining'}</p><p className="mt-1 font-bold text-green-600">{investorContracts.reduce((sum, contract) => sum + Number(contract.net_paid_amount ?? contract.paid_amount ?? 0), 0).toLocaleString()} / <span className="text-amber-600">{investorContracts.reduce((sum, contract) => sum + Number(contract.remaining_amount || 0), 0).toLocaleString()}</span></p></div>
        </div>
        <div className="overflow-x-auto rounded-lg border">
          <Table className="min-w-[980px]">
            <TableHeader><TableRow>
              <TableHead>{language === 'ar' ? 'العقد' : 'Contract'}</TableHead>
              <TableHead>{language === 'ar' ? 'الأرض' : 'Land'}</TableHead>
              <TableHead>{language === 'ar' ? 'الإجمالي' : 'Total'}</TableHead>
              <TableHead>{language === 'ar' ? 'المحصل' : 'Collected'}</TableHead>
              <TableHead>{language === 'ar' ? 'المتبقي' : 'Remaining'}</TableHead>
              <TableHead>{language === 'ar' ? 'طريقة السداد' : 'Payment method'}</TableHead>
              <TableHead>{language === 'ar' ? 'الحالة' : 'Status'}</TableHead>
              <TableHead>{language === 'ar' ? 'الإجراء' : 'Action'}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {investorContracts.map((contract) => <TableRow key={contract.id}>
                <TableCell dir="ltr" className="font-medium">{contract.contract_number}</TableCell>
                <TableCell>{contract.plots.map((plot) => `${plot.location_name || '-'} — ${language === 'ar' ? 'قطعة' : 'Plot'} ${plot.plot_number}`).join(' | ')}</TableCell>
                <TableCell>{Number(contract.grand_total).toLocaleString()} YER</TableCell>
                <TableCell className="text-green-600">{Number(contract.net_paid_amount ?? contract.paid_amount).toLocaleString()} YER</TableCell>
                <TableCell className="text-amber-600">{Number(contract.remaining_amount).toLocaleString()} YER</TableCell>
                <TableCell>{language === 'ar' ? FREQUENCY_LABELS[contract.payment_frequency].ar : FREQUENCY_LABELS[contract.payment_frequency].en}</TableCell>
                <TableCell><Badge variant={contract.status === 'active' ? 'default' : 'secondary'}>{contract.status === 'active' ? language === 'ar' ? 'نشط' : 'Active' : language === 'ar' ? 'ملغي' : 'Cancelled'}</Badge></TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button size="sm" variant="outline" className="gap-1" onClick={() => setSelectedAgriContract(contract)}>
                      <Eye size={14} />{language === 'ar' ? 'عرض العقد' : 'View contract'}
                    </Button>
                    {contract.status === 'active' && contract.installments.find((installment) => Number(installment.remaining) > 0) ? (() => {
                    const installment = contract.installments.find((item) => Number(item.remaining) > 0)!;
                    return <Button size="sm" className="gap-1" onClick={() => submitAgriCollection(contract, installment.id)}><Wallet size={14} />{language === 'ar' ? 'تحصيل' : 'Collect'}</Button>;
                    })() : null}
                  </div>
                </TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
        </div>
        {agriContractsLoading && <p className="text-sm text-muted-foreground">{language === 'ar' ? 'جاري تحميل العقود...' : 'Loading contracts...'}</p>}
      </div>;
    })() : statementLoading ? <div className="py-10 text-center text-muted-foreground">{language === 'ar' ? 'جاري تحميل كل المعاملات...' : 'Loading transactions...'}</div> : customerStatement && <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        {[['المعاملات', customerStatement.summary.transactions_count], ['إجمالي المشتريات', `${Number(customerStatement.summary.total_purchases).toLocaleString()} YER`], ['المدفوع', `${Number(customerStatement.summary.total_paid).toLocaleString()} YER`], ['المتبقي', `${Number(customerStatement.summary.outstanding_balance).toLocaleString()} YER`], ['المتاح الائتماني', `${Number(customerStatement.summary.available_credit).toLocaleString()} YER`], ['نقاط الولاء', Number(customerStatement.customer?.loyalty_points ?? customerStatement.customer?.point ?? 0).toLocaleString()]].map(([label, value]) => <div key={String(label)} className="rounded-lg border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 font-bold">{value}</p></div>)}
      </div>
      <div className="max-h-[55vh] overflow-auto rounded-lg border">
        <Table className="min-w-[1100px]">
          <TableHeader><TableRow>
            <TableHead>التاريخ</TableHead><TableHead>المرجع</TableHead><TableHead>المصدر</TableHead><TableHead>الفرع</TableHead>
            <TableHead>المنتجات</TableHead><TableHead>الإجمالي</TableHead><TableHead>المدفوع</TableHead><TableHead>المتبقي</TableHead>
            <TableHead>سجل التحصيل</TableHead><TableHead>الحالة</TableHead><TableHead className="sticky end-0 bg-background">إجراء</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {customerStatement.transactions.map((transaction: CustomerStatementTransaction) => {
              const isDue = Number(transaction.due) > 0.005;
              const displayStatus = transaction.source === 'sales_return' ? 'مرتجع' : isDue ? 'آجلة' : 'مدفوعة';
              const branchName = transaction.branch?.name_ar || transaction.branch?.name || '-';
              return <TableRow key={`${transaction.source}-${transaction.id}`}>
                <TableCell>{transaction.date || '-'}</TableCell>
                <TableCell className="font-medium">{transaction.number || '-'}</TableCell>
                <TableCell>{transaction.source === 'pos' ? 'POS' : transaction.source === 'sales_return' ? 'مرتجع' : 'Sales'}</TableCell>
                <TableCell>{branchName}</TableCell>
                <TableCell className="max-w-[220px] whitespace-normal text-xs">
                  {transaction.products?.length ? transaction.products.map((product, index) => <div key={`${product.id || product.name}-${index}`}>{product.name || '-'} × {product.quantity || 0}</div>) : '-'}
                </TableCell>
                <TableCell>{Number(transaction.total).toLocaleString()} YER</TableCell>
                <TableCell className="text-green-600">{Number(transaction.paid).toLocaleString()} YER</TableCell>
                <TableCell className={isDue ? 'font-semibold text-red-600' : 'text-muted-foreground'}>{Number(transaction.due).toLocaleString()} YER</TableCell>
                <TableCell className="whitespace-normal text-xs">
                  {transaction.payments?.length ? transaction.payments.map((payment, index) => <div key={`${payment.id || payment.date}-${index}`} className="mb-1 rounded bg-muted/50 px-2 py-1">
                    <div className="font-semibold text-green-700">{Number(payment.amount).toLocaleString()} YER — {payment.date || '-'}</div>
                    <div>{payment.method || '-'}{payment.employee?.name ? ` — ${payment.employee.name}` : ''}</div>
                  </div>) : <span className="text-muted-foreground">لا يوجد تحصيل</span>}
                </TableCell>
                <TableCell><Badge variant={transaction.source === 'sales_return' ? 'destructive' : isDue ? 'secondary' : 'default'}>{displayStatus}</Badge></TableCell>
                <TableCell className="sticky end-0 bg-background">{transaction.source === 'sales' && isDue && <Button size="sm" className="gap-1" onClick={() => { setCollectionTransaction(transaction); setCollectionAmount(String(transaction.due)); const mainTreasury = treasuries.find((treasury: any) => treasury.is_main); setCollectionTreasuryId(String(mainTreasury?.id || '')); }}><Wallet size={14} />تحصيل</Button>}</TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </div>
    </div>}

  </DialogContent>
</Dialog>

<Dialog open={!!collectionTransaction} onOpenChange={() => setCollectionTransaction(null)}>
  <DialogContent className="max-w-md" dir={direction}>
    <DialogHeader><DialogTitle className="flex items-center gap-2"><Wallet size={18} />{language === 'ar' ? 'تحصيل الدفعة إلى الخزينة' : 'Collect payment into treasury'}</DialogTitle></DialogHeader>
    {collectionTransaction && <div className="space-y-4">
      <div className="rounded-lg bg-muted p-3 text-sm">{collectionTransaction.number} — المتبقي: <strong>{Number(collectionTransaction.due).toLocaleString()} YER</strong></div>
      <div className="space-y-2"><Label>مبلغ التحصيل</Label><Input type="number" min="0.01" max={collectionTransaction.due} value={collectionAmount} onChange={(event) => setCollectionAmount(event.target.value)} /></div>
      <div className="space-y-2"><Label>الخزينة</Label><select className="w-full h-10 rounded-md border bg-background px-3" value={collectionTreasuryId} onChange={(event) => setCollectionTreasuryId(event.target.value)}><option value="">اختر الخزينة</option>{treasuries.map((treasury: any) => <option key={treasury.id} value={treasury.id}>{treasury.name}</option>)}</select></div>
      <Button className="w-full gap-2" onClick={submitCollection} disabled={collecting || !collectionTreasuryId || Number(collectionAmount) <= 0 || Number(collectionAmount) > Number(collectionTransaction.due)}><Wallet size={16} />{collecting ? 'جاري التحصيل...' : 'تأكيد التحصيل'}</Button>
    </div>}
  </DialogContent>
</Dialog>

{/* ========== Edit Customer Dialog ========== */}
<Dialog open={!!showEditCustomer} onOpenChange={() => setShowEditCustomer(null)}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>
        {language === 'ar' ? 'تعديل بيانات العميل' : 'Edit Customer'}
      </DialogTitle>
    </DialogHeader>
    {showEditCustomer && (
      <div className="space-y-4 py-4">
        <div className="space-y-2">
          <Label>{t.name} *</Label>
          <Input
            placeholder={t.name}
            value={editCustomer.name}
            onChange={(e) => setEditCustomer({ ...editCustomer, name: e.target.value })}
          />
        </div>
        
        
        <div className="space-y-2">
          <Label>{t.phone}</Label>
          <Input
            placeholder={t.phone}
            value={editCustomer.phone}
            onChange={(e) => setEditCustomer({ ...editCustomer, phone: e.target.value })}
            dir="ltr"
          />
        </div>
        
        <div className="space-y-2">
          <Label>{t.email}</Label>
          <Input
            placeholder={t.email}
            type="email"
            value={editCustomer.email}
            onChange={(e) => setEditCustomer({ ...editCustomer, email: e.target.value })}
            dir="ltr"
          />
        </div>
        
        <div className="space-y-2">
          <Label>{t.address}</Label>
          <Input
            placeholder={t.address}
            value={editCustomer.address}
            onChange={(e) => setEditCustomer({ ...editCustomer, address: e.target.value })}
          />
        </div>
        {!isAgri && <div className="rounded-md border bg-muted/20 p-3 space-y-2">
          <p className="text-sm font-medium">بيانات دخول بوابة العميل</p>
          <Input placeholder="البريد المستخدم للدخول" type="email" value={editCustomer.portal_email} onChange={(e) => setEditCustomer({ ...editCustomer, portal_email: e.target.value })} dir="ltr" />
          <Input placeholder="كلمة مرور جديدة (8 أحرف على الأقل)" type="password" value={editCustomer.portal_password} onChange={(e) => setEditCustomer({ ...editCustomer, portal_password: e.target.value })} dir="ltr" />
          <p className="text-xs text-muted-foreground">اترك كلمة المرور فارغة إذا كنت لا تريد تغيير بيانات الدخول.</p>
        </div>}
        
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setShowEditCustomer(null)}
            className="flex-1"
          >
            {t.cancel}
          </Button>
          <Button
            className="flex-1 bg-primary hover:bg-primary/90"
            onClick={() => {
              if (showEditCustomer && editCustomer.name) {
                updateCustomerMutation.mutate({
                  id: showEditCustomer.id,
                  data: editCustomer
                });
              }
            }}
            disabled={!editCustomer.name || updateCustomerMutation.isPending}
          >
            {updateCustomerMutation.isPending ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin me-2" />
                {language === 'ar' ? 'جاري التحديث...' : 'Updating...'}
              </>
            ) : (
              t.save
            )}
          </Button>
        </div>
      </div>
    )}
  </DialogContent>
</Dialog>

      </div>
    </MainLayout>
  );
};

export default CRM;
