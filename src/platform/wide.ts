import { NumericBits } from "./bits.js";
import { type float64, type int32, invalidRange, isUint32, type mut, type uint32 } from "./core.js";

class Wide {
    #value: bigint;

    private constructor(value: bigint) {
        this.#value = value;
    }

    static wideWord(word: uint32): Wide {
        if (!isUint32(word)) invalidRange("Expected an unsigned word");
        return new Wide(BigInt(word));
    }

    static wideInteger(bits: NumericBits): Wide {
        return new Wide((BigInt(bits.high) << 32n) | BigInt(bits.low));
    }

    static truncateWide(value: float64): Wide | null {
        return Number.isFinite(value) ? new Wide(BigInt(Math.trunc(value))) : null;
    }

    static appendDigit(target: mut<Wide>, radix: uint32, digit: uint32): void {
        target.#value = target.#value * BigInt(radix) + BigInt(digit);
    }

    static addWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value + right.#value);
    }

    static subtractWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value - right.#value);
    }

    static multiplyWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value * right.#value);
    }

    static quotientWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value / right.#value);
    }

    static remainderWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value % right.#value);
    }

    static andWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value & right.#value);
    }

    static orWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value | right.#value);
    }

    static xorWide(left: Wide, right: Wide): Wide {
        return new Wide(left.#value ^ right.#value);
    }

    static invertWide(value: Wide): Wide {
        return new Wide(~value.#value);
    }

    static negateWide(value: Wide): Wide {
        return new Wide(-value.#value);
    }

    static shiftLeftWide(value: Wide, count: uint32): Wide {
        return new Wide(value.#value << BigInt(count));
    }

    static shiftRightWide(value: Wide, count: uint32): Wide {
        return new Wide(value.#value >> BigInt(count));
    }

    static signedWide(value: Wide, width: uint32): Wide {
        return new Wide(BigInt.asIntN(width, value.#value));
    }

    static unsignedWide(value: Wide, width: uint32): Wide {
        return new Wide(BigInt.asUintN(width, value.#value));
    }

    static compareWide(left: Wide, right: Wide): int32 {
        if (left.#value === right.#value) return 0;
        return left.#value < right.#value ? -1 : 1;
    }

    static wideLength(value: Wide): uint32 {
        if (value.#value < 0n) invalidRange("Expected a magnitude");
        return value.#value === 0n ? 0 : value.#value.toString(2).length;
    }

    static lowWord(value: Wide): uint32 {
        return Number(value.#value & 0xffff_ffffn);
    }

    static wideBits(value: Wide): NumericBits {
        return new NumericBits(Number((value.#value >> 32n) & 0xffff_ffffn), lowWord(value));
    }
}

export type { Wide };
export const wideWord = Wide.wideWord;
export const wideInteger = Wide.wideInteger;
export const truncateWide = Wide.truncateWide;
export const appendDigit = Wide.appendDigit;
export const addWide = Wide.addWide;
export const subtractWide = Wide.subtractWide;
export const multiplyWide = Wide.multiplyWide;
export const quotientWide = Wide.quotientWide;
export const remainderWide = Wide.remainderWide;
export const andWide = Wide.andWide;
export const orWide = Wide.orWide;
export const xorWide = Wide.xorWide;
export const invertWide = Wide.invertWide;
export const negateWide = Wide.negateWide;
export const shiftLeftWide = Wide.shiftLeftWide;
export const shiftRightWide = Wide.shiftRightWide;
export const signedWide = Wide.signedWide;
export const unsignedWide = Wide.unsignedWide;
export const compareWide = Wide.compareWide;
export const wideLength = Wide.wideLength;
export const lowWord = Wide.lowWord;
export const wideBits = Wide.wideBits;
