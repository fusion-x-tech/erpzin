/* eslint-disable @typescript-eslint/no-explicit-any */
// components/ImportDialog.tsx
import React, { useState, useRef, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Upload, Download, X, FileText, CheckCircle, AlertCircle, Loader2, ChevronRight, Trash2 } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { useProductImport } from '../hooks/useProductImport';
import { ExcelImportStrategy } from '../services/importStrategies/ExcelImportStrategy';
import * as XLSX from 'xlsx';
import { toast } from '@/hooks/use-toast';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImportSuccess: () => void;
}

// يحوّل ملف "جرد المواد" العربي لشكل قالب الاستيراد
const normalizeFile = async (file: File): Promise<File> => {
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const grid = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
  const clean = (v: any) => String(v ?? '').trim();

  const headerIndex = grid.findIndex(r => r.map(clean).includes('اسم المنتج'));
  if (headerIndex === -1) return file; // الملف مش بالشكل ده، سيبه زي ما هو

  const header = grid[headerIndex].map(clean);
  const get = (r: any[], title: string) => clean(r[header.indexOf(title)]);

  const rows = grid
    .slice(headerIndex + 1)
    .filter(r => get(r, 'اسم المنتج') && get(r, 'التصنيف') !== 'خدمات')
    .map((r, i) => ({
      name: get(r, 'اسم المنتج'),
      SKU: `PRD-${String(i + 1).padStart(3, '0')}`,
      barcode: '',
      stock: Number(get(r, 'الكمية')) || 0,
      cost: Number(get(r, 'سعر تكلفة')) || 0,
      price: Number(get(r, 'سعر بيع')) || 0,
    }));

  const out = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(out, XLSX.utils.json_to_sheet(rows), 'Products');
  const buffer = XLSX.write(out, { type: 'array', bookType: 'xlsx' });
  return new File([buffer], 'products.xlsx');
};

type Field = 'name' | 'SKU' | 'stock' | 'cost' | 'price';
type EditableRow = { id: number; data: Record<string, any> };

const NUMERIC_FIELDS: Field[] = ['stock', 'cost', 'price'];

// قيم الخانات بتبقى نص أثناء التعديل، وبنحولها لأرقام قبل الفحص والإرسال
const toFileRow = (data: Record<string, any>) => {
  const row = { ...data };
  NUMERIC_FIELDS.forEach(field => {
    if (row[field] !== undefined && row[field] !== '') row[field] = Number(row[field]);
  });
  return row;
};

const buildFile = (rows: Record<string, any>[]) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Products');
  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new File([buffer], 'products.xlsx');
};

