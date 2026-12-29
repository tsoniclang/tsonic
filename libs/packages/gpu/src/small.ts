import { Copy, Plain } from "lang:capabilities";

export class Float8 implements Plain, Copy {
    readonly bits: uint8;

    constructor(bits: uint8) {
        this.bits = bits;
    }

    static from(value: float32): Float8 {
        if (value !== value) {
            return new Float8(127);
        }
        const negative = value < 0 || (value === 0 && 1 / value < 0);
        const sign: uint8 = negative ? 128 : 0;
        const magnitude = negative ? -value : value;
        if (magnitude >= 448) {
            return new Float8(sign | 126);
        }

        // In units of the smallest subnormal, a normal has four significant bits.
        let scaled = magnitude * 512;
        let base: uint8 = 0;
        while (scaled >= 16) {
            scaled /= 2;
            base += 8;
        }
        let digits = uint8(scaled);
        const fraction = scaled - float32(digits);
        if (fraction > 0.5 || (fraction === 0.5 && (digits & 1) !== 0)) {
            digits += 1;
        }
        return new Float8(sign | (base + digits));
    }

    value(): float32 {
        const code = this.bits & 127;
        const negative = this.bits >= 128;
        if (code === 127) {
            const zero = float32(code - 127);
            return zero / zero;
        }
        let exponent = code >> 3;
        let digits = code & 7;
        if (exponent > 0) {
            digits += 8;
        }
        let result = float32(digits) / 512;
        while (exponent > 1) {
            result *= 2;
            exponent -= 1;
        }
        return negative ? -result : result;
    }
}

export class Int4x2 implements Plain, Copy {
    readonly bits: uint8;

    constructor(bits: uint8) {
        this.bits = bits;
    }

    static from(low: int8, high: int8): Int4x2 {
        return new Int4x2(uint8(low & 15) | (uint8(high & 15) << 4));
    }

    low(): int8 {
        return int8(this.bits << 4) >> 4;
    }

    high(): int8 {
        return int8(this.bits) >> 4;
    }
}
