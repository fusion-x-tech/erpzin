import React from "react";
import { fmt, num } from "@/services/agriPayments";

export interface Parcel { key: string | number; label: string; area: number; sub?: string; free?: boolean }

interface Rect { x: number; y: number; w: number; h: number; item: Parcel }

/** تقسيم المساحة لمستطيلات بحجم كل قطعة الحقيقي */
function layout(items: Parcel[], x: number, y: number, w: number, h: number): Rect[] {
    if (!items.length) return [];
    if (items.length === 1) return [{ x, y, w, h, item: items[0] }];
    const total = items.reduce((s, i) => s + i.area, 0);
    let split = 1;
    let acc = items[0].area;
    while (split < items.length - 1 && acc + items[split].area / 2 < total / 2) acc += items[split++].area;
    const ratio = total ? acc / total : 0.5;
    return w >= h
        ? [...layout(items.slice(0, split), x, y, w * ratio, h), ...layout(items.slice(split), x + w * ratio, y, w * (1 - ratio), h)]
        : [...layout(items.slice(0, split), x, y, w, h * ratio), ...layout(items.slice(split), x, y + h * ratio, w, h * (1 - ratio))];
}

// خطوط الحرث: كل قطعة ليها لون واتجاه علشان تتفرق عن جارتها
const FIELDS = [["#2F7D4F", 0], ["#4C8F3A", 90], ["#1F6F63", 45], ["#6B8E23", 135], ["#3D7A5C", 20]] as const;
const furrows = (color: string, angle: number) =>
    `repeating-linear-gradient(${angle}deg, ${color} 0 7px, rgba(255,255,255,.14) 7px 9px), linear-gradient(${color}, ${color})`;
const FALLOW = "repeating-linear-gradient(115deg, rgba(138,90,54,.22) 0 2px, transparent 2px 10px), linear-gradient(rgba(138,90,54,.10), rgba(138,90,54,.10))";

export default function LandMap({ parcels, selected, onSelect, className = "h-56" }: {
    parcels: Parcel[]; selected?: Parcel["key"] | null; onSelect?: (p: Parcel) => void; className?: string;
}) {
    const valid = parcels.filter((p) => num(p.area) > 0).sort((a, b) => Number(!!a.free) - Number(!!b.free) || b.area - a.area);
    if (!valid.length) return <div className={`grid place-items-center rounded-xl border border-dashed text-sm text-muted-foreground ${className}`}>الأرض هتترسم هنا</div>;

    return (
        <div className={`relative w-full overflow-hidden rounded-xl bg-[#d9cdb8] p-[3px] dark:bg-[#3a3128] ${className}`}>
            <div className="relative h-full w-full">
                {layout(valid, 0, 0, 100, 45).map(({ x, y, w, h, item }, i) => {
                    const [color, angle] = FIELDS[i % FIELDS.length];
                    return (
                        <button key={item.key} type="button" onClick={() => onSelect?.(item)} disabled={!onSelect}
                            aria-pressed={selected === item.key} aria-label={`${item.label}، ${fmt(item.area)} فدان`}
                            className="absolute p-[2px] focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A526]"
                            style={{ right: `${x}%`, top: `${(y / 45) * 100}%`, width: `${w}%`, height: `${(h / 45) * 100}%` }}>
                            <span className={`flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-md text-xs leading-tight transition ${item.free ? "text-[#6d4527] dark:text-[#e3c3a4]" : "text-white [text-shadow:0_1px_2px_rgba(0,0,0,.6)]"} ${selected === item.key ? "ring-4 ring-inset ring-[#E0A526]" : onSelect ? "hover:brightness-110" : ""}`}
                                style={{ backgroundImage: item.free ? FALLOW : furrows(color, angle) }}>
                                <b className="max-w-full truncate px-1 text-sm">{item.label}</b>
                                {h > 11 && <span className="tabular-nums">{fmt(item.area)} فدان</span>}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}