export const ImportDialog: React.FC<ImportDialogProps> = ({
  open,
  onOpenChange,
  onImportSuccess
}) => {
  const { language } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [importStep, setImportStep] = useState<'upload' | 'preview' | 'importing'>('upload');

  const { importMutation, progress } = useProductImport();

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const validTypes = ['.xlsx', '.xls'];
    const fileExt = '.' + file.name.split('.').pop()?.toLowerCase();

    if (!validTypes.includes(fileExt)) {
      toast({ title: t.invalidFile, variant: 'destructive' });
      return;
    }

    try {
      const ready = await normalizeFile(file);
      setSelectedFile(ready);
      readExcelFile(ready);
    } catch (error) {
      console.error('Error reading Excel:', error);
      toast({ title: t.readError, variant: 'destructive' });
    }
  };

  const readExcelFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const sheetRows = XLSX.utils.sheet_to_json<Record<string, any>>(firstSheet);
        setRows(sheetRows.map((row, id) => ({ id, data: row })));
        setImportStep('preview');
      } catch (error) {
        console.error('Error reading Excel:', error);
        toast({ title: t.readError, variant: 'destructive' });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const updateCell = (id: number, field: Field, value: string) => {
    setRows(prev => prev.map(r => (r.id === id ? { ...r, data: { ...r.data, [field]: value } } : r)));
  };

  const deleteRow = (id: number) => {
    setRows(prev => prev.filter(r => r.id !== id));
  };

  const handleImport = async () => {
    const validRows = previewData.filter(r => !r.error).map(r => toFileRow(r.data));
    if (validRows.length === 0) return;

    setImportStep('importing');

    try {
      const result = await importMutation.mutateAsync(buildFile(validRows));

      toast({
        title: t.importSuccess,
        description: `${result.inserted || 0} inserted, ${result.updated || 0} updated`
      });

      onImportSuccess();
      setTimeout(() => handleClose(), 1500);
    } catch (error: any) {
      toast({
        title: t.importError,
        description: error.response?.data?.message || error.message,
        variant: 'destructive'
      });
      setImportStep('preview');
    }
  };

  const handleDownloadTemplate = () => {
    const template = [
      {
        'name': 'T-Shirt',
        'SKU': 'PRD-001',
        'barcode': '123456789',
        'stock': 100,
        'cost': 50,
        'price': 80,
      }
    ];

    const ws = XLSX.utils.json_to_sheet(template);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Opening Balances Template');
    XLSX.writeFile(wb, 'opening_balances_template.xlsx');

    toast({ title: t.templateDownloaded });
  };

  const handleClose = () => {
    setSelectedFile(null);
    setRows([]);
    setImportStep('upload');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onOpenChange(false);
  };

  // الفحص بيتعاد مع كل تعديل أو مسح
  const previewData = useMemo(() => {
    const validation = new ExcelImportStrategy().validate(rows.map(r => toFileRow(r.data)));
    return rows.map((r, index) => ({
      ...r,
      error: validation.isValid
        ? ''
        : validation.errors.filter(e => e.row === index + 2).map(e => e.message).join(', ')
    }));
  }, [rows]);

  const errorCount = previewData.filter(r => r.error).length;
  const validCount = previewData.length - errorCount;
  const isPending = importMutation.isPending;

  const t = {
    importTitle: language === 'ar' ? 'استيراد من Excel' : 'Import from Excel',
    importDescription: language === 'ar' ? 'اختر ملف Excel يحتوي على بيانات الرصيد الافتتاحي' : 'Select an Excel file containing opening balance data',
    downloadTemplate: language === 'ar' ? 'تحميل قالب Excel' : 'Download Excel Template',
    selectFile: language === 'ar' ? 'اختر الملف' : 'Select File',
    next: language === 'ar' ? 'التالي' : 'Next',
    confirmImport: language === 'ar' ? 'تأكيد الاستيراد' : 'Confirm Import',
    cancel: language === 'ar' ? 'إلغاء' : 'Cancel',
    uploading: language === 'ar' ? 'جاري الاستيراد...' : 'Importing...',
    totalRows: language === 'ar' ? 'إجمالي الصفوف' : 'Total Rows',
    valid: language === 'ar' ? 'صالح' : 'Valid',
    error: language === 'ar' ? 'خطأ' : 'Error',
    product: language === 'ar' ? 'المنتج' : 'Product',
    quantity: language === 'ar' ? 'الكمية' : 'Quantity',
    costPrice: language === 'ar' ? 'سعر التكلفة' : 'Cost Price',
    salePrice: language === 'ar' ? 'سعر البيع' : 'Sale Price',
    deleteRow: language === 'ar' ? 'مسح' : 'Delete',
    invalidFile: language === 'ar' ? 'نوع ملف غير صالح' : 'Invalid file type',
    readError: language === 'ar' ? 'خطأ في قراءة الملف' : 'Error reading file',
    importSuccess: language === 'ar' ? 'تم الاستيراد بنجاح' : 'Import successful',
    importError: language === 'ar' ? 'حدث خطأ في الاستيراد' : 'Import error',
    templateDownloaded: language === 'ar' ? 'تم تحميل القالب' : 'Template downloaded'
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        dir={language === 'ar' ? 'rtl' : 'ltr'}
        onInteractOutside={e => importStep !== 'upload' && e.preventDefault()}
        className="flex max-h-[92vh] w-[95vw] max-w-5xl flex-col gap-3 overflow-hidden p-4 sm:max-w-5xl sm:p-6"
      >
        <DialogHeader className="shrink-0 px-8 text-start sm:text-start">
          <DialogTitle className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 rounded-lg">
              <Upload size={18} className="text-blue-600" />
            </div>
            {t.importTitle}
          </DialogTitle>
          <DialogDescription>{t.importDescription}</DialogDescription>
        </DialogHeader>

        {importStep === 'upload' && (
          <div className="space-y-4 py-4">
            <Button
              variant="outline"
              onClick={handleDownloadTemplate}
              className="w-full gap-2 border-blue-200 text-blue-600 hover:bg-blue-50"
            >
              <Download size={16} />
              {t.downloadTemplate}
            </Button>

            <div className="space-y-2">
              <Label>{t.selectFile}</Label>
              <Input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleFileSelect}
                className="cursor-pointer"
              />
              {selectedFile && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2 p-2 bg-muted/30 rounded-lg">
                  <FileText size={14} className="text-blue-500" />
                  <span className="flex-1">{selectedFile.name}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 w-6 p-0"
                    onClick={() => {
                      setSelectedFile(null);
                      setRows([]);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                  >
                    <X size={14} />
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {importStep === 'preview' && (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="grid shrink-0 grid-cols-3 gap-3">
              <div className="bg-blue-50 dark:bg-blue-950/30 rounded-xl p-2 text-center">
                <p className="text-2xl font-bold text-blue-600">{previewData.length}</p>
                <p className="text-xs text-muted-foreground">{t.totalRows}</p>
              </div>
              <div className="bg-green-50 dark:bg-green-950/30 rounded-xl p-2 text-center">
                <p className="text-2xl font-bold text-green-600">{validCount}</p>
                <p className="text-xs text-muted-foreground">{t.valid}</p>
              </div>
              <div className="bg-red-50 dark:bg-red-950/30 rounded-xl p-2 text-center">
                <p className="text-2xl font-bold text-red-600">{errorCount}</p>
                <p className="text-xs text-muted-foreground">{t.error}</p>
              </div>
            </div>

            {errorCount > 0 && (
              <div className="shrink-0 bg-red-50 dark:bg-red-950/20 border border-red-200 rounded-lg p-3">
                <p className="text-sm text-red-600 flex items-center gap-2">
                  <AlertCircle size={16} />
                  {language === 'ar'
                    ? `فيه ${errorCount} صف فيه خطأ. عدّله أو امسحه، وإلا مش هيتضاف.`
                    : `${errorCount} rows have errors. Edit or delete them, or they will be skipped.`}
                </p>
              </div>
            )}

            <div className="h-[55vh] min-h-0 shrink overflow-auto rounded-lg border [&>div]:overflow-visible">
              <Table className="min-w-[820px]">
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow>
                    <TableHead className="w-[50px] text-start">#</TableHead>
                    <TableHead className="text-start">{t.product}</TableHead>
                    <TableHead className="text-start">SKU</TableHead>
                    <TableHead className="text-end">{t.quantity}</TableHead>
                    <TableHead className="text-end">{t.costPrice}</TableHead>
                    <TableHead className="text-end">{t.salePrice}</TableHead>
                    <TableHead className="w-[90px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {previewData.map((item, index) => (
                    <TableRow key={item.id} className={item.error ? 'bg-red-50/50' : ''}>
                      <TableCell className="text-xs text-muted-foreground">{index + 1}</TableCell>
                      <TableCell className="min-w-[220px]">
                        <Input
                          aria-label={t.product}
                          className="h-8"
                          value={item.data.name ?? ''}
                          onChange={e => updateCell(item.id, 'name', e.target.value)}
                        />
                        {item.error && (
                          <p className="text-xs text-red-500 mt-1">{item.error}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input
                          aria-label="SKU"
                          dir="ltr"
                          className="h-8 w-28 font-mono text-xs"
                          value={item.data.SKU ?? ''}
                          onChange={e => updateCell(item.id, 'SKU', e.target.value)}
                        />
                      </TableCell>
                      {NUMERIC_FIELDS.map(field => (
                        <TableCell key={field}>
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            aria-label={field === 'stock' ? t.quantity : field === 'cost' ? t.costPrice : t.salePrice}
                            className="ms-auto h-8 w-24 text-end"
                            value={item.data[field] ?? ''}
                            onChange={e => updateCell(item.id, field, e.target.value)}
                          />
                        </TableCell>
                      ))}
                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          {item.error ? (
                            <AlertCircle size={16} className="text-red-500" />
                          ) : (
                            <CheckCircle size={16} className="text-green-500" />
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-red-600"
                            aria-label={t.deleteRow}
                            title={t.deleteRow}
                            onClick={() => deleteRow(item.id)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {importStep === 'importing' && (
          <div className="py-8 text-center space-y-4">
            <Loader2 size={40} className="animate-spin mx-auto text-primary" />
            <p>{t.uploading}</p>
            <Progress value={progress} className="h-2 w-full" />
            <p className="text-xs text-muted-foreground">
              {language === 'ar' ? 'يرجى الانتظار...' : 'Please wait...'}
            </p>
          </div>
        )}

        <DialogFooter className="shrink-0 gap-2 border-t pt-3">
          <Button
            variant="outline"
            onClick={handleClose}
            disabled={isPending}
          >
            {t.cancel}
          </Button>

          {importStep === 'upload' && (
            <Button
              onClick={() => selectedFile && setImportStep('preview')}
              disabled={!selectedFile}
              className="gap-2"
            >
              {t.next}
              <ChevronRight size={16} className="rtl:rotate-180" />
            </Button>
          )}

          {importStep === 'preview' && (
            <Button
              onClick={handleImport}
              disabled={validCount === 0 || isPending}
              className="gap-2 bg-blue-600 hover:bg-blue-700"
            >
              {isPending ? <Loader2 className="animate-spin" size={16} /> : <Upload size={16} />}
              {t.confirmImport} ({validCount})
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};