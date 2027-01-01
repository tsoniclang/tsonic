import { next, start, end, slice } from "../text/positions";
import { signedText, unsignedText } from "./integer";
import { Natural } from "./natural";
import { Ratio } from "./ratio";

function zeros(count: int32): string {
    let text = "";
    for (let i: int32 = 0; i < count; i += 1) {
        text += "0";
    }
    return text;
}

function point(text: string, before: int32): string {
    let at = text.start();
    for (let i: int32 = 0; i < before; i += 1) {
        at = text.next(at) ?? text.end();
    }
    if (at.compare(text.end()) === 0) {
        return text;
    }
    return text.slice(text.start(), at) + "." + text.slice(at, text.end());
}

// power is the exponent of the last digit. A carry can change the leading exponent.
function render(digits: uint64, power: int32): string {
    let n = digits;
    let scale = power;
    while (n % 10 === 0) {
        n /= 10;
        scale += 1;
    }
    const text = unsignedText(uint128(n));
    let exponent = scale - 1;
    for (const code of text) {
        exponent += 1;
    }
    if (exponent < -6 || exponent >= 21) {
        return point(text, 1) + (exponent < 0 ? "e" : "e+") + signedText(int128(exponent));
    }
    if (exponent < 0) {
        return "0." + zeros(-exponent - 1) + text;
    }
    if (scale >= 0) {
        return text + zeros(scale);
    }
    return point(text, exponent + 1);
}

// Distances to the rounding boundaries in quarters of a significand unit.
function shortest(full: uint64, power: int32, narrow: boolean): string {
    let ratio = new Ratio(new Natural(full * 4));
    let lower = new Natural(narrow ? 1 : 2);
    let upper = new Natural(2);
    const even = (full & 1) === 0;
    const shift = power - 2;
    // Start above the leading decimal power. The error in log10(2) is below 0.001 over all widths.
    let exponent = (((int32(ratio.value.length()) + shift) * 78913) >> 18) + 1;
    ratio.scale2(shift);
    if (shift > 0) {
        lower.twos(uint32(shift));
        upper.twos(uint32(shift));
    }
    ratio.scale10(-exponent);
    if (exponent < 0) {
        lower.tens(uint32(-exponent));
        upper.tens(uint32(-exponent));
    }
    while (ratio.value.compare(ratio.unit) < 0) {
        ratio.value.multiply(10, 0);
        lower.multiply(10, 0);
        upper.multiply(10, 0);
        exponent -= 1;
    }
    let digits: uint64 = 0;
    while (true) {
        digits = digits * 10 + ratio.digit();
        const below = ratio.value.compare(lower);
        const down = below < 0 || (even && below === 0);
        ratio.unit.subtract(ratio.value);
        const above = ratio.unit.compare(upper);
        const up = above < 0 || (even && above === 0);
        if (down || up) {
            const side = ratio.value.compare(ratio.unit);
            if (up && (!down || side > 0 || (side === 0 && (digits & 1) !== 0))) {
                digits += 1;
            }
            return render(digits, exponent);
        }
        ratio.unit.add(ratio.value);
        ratio.value.multiply(10, 0);
        lower.multiply(10, 0);
        upper.multiply(10, 0);
        exponent -= 1;
    }
}

function format(bits: uint64, width: uint32, bias: int32): string {
    const sign = uint64(2 * bias + 2) << width;
    const prefix = (bits & sign) === 0 ? "" : "-";
    const magnitude = bits & (sign - 1);
    if (magnitude === 0) {
        return prefix + "0";
    }
    const field = int32(magnitude >> width);
    const lead = uint64(1) << width;
    const fraction = magnitude & (lead - 1);
    if (field === 2 * bias + 1) {
        return fraction === 0 ? prefix + "Infinity" : "NaN";
    }
    const full = field === 0 ? fraction : fraction + lead;
    const power = (field === 0 ? 1 : field) - bias - int32(width);
    return prefix + shortest(full, power, field > 1 && fraction === 0);
}

export function halfText(bits: uint16): string {
    return format(uint64(bits), 10, 15);
}
export function bfloatText(bits: uint16): string {
    return format(uint64(bits), 7, 127);
}
export function singleText(bits: uint32): string {
    return format(uint64(bits), 23, 127);
}
export function doubleText(bits: uint64): string {
    return format(bits, 52, 1023);
}
