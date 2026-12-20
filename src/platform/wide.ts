import { type float64, type int32, isUint32, type uint32 } from "./core.js";

export class Wide {
    readonly #value: bigint;

    private constructor(value: bigint) {
        this.#value = value;
    }

    static of(word: uint32): Wide {
        if (!isUint32(word)) throw new RangeError("Expected an unsigned word");
        return new Wide(BigInt(word));
    }

    static words(high: uint32, low: uint32): Wide {
        return new Wide((BigInt(high) << 32n) | BigInt(low));
    }

    static truncate(value: float64): Wide | null {
        return Number.isFinite(value) ? new Wide(BigInt(Math.trunc(value))) : null;
    }

    append(radix: uint32, digit: uint32): Wide {
        return new Wide(this.#value * BigInt(radix) + BigInt(digit));
    }

    add(other: Wide): Wide { return new Wide(this.#value + other.#value); }
    subtract(other: Wide): Wide { return new Wide(this.#value - other.#value); }
    multiply(other: Wide): Wide { return new Wide(this.#value * other.#value); }
    quotient(other: Wide): Wide { return new Wide(this.#value / other.#value); }
    remainder(other: Wide): Wide { return new Wide(this.#value % other.#value); }
    shift(count: uint32): Wide { return new Wide(this.#value << BigInt(count)); }
    right(count: uint32): Wide { return new Wide(this.#value >> BigInt(count)); }
    and(other: Wide): Wide { return new Wide(this.#value & other.#value); }
    or(other: Wide): Wide { return new Wide(this.#value | other.#value); }
    xor(other: Wide): Wide { return new Wide(this.#value ^ other.#value); }
    invert(): Wide { return new Wide(~this.#value); }
    negate(): Wide { return new Wide(-this.#value); }
    signed(width: uint32): Wide { return new Wide(BigInt.asIntN(width, this.#value)); }
    unsigned(width: uint32): Wide { return new Wide(BigInt.asUintN(width, this.#value)); }

    compare(other: Wide): int32 {
        if (this.#value === other.#value) return 0;
        return this.#value < other.#value ? -1 : 1;
    }

    bits(): uint32 {
        if (this.#value < 0n) throw new RangeError("Expected a magnitude");
        return this.#value === 0n ? 0 : this.#value.toString(2).length;
    }
    low(): uint32 { return Number(this.#value & 0xffff_ffffn); }
    high(): uint32 { return Number((this.#value >> 32n) & 0xffff_ffffn); }
}
