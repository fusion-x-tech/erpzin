// تفقيط المبلغ: يحوّل الرقم لكلام زي ما بيتكتب في الإيصالات والعقود
const ONES = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة", "عشرة",
    "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"];
const TENS = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"];
const HUNDREDS = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"];
const SCALES: [number, string, string, string, string][] = [
    [1e9, "مليار", "ملياران", "مليارات", "ملياراً"],
    [1e6, "مليون", "مليونان", "ملايين", "مليوناً"],
    [1e3, "ألف", "ألفان", "آلاف", "ألفاً"],
];

function underThousand(n: number): string {
    const rest = n % 100;
    const tail = rest < 20 ? ONES[rest] : [ONES[rest % 10], TENS[Math.floor(rest / 10)]].filter(Boolean).join(" و");
    return [HUNDREDS[Math.floor(n / 100)], tail].filter(Boolean).join(" و");
}

export function tafqeet(amount: number): string {
    const cents = Math.round(Math.abs(amount) * 100);
    let whole = Math.floor(cents / 100);
    const fraction = cents % 100;
    const parts: string[] = [];
    for (const [size, one, two, few, many] of SCALES) {
        const g = Math.floor(whole / size);
        whole %= size;
        if (!g) continue;
        const last = g % 100;
        if (g === 1) parts.push(one);
        else if (g === 2) parts.push(two);
        else if (g === 200) parts.push(`مائتا ${one}`);
        else parts.push(`${underThousand(g)} ${last >= 3 && last <= 10 ? few : last >= 11 ? many : one}`);
    }
    if (whole) parts.push(underThousand(whole));
    const words = parts.join(" و") || "صفر";
    return `${words}${fraction ? ` و${fraction} من مائة` : ""}`;
}