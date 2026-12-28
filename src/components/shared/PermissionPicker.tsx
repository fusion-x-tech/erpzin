import { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { moduleLabel, permissionKey, permissionLabel } from '@/utils/accessControlLabels';

export interface PickerPermission {
  id: number;
  key?: string;
  slug?: string;
  name?: string;
  name_ar?: string | null;
  module?: string;
}

interface Props {
  /** السيرفر بيرجع صلاحيات الموديلات المفتوحة للشركة بس */
  permissions: PickerPermission[];
  value: number[];
  onChange: (ids: number[]) => void;
  language?: string;
}

/** صلاحيات الموظف مقسمة حسب الموديل، مع بحث واختيار الموديل كله مرة واحدة */
export default function PermissionPicker({ permissions, value, onChange, language = 'ar' }: Props) {
  const ar = language === 'ar';
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const selected = useMemo(() => new Set(value), [value]);
  const text = (p: PickerPermission) => (ar ? permissionLabel(p) : p.name || permissionKey(p));

  const groups = useMemo(() => {
    const map = new Map<string, PickerPermission[]>();
    permissions.forEach((p) => {
      const module = p.module || permissionKey(p).split('.')[0] || 'general';
      map.set(module, [...(map.get(module) || []), p]);
    });
    return Array.from(map.entries());
  }, [permissions]);

  const query = search.trim().toLowerCase();
  const visible = groups
    .map(([module, list]) => {
      const moduleHit = `${module} ${moduleLabel(module)}`.toLowerCase().includes(query);
      return [module, moduleHit ? list : list.filter((p) => `${permissionKey(p)} ${text(p)}`.toLowerCase().includes(query))] as const;
    })
    .filter(([, list]) => list.length > 0);

  const setMany = (ids: number[], on: boolean) => {
    const next = new Set(value);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    onChange(Array.from(next));
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-background">
      <div className="relative border-b p-2">
        <Search className="pointer-events-none absolute start-5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} className="ps-10" aria-label={ar ? 'بحث في الصلاحيات' : 'Search permissions'} placeholder={ar ? 'ابحث عن موديل أو صلاحية...' : 'Search module or permission...'} />
      </div>
      <div className="max-h-72 divide-y overflow-y-auto">
        {visible.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{ar ? 'مفيش صلاحيات مطابقة' : 'No matching permissions'}</p>}
        {visible.map(([module, list]) => {
          const count = list.filter((p) => selected.has(p.id)).length;
          const expanded = query !== '' || open === module;
          return (
            <section key={module}>
              <div className="flex min-h-11 items-center gap-3 px-3">
                <Checkbox
                  aria-label={ar ? `كل صلاحيات ${moduleLabel(module)}` : `All ${module} permissions`}
                  checked={count === list.length ? true : count > 0 ? 'indeterminate' : false}
                  onCheckedChange={() => setMany(list.map((p) => p.id), count !== list.length)}
                />
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(open === module ? null : module)} className="flex min-h-11 flex-1 items-center gap-2 text-start text-sm font-semibold">
                  <span className="flex-1">{ar ? moduleLabel(module) : module.replace(/_/g, ' ')}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${count ? 'bg-primary/10 text-primary' : 'text-muted-foreground'}`}>{count}/{list.length}</span>
                  <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
              </div>
              {expanded && (
                <div className="grid gap-x-3 bg-muted/30 px-3 py-1 sm:grid-cols-2">
                  {list.map((p) => (
                    <label key={p.id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                      <Checkbox checked={selected.has(p.id)} onCheckedChange={(on) => setMany([p.id], on === true)} />
                      <span>{text(p)}</span>
                    </label>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
