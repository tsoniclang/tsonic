import { stripVTControlCharacters } from "./terminal";
import type { ResolvedOptions } from "./options";
import { inspectNumber } from "./numbers";
export { inspectNumber, numericField } from "./numbers";

export function inspectText(value: string, options: ResolvedOptions): string {
    const colors: boolean = options.colors ?? false;
    let limit: int32 = options.maxStringLength ?? 10000;
    if (limit < 0) limit = 0;
    const end: Position = value.end;
    let pos: Position = value.start;
    let total: int32 = 0;
    let kept: int32 = 0;
    let cut: boolean = false;
    let cutPos: Position = value.end;
    while (true) {
        const code = pos.code;
        if (code === null) break;
        const next = pos.next() ?? end;
        const units: int32 = code > 65535 ? 2 : 1;
        total += units;
        if (!cut) {
            if (kept + units <= limit) {
                kept += units;
            } else {
                cut = true;
                cutPos = pos;
            }
        }
        pos = next;
    }
    let body: string = value;
    if (cut) body = value.slice(value.start, cutPos);
    const quote = chooseQuote(body);
    let result: string = quote + escapeText(body, quote) + quote;
    if (colors) result = green(result);
    if (total > limit) {
        const remaining: int32 = total - limit;
        result += "... " + countText(remaining) + (remaining === 1 ? " more character" : " more characters");
    }
    return result;
}

export function inspectBytes(value: Slice<uint8>, options: ResolvedOptions): string {
    return inspectArray(value, options, true);
}

export function inspectNumbers(value: Slice<float64>, options: ResolvedOptions): string {
    return inspectArray(value, options, false);
}

function inspectArray<T extends uint8 | float64>(value: Slice<T>, options: ResolvedOptions, bytes: boolean): string {
    const colors = options.colors ?? false;
    if (options.depth !== null && options.depth < 0) {
        const title = bytes ? "[Uint8Array]" : "[Array]";
        return colors ? cyan(title) : title;
    }
    const limit: int32 = options.maxArrayLength ?? 100;
    const shown = limit < 0 ? uint32(0) : uint32(limit);
    const separator = options.numericSeparator ?? false;
    let entries: string[] = [];
    for (let i: uint32 = 0; i < value.count && i < shown; i += 1) {
        const text = inspectNumber(float64(value[i]), separator);
        entries.add(colors ? yellow(text) : text);
    }
    let tails: string[] = [];
    if (entries.count < value.count) {
        const remaining = value.count - entries.count;
        tails.add(`... ${remaining} more item` + (remaining === 1 ? "" : "s"));
    }
    if (options.showHidden ?? false) addProperties(tails, value.count, options, bytes);
    const prefix = bytes ? `Uint8Array(${value.count}) ` : "";
    return formatBody(move(entries), tails, options, prefix);
}

function addProperties(items: mut<string[]>, total: uint32, options: ResolvedOptions, bytes: boolean): void {
    const colors = options.colors ?? false;
    const raw = inspectNumber(float64(total), options.numericSeparator ?? false);
    const count = colors ? yellow(raw) : raw;
    if (bytes) items.add("[BYTES_PER_ELEMENT]: " + (colors ? yellow("1") : "1"));
    items.add("[length]: " + count);
    if (bytes) {
        items.add("[byteLength]: " + count);
        items.add("[byteOffset]: " + (colors ? yellow("0") : "0"));
        items.add("[buffer]: ArrayBuffer { [byteLength]: " + count + " }");
    }
}

function formatBody(
    entries: owned<string[]>, tails: string[], options: ResolvedOptions, prefix: string
): string {
    if (entries.count === 0 && tails.count === 0) return prefix + "[]";
    const compact = options.compact ?? true;
    const force = options.compact ?? false;
    const width = options.breakLength ?? 80;
    const grouped = compact && !force && entries.count > 6;
    let items = grouped ? groupRows(entries, width) : move(entries);
    for (const tail of tails) items.add(tail);
    const one = items.join(", ");
    const padding: int32 = force ? 0 : 4;
    if (compact && !grouped && textLength(one) + padding <= width) {
        return prefix + "[ " + one + " ]";
    }
    return prefix + "[\n  " + items.join(",\n  ") + (force ? " ]" : "\n]");
}

