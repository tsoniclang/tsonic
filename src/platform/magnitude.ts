import { type int32, isUint32, type uint32 } from "./core.js";

export class Magnitude {
    readonly #value: bigint;

    private constructor(value: bigint) {
        if (value < 0n) throw new RangeError("Negative magnitude");
        this.#value = value;
    }

    static of(word: uint32): Magnitude {
        if (!isUint32(word)) throw new RangeError("Expected an unsigned word");
        return new Magnitude(BigInt(word));
    }

    append(radix: uint32, digit: uint32): Magnitude {
        return new Magnitude(this.#value * BigInt(radix) + BigInt(digit));
    }

    add(other: Magnitude): Magnitude { return new Magnitude(this.#value + other.#value); }
    subtract(other: Magnitude): Magnitude { return new Magnitude(this.#value - other.#value); }
    multiply(other: Magnitude): Magnitude { return new Magnitude(this.#value * other.#value); }
    quotient(other: Magnitude): Magnitude { return new Magnitude(this.#value / other.#value); }
    remainder(other: Magnitude): Magnitude { return new Magnitude(this.#value % other.#value); }
    shift(count: uint32): Magnitude { return new Magnitude(this.#value << BigInt(count)); }

    compare(other: Magnitude): int32 {
        if (this.#value === other.#value) return 0;
        return this.#value < other.#value ? -1 : 1;
    }

    bits(): uint32 { return this.#value === 0n ? 0 : this.#value.toString(2).length; }
    low(): uint32 { return Number(this.#value & 0xffff_ffffn); }
    high(): uint32 { return Number((this.#value >> 32n) & 0xffff_ffffn); }
}
