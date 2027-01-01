import { bfloat16 } from "lang:numbers";
import { code as textCode, next, Position, start } from "../text/positions";
import { Natural } from "./natural";
import { Ratio } from "./ratio";

class Decimal {
    private readonly text: borrow<string, text>;
    at: Position;
    ratio: Ratio;
    scale: int64;
    kept: uint32;
    sticky: boolean;

    constructor(text: string) {
        this.text = text;
        this.at = text.start();
        this.ratio = new Ratio(new Natural(0));
        this.scale = 0;
        this.kept = 0;
        this.sticky = false;
    }

    take(this: mut<Decimal>, code: uint32): boolean {
        if ((this.text.textCode(this.at) ?? 0) !== code) {
            return false;
        }
        this.at = this.text.next(this.at) ?? this.at;
        return true;
    }

    negative(this: mut<Decimal>): boolean {
        if (this.take(char("-").code)) {
            return true;
        }
        this.take(char("+").code);
        return false;
    }

    digits(this: mut<Decimal>, fraction: boolean): boolean {
        const first = this.at;
        while (true) {
            const code = this.text.textCode(this.at) ?? 0;
            if (code < char("0").code || code > char("9").code) {
                return first.compare(this.at) !== 0;
            }
            this.at = this.text.next(this.at) ?? this.at;
            if (fraction) {
                this.scale -= 1;
            }
            const digit = code - char("0").code;
            if (this.kept === 0 && digit === 0) {
                continue;
            }
            if (this.kept === 768) {
                this.scale += 1;
                if (digit !== 0) {
                    this.sticky = true;
                }
            } else {
                this.ratio.value.multiply(10, digit);
                this.kept += 1;
            }
        }
    }

    read(this: mut<Decimal>): boolean {
        if (!this.digits(false)) {
            return false;
        }
        if (this.take(char(".").code) && !this.digits(true)) {
            return false;
        }
        if (this.take(char("e").code) || this.take(char("E").code)) {
            const minus = this.negative();
            const first = this.at;
            let power: int64 = 0;
            while (true) {
                const code = this.text.textCode(this.at) ?? 0;
                if (code < char("0").code || code > char("9").code) {
                    break;
                }
                this.at = this.text.next(this.at) ?? this.at;
                // Beyond the largest possible cancellation by a uint32 text length.
                if (power < 10000000000) {
                    power = power * 10 + int64(code - char("0").code);
                }
            }
            if (first.compare(this.at) === 0) {
                return false;
            }
            this.scale += minus ? -power : power;
        }
        return this.text.textCode(this.at) === null;
    }
}

function rounded(ratio: mut<Ratio>, width: uint32, bias: int32, sticky: boolean): uint64 | null {
    const minimum = 1 - bias;
    let exponent = int32(ratio.value.length()) - int32(ratio.unit.length());
    if (exponent > bias + 1) {
        return null;
    }
    if (exponent < minimum) {
        exponent = minimum;
    }
    ratio.scale2(-exponent);
    if (exponent > minimum && ratio.value.compare(ratio.unit) < 0) {
        ratio.value.multiply(2, 0);
        exponent -= 1;
    }
    let full = ratio.digit();
    for (let i: uint32 = 0; i < width; i += 1) {
        ratio.value.multiply(2, 0);
        full = full * 2 + ratio.digit();
    }
    ratio.value.multiply(2, 0);
    const side = ratio.value.compare(ratio.unit);
    if (side > 0 || (side === 0 && (sticky || (full & 1) !== 0))) {
        full += 1;
    }
    // The implicit bit contributes one to the exponent. This includes the
    // carry from the largest subnormal and the carry into infinity.
    const bits = (uint64(exponent - minimum) << width) + full;
    if (bits >= uint64(2 * bias + 1) << width) {
        return null;
    }
    return bits;
}

function parse(text: string, width: uint32, bias: int32): uint64 | null {
    let value = new Decimal(text);
    const sign = value.negative() ? uint64(2 * bias + 2) << width : uint64(0);
    if (!value.read()) {
        return null;
    }
    const point = value.scale + int64(value.kept);
    if (value.kept === 0 || point < -323) {
        return sign;
    }
    if (point > 309) {
        return null;
    }
    const scale = int32(value.scale);
    const sticky = value.sticky;
    value.ratio.scale10(scale);
    const bits = rounded(value.ratio, width, bias, sticky);
    return bits === null ? null : sign | bits;
}

export function readHalf(text: string): uint16 | null {
    const bits = parse(text, 10, 15);
    return bits === null ? null : uint16(bits);
}

export function readBFloat(text: string): uint16 | null {
    const bits = parse(text, 7, 127);
    return bits === null ? null : uint16(bits);
}

export function readSingle(text: string): uint32 | null {
    const bits = parse(text, 23, 127);
    return bits === null ? null : uint32(bits);
}

export function readDouble(text: string): uint64 | null {
    return parse(text, 52, 1023);
}

// The significand already has its final rounding. Scale by exact powers of
// two, including the final step into the binary64 subnormal range.
function floating(bits: uint64, width: uint32, bias: int32): float64 {
    const lead = uint64(1) << width;
    const sign = uint64(2 * bias + 2) << width;
    const field = int32((bits & (sign - 1)) >> width);
    let value = float64((bits & (lead - 1)) + (field === 0 ? uint64(0) : lead));
    let power = (field === 0 ? 1 : field) - bias - int32(width);
    while (power > 0) {
        const step: uint32 = power > 63 ? 63 : uint32(power);
        value *= float64(uint64(1) << step);
        power -= int32(step);
    }
    while (power < 0) {
        const step: uint32 = power < -63 ? 63 : uint32(-power);
        value /= float64(uint64(1) << step);
        power += int32(step);
    }
    return (bits & sign) !== 0 ? -value : value;
}

export function parseFloat16(text: string): float16 | null {
    const bits = readHalf(text);
    return bits === null ? null : float16(floating(uint64(bits), 10, 15));
}

export function parseBfloat16(text: string): bfloat16 | null {
    const bits = readBFloat(text);
    return bits === null ? null : bfloat16(floating(uint64(bits), 7, 127));
}

export function parseFloat32(text: string): float32 | null {
    const bits = readSingle(text);
    return bits === null ? null : float32(floating(uint64(bits), 23, 127));
}

export function parseFloat64(text: string): float64 | null {
    const bits = readDouble(text);
    return bits === null ? null : float64(floating(uint64(bits), 52, 1023));
}