// Choose a roughly rectangular layout, with at most twelve columns.
function columnCount(count: uint32, maxWidth: int32, width: int32): uint32 {
    const available = width / (maxWidth + 2);
    const weight = maxWidth < 3 ? 2 : 2 * maxWidth - 3;
    let columns: int32 = 1;
    while (columns < available && columns < 12) {
        const mid = 2 * columns + 1;
        if (int64(weight) * int64(mid * mid) > 20 * int64(count)) break;
        columns += 1;
    }
    return uint32(columns);
}

function groupRows(entries: string[], width: int32): string[] {
    let maxWidth: int32 = 0;
    for (const item of entries) {
        const length = textLength(item);
        if (length > maxWidth) maxWidth = length;
    }
    const colCount = columnCount(entries.count, maxWidth, width);
    let widths: int32[] = [];
    for (let i: uint32 = 0; i < colCount; i += 1) widths.add(0);
    for (let i: uint32 = 0; i < entries.count; i += 1) {
        const col = i % colCount;
        const len = textLength(entries[i]);
        if (len > widths[col]) widths[col] = len;
    }
    return buildGrid(entries, widths, colCount);
}

function buildGrid(entries: string[], widths: int32[], colCount: uint32): string[] {
    let rows: string[] = [];
    let start: uint32 = 0;
    while (start < entries.count) {
        let cells: string[] = [];
        let c: uint32 = 0;
        while (c < colCount && start + c < entries.count) {
            const idx: uint32 = start + c;
            const cell = entries[idx];
            let pad: string = "";
            let need: int32 = widths[c] - textLength(cell);
            let p: int32 = 0;
            while (p < need) {
                pad += " ";
                p += 1;
            }
            cells.add(pad + cell);
            c += 1;
        }
        rows.add(cells.join(", "));
        start += colCount;
    }
    return move(rows);
}

function textLength(value: string): int32 {
    if (value.find("\u001b") === null) return int32(value.offset16(value.end));
    const text = stripVTControlCharacters(value);
    return int32(text.offset16(text.end));
}

function countText(value: int32): string {
    return `${value}`;
}

function chooseQuote(value: string): string {
    const end: Position = value.end;
    let pos: Position = value.start;
    let single: boolean = false;
    let doubleQuote: boolean = false;
    while (true) {
        const code = pos.code;
        if (code === null) break;
        const next = pos.next() ?? end;
        if (code === 39) single = true;
        else if (code === 34) doubleQuote = true;
        pos = next;
    }
    if (single && !doubleQuote) return "\"";
    if (single && doubleQuote && value.find("`") === null && value.find("${") === null) return "`";
    return "'";
}

function escapeText(value: string, quote: string): string {
    const end: Position = value.end;
    let pos: Position = value.start;
    let out: string[] = [];
    const quoteCode: uint32 = quote === "'" ? 39 : quote === "\"" ? 34 : 96;
    while (true) {
        const code = pos.code;
        if (code === null) break;
        const next = pos.next() ?? end;
        if (code === 92) out.add("\\\\");
        else if (code === quoteCode) out.add("\\" + quote);
        else if (code === 8) out.add("\\b");
        else if (code === 9) out.add("\\t");
        else if (code === 10) out.add("\\n");
        else if (code === 12) out.add("\\f");
        else if (code === 13) out.add("\\r");
        else if (code < 32 || (code >= 127 && code <= 159)) {
            out.add("\\x" + hexDigit((code >> 4) & 15) + hexDigit(code & 15));
        } else {
            out.add(value.slice(pos, next));
        }
        pos = next;
    }
    return out.join("");
}

function hexDigit(value: uint32): string {
    const digits: string[16] = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F"];
    return digits[value];
}

function green(text: string): string {
    return "\u001b[32m" + text + "\u001b[39m";
}

function yellow(text: string): string {
    return "\u001b[33m" + text + "\u001b[39m";
}

function cyan(text: string): string {
    return "\u001b[36m" + text + "\u001b[39m";
}
