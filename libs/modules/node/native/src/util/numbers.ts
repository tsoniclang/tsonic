import { fromBytes, join, parseFloat64, toBytes, trim } from "common:text";
export function inspectNumber(value: float64, separator: boolean): string {
    if (value !== value) {
        return "NaN";
    }
    const posInf: float64 = 1.0 / 0.0;
    const negInf: float64 = -1.0 / 0.0;
    if (value === posInf) {
        return "Infinity";
    }
    if (value === negInf) {
        return "-Infinity";
    }
    if (value === 0.0) {
        if (1.0 / value === negInf) {
            return "-0";
        }
        return "0";
    }
    const raw: string = `${value}`;
    if (!separator) {
        return raw;
    }
    return groupedNumber(raw);
}

export function numericField(text: string, spec: uint32): float64 {
    const value = parseFloat64(text.trim()) ?? 0.0 / 0.0;
    // A float64 at or above 2^52 in magnitude already has no fraction.
    if (spec !== 105 || value === 0.0 || !(value > -4503599627370496.0 && value < 4503599627370496.0)) {
        return value;
    }
    return float64(int64(value));
}

function groupedNumber(raw: string): string {
    const bytes: uint8[] = raw.toBytes();
    const n: uint32 = uint32(bytes.len());
    let start: uint32 = 0;
    if (n > 0 && bytes[0] === 45) {
        start = 1;
    }
    let exp: uint32 = n;
    let dot: uint32 = n;
    let i: uint32 = start;
    while (i < n) {
        const c: uint8 = bytes[i];
        if (c === 46 && dot === n) {
            dot = i;
        }
        if (c === 101 || c === 69) {
            exp = i;
            break;
        }
        i += 1;
    }
    const mantEnd: uint32 = exp;
    let intEnd: uint32 = mantEnd;
    let fracStart: uint32 = mantEnd;
    let hasDot: boolean = false;
    if (dot < mantEnd) {
        intEnd = dot;
        fracStart = dot + 1;
        hasDot = true;
    }
    let out: string[] = [];
    if (start === 1) {
        out.push("-");
    }
    i = start;
    while (i < intEnd) {
        const remaining: uint32 = intEnd - i;
        if (i > start && remaining % 3 === 0) {
            out.push("_");
        }
        out.push(sliceText(bytes, i, i + 1));
        i += 1;
    }
    if (hasDot) {
        out.push(".");
    }
    i = fracStart;
    while (i < mantEnd) {
        const offset: uint32 = i - fracStart;
        if (offset > 0 && offset % 3 === 0) {
            out.push("_");
        }
        out.push(sliceText(bytes, i, i + 1));
        i += 1;
    }
    if (exp < n) {
        out.push(sliceText(bytes, exp, n));
    }
    return out.join("");
}

function sliceText(bytes: uint8[], start: uint32, end: uint32): string {
    return fromBytes(bytes.slice(start, end)) ?? "";
}
