import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Save, Search } from 'lucide-react';
import api from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface QuickProduct {
  id: number;
  name: string;
  name_ar?: string | null;
  sku?: string | null;
  barcode?: string | null;
  stock: number;
  price: number;
  cost: number;
}

interface PageMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

interface QuickProductEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: string;
  onSaved: () => void;
}

const blankMeta: PageMeta = { current_page: 1, last_page: 1, per_page: 10, total: 0 };

const QuickProductEditDialog = ({ open, onOpenChange, language, onSaved }: QuickProductEditDialogProps) => {
  const isArabic = language === 'ar';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<QuickProduct[]>([]);
  const [meta, setMeta] = useState<PageMeta>(blankMeta);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, { stock: string; price: string; cost: string }>>({});

  const fetchPage = useCallback(async (requestedPage: number, requestedSearch: string, signal?: AbortSignal) => {
    const response = await api.get('/products/quick-edit', {
      params: { page: requestedPage, search: requestedSearch.trim() || undefined },
      signal,
    });
    const rows = Array.isArray(response.data?.data) ? response.data.data as QuickProduct[] : [];
    setProducts(rows);
    setMeta(response.data?.meta || blankMeta);
    setDrafts(Object.fromEntries(rows.map(product => [product.id, {
      stock: String(product.stock ?? 0),
      price: String(product.price ?? 0),
      cost: String(product.cost ?? 0),
    }])));
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      void fetchPage(page, search, controller.signal)
        .catch(error => {
          if (controller.signal.aborted) return;
          toast({
            title: isArabic ? 'تعذر تحميل المنتجات' : 'Could not load products',
            description: error.response?.data?.message || (isArabic ? 'حاول مرة أخرى.' : 'Please try again.'),
            variant: 'destructive',
          });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, search ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [fetchPage, isArabic, open, page, search]);

  const startItem = meta.total === 0 ? 0 : (meta.current_page - 1) * meta.per_page + 1;
  const endItem = Math.min(meta.current_page * meta.per_page, meta.total);

  const updateDraft = (productId: number, field: 'stock' | 'price' | 'cost', value: string) => {
    setDrafts(current => ({
      ...current,
      [productId]: { ...current[productId], [field]: value },
    }));
  };

  const isDraftValid = (productId: number) => {
    const draft = drafts[productId];
    return !!draft && [draft.stock, draft.price, draft.cost].every(value => value.trim() !== '' && Number.isFinite(Number(value)) && Number(value) >= 0);
  };

  const isDraftChanged = (product: QuickProduct) => {
    const draft = drafts[product.id];
    return !!draft && (
      Number(draft.stock) !== Number(product.stock)
      || Number(draft.price) !== Number(product.price)
      || Number(draft.cost) !== Number(product.cost)
    );
  };

  const saveProduct = async (product: QuickProduct) => {
    const draft = drafts[product.id];
    if (!draft || !isDraftValid(product.id) || !isDraftChanged(product)) return;
    setSavingId(product.id);
    try {
      await api.put(`/products/${product.id}/quick-edit`, {
        stock: Number(draft.stock),
        price: Number(draft.price),
        cost: Number(draft.cost),
      });
      toast({ title: isArabic ? 'تم حفظ التعديل' : 'Changes saved' });
      setProducts(current => current.map(row => row.id === product.id
        ? { ...row, stock: Number(draft.stock), price: Number(draft.price), cost: Number(draft.cost) }
        : row));
      onSaved();
    } catch (error: unknown) {
      const errorMessage = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast({
        title: isArabic ? 'تعذر حفظ التعديل' : 'Could not save changes',
        description: errorMessage || (isArabic ? 'راجع القيم وحاول مرة أخرى.' : 'Check the values and try again.'),
        variant: 'destructive',
      });
    } finally {
      setSavingId(null);
    }
  };

  const headers = useMemo(() => isArabic
    ? ['المنتج', 'الكمية', 'سعر البيع', 'التكلفة', 'حفظ']
    : ['Product', 'Quantity', 'Sale price', 'Cost', 'Save'], [isArabic]);

  const handleSearch = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-6xl flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>{isArabic ? 'تحديث سريع للمنتجات' : 'Quick product update'}</DialogTitle>
          <DialogDescription>
            {isArabic
              ? 'ابحث عن المنتج وعدّل الكمية أو سعر البيع أو التكلفة فقط. تظهر 10 منتجات في كل صفحة.'
              : 'Search for a product and change only its quantity, sale price, or cost. Ten products are shown per page.'}
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={event => handleSearch(event.target.value)}
            placeholder={isArabic ? 'بحث بالاسم أو SKU أو الباركود...' : 'Search by name, SKU, or barcode...'}
            className="ps-9"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-md border">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="sticky top-0 z-10 bg-muted">
              <tr>{headers.map(header => <th key={header} className="p-3 text-start font-semibold">{header}</th>)}</tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="p-10 text-center text-muted-foreground"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan={5} className="p-10 text-center text-muted-foreground">{isArabic ? 'لا توجد منتجات مطابقة' : 'No matching products'}</td></tr>
              ) : products.map(product => {
                const draft = drafts[product.id] || { stock: String(product.stock), price: String(product.price), cost: String(product.cost) };
                const changed = isDraftChanged(product);
                return (
                  <tr key={product.id} className="border-t">
                    <td className="max-w-[280px] p-3">
                      <div className="truncate font-medium">{isArabic ? product.name_ar || product.name : product.name}</div>
                      <div className="mt-1 truncate text-xs text-muted-foreground">{product.sku || product.barcode || `#${product.id}`}</div>
                    </td>
                    <td className="w-36 p-3"><Input aria-label={isArabic ? 'الكمية' : 'Quantity'} type="number" min="0" step="any" value={draft.stock} onChange={event => updateDraft(product.id, 'stock', event.target.value)} /></td>
                    <td className="w-36 p-3"><Input aria-label={isArabic ? 'سعر البيع' : 'Sale price'} type="number" min="0" step="0.01" value={draft.price} onChange={event => updateDraft(product.id, 'price', event.target.value)} /></td>
                    <td className="w-36 p-3"><Input aria-label={isArabic ? 'التكلفة' : 'Cost'} type="number" min="0" step="0.01" value={draft.cost} onChange={event => updateDraft(product.id, 'cost', event.target.value)} /></td>
                    <td className="w-28 p-3">
                      <Button size="sm" disabled={!changed || !isDraftValid(product.id) || savingId === product.id} onClick={() => void saveProduct(product)}>
                        {savingId === product.id ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : <Save className="me-1 h-4 w-4" />}
                        {isArabic ? 'حفظ' : 'Save'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <p className="text-sm text-muted-foreground">
            {isArabic ? `عرض ${startItem}–${endItem} من ${meta.total} منتج` : `Showing ${startItem}–${endItem} of ${meta.total} products`}
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={loading || meta.current_page <= 1} onClick={() => setPage(current => Math.max(1, current - 1))}>
              <ChevronLeft className="me-1 h-4 w-4" />{isArabic ? 'السابق' : 'Previous'}
            </Button>
            <span className="min-w-16 text-center text-sm">{meta.current_page} / {meta.last_page}</span>
            <Button variant="outline" size="sm" disabled={loading || meta.current_page >= meta.last_page} onClick={() => setPage(current => Math.min(meta.last_page, current + 1))}>
              {isArabic ? 'التالي' : 'Next'}<ChevronRight className="ms-1 h-4 w-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default QuickProductEditDialog;
