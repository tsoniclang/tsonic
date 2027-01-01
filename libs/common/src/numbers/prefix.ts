import { startsWith } from "../text/search";
import { parseFloat64 } from "./parse";
import { code as textCode, next, Position, start, end, slice } from "../text/positions";

// Public prefix rules differ from the language's whole-string conversions.
function space(code: uint32): boolean {
    return (
        (code >= 9 && code <= 13) ||
        code === 32 ||
        code === 0xa0 ||
        code === 0x1680 ||
        (code >= 0x2000 && code <= 0x200a) ||
        code === 0x2028 ||
        code === 0x2029 ||
        code === 0x202f ||
        code === 0x205f ||
        code === 0x3000 ||
        code === 0xfeff
    );
}

function digit(code: uint32): uint32 {
    if (code >= 48 && code <= 57) {
        return code - 48;
    }
    if (code >= 65 && code <= 90) {
        return code - 55;
    }
    if (code >= 97 && code <= 122) {
        return code - 87;
    }
    return 36;
}

class Prefix {
    private readonly text: borrow<string, text>;
    at: Position;
    readonly negative: boolean;

    constructor(text: string) {
        this.text = text;
        let at = text.start();
        while (space(text.textCode(at) ?? 0)) {
            at = text.next(at) ?? text.end();
        }
        const sign = text.textCode(at) ?? 0;
        this.negative = sign === 45;
        this.at = sign === 43 || sign === 45 ? (text.next(at) ?? text.end()) : at;
    }

    take(this: mut<Prefix>, code: uint32): boolean {
        if ((this.text.textCode(this.at) ?? 0) !== code) {
            return false;
        }
        this.at = this.text.next(this.at) ?? this.at;
        return true;
    }

    digits(this: mut<Prefix>): boolean {
        const before = this.at;
        while (digit(this.text.textCode(this.at) ?? 0) < 10) {
            this.at = this.text.next(this.at) ?? this.at;
        }
        return this.at.compare(before) !== 0;
    }

    exponent(this: mut<Prefix>): void {
        const before = this.at;
        if (!this.take(69) && !this.take(101)) {
            return;
        }
        if (!this.take(43)) {
            this.take(45);
        }
        if (!this.digits()) {
            this.at = before;
        }
    }
}

export function parseInt(text: string): int64 | null {
    return parseInt(text, 0);
}

export function parseInt(text: string, radix: int32): int64 | null {
    if (radix !== 0 && (radix < 2 || radix > 36)) {
        return null;
    }
    let prefix = new Prefix(text);
    let base: uint64 = radix === 0 ? 10 : uint64(radix);
    const start = prefix.at;
    if ((radix === 0 || radix === 16) && prefix.take(48)) {
        if (prefix.take(88) || prefix.take(120)) {
            base = 16;
        } else {
            prefix.at = start;
        }
    }
    const first = prefix.at;
    const limit: uint64 = prefix.negative ? 9_223_372_036_854_775_808 : 9_223_372_036_854_775_807;
    let magnitude: uint64 = 0;
    while (true) {
        const value = uint64(digit(text.textCode(prefix.at) ?? 0));
        if (value >= base) {
            break;
        }
        if (magnitude > (limit - value) / base) {
            throw new Error("ERR_OUT_OF_RANGE: The integer does not fit in int64");
        }
        magnitude = magnitude * base + value;
        prefix.at = text.next(prefix.at) ?? text.end();
    }
    if (prefix.at.compare(first) === 0) {
        return null;
    }
    if (!prefix.negative || magnitude === 0) {
        return int64(magnitude);
    }
    return -int64(magnitude - 1) - 1;
}

export function parseFloat(text: string): float64 | null {
    let prefix = new Prefix(text);
    const start = prefix.at;
    if (text.slice(start).startsWith("Infinity")) {
        return prefix.negative ? -1.0 / 0.0 : 1.0 / 0.0;
    }
    const whole = prefix.digits();
    const end = prefix.at;
    const fraction = prefix.take(46) && prefix.digits();
    if (!whole && !fraction) {
        return null;
    }
    const exponent = prefix.at;
    prefix.exponent();
    const integral = whole ? text.slice(start, end) : "0";
    const decimals = fraction ? text.slice(end, exponent) : "";
    const value = parseFloat64(integral + decimals + text.slice(exponent, prefix.at)) ?? 1.0 / 0.0;
    return prefix.negative ? -value : value;
}

export function isFinite(value: float64): boolean {
    return value - value === 0.0;
}

export function isNaN(value: float64): boolean {
    return value !== value;
}
