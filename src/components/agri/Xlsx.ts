/** كاتب ملفات Excel (.xlsx) صغير من غير أي مكتبة: جدول واحد منسّق، من اليمين للشمال، وفيه فلتر وإجمالي */

export interface XlsxColumn {
    header: string;
    width: number;
    /** alert = رقم صحيح بيظهر أحمر لو أكبر من صفر */
    type?: "text" | "date" | "money" | "int" | "alert";
    /** يتجمع في صف الإجمالي */
    total?: boolean;
}
export type XlsxCell = string | number | null | undefined;

const STYLE = { title: 1, note: 2, header: 3, text: 4, date: 5, money: 6, int: 7, totalText: 8, totalMoney: 9, alert: 10 };

const esc = (v: unknown) =>
    String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const letter = (i: number): string => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** رقم اليوم في Excel (1900) */
const serial = (date: string) => Math.round(Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86400000) + 25569;

const text = (ref: string, value: unknown, style: number) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
const number = (ref: string, value: number, style: number, formula = "") => `<c r="${ref}" s="${style}">${formula && `<f>${formula}</f>`}<v>${value}</v></c>`;

function sheetXml(title: string, notes: string[], columns: XlsxColumn[], rows: XlsxCell[][]) {
    const last = letter(columns.length - 1);
    const head = notes.length + 3; // عنوان، ملاحظات، سطر فاضي، رؤوس الأعمدة
    const first = head + 1;
    const end = head + rows.length;
    const out = [
        `<row r="1" ht="30" customHeight="1">${text("A1", title, STYLE.title)}</row>`,
        ...notes.map((n, i) => `<row r="${i + 2}">${text(`A${i + 2}`, n, STYLE.note)}</row>`),
        `<row r="${head}" ht="24" customHeight="1">${columns.map((c, i) => text(letter(i) + head, c.header, STYLE.header)).join("")}</row>`,
    ];
    rows.forEach((row, y) => {
        const r = first + y;
        out.push(`<row r="${r}" ht="20" customHeight="1">${columns.map((c, i) => {
            const v = row[i];
            const type = c.type ?? "text";
            if (v === null || v === undefined || v === "") return `<c r="${letter(i)}${r}" s="${STYLE.text}"/>`;
            if (type === "text") return text(letter(i) + r, v, STYLE.text);
            if (type === "date") return number(letter(i) + r, serial(String(v)), STYLE.date);
            return number(letter(i) + r, Number(v), type === "alert" && Number(v) <= 0 ? STYLE.int : STYLE[type]);
        }).join("")}</row>`);
    });
    if (rows.length) {
        const r = end + 1;
        // SUBTOTAL: الإجمالي بيتغير مع فلتر Excel
        out.push(`<row r="${r}" ht="24" customHeight="1">${columns.map((c, i) => c.total
            ? number(letter(i) + r, rows.reduce((s, row) => s + Math.round(Number(row[i] ?? 0) * 100), 0) / 100, STYLE.totalMoney, `SUBTOTAL(109,${letter(i)}${first}:${letter(i)}${end})`)
            : i === 0 ? text(`A${r}`, "الإجمالي", STYLE.totalText) : `<c r="${letter(i)}${r}" s="${STYLE.totalText}"/>`).join("")}</row>`);
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" showGridLines="0" workbookViewId="0"><pane ySplit="${head}" topLeftCell="A${first}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join("")}</cols><sheetData>${out.join("")}</sheetData><autoFilter ref="A${head}:${last}${Math.max(end, head)}"/><mergeCells count="${notes.length + 1}">${Array.from({ length: notes.length + 1 }, (_, i) => `<mergeCell ref="A${i + 1}:${last}${i + 1}"/>`).join("")}</mergeCells><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

const line = '<left style="thin"><color rgb="FFD9E2DC"/></left><right style="thin"><color rgb="FFD9E2DC"/></right><top style="thin"><color rgb="FFD9E2DC"/></top><bottom style="thin"><color rgb="FFD9E2DC"/></bottom><diagonal/>';
const font = (size: number, color: string, bold = false) => `<font>${bold ? "<b/>" : ""}<sz val="${size}"/><color rgb="FF${color}"/><name val="Arial"/></font>`;
const fill = (color: string) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/></patternFill></fill>`;
const xf = (fontId: number, fillId: number, borderId: number, numFmtId: number, align: string) =>
    `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" readingOrder="2"${align === "center" ? "" : ' indent="1"'}/></xf>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts><fonts count="6">${font(11, "1C2B26")}${font(16, "174C3C", true)}${font(10, "5C655F")}${font(11, "FFFFFF", true)}${font(11, "174C3C", true)}${font(11, "C0392B", true)}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fill("174C3C")}${fill("EAF3ED")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${line}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="11">${[
    xf(0, 0, 0, 0, "right"), xf(1, 0, 0, 0, "right"), xf(2, 0, 0, 0, "right"), xf(3, 2, 1, 0, "center"), xf(0, 0, 1, 0, "right"),
    xf(0, 0, 1, 164, "center"), xf(0, 0, 1, 165, "left"), xf(0, 0, 1, 1, "center"), xf(4, 3, 1, 0, "right"), xf(4, 3, 1, 165, "left"), xf(5, 0, 1, 1, "center"),
].join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

const CRC = Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
});
const crc32 = (data: Uint8Array) => {
    let c = 0xffffffff;
    for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};

/** ملف zip من غير ضغط، وده كل اللي صيغة xlsx محتاجاه */
function zip(files: Record<string, string>): Blob {
    const encoder = new TextEncoder();
    const parts: BlobPart[] = [];
    const central: BlobPart[] = [];
    let offset = 0;
    let centralSize = 0;
    const header = (signature: number, fields: [number, 2 | 4][]) => {
        const view = new DataView(new ArrayBuffer(4 + fields.reduce((s, f) => s + f[1], 0)));
        view.setUint32(0, signature, true);
        let at = 4;
        for (const [value, size] of fields) {
            if (size === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true);
            at += size;
        }
        return view.buffer as ArrayBuffer;
    };
    const entries = Object.entries(files);
    for (const [path, content] of entries) {
        const name = encoder.encode(path);
        const data = encoder.encode(content);
        const common: [number, 2 | 4][] = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
        const local = header(0x04034b50, common);
        const record = header(0x02014b50, [[20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]);
        parts.push(local, name, data);
        central.push(record, name);
        offset += local.byteLength + name.length + data.length;
        centralSize += record.byteLength + name.length;
    }
    const end = header(0x06054b50, [[0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [centralSize, 4], [offset, 4], [0, 2]]);
    return new Blob([...parts, ...central, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function buildXlsx({ sheet, title, notes = [], columns, rows }: {
    sheet: string; title: string; notes?: string[]; columns: XlsxColumn[]; rows: XlsxCell[][];
}): Blob {
    const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const main = "application/vnd.openxmlformats-officedocument.spreadsheetml";
    const head = notes.length + 3;
    return zip({
        "[Content_Types].xml": `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${main}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${main}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${main}.styles+xml"/></Types>`,
        "_rels/.rels": `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
        "xl/workbook.xml": `${declaration}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="${esc(sheet)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${esc(sheet)}'!$A$${head}:$${letter(columns.length - 1)}$${head + rows.length}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${esc(sheet)}'!$${head}:$${head}</definedName></definedNames></workbook>`,
        "xl/_rels/workbook.xml.rels": `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
        "xl/styles.xml": STYLES,
        "xl/worksheets/sheet1.xml": sheetXml(title, notes, columns, rows),
    });
}

export function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